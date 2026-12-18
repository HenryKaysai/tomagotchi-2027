#!/usr/bin/env python3
"""Adoção do fluxo forge em um projeto que já existe: inventário (só leitura) e instalação sem apagar nada.

Uso:
  python3 adopt.py scan [--project-root .] [--json] [--write]
  python3 adopt.py install --template <clone do template> [--project-root .] [--name <prefixo>] [--org <org>] [--dry-run]

`scan` lê o repositório de documentação (ADRs, épicos, sprints, PRD, lacunas) e os repositórios irmãos (stack, testes, CI) e
mostra o que o forge reaproveita e o que falta (ADRs obrigatórias sem cobertura, formatos legados). Com --write grava o relatório
em `_bmad-output/forge/adopt/relatorio.md` (interno, ignorado pelo git).
`install` copia os arquivos do template (skills, hooks, tools, processo) sem sobrescrever nada seu, cria `forge.toml` a partir dos
repositórios encontrados (se não existir), mescla `.claude/settings.json`, acrescenta um bloco ao `CLAUDE.md` e linhas ao
`.gitignore`, e recalcula o `STATUS.md`. Nunca toca em decisions/, epics/, sprints/, docs/ nem no código. Só usa a biblioteca padrão.
"""
import argparse, glob, importlib.util, json, os, re, subprocess, sys, tomllib, unicodedata

HERE = os.path.dirname(os.path.abspath(__file__))
SKILLS = os.path.normpath(os.path.join(HERE, "..", ".."))
MARK = "<!-- forge:adopt -->"
STACK_MARKERS = [
    ("dotnet", ["*.csproj", "*.sln", "*.slnx", "Directory.Build.props"]),
    ("node", ["package.json"]),
    ("python", ["pyproject.toml", "requirements.txt", "setup.py", "Pipfile"]),
    ("go", ["go.mod"]),
    ("rust", ["Cargo.toml"]),
    ("java", ["pom.xml", "build.gradle", "build.gradle.kts"]),
    ("php", ["composer.json"]),
    ("ruby", ["Gemfile"]),
    ("godot", ["project.godot"]),
]
SKIP_DIRS = {".git", "node_modules", "bin", "obj", "dist", ".next", "target", "__pycache__", ".venv", "venv", "_bmad", "_bmad-output"}


def fold(s):
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn").lower()


def read(p):
    try:
        with open(p, encoding="utf-8") as f:
            return f.read()
    except OSError:
        return ""


def load(path, name):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def status_word(text):
    m = re.search(r"\*\*Status:\*\*\s*([^\n·|]+)", text[:3000])
    return fold(m.group(1).strip()) if m else ""


def find_markers(path, patterns, depth=3):
    found = []
    base = os.path.abspath(path)
    for dp, dn, fn in os.walk(base):
        dn[:] = [d for d in dn if d not in SKIP_DIRS]
        if dp[len(base):].count(os.sep) >= depth:
            dn[:] = []
        for pat in patterns:
            import fnmatch
            found += [os.path.join(dp, f) for f in fn if fnmatch.fnmatch(f, pat)]
    return found


def scan_repo(path):
    stacks = [n for n, pats in STACK_MARKERS if find_markers(path, pats)]
    tests = [d for d in ("tests", "test", "__tests__", "spec") if os.path.isdir(os.path.join(path, d))]
    tests += [os.path.relpath(p, path) for p in find_markers(path, ["*.Tests.csproj", "*.test.ts", "*.spec.ts", "test_*.py", "*_test.go"])[:3]]
    if "rust" in stacks and not tests:
        for rs in find_markers(path, ["*.rs"], depth=4)[:80]:
            if "#[test]" in read(rs) or "#[cfg(test)]" in read(rs):
                tests.append(os.path.relpath(rs, path) + " (#[test])")
                break
    return {"nome": os.path.basename(path), "stacks": stacks, "tem_git": os.path.isdir(os.path.join(path, ".git")),
            "tem_claude_md": os.path.isfile(os.path.join(path, "CLAUDE.md")), "tem_env_example": os.path.isfile(os.path.join(path, ".env.example")),
            "ci": sorted(os.path.basename(p) for p in glob.glob(os.path.join(path, ".github", "workflows", "*.y*ml"))),
            "testes": sorted(set(tests))[:6]}


