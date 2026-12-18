#!/usr/bin/env python3
"""Quais tasks da sprint ainda podem rodar quando há tasks bloqueadas (parada parcial do forge-run).

Uso: python3 next_tasks.py --sprint S01 [--project-root .] [--json]

Lê o `Status` e o `Depende de` das tasks em sprints/Snn/*.md e devolve:
  executaveis   pendentes (ou em andamento) cujas dependências estão `feito`/`externo` e que não dependem, nem por
                transitividade, de task bloqueada; na ordem das trilhas (forge.toml › sprint.tracks) e do arquivo
  esperando     pendentes que dependem de task bloqueada (direto, por transitividade ou como correção da revisão dela)
  bloqueadas    tasks com status `bloqueado`
  aguardam_dependencia  pendentes cujas dependências ainda não terminaram, sem bloqueio no caminho
  revisao_em_grupo  implementadas e na fila da revisão em grupo (`grupo-revisao-<trilha>.json`, `[review] group_light`):
                saem das executáveis até o `task.py ingest --tipo revisao` do grupo
A task de fechamento `(roda por último)` só é executável quando todas as outras estão `feito` ou `externo`.
Uma trilha posterior pode começar enquanto a anterior tem bloqueio, desde que a task não dependa do que está bloqueado.
Só usa a biblioteca padrão.
"""
import argparse, glob, json, os, re, sys, tomllib, unicodedata

CODES = {"docs": "DC", "backend": "BE", "frontend": "FE", "testes": "TS"}
DONE = ("feito", "externo")


def queued(root, sprint):
    """IDs na fila da revisão em grupo (task.py), de todas as trilhas."""
    ids = []
    for p in sorted(glob.glob(os.path.join(root, "_bmad-output", "forge", sprint, "grupo-revisao-*.json"))):
        try:
            with open(p, encoding="utf-8") as f:
                ids += [str(x.get("task")) for x in json.load(f) if isinstance(x, dict)]
        except (OSError, ValueError):
            pass
    return ids


def fold(s):
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn").lower().strip()


def read(p):
    try:
        with open(p, encoding="utf-8") as f:
            return f.read()
    except OSError:
        return ""


def code_for(track):
    if track in CODES:
        return CODES[track]
    words = [w for w in re.split(r"[-_ ]+", track) if w]
    return (("".join(w[0] for w in words) if len(words) > 1 else track[:2]) + "XX")[:2].upper()


def parse(sdir):
    out = []
    for p in sorted(glob.glob(os.path.join(sdir, "*.md"))):
        name = os.path.basename(p)
        if name in ("README.md", "metricas.md") or "contrato" in name:
            continue
        for blk in re.split(r"(?m)^(?=## S\d{2}-[A-Z]{2}-\d+)", read(p)):
            m = re.match(r"## (S\d{2}-([A-Z]{2})-\d+)", blk)
            if not m:
                continue
            f = {fold(r.group(1)): r.group(2) for r in re.finditer(r"(?m)^\|\s*([^|\n]+?)\s*\|\s*([^|\n]*?)\s*\|\s*$", blk)}
            head = blk.splitlines()[0]
            origin = re.findall(r"S\d{2}-[A-Z]{2}-\d+", f.get("origem", "") + " " + (re.search(r"corre[çc][ãa]o da revis[ãa]o[^)]*", head) or [""])[0])
            status = fold(f.get("status", "pendente")).split(" ")[0] or "pendente"
            if status.startswith("em"):
                status = "em andamento"
            out.append({"id": m.group(1), "code": m.group(2), "status": status, "deps": [d for d in re.findall(r"S\d{2}-[A-Z]{2}-\d+", f.get("depende de", "")) if d != m.group(1)],
                        "origem": [o for o in origin if o != m.group(1)], "fechamento": "roda por ultimo" in fold(head)})
    return out


def plan(root, sprint):
    root = os.path.abspath(root)
    sdir = os.path.join(root, "sprints", sprint)
    if not os.path.isdir(sdir):
        sys.exit(f"sprint {sprint} não existe em {sdir}")
    try:
        cfg = tomllib.loads(read(os.path.join(root, "forge.toml")))
    except tomllib.TOMLDecodeError:
        cfg = {}
    tracks = cfg.get("sprint", {}).get("tracks", ["docs", "backend", "frontend", "testes"])
    order = {code_for(t): i for i, t in enumerate(tracks)}
    ts = parse(sdir)
    by = {t["id"]: t for t in ts}
    blocked = [t["id"] for t in ts if t["status"] == "bloqueado"]
    memo = {}

    def blockers(tid, seen=()):
        """Tasks bloqueadas de que `tid` depende (Depende de, por transitividade, ou Origem de correção)."""
        if tid in memo:
            return memo[tid]
        if tid in seen or tid not in by:
            return set()
        t = by[tid]
        found = set()
        for d in t["deps"] + t["origem"]:
            if d in by and by[d]["status"] == "bloqueado":
                found.add(d)
            found |= blockers(d, seen + (tid,))
        memo[tid] = found
        return found

    runnable, waiting, pending_deps = [], {}, []
    inq = set(queued(root, sprint))
    others_done = all(t["status"] in DONE for t in ts if not t["fechamento"])
    for t in sorted(ts, key=lambda x: order.get(x["code"], len(order))):
        if t["status"] not in ("pendente", "em andamento"):
            continue
        if t["id"] in inq:
            continue
        b = blockers(t["id"])
        if t["fechamento"]:
            if blocked:
                waiting[t["id"]] = sorted(blocked)
            elif others_done:
                runnable.append(t["id"])
            else:
                pending_deps.append(t["id"])
        elif b:
            waiting[t["id"]] = sorted(b)
        elif all(by[d]["status"] in DONE for d in t["deps"] if d in by):
            runnable.append(t["id"])
        else:
            pending_deps.append(t["id"])
    return {"sprint": sprint, "executaveis": runnable, "esperando": waiting, "bloqueadas": blocked, "aguardam_dependencia": pending_deps,
            "revisao_em_grupo": [t["id"] for t in ts if t["id"] in inq and t["status"] in ("pendente", "em andamento")]}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--sprint", required=True)
    ap.add_argument("--project-root", default=".")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    r = plan(a.project_root, a.sprint)
    if a.json:
        print(json.dumps(r, ensure_ascii=False, indent=2))
        return
    print(f"{a.sprint}: {len(r['executaveis'])} executável(is), {len(r['esperando'])} esperando decisão, {len(r['bloqueadas'])} bloqueada(s)")
    if r["executaveis"]:
        print("- próximas: " + ", ".join(r["executaveis"]))
    for t, b in r["esperando"].items():
        print(f"- {t} espera {', '.join(b)}")
    if r["aguardam_dependencia"]:
        print("- aguardam dependência em andamento: " + ", ".join(r["aguardam_dependencia"]))
    if r["revisao_em_grupo"]:
        print("- na fila da revisão em grupo: " + ", ".join(r["revisao_em_grupo"]))
    if not r["executaveis"] and r["bloqueadas"]:
        print("- nada mais roda sem decisão: apresente as paradas ao usuário")


if __name__ == "__main__":
    main()
