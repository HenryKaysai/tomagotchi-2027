#!/usr/bin/env python3
"""Teste de ponta a ponta, sem IA e sem rede: copia o template para uma pasta temporária, faz o bootstrap (personalize.py),
e confere que os scripts conversam entre si (fase, doctor, upgrade, guard rail, métricas, fila). Pega o desvio entre scripts
que os testes unitários, isolados, não veem. Uso: python3 tools/smoke-e2e.py"""
import json, os, shutil, subprocess, sys, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
fails = []


def run(cmd, cwd, stdin=None, env=None):
    return subprocess.run(cmd, cwd=cwd, input=stdin, capture_output=True, text=True, env=env)


def expect(cond, msg):
    print(("ok   " if cond else "FALHA ") + msg)
    if not cond:
        fails.append(msg)


with tempfile.TemporaryDirectory() as tmp:
    docs = os.path.join(tmp, "acme-docs")
    shutil.copytree(ROOT, docs, ignore=shutil.ignore_patterns(".git", "__pycache__", "_bmad-output"))
    py = sys.executable
    r = run([py, ".claude/skills/forge-bootstrap/scripts/personalize.py", "--project-root", ".", "--name", "acme", "--org", "acme-org", "--user", "Teste",
             "--repo", "backend=API", "--repo", "frontend=Web", "--stack", "node", "--create-repos"], docs)
    expect(r.returncode == 0, "bootstrap roda (" + r.stderr.strip()[:120] + ")")
    for sib in ("acme-backend", "acme-frontend"):
        expect(os.path.isdir(os.path.join(tmp, sib, ".git")), f"repositório irmão {sib} criado")
    with open(os.path.join(docs, ".claude", "settings.json"), encoding="utf-8") as f:
        st = json.load(f)
    expect("Bash(npm:*)" in st["permissions"]["allow"], "--stack node liberou npm")
    r = run([py, ".claude/skills/forge-status/scripts/forge_status.py", "--write"], docs)
    expect("fase DISCOVERY" in r.stdout, "forge-status: projeto novo cai em DISCOVERY (" + r.stdout.strip()[:80] + ")")
    r = run([py, ".claude/skills/forge-status/scripts/forge_status.py", "--fila"], docs)
    expect(r.returncode == 0, "forge-status --fila roda")
    r = run([py, ".claude/skills/forge-doctor/scripts/doctor.py", "--json"], docs)
    erros = [x for x in json.loads(r.stdout) if x["nivel"] == "erro"]
    expect(not erros, "doctor sem ERRO em projeto recém-criado" + ("" if not erros else ": " + str(erros)))
    r = run([py, ".claude/skills/forge-upgrade/scripts/upgrade.py", "--template", ROOT, "--json"], docs)
    d = json.loads(r.stdout)
    expect(not d["novos"] and not d["alterados"], "upgrade contra o mesmo template não vê diferença" + ("" if not (d["novos"] or d["alterados"]) else ": " + str(d["alterados"][:3])))
    # testes: sem [tests.<repo>] o suite.py diz "não configurado" (3); com a seção, roda no repositório irmão com a trava num arquivo do projeto
    r = run([py, ".claude/skills/forge-run/scripts/suite.py", "fast", "--repo", "backend"], docs)
    expect(r.returncode == 3, "suite.py sem [tests.backend] sai com 3 (usa o CLAUDE.md)")
    with open(os.path.join(docs, "forge.toml"), "a", encoding="utf-8") as f:
        f.write('\n[tests.backend]\ndb = "pwd > ran-db.txt"\n')
    with open(os.path.join(docs, "forge.toml"), encoding="utf-8") as f:
        txt = f.read()
    with open(os.path.join(docs, "forge.toml"), "w", encoding="utf-8") as f:
        f.write(txt.replace('db_suite_lock = ""', 'db_suite_lock = "_bmad-output/db.lock"', 1))
    r = run([py, ".claude/skills/forge-run/scripts/suite.py", "db", "--repo", "backend", "--final"], docs)
    expect(r.returncode == 0 and os.path.isfile(os.path.join(tmp, "acme-backend", "ran-db.txt")), "suite.py roda a suíte com banco no repositório irmão (" + r.stderr.strip()[:80] + ")")
    r = run([py, ".claude/skills/forge-doctor/scripts/doctor.py", "--json"], docs)
    expect(any("sem db_compose" in x["item"] for x in json.loads(r.stdout)), "doctor avisa da suíte com banco sem db_compose")
    # guard rail: editar ADR aceita é barrado
    os.makedirs(os.path.join(docs, "decisions"), exist_ok=True)
    adr = os.path.join(docs, "decisions", "ADR-001-x.md")
    with open(adr, "w", encoding="utf-8") as f:
        f.write("# ADR-001\n\n> **Status:** Aceito\n\ntexto\n")
    payload = json.dumps({"tool_name": "Edit", "tool_input": {"file_path": adr, "old_string": "texto", "new_string": "outro"}, "cwd": docs})
    env = dict(os.environ, CLAUDE_PROJECT_DIR=docs)
    r = run([py, ".claude/hooks/forge_guard.py"], docs, stdin=payload, env=env)
    expect(r.returncode == 2, "guard barra a edição de ADR aceita")
    # telas: a prontidão enxerga a sprint com telas (Claude Design)
    os.makedirs(os.path.join(docs, "sprints", "S01"), exist_ok=True)
    with open(os.path.join(docs, "sprints", "S01", "README.md"), "w", encoding="utf-8") as f:
        f.write("# S01\n> **Status:** em execução · **Contrato:** [c](contrato.md) (fechado)\n")
    with open(os.path.join(docs, "sprints", "S01", "contrato.md"), "w", encoding="utf-8") as f:
        f.write("x")
    with open(os.path.join(docs, "sprints", "S01", "frontend.md"), "w", encoding="utf-8") as f:
        f.write("## S01-FE-01 — Agenda\n| Campo | Valor |\n|---|---|\n| Requisitos | RF-001 |\n| Telas | Agenda |\n| Depende de | nenhuma |\n| Status | feito |\n\n**DONE WHEN**\n- ok\n")
    r = run([py, ".claude/skills/forge-sprint/scripts/readiness.py", "--sprint", "S01", "--json"], docs)
    expect("Desenhar telas" in r.stdout, "readiness cobra a task de desenho numa sprint com Telas")
    # espelhos e checagem do template dentro do projeto copiado
    r = run([py, "tools/sync-skills.py", "--check"], docs)
    expect(r.returncode == 0, "espelhos de skills em dia no projeto")

print()
if fails:
    print(f"{len(fails)} falha(s)")
    sys.exit(1)
print("smoke e2e OK")