def sibling_repos(root):
    parent = os.path.dirname(root)
    me = os.path.basename(root)
    out = []
    for d in sorted(os.listdir(parent)):
        p = os.path.join(parent, d)
        if p == root or not os.path.isdir(p) or d.startswith(".") or d.endswith("-docs"):
            continue
        if os.path.isdir(os.path.join(p, ".git")) or find_markers(p, [m for _, ms in STACK_MARKERS for m in ms], depth=2):
            out.append(p)
    prefix = me[:-5] if me.endswith("-docs") else me
    matched = [p for p in out if os.path.basename(p).startswith(prefix + "-")]
    # sem pastas com o prefixo, só um repositório `-docs` aceita as vizinhas: fora disso, as vizinhas são outros projetos
    return matched or (out if me.endswith("-docs") else [])


def inner_repos(root, specs):
    """`--repo-path` (`pasta` ou `id=pasta`): código dentro do próprio repositório. Devolve [(id, pasta relativa, caminho)]."""
    out = []
    for s in specs or []:
        rid, _, rel = s.partition("=") if "=" in s else (os.path.basename(s.rstrip("/")), "", s)
        rel = rel.strip("/")
        out.append((rid, rel, os.path.join(root, rel)))
    return out


REMOVED_IN_FORGE = {"build", "build-auto", "code-review", "correct-course", "create-epics-and-stories", "prfaq", "qa-generate-e2e-tests",
                    "retrospective", "spec", "sprint-planning", "walkthrough", "brainstorming", "forge-idea", "project-context", "customize",
                    "agent-analyst", "agent-architect", "agent-dev", "agent-pm", "agent-ux-designer", "architecture"}
# o que o forge cobre com outra skill (não pelo mesmo nome)
RENAMED = {"review": "forge-critique", "prd": "forge-discovery", "product-brief": "forge-discovery", "create-prd": "forge-discovery",
           "create-architecture": "forge-adr"}


def legacy_skills(root, template):
    """Skills `bmad-*` do projeto: substituídas por uma forge-* (ou removidas no forge) × customizadas do projeto (a preservar)."""
    sk = os.path.join(root, ".claude", "skills")
    tpl = os.path.join(template, ".claude", "skills") if template else ""
    replaced, removed, custom = [], [], []
    for d in sorted(glob.glob(os.path.join(sk, "bmad-*"))):
        n = os.path.basename(d)[5:]
        new = RENAMED.get(n, "forge-" + n)
        if tpl and os.path.isdir(os.path.join(tpl, new)):
            replaced.append(f"bmad-{n} → {new}")
        elif n in REMOVED_IN_FORGE:
            removed.append(f"bmad-{n}")
        else:
            custom.append(f"bmad-{n}")
    return {"substituidas": replaced, "removidas_no_forge": removed, "proprias_do_projeto": custom}


def required_adrs(root, template=None):
    for base in (root, template):
        if not base:
            continue
        for rel in ("forge.toml", ".claude/skills/forge-discovery/assets/forge.toml"):
            m = re.search(r"required_adrs\s*=\s*\[([^\]]*)\]", read(os.path.join(base, rel)))
            if m:
                return re.findall(r'"([^"]+)"', m.group(1))
    return ["stack", "repositor", "contrato", "teste", "qualidade"]


