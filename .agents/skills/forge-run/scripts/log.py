#!/usr/bin/env python3
"""Registro do forge-run numa chamada só: diário, status da task, lição da sprint e passagem entre sessões.

Uso (a partir da raiz do X-docs, ou com --project-root):
  python3 log.py evento --sprint S01 --task S01-BE-02 --evento commit --detalhe "abc123; testes focados OK"
                 [--status pendente|"em andamento"|feito|bloqueado] [--motivo "…"] [--agente claude]
  python3 log.py licao --sprint S01 --task S01-BE-02 --texto "validar o corpo antes de abrir transação"
  python3 log.py passagem --sprint S01 [--trilha backend]
  python3 log.py armadilha --repo acme-backend --texto "ação de CI fixada pelo SHA do commit, nunca por etiqueta"

`evento` grava uma linha em `_bmad-output/forge/<sprint>/execucao.md` (data e hora de agora; nome do evento da lista fixa) e,
com `--status`, troca o `Status` da task: pelo `forge-kanban` quando ele está instalado na versão de `forge.toml › [kanban]`,
senão direto na linha `| Status |` do arquivo da trilha; depois roda `forge_status.py --write`.
`licao` acrescenta uma linha em `## Lições da sprint` do README da sprint (o `context_pack.py` a leva às próximas tasks).
`passagem` escreve `_bmad-output/forge/<sprint>/passagem.md`: o que basta para outra sessão continuar a sprint sem reler o
histórico (quadro por trilha, próximas tasks, bloqueios, provisórias pendentes, lições, branches e os últimos eventos).
`armadilha` acrescenta um item em `docs/armadilhas.md` na seção do repositório (`--repo Todos` = vale para todos); o pacote
das tasks daquele repositório leva até 10 itens por seção. Acima de 10, avisa para juntar ou remover os antigos.
Só usa a biblioteca padrão.
"""
import argparse, glob, os, re, shutil, subprocess, sys, time, tomllib, unicodedata

EVENTS = ["início", "contexto", "commit", "teste", "revisão", "feito", "parada", "bloqueado", "ciclo-correção", "desvio",
          "precommit", "decisão", "retomada", "re-revisão", "base", "ux", "nota"]
STATES = ["pendente", "em andamento", "feito", "bloqueado", "externo"]
HEAD = "| Data | Task | Evento | Detalhe |\n|---|---|---|---|\n"
HERE = os.path.dirname(os.path.abspath(__file__))


def fold(s):
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn").lower().strip()


def read(p):
    try:
        with open(p, encoding="utf-8") as f:
            return f.read()
    except OSError:
        return ""


def write(p, t):
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "w", encoding="utf-8") as f:
        f.write(t)


def cfg_of(root):
    try:
        return tomllib.loads(read(os.path.join(root, "forge.toml")))
    except tomllib.TOMLDecodeError:
        return {}


def diary_path(root, sprint):
    return os.path.join(root, "_bmad-output", "forge", sprint, "execucao.md")


def section_bounds(text, title_rx):
    m = re.search(title_rx, text, re.M)
    if not m:
        return None
    nxt = re.search(r"(?m)^##\s", text[m.end():])
    return m.start(), m.end(), (m.end() + nxt.start()) if nxt else len(text)


# ---------- evento ----------

def kanban_ok(root, cfg):
    want = str(cfg.get("kanban", {}).get("version", "")).strip()
    exe = shutil.which("forge-kanban")
    if not want or not exe or os.environ.get("FORGE_KANBAN") == "off":
        return None
    try:
        out = subprocess.run([exe, "version"], capture_output=True, text=True, timeout=20).stdout
    except (OSError, subprocess.SubprocessError):
        return None
    return exe if want in out else None


def set_status_file(root, sprint, task, state):
    for p in sorted(glob.glob(os.path.join(root, "sprints", sprint, "*.md"))):
        t = read(p)
        m = re.search(r"(?m)^## " + re.escape(task) + r"\b.*$", t)
        if not m:
            continue
        nxt = re.search(r"(?m)^## ", t[m.end():])
        end = m.end() + nxt.start() if nxt else len(t)
        blk = t[m.end():end]
        new, n = re.subn(r"(?m)^(\|[ \t]*Status[ \t]*\|)[^|\n]*\|[ \t]*$", lambda x: f"{x.group(1)} {state} |", blk, count=1)
        if not n:
            return f"task {task} sem linha `| Status |` em {os.path.relpath(p, root)}"
        write(p, t[:m.end()] + new + t[end:])
        return ""
    return f"task {task} não encontrada em sprints/{sprint}/"


def set_status(root, cfg, sprint, task, state, motivo, agente):
    exe = kanban_ok(root, cfg)
    if exe:
        cmd = {"em andamento": ["start", task, "--agente", agente], "feito": ["done", task, "--agente", agente],
               "bloqueado": ["block", task, "--motivo", motivo or "parada (ver diário)"]}.get(state, ["set", task, state])
        r = subprocess.run([exe, "--project", root, "--sprint", sprint, *cmd], capture_output=True, text=True)
        if r.returncode == 0:
            return "forge-kanban", ""
        return "forge-kanban", (r.stderr or r.stdout).strip()
    return "arquivo", set_status_file(root, sprint, task, state)


