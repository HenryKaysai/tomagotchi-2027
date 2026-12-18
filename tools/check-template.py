#!/usr/bin/env python3
"""Confere a integridade do template forge. Rode antes de cada commit (o template não tem CI).

Uso: python3 tools/check-template.py        (sai com 0 se tudo OK, 1 se houver erro)
Confere: frontmatter das skills, assets e skills citados, menus dos agentes, CSVs de ajuda, TOMLs, espelhos
(.claude é a fonte; .agents e .cursor devem ser idênticos), pastas e arquivos obrigatórios, links dos docs,
resíduos de nomes antigos/purgados e se o STATUS.md bate com o forge-status.
"""
import csv, filecmp, glob, json, os, re, subprocess, sys, tomllib

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
os.chdir(ROOT)
errors = []


def err(msg):
    errors.append(msg)
    print("ERRO:", msg)


def text(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


skills = {d for d in os.listdir(".claude/skills") if os.path.isdir(f".claude/skills/{d}")}
EXTERNAL = {"bmad-workflow-builder", "bmad-builder"}
NOT_SKILLS = {"forge-screen", "forge-task", "forge-snap-", "forge-create-prd", "forge-edit-prd", "forge-validate-prd",
              "forge-editorial-review", "forge-report", "forge-zone", "forge-theme", "forge-note", "forge-lib",
              "forge-snapshot", "forge-output", "forge-allow-secret"}

# 1. frontmatter e prefixo
for s in sorted(skills):
    p = f".claude/skills/{s}/SKILL.md"
    if not os.path.exists(p):
        err(f"{s}: sem SKILL.md")
        continue
    m = re.match(r"---\nname: (.+)\ndescription: (.+)\n---\n", text(p))
    if not m or m.group(1).strip() != s:
        err(f"{s}: frontmatter inválido ou name diferente da pasta")
    if not s.startswith("forge-"):
        err(f"{s}: skill fora do prefixo forge-")

# 2. skills forge-*: assets e skills citados existem
for s in sorted(x for x in skills if x.startswith("forge-")):
    t = text(f".claude/skills/{s}/SKILL.md")
    for a in set(re.findall(r"`(assets/[\w./-]+)`", t)):
        if not os.path.exists(f".claude/skills/{s}/{a}"):
            err(f"{s}: asset ausente {a}")
    for a in set(re.findall(r"`(scripts/[\w./-]+\.py)`", t)):
        if not os.path.exists(f".claude/skills/{s}/{a}"):
            err(f"{s}: script ausente {a}")
    for r in set(re.findall(r"`((?:bmad|forge)-[a-z-]+)`", t)):
        if r not in skills and r not in EXTERNAL and r not in NOT_SKILLS:
            err(f"{s}: cita skill inexistente {r}")

# 3. menus dos agentes e CSVs
for p in glob.glob(".claude/skills/forge-agent-*/customize.toml"):
    for it in tomllib.loads(text(p))["agent"].get("menu", []):
        if "skill" in it and it["skill"] not in skills:
            err(f"{p}: menu {it['code']} aponta para {it['skill']}")
for p in ["_bmad/_config/forge-help.csv", "_bmad/bmm/module-help.csv", "_bmad/core/module-help.csv"]:
    with open(p, encoding="utf-8", newline="") as f:
        for r in csv.DictReader(f):
            if r["skill"] not in skills and r["skill"] != "_meta":
                err(f"{p}: skill {r['skill']} inexistente")
            for k in ("preceded-by", "followed-by"):
                for x in filter(None, r[k].split(",")):
                    if x not in skills:
                        err(f"{p}: {r['skill']} {k} -> {x}")

# 3b. todo script das skills forge-* (as nossas) tem teste unitário
OWN = ["forge-design", "forge-adopt", "forge-doctor", "forge-upgrade", "forge-status", "forge-bootstrap", "forge-run", "forge-review", "forge-sprint", "forge-epics", "forge-discovery"]
for s in OWN:
    for p in glob.glob(f".claude/skills/{s}/scripts/*.py"):
        name = os.path.splitext(os.path.basename(p))[0]
        if not os.path.exists(f".claude/skills/{s}/scripts/tests/test_{name}.py"):
            err(f"{s}: script sem teste unitário: scripts/tests/test_{name}.py")

for p in glob.glob(".claude/hooks/*.py"):
    name = os.path.splitext(os.path.basename(p))[0]
    if not os.path.exists(f".claude/hooks/tests/test_{name}.py"):
        err(f"hook sem teste unitário: .claude/hooks/tests/test_{name}.py")

# 4. TOMLs
for f in ["forge.toml"] + glob.glob("_bmad/custom/*.toml") + glob.glob(".claude/skills/*/customize.toml"):
    try:
        tomllib.loads(text(f))
    except tomllib.TOMLDecodeError as e:
        err(f"TOML inválido {f}: {e}")
for f in [".claude/settings.json"]:
    if os.path.exists(f):
        try:
            json.loads(text(f))
        except json.JSONDecodeError as e:
            err(f"JSON inválido {f}: {e}")

# 5. espelhos


def cmp(a, b):
    d = filecmp.dircmp(a, b)
    ign = lambda l: [x for x in l if x != "__pycache__"]
    lo, ro, df = ign(d.left_only), ign(d.right_only), d.diff_files
    if lo or ro or df:
        err(f"espelho {a} x {b}: só na fonte {lo[:3]}, só no espelho {ro[:3]}, diferentes {df[:3]}")
    for sub in d.common_dirs:
        if sub != "__pycache__":
            cmp(f"{a}/{sub}", f"{b}/{sub}")


cmp(".claude/skills", ".agents/skills")
cmp(".claude/skills", ".cursor/skills")

# 6. estrutura obrigatória
for d in ["docs/produto", "docs/pesquisas", "docs/processo", "design", "decisions", "epics", "sprints", "meetings", "tools"]:
    if not os.path.isdir(d):
        err(f"pasta ausente {d}")
for f in ["README.md", "CLAUDE.md", "NOTICE.md", "STATUS.md", "forge.toml", "sprints/backlog.md",
          "decisions/README.md", "epics/README.md", "sprints/README.md"]:
    if not os.path.exists(f):
        err(f"arquivo ausente {f}")

# 7. resíduos (purga e nomes antigos)
TEXT_EXT = (".md", ".toml", ".json", ".csv", ".py", ".js", ".mjs", ".yaml", ".yml", ".txt", ".html", ".sh")
purge = re.compile(r"ergon|érgon|preto no branco|leonardo|mallet", re.I)
for root, dirs, files in os.walk("."):
    dirs[:] = [d for d in dirs if d not in (".git", "node_modules", "__pycache__")]
    for f in files:
        p = os.path.join(root, f)
        if not f.endswith(TEXT_EXT):
            continue
        try:
            t = text(p)
        except (OSError, UnicodeDecodeError):
            continue
        if purge.search(t) and "google-fonts.csv" not in p and not p.endswith("check-template.py"):
            err(f"referência purgada em {p}")
        if ("_bmad-output/design" in t or "ux-designs/ux-" in t) and not p.endswith("check-template.py"):
            err(f"caminho antigo em {p}")
        if re.search(r"(?<![_\w-])bmad-(?!method|code-org|builder|workflow-builder|forgewind)[a-z]", t) and "NOTICE.md" not in p \
                and not p.endswith("check-template.py"):
            err(f"prefixo bmad- remanescente em {p}")

# 8. links dos docs principais
for f in ["README.md", "CLAUDE.md", "docs/README.md", "docs/processo/fluxo.md"]:  # NOTICE.md cita links relativos da licença original
    for l in re.findall(r"\]\(([^)#]+)(?:#[^)]*)?\)", text(f)):
        if not l.startswith(("http", "mailto")) and not os.path.exists(os.path.normpath(os.path.join(os.path.dirname(f), l))):
            err(f"link quebrado em {f}: {l}")

# 9. STATUS.md == forge-status
r = subprocess.run([sys.executable, ".claude/skills/forge-status/scripts/forge_status.py", "--project-root", "."],
                   capture_output=True, text=True)
if r.returncode != 0 or r.stdout.strip() != text("STATUS.md").strip():
    err("STATUS.md desatualizado: rode python3 .claude/skills/forge-status/scripts/forge_status.py --write")

print(f"{len(skills)} skills | {len(errors)} erro(s)")
sys.exit(1 if errors else 0)