def scan(root, template=None, repo_paths=None):
    root = os.path.abspath(root)
    adr = []
    for p in sorted(glob.glob(os.path.join(root, "decisions", "ADR-*.md"))):
        t = read(p)
        title = (re.search(r"^#\s*(.+)$", t, re.M) or [None, ""])[1]
        adr.append({"arquivo": os.path.basename(p), "titulo": title, "status": status_word(t) or "?", "chave": fold(os.path.basename(p) + " " + title)})
    req = required_adrs(root, template)
    obsolete = ("substitu", "rejeit", "deprecia", "obsolet")
    cobertura = {r: [a["arquivo"] for a in adr if r in a["chave"] and not a["status"].startswith(obsolete)][:3] for r in req}
    eps = []
    for p in sorted(glob.glob(os.path.join(root, "epics", "EP-*"))):
        rd = os.path.join(p, "README.md")
        eps.append({"pasta": os.path.basename(p), "status": status_word(read(rd)) or "?", "tem_readme": os.path.isfile(rd),
                    "ucs": len(re.findall(r"\bUC-\d+\.\d+", read(rd)))})
    sp_dirs = sorted(os.path.basename(p) for p in glob.glob(os.path.join(root, "sprints", "S*")) if os.path.isdir(p))
    sp_files = sorted(os.path.basename(p) for p in glob.glob(os.path.join(root, "sprints", "S*.md")))
    prd = read(os.path.join(root, "docs", "produto", "prd.md"))
    lac = read(os.path.join(root, "docs", "lacunas.md"))
    repos = [scan_repo(p) for p in sibling_repos(root)] + [dict(scan_repo(p), path=rel) for _, rel, p in inner_repos(root, repo_paths)]
    st = {"docs": os.path.basename(root), "adrs": {"total": len(adr), "por_status": {}, "lista": adr},
          "cobertura_adrs_obrigatorias": cobertura, "epicos": eps,
          "sprints": {"formato_forge": sp_dirs, "legado": sp_files},
          "prd": {"existe": bool(prd), "status": status_word(prd) or ("?" if prd else "ausente"),
                  "rf": len(set(re.findall(r"\bRF-\d+", prd))), "rnf": len(set(re.findall(r"\bRNF-\d+", prd))), "rn": len(set(re.findall(r"\bRN-\d+", prd)))},
          "lacunas": {"existe": bool(lac), "ids": len(set(re.findall(r"\bLAC-\d+", lac))), "tabela_forge": "| ID |" in lac},
          "outros": {"tasks_dir": os.path.isdir(os.path.join(root, "tasks")), "claude_md_linhas": len(read(os.path.join(root, "CLAUDE.md")).splitlines()),
                     "forge_toml": os.path.isfile(os.path.join(root, "forge.toml")), "claude_dir": os.path.isdir(os.path.join(root, ".claude")),
                     "bmad": os.path.isdir(os.path.join(root, "_bmad"))},
          "skills_legadas": legacy_skills(root, template), "repositorios": repos}
    for a in adr:
        a["status"] = {"aceita": "aceito", "proposta": "proposto", "substituida": "substituido"}.get(re.sub(r"[^a-z]", "", a["status"].split(" ")[0]), re.sub(r"[^a-z?]", "", a["status"].split(" ")[0]) or "?")
        st["adrs"]["por_status"][a["status"].split(" ")[0]] = st["adrs"]["por_status"].get(a["status"].split(" ")[0], 0) + 1
    for a in st["adrs"]["lista"]:
        a.pop("chave")
    st["achados"] = findings(st)
    return st