def cmd_evento(a, root, cfg):
    ev = next((e for e in EVENTS if fold(e) == fold(a.evento)), None)
    if not ev:
        sys.exit(f"evento fora da lista fixa: {a.evento} (use: {', '.join(EVENTS)})")
    if a.status and a.status not in STATES:
        sys.exit(f"status inválido: {a.status} (use: {', '.join(STATES)})")
    p = diary_path(root, a.sprint)
    t = read(p) or HEAD
    if not t.endswith("\n"):
        t += "\n"
    detail = " ".join((a.detalhe or "").split()).replace("|", "\\|")
    t += f"| {time.strftime('%Y-%m-%d %H:%M')} | {a.task} | {ev} | {detail} |\n"
    write(p, t)
    msg = f"diário: {a.task} {ev}"
    if a.status:
        via, err = set_status(root, cfg, a.sprint, a.task, a.status, a.motivo, a.agente)
        if err:
            print(f"{msg}; status NÃO trocado ({via}): {err}", file=sys.stderr)
            return 1
        subprocess.run([sys.executable, os.path.join(root, ".claude", "skills", "forge-status", "scripts", "forge_status.py"),
                        "--project-root", root, "--write"], capture_output=True, text=True)
        msg += f"; status {a.status} ({via}); STATUS.md atualizado"
    print(msg)
    return 0


# ---------- licao ----------

def cmd_licao(a, root, cfg):
    p = os.path.join(root, "sprints", a.sprint, "README.md")
    t = read(p)
    if not t:
        sys.exit(f"sprints/{a.sprint}/README.md não existe")
    line = f"- {a.task}: {' '.join(a.texto.split())}"
    b = section_bounds(t, r"^## Lições da sprint.*$")
    if b and fold(line.split(":", 1)[1]) in fold(t[b[1]:b[2]]):
        print("lição já registrada")
        return 0
    if b:
        body = t[b[1]:b[2]].rstrip("\n")
        body = "\n".join(l for l in body.splitlines() if not l.strip().startswith("{")) + "\n" + line + "\n\n"
        t = t[:b[1]] + body + t[b[2]:]
    else:
        anchor = re.search(r"(?m)^## (Prontidão|Fechamento)\b", t)
        block = "## Lições da sprint\n" + line + "\n\n"
        t = t[:anchor.start()] + block + t[anchor.start():] if anchor else t.rstrip("\n") + "\n\n" + block
    write(p, t)
    print(f"lição registrada em sprints/{a.sprint}/README.md")
    return 0


# ---------- passagem ----------

def git_info(path):
    def g(*args):
        r = subprocess.run(["git", "-C", path, *args], capture_output=True, text=True)
        return r.stdout.strip() if r.returncode == 0 else ""
    br = g("branch", "--show-current")
    if not br:
        return ""
    dirty = g("status", "--porcelain")
    return f"`{br}` em `{g('rev-parse', '--short', 'HEAD')}`" + (f", **{len(dirty.splitlines())} arquivo(s) não commitado(s)**" if dirty else ", árvore limpa")