def findings(st):
    f = []
    for r, files in st["cobertura_adrs_obrigatorias"].items():
        if not files:
            f.append(f"nenhuma ADR cobre `{r}` (obrigatória; correspondência por palavra no nome/título, confirme): crie ADR retroativa (`Aceito`, marcada \"registrada depois\") com o que o código já faz")
    if st["sprints"]["legado"] and not st["sprints"]["formato_forge"]:
        f.append(f"{len(st['sprints']['legado'])} sprints em formato legado (arquivos `Snn.md`): o forge não as lê; a próxima sprint usa número livre depois da última")
    if not st["prd"]["existe"]:
        f.append("sem PRD em docs/produto/prd.md: gere a partir da documentação e do código (`[inferido do código]`)")
    elif st["prd"]["status"] in ("?", ""):
        f.append("PRD sem linha `> **Status:** …`: acrescente o cabeçalho do forge e marque `aprovado` (com o OK do usuário)")
    if st["lacunas"]["existe"] and not st["lacunas"]["tabela_forge"]:
        f.append("docs/lacunas.md existe em outro formato: o script `lacunas.py` espera tabela `| ID | Lacuna | …`; migre ou mantenha à parte")
    for e in st["epicos"]:
        if e["status"] in ("?", ""):
            f.append(f"{e['pasta']}: sem status; o forge lê `> **Status:** …` no README do épico")
    if st["adrs"]["total"] and st["adrs"]["por_status"].get("?"):
        f.append(f"{st['adrs']['por_status']['?']} ADR(s) sem `> **Status:**` reconhecível")
    if st["outros"]["tasks_dir"]:
        f.append("pasta tasks/ legada: mantenha como histórico; as tasks novas ficam em sprints/Snn/")
    sl = st["skills_legadas"]
    if sl["substituidas"] or sl["removidas_no_forge"]:
        f.append(f"{len(sl['substituidas'])} skill(s) bmad-* têm equivalente forge-* e {len(sl['removidas_no_forge'])} foram removidas do fluxo (ficam duplicadas e confundem o agente): proponha apagá-las, com OK do usuário")
    if sl["proprias_do_projeto"]:
        f.append("skills próprias do projeto, a preservar (renomear para forge-* só se o usuário quiser): " + ", ".join(sl["proprias_do_projeto"]))
    for r in st["repositorios"]:
        if not r["tem_git"]:
            f.append(f"{r['nome']} não é repositório git")
        if not r["tem_claude_md"]:
            f.append(f"{r['nome']} sem CLAUDE.md")
        if not r["testes"]:
            f.append(f"{r['nome']} sem pasta/arquivos de teste detectados")
    return f


def render(st):
    L = [f"# Inventário de adoção — {st['docs']}", "", "> Gerado por `forge-adopt/scripts/adopt.py scan`. Interno.", "",
         f"- ADRs: {st['adrs']['total']} {st['adrs']['por_status']}",
         f"- Épicos: {len(st['epicos'])} · Sprints forge: {len(st['sprints']['formato_forge'])} · legado: {len(st['sprints']['legado'])}",
         f"- PRD: {st['prd']['status']} (RF {st['prd']['rf']}, RNF {st['prd']['rnf']}, RN {st['prd']['rn']})",
         f"- Lacunas: {st['lacunas']['ids']} (tabela forge: {st['lacunas']['tabela_forge']})", "", "## Repositórios de código"]
    for r in st["repositorios"]:
        L.append(f"- `{r['nome']}`: stacks {r['stacks'] or '?'} · testes {r['testes'] or 'não detectados'} · CI {r['ci'] or 'nenhum'}")
    L += ["", "## ADRs obrigatórias do forge"] + [f"- `{k}`: {', '.join(v) if v else '**sem cobertura**'}" for k, v in st["cobertura_adrs_obrigatorias"].items()]
    sl = st["skills_legadas"]
    L += ["", "## Skills bmad-* existentes", f"- com equivalente forge-*: {', '.join(sl['substituidas']) or '—'}",
          f"- removidas no forge: {', '.join(sl['removidas_no_forge']) or '—'}", f"- próprias do projeto: {', '.join(sl['proprias_do_projeto']) or '—'}"]
    L += ["", "## O que ajustar"] + ([f"- {x}" for x in st["achados"]] or ["- nada"])
    return "\n".join(L) + "\n"


def install(root, template, name, org, dry, repo_paths=None):
    root, template = os.path.abspath(root), os.path.abspath(template)
    if not os.path.isdir(os.path.join(template, ".claude", "skills")):
        sys.exit(f"{template} não parece o template forge")
    py = sys.executable
    done = []
    say = lambda m: (done.append(m), print(("[dry-run] " if dry else "") + m))
    prefix = name or (os.path.basename(root)[:-5] if os.path.basename(root).endswith("-docs") else os.path.basename(root))
    repos = sibling_repos(root)
    inner = inner_repos(root, repo_paths)
    # 1. arquivos do template
    # a CI e a conferência de integridade do template são do repositório do template, não deste projeto
    cmd = [py, os.path.join(template, ".claude", "skills", "forge-upgrade", "scripts", "upgrade.py"), "--template", template, "--project-root", root,
           "--exclude", ".github/workflows/check.yml", "--exclude", "tools/check-template.py", "--exclude", "tools/smoke-e2e.py"]
    if not dry:
        cmd.append("--apply")
    r = subprocess.run(cmd, capture_output=True, text=True)
    say("arquivos do template: " + next((l.strip() for l in r.stdout.splitlines() if l.startswith("- novos")), "ok") + " / " + next((l.strip() for l in r.stdout.splitlines() if l.startswith("- alterados:")), ""))
    # 1b. motor `_bmad/` do BMAD original → o do template (agentes e overrides forge-*), preservando a configuração do projeto
    eng = os.path.join(root, "_bmad")
    old_engine = os.path.isfile(os.path.join(eng, "_config", "manifest.yaml")) or bool(glob.glob(os.path.join(eng, "custom", "bmad-*")))
    if old_engine:
        keep = {}
        for k in ("project_name", "user_name", "communication_language", "document_output_language", "user_skill_level"):
            m = re.search(rf"(?m)^{k}\s*[:=]\s*\"?([^\"\n]+?)\"?\s*$", read(os.path.join(eng, "bmm", "config.yaml")) + "\n" + read(os.path.join(eng, "config.toml")) + "\n" + read(os.path.join(eng, "custom", "config.toml")))
            if m:
                keep[k] = m.group(1)
        if not dry:
            import shutil
            bak = os.path.join(root, "_bmad-output", "forge", "adopt", "_bmad-antigo")
            if not os.path.exists(bak):
                os.makedirs(os.path.dirname(bak), exist_ok=True)
                shutil.copytree(eng, bak)
            shutil.rmtree(eng)
            shutil.copytree(os.path.join(template, "_bmad"), eng, ignore=shutil.ignore_patterns("__pycache__"))
            for rel in ("config.toml", "custom/config.toml", "bmm/config.yaml", "core/config.yaml"):
                fp = os.path.join(eng, rel)
                t = read(fp)
                for k, v in keep.items():
                    t = re.sub(rf"(?m)^({k}\s*[:=]\s*)\"?[^\"\n]*\"?", lambda m: m.group(1) + (f'"{v}"' if "=" in m.group(1) else v), t)
                open(fp, "w", encoding="utf-8").write(t)
        say(f"_bmad/: motor do BMAD original substituído pelo do template (cópia do antigo em _bmad-output/forge/adopt/_bmad-antigo; mantido: {', '.join(sorted(keep)) or 'nada'})")
    elif not os.path.isdir(eng):
        # projeto sem motor nenhum: o party mode, os overrides forge-* e os scripts das skills de apoio vivem em _bmad/
        if not dry:
            import shutil
            shutil.copytree(os.path.join(template, "_bmad"), eng, ignore=shutil.ignore_patterns("__pycache__"))
            if name:
                for rel in ("config.toml", "bmm/config.yaml", "core/config.yaml"):
                    fp = os.path.join(eng, rel)
                    t = read(fp)
                    if t:
                        open(fp, "w", encoding="utf-8").write(re.sub(r'(?m)^(project_name\s*[:=]\s*)"?[^"\n]*"?', lambda m: m.group(1) + (f'"{name}"' if "=" in m.group(1) else name), t))
        say("_bmad/: motor do template copiado (o projeto não tinha)")
    # 2. forge.toml
    if not org:
        try:
            url = subprocess.run(["git", "-C", root, "remote", "get-url", "origin"], capture_output=True, text=True).stdout.strip()
            m = re.search(r"[:/]([^/:]+)/[^/]+?(?:\.git)?$", url)
            org = m.group(1) if m else ""
        except OSError:
            org = ""
    pz = load(os.path.join(template, ".claude", "skills", "forge-bootstrap", "scripts", "personalize.py"), "personalize")
    ft = os.path.join(root, "forge.toml")
    ids = []
    for p in repos:
        b = os.path.basename(p)
        ids.append((b[len(prefix) + 1:] if b.startswith(prefix + "-") else b, b))
    if os.path.exists(ft):
        upg = load(os.path.join(template, ".claude", "skills", "forge-upgrade", "scripts", "upgrade.py"), "upgrade_sections")
        added = [] if dry else upg.add_sections(ft, os.path.join(template, ".claude", "skills", "forge-discovery", "assets", "forge.toml"))
        say("forge.toml já existe: mantido" + (" (acrescentadas as seções que faltavam: " + ", ".join(f"[{n}]" for n in added) + ")" if added else ""))
    else:
        text = read(os.path.join(template, ".claude", "skills", "forge-discovery", "assets", "forge.toml"))
        text = pz.forge_toml(text, prefix, org or "", [(i, d) for i, d in ids] + [(i, rel) for i, rel, _ in inner])
        for i, d in ids:  # nome real da pasta, caso não siga <prefixo>-<id>
            text = text.replace(f'name = "{prefix}-{i}"', f'name = "{d}"')
        for i, rel, _ in inner:  # código dentro deste repositório: `path` em vez de pasta irmã
            text = text.replace(f'name = "{prefix}-{i}"\n', f'name = "{i}"\npath = "{rel}"\n')
        if not dry:
            open(ft, "w", encoding="utf-8").write(text)
        say(f"forge.toml criado com {len(ids) + len(inner)} repositório(s): " + ", ".join([i for i, _ in ids] + [f"{i} (path {rel})" for i, rel, _ in inner]))
    # 2b. padrão de nome das reuniões que o projeto já usa
    mt = glob.glob(os.path.join(root, "meetings", "*.md"))
    if mt and not dry and os.path.exists(ft) and all(re.match(r"\d{2}-\d{2}-\d{4}", os.path.basename(p)) for p in mt if os.path.basename(p) != "README.md"):
        t = read(ft)
        if 'name_pattern = "AAAA-MM-DD-slug"' in t:
            open(ft, "w", encoding="utf-8").write(t.replace('name_pattern = "AAAA-MM-DD-slug"', 'name_pattern = "DD-MM-AAAA"', 1))
            say('forge.toml: [meetings] name_pattern = "DD-MM-AAAA" (o projeto já usa esse padrão)')
    # 3. settings.json
    sp = os.path.join(root, ".claude", "settings.json")
    cur = json.loads(read(sp) or "{}")
    stacks = sorted({s for p in repos + [p for _, _, p in inner] for s in scan_repo(p)["stacks"]})
    extra = [x for s in stacks for x in pz.STACKS.get(s, [])]
    pz.merge_settings(cur, [f"../{os.path.basename(p)}" for p in repos], extra)
    if not dry:
        os.makedirs(os.path.dirname(sp), exist_ok=True)
        open(sp, "w", encoding="utf-8").write(json.dumps(cur, indent=2, ensure_ascii=False) + "\n")
    say(f".claude/settings.json mesclado (stacks liberadas: {', '.join(stacks) or 'nenhuma'})")
    # 3b. quadro das tasks: AGENTS.md com o bloco do forge-kanban e inscrição no painel
    upg_k = load(os.path.join(template, ".claude", "skills", "forge-upgrade", "scripts", "upgrade.py"), "upgrade_kanban")
    for m in upg_k.kanban_connect(template, root, dry=dry):
        say("kanban: " + m)
    # 4. CLAUDE.md
    cp = os.path.join(root, "CLAUDE.md")
    cm = read(cp)
    if MARK in cm:
        say("CLAUDE.md já tem o bloco do forge")
    else:
        block = (f"\n\n{MARK}\n## Fluxo forge\n"
                 "O `STATUS.md` diz a fase (calculada por `/forge-status`; não edite à mão). Ordem: `/forge-discovery` (atualizar) → `/forge-adr` → `/forge-epics` → `/forge-sprint` → `/forge-run` (com `/forge-review`). "
                 "Guia: [docs/processo/fluxo.md](docs/processo/fluxo.md). ADR aceita não é editada: mudança cria ADR nova que a substitui (um hook barra). "
                 "Sprints legadas (`Snn.md`) ficam como histórico; sprints novas ficam em `sprints/Snn/`.\n")
        if not dry:
            open(cp, "w", encoding="utf-8").write((cm.rstrip("\n") + block) if cm else "# " + prefix + block)
        say("CLAUDE.md: bloco do forge acrescentado (resto intacto)")
    # 5. .gitignore
    gp = os.path.join(root, ".gitignore")
    gi = read(gp)
    tracked = subprocess.run(["git", "-C", root, "ls-files", "_bmad-output"], capture_output=True, text=True).stdout.split()
    internal = "_bmad-output/forge/" if tracked else "_bmad-output/"  # o projeto versiona artefatos em _bmad-output: ignore só o estado do forge
    add = [x for x in (internal, "meetings/_brutas/", "__pycache__/") if x not in gi and (internal != "_bmad-output/forge/" or "_bmad-output/" not in gi)]
    if add and not dry:
        open(gp, "w", encoding="utf-8").write(gi.rstrip("\n") + "\n" + "\n".join(add) + "\n")
    say(".gitignore: " + (", ".join(add) if add else "já completo"))
    if not dry:
        os.makedirs(os.path.join(root, "meetings", "_brutas"), exist_ok=True)
        s = subprocess.run([py, os.path.join(root, ".claude", "skills", "forge-status", "scripts", "forge_status.py"), "--project-root", root, "--write"], capture_output=True, text=True)
        say("STATUS.md: " + (s.stdout.strip() or s.stderr.strip()[:200]))
        sl = legacy_skills(root, template)
        if sl["substituidas"] or sl["removidas_no_forge"]:
            say(f"{len(sl['substituidas']) + len(sl['removidas_no_forge'])} skill(s) bmad-* antigas continuam duplicadas (proponha apagá-las); "
                "só depois rode `python3 tools/sync-skills.py` para gerar os espelhos de Codex/Cursor sem elas")
        else:
            say("espelhos: rode `python3 tools/sync-skills.py` para gerar .agents/.cursor")
    return done