def cmd_passagem(a, root, cfg):
    sys.path.insert(0, HERE)
    import next_tasks  # noqa: E402
    sdir = os.path.join(root, "sprints", a.sprint)
    if not os.path.isdir(sdir):
        sys.exit(f"sprint {a.sprint} não existe")
    ts = next_tasks.parse(sdir)
    plan = next_tasks.plan(root, a.sprint)
    tracks = cfg.get("sprint", {}).get("tracks", ["docs", "backend", "frontend", "testes"])
    readme = read(os.path.join(sdir, "README.md"))
    L = [f"# Passagem — {a.sprint}" + (f" (fim da trilha {a.trilha})" if a.trilha else ""), "",
         f"> Gerado por `forge-run/scripts/log.py passagem` em {time.strftime('%Y-%m-%d %H:%M')}. A próxima sessão começa por aqui "
         "(`/forge-run " + a.sprint + " --retomar`) e só abre outros arquivos quando a task pedir.", "", "## Quadro por trilha",
         "| Trilha | Feito | Pendente | Em andamento | Bloqueado | Externo | De correção pendentes |", "|---|---|---|---|---|---|---|"]
    for tr in tracks:
        code = next_tasks.code_for(tr)
        mine = [t for t in ts if t["code"] == code]
        if not mine:
            continue
        c = lambda s: sum(t["status"] == s for t in mine)
        fixes = sum(1 for t in mine if t["origem"] and t["status"] in ("pendente", "em andamento"))
        L.append(f"| {tr} | {c('feito')} | {c('pendente')} | {c('em andamento')} | {c('bloqueado')} | {c('externo')} | {fixes} |")
    L += ["", "## Próximo passo"]
    if plan["executaveis"]:
        L.append("- Executáveis agora: " + ", ".join(plan["executaveis"]))
    for t, b in plan["esperando"].items():
        L.append(f"- {t} espera decisão sobre {', '.join(b)}")
    if plan["aguardam_dependencia"]:
        L.append("- Aguardam dependência: " + ", ".join(plan["aguardam_dependencia"]))
    if not (plan["executaveis"] or plan["esperando"] or plan["aguardam_dependencia"]):
        L.append("- Todas as tasks terminaram: siga para o fechamento da sprint.")
    for title in ("Decisões provisórias", "Lições da sprint", "Lacunas aceitas"):
        b = section_bounds(readme, r"^## " + title + r".*$")
        body = [l for l in (readme[b[1]:b[2]] if b else "").strip().splitlines() if l.strip() and not l.strip().startswith("{")]
        if title == "Decisões provisórias":
            body = [l for l in body if l.startswith("|") and fold(l.strip().strip("|").split("|")[-1]) in ("", "pendente")
                    and not re.match(r"^\|[\s:-]+\|", l) and not fold(l).startswith("| task")]
        if body:
            L += ["", f"## {title}" + (" (pendentes)" if title == "Decisões provisórias" else "")] + body
    L += ["", "## Repositórios"]
    for r in cfg.get("repos", []):
        path = os.path.join(root, r["path"]) if r.get("path") else os.path.join(os.path.dirname(root), r.get("name", ""))
        L.append(f"- {r.get('name', r.get('id'))}: " + (git_info(path) or "sem git ou não encontrado"))
    L.append(f"- docs: {git_info(root) or 'sem git'}")
    rows = [l for l in read(diary_path(root, a.sprint)).splitlines() if re.match(r"\|\s*\d{4}-\d{2}-\d{2}", l)]
    if rows:
        L += ["", "## Últimos eventos do diário", HEAD.rstrip("\n")] + rows[-12:]
    out = os.path.join(root, "_bmad-output", "forge", a.sprint, "passagem.md")
    write(out, "\n".join(L) + "\n")
    print(f"{os.path.relpath(out, root)} — {len(plan['executaveis'])} executável(is), {len(plan['bloqueadas'])} bloqueada(s)")
    return 0


# ---------- armadilha ----------

TRAPS_HEAD = ("# Armadilhas conhecidas\n\n> Erros que as revisões acharam mais de uma vez. O `context_pack.py` leva a seção do repositório da task e a\n"
              "> `## Todos os repositórios` (até 10 itens cada); o subagente confere o diff contra elas antes do commit. Itens curtos e gerais;\n"
              "> acima de 10 por seção, junte ou remova os que o código já impede.\n")


def cmd_armadilha(a, root, cfg):
    p = os.path.join(root, "docs", "armadilhas.md")
    t = read(p) or TRAPS_HEAD
    title = "Todos os repositórios" if fold(a.repo) in ("todos", "todos os repositorios", "*") else a.repo.strip()
    line = "- " + " ".join(a.texto.split())
    b = section_bounds(t, r"^## " + re.escape(title) + r"\s*$")
    if b and fold(line[2:]) in fold(t[b[1]:b[2]]):
        print("armadilha já registrada")
        return 0
    if b:
        body = t[b[1]:b[2]].rstrip("\n") + "\n" + line + "\n\n"
        t = t[:b[1]] + body + t[b[2]:]
    else:
        t = t.rstrip("\n") + f"\n\n## {title}\n{line}\n"
    write(p, t)
    b = section_bounds(t, r"^## " + re.escape(title) + r"\s*$")
    n = sum(1 for l in t[b[1]:b[2]].splitlines() if re.match(r"\s*[-*]\s+\S", l))
    print(f"armadilha registrada em docs/armadilhas.md › {title} ({n} item(ns))" + (" — AVISO: acima de 10, o pacote leva só os 10 primeiros; junte ou remova" if n > 10 else ""))
    return 0


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    e = sub.add_parser("evento")
    e.add_argument("--sprint", required=True)
    e.add_argument("--task", required=True)
    e.add_argument("--evento", required=True)
    e.add_argument("--detalhe", default="")
    e.add_argument("--status")
    e.add_argument("--motivo", default="")
    e.add_argument("--agente", default="claude")
    li = sub.add_parser("licao")
    li.add_argument("--sprint", required=True)
    li.add_argument("--task", required=True)
    li.add_argument("--texto", required=True)
    pa = sub.add_parser("passagem")
    pa.add_argument("--sprint", required=True)
    pa.add_argument("--trilha", default="")
    ar = sub.add_parser("armadilha")
    ar.add_argument("--repo", required=True)
    ar.add_argument("--texto", required=True)
    for p in (e, li, pa, ar):
        p.add_argument("--project-root", default=".")
    a = ap.parse_args()
    root = os.path.abspath(a.project_root)
    cfg = cfg_of(root)
    return {"evento": cmd_evento, "licao": cmd_licao, "passagem": cmd_passagem, "armadilha": cmd_armadilha}[a.cmd](a, root, cfg)


if __name__ == "__main__":
    sys.exit(main())