def verify(root):
    """Confere se o projeto ficou do jeito do forge. Retorna lista de (nível, texto): erro = estrutura que falta; aviso = limpeza pendente."""
    root = os.path.abspath(root)
    r = []
    add = lambda lvl, t: r.append((lvl, t))
    old = [os.path.basename(d) for d in glob.glob(os.path.join(root, ".claude", "skills", "bmad-*"))]
    add("erro" if old else "ok", f"skills bmad-* antigas ainda presentes: {', '.join(old[:8])}{'…' if len(old) > 8 else ''}" if old else "nenhuma skill bmad-* antiga em .claude/skills")
    for mirror in (".agents", ".cursor"):
        m = [os.path.basename(d) for d in glob.glob(os.path.join(root, mirror, "skills", "bmad-*"))]
        if m:
            add("erro", f"espelho {mirror}/skills ainda tem skills bmad-* (rode tools/sync-skills.py)")
    eng_ok = os.path.isfile(os.path.join(root, "_bmad", "custom", "forge-ux.toml")) and not glob.glob(os.path.join(root, "_bmad", "custom", "bmad-*"))
    add("ok" if eng_ok else "erro", "motor _bmad/ é o do template (overrides forge-*)" if eng_ok else "motor _bmad/ ainda é o do BMAD original (rode adopt.py install)")
    try:
        with open(os.path.join(root, "forge.toml"), "rb") as f:
            import tomllib
            cfg = tomllib.load(f)
        missing = [x.get("name") for x in cfg.get("repos", [])
                   if not os.path.isdir(os.path.join(root, x["path"]) if x.get("path") else os.path.join(os.path.dirname(root), x.get("name", "?")))]
        add("erro" if missing or not cfg.get("repos") else "ok", ("repositórios do forge.toml ausentes: " + ", ".join(missing)) if missing else f"forge.toml com {len(cfg.get('repos', []))} repositório(s), todos presentes")
    except Exception as e:
        add("erro", f"forge.toml ausente ou inválido ({e})")
    try:
        st = json.loads(read(os.path.join(root, ".claude", "settings.json")))
        try:
            siblings = [x for x in tomllib.loads(read(os.path.join(root, "forge.toml"))).get("repos", []) if not x.get("path")]
        except Exception:
            siblings = []
        need_dirs = bool(siblings)  # código dentro do próprio repositório (`path`) não precisa de diretório adicional
        ok = bool(st.get("hooks", {}).get("PreToolUse")) and (bool(st.get("permissions", {}).get("additionalDirectories")) or not need_dirs)
        add("ok" if ok else "erro", ".claude/settings.json com hooks" + (" e diretórios adicionais" if need_dirs else "") if ok
            else ".claude/settings.json sem hooks" + (" ou sem diretórios adicionais" if need_dirs else ""))
    except ValueError:
        add("erro", ".claude/settings.json ausente ou inválido")
    add("ok" if MARK in read(os.path.join(root, "CLAUDE.md")) else "erro", "CLAUDE.md com o bloco do forge" if MARK in read(os.path.join(root, "CLAUDE.md")) else "CLAUDE.md sem o bloco do forge")
    gi = read(os.path.join(root, ".gitignore"))
    add("ok" if "_bmad-output/" in gi else "erro", ".gitignore protege o estado interno do forge" if "_bmad-output/" in gi else ".gitignore sem _bmad-output/forge/")
    add("ok" if os.path.isfile(os.path.join(root, "STATUS.md")) else "erro", "STATUS.md presente" if os.path.isfile(os.path.join(root, "STATUS.md")) else "STATUS.md ausente")
    d = subprocess.run([sys.executable, os.path.join(root, ".claude", "skills", "forge-doctor", "scripts", "doctor.py"), "--project-root", root, "--json"], capture_output=True, text=True)
    try:
        for x in json.loads(d.stdout):
            if x["nivel"] == "erro":
                add("erro", "doctor: " + x["item"])
    except ValueError:
        add("erro", "doctor não rodou")
    # referências ao BMAD nos documentos de processo (limpeza pendente = aviso; histórico fica)
    refs = []
    cand = [os.path.join(root, f) for f in ("CLAUDE.md", "README.md")] + glob.glob(os.path.join(root, "docs", "processo", "*.md")) + glob.glob(os.path.join(root, "decisions", "README.md"))
    for p in cand:
        n = len(re.findall(r"(?<![\w-])bmad-[a-z]|/bmad|BMAD", read(p)))
        if n and os.path.basename(p) not in ("changelog.md", "fluxo.md") and "legado" not in p:
            refs.append(f"{os.path.relpath(p, root)} ({n})")
    if refs:
        add("aviso", "referências ao BMAD nos documentos de processo (proponha a troca por /forge-*): " + ", ".join(refs[:8]))
    return r


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("scan")
    s.add_argument("--project-root", default=".")
    s.add_argument("--json", action="store_true")
    s.add_argument("--write", action="store_true")
    s.add_argument("--template")
    s.add_argument("--repo-path", action="append", help="código dentro deste repositório: `pasta` ou `id=pasta` (repetível)")
    v = sub.add_parser("verify")
    v.add_argument("--project-root", default=".")
    i = sub.add_parser("install")
    i.add_argument("--template", required=True)
    i.add_argument("--project-root", default=".")
    i.add_argument("--name")
    i.add_argument("--org", default="")
    i.add_argument("--dry-run", action="store_true")
    i.add_argument("--repo-path", action="append", help="código dentro deste repositório: `pasta` ou `id=pasta` (repetível)")
    a = ap.parse_args()
    if a.cmd == "scan":
        st = scan(a.project_root, a.template, a.repo_path)
        if a.write:
            d = os.path.join(os.path.abspath(a.project_root), "_bmad-output", "forge", "adopt")
            os.makedirs(d, exist_ok=True)
            open(os.path.join(d, "relatorio.md"), "w", encoding="utf-8").write(render(st))
            open(os.path.join(d, "scan.json"), "w", encoding="utf-8").write(json.dumps(st, ensure_ascii=False, indent=2))
        print(json.dumps(st, ensure_ascii=False, indent=2) if a.json else render(st))
    elif a.cmd == "verify":
        res = verify(a.project_root)
        for lvl, t in res:
            print(f"[{lvl.upper()}] {t}")
        sys.exit(1 if any(l == "erro" for l, _ in res) else 0)
    else:
        install(a.project_root, a.template, a.name, a.org, a.dry_run, a.repo_path)


if __name__ == "__main__":
    main()
