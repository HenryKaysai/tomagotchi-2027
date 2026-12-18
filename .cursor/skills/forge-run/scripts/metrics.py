#!/usr/bin/env python3
"""Gera `sprints/Snn/metricas.md` a partir dos arquivos de trilha, dos relatórios de revisão, do diário e do git.

Uso: python3 metrics.py --sprint S01 [--project-root .] [--repo ../acme-backend ...] [--json] [--no-write]

Mede só o que está nos arquivos (nada estimado): tasks por trilha e status, tarefas de correção nascidas de revisões,
níveis e vereditos das revisões, achados por severidade e trilha, eventos de parada/correção do diário e commits por task.
A seção "Candidatos a armadilha" lista os achados MÉDIA/GRAVE para o forge-run propor, com OK do usuário, regras curtas
para o CLAUDE.md dos repositórios de código. Só usa a biblioteca padrão.
"""
import argparse, collections, datetime, glob, json, os, re, subprocess, sys, tomllib, unicodedata

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import context_pack  # noqa: E402

KNOWN = {"inicio", "contexto", "commit", "teste", "revisao", "feito", "parada", "bloqueado", "ciclo-correcao", "desvio",
         "precommit", "decisao", "retomada", "re-revisao", "base", "ux", "nota"}


def fold(s):
    return "".join(c for c in unicodedata.normalize("NFKD", s.lower()) if not unicodedata.combining(c))


def read(p):
    try:
        with open(p, encoding="utf-8") as f:
            return f.read()
    except OSError:
        return ""


def load_cfg(root):
    try:
        return tomllib.loads(read(os.path.join(root, "forge.toml")))
    except tomllib.TOMLDecodeError:
        return {}


def origin_of(title, block):
    """De onde veio a task de correção: `suite` (testes do fim da sprint), `revisao` ou "" (planejada)."""
    o = re.search(r"\|\s*origem\s*\|\s*([^|\n]+)\|", block)
    o = o.group(1).strip() if o else ""
    if o.startswith("suite") or "correcao da suite" in title:
        return "suite"
    return "revisao" if re.search(r"\bcorrecao\b", title) or o.startswith("revisao") or re.search(r"origem:\s*revisao", block) else ""


def tasks(sdir, sprint, cfg=None):
    out = []
    for p in sorted(glob.glob(os.path.join(sdir, "*.md"))):
        if os.path.basename(p) in ("README.md", "metricas.md") or "contrato" in os.path.basename(p):
            continue
        text = read(p)
        parts = re.split(r"(?m)^## (?=" + re.escape(sprint) + r"-[A-Z]{2}-\d+)", text)
        for blk in parts[1:]:
            m = re.match(rf"({re.escape(sprint)}-([A-Z]{{2}})-\d+)\s*[—-]\s*(.*)", blk)
            if not m:
                continue
            st = re.search(r"\|\s*Status\s*\|\s*([^|\n]+)\|", blk)
            rv = re.search(r"\|\s*Revis[ãa]o\s*\|\s*([^|\n]+)\|", blk)
            f = fold(blk)
            out.append({"id": m.group(1), "trilha": context_pack.track_by_code(cfg or {}, m.group(2)), "titulo": m.group(3).strip(),
                        "status": fold(st.group(1).strip()) if st else "?", "revisao": fold(rv.group(1).strip().split()[0]) if rv else "?",
                        "origem": origin_of(fold(blk.splitlines()[0]), f)})
            out[-1]["correcao"] = bool(out[-1]["origem"])
    return out


def duplicates(ts):
    """Correções com o mesmo título de outra da mesma trilha: {repetida: original}."""
    seen, out = {}, {}
    for t in ts:
        if t["correcao"]:
            k = (t["trilha"], re.sub(r"\W+", " ", fold(t["titulo"])).strip())
            if k in seen:
                out[t["id"]] = seen[k]
            seen.setdefault(k, t["id"])
    return out


def ux_summary(sdir, ts):
    """Etapa de UX da sprint (forge-ux-operator): sessões, conclusão por persona × cenário, achados do relatório e correções."""
    udir = os.path.join(sdir, "ux")
    if not os.path.isdir(udir):
        return None
    sev = collections.Counter()
    for line in read(os.path.join(udir, "relatorio.md")).splitlines():
        m = re.match(r"\|\s*\d+\s*\|\s*(BLOQUEANTE|M[ÉE]DIA|BAIXA)\s*\|", line)
        if m:
            sev[fold(m.group(1)).upper()] += 1
    rows = []
    rp = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "forge-ux-operator", "scripts", "report.py"))
    base = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(sdir))), "_bmad-output", "forge", "ux", os.path.basename(sdir))
    if os.path.isfile(rp) and os.path.isdir(base):
        import importlib.util
        spec = importlib.util.spec_from_file_location("ux_report", rp)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        dirs = [os.path.join(base, d) for d in sorted(os.listdir(base)) if os.path.isfile(os.path.join(base, d, "steps.jsonl"))]
        rows = mod.latest([mod.analyze(d) for d in dirs])
    fixes = [x for x in ts if "correcao da ux" in fold(x["titulo"])]
    return {"sessoes": len(rows), "concluiram": sum(r["resultado"] == "concluiu" for r in rows), "achados": dict(sev),
            "correcoes": len(fixes), "correcoes_feitas": sum(x["status"].startswith("feito") for x in fixes), "relatorio": os.path.isfile(os.path.join(udir, "relatorio.md"))}


def reviews(sdir):
    out = []
    for p in sorted(glob.glob(os.path.join(sdir, "revisoes", "*.md"))):
        t = read(p)
        name = os.path.splitext(os.path.basename(p))[0]
        lvl = re.search(r"\*\*N[íi]vel:\*\*\s*([^\s·(]+)", t) or re.search(r"(?m)^\|\s*N[íi]vel\s*\|\s*\**([^\s·(|*]+)", t)
        ver = re.search(r"\*\*Veredito:\*\*\s*\*\*([^*]+)\*\*", t) or re.search(r"(?m)^\|\s*Veredito\s*\|\s*\**([A-Z]+)", t)
        finds = []
        for m in re.finditer(r"(?m)^\|(?:\s*\d+\s*\|)?\s*(GRAVE|M[ÉE]DIA|BAIXA)\s*\|\s*([^|]*)\|\s*([^|]*)\|([^\n]*)$", t):
            rest = [c.strip() for c in m.group(4).strip().strip("|").split("|")]
            finds.append({"sev": fold(m.group(1)).upper(), "onde": m.group(2).strip(), "problema": m.group(3).strip(),
                          "destino": rest[-1] if rest else "", "na_task": bool(rest) and fold(rest[-1]).startswith("na task")})
        out.append({"relatorio": name, "nivel": fold(lvl.group(1)) if lvl else "?", "veredito": ver.group(1).strip() if ver else "?", "achados": finds})
    return out


def diary(root, sprint):
    """Conta eventos pelo nome na coluna Evento (primeira palavra, sem acento), nunca por palavra solta no detalhe.
    Eventos fora da lista fixa entram em `outros`; a data `AAAA-MM-DD HH:MM` (hora opcional) gera os minutos por task."""
    t = read(os.path.join(root, "_bmad-output", "forge", sprint, "execucao.md"))
    ev = collections.Counter()
    unknown = collections.Counter()
    span = {}
    for line in t.splitlines():
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if len(cells) >= 3 and re.match(r"\d{4}-\d{2}-\d{2}", cells[0]):
            words = fold(cells[2]).replace("`", "").split()
            if words:
                name = words[0].strip(":;,.")
                ev[name] += 1
                ev["eventos"] += 1
                if name not in KNOWN:
                    unknown[name] += 1
                if name == "decisao" and len(cells) > 3 and fold(cells[3]).replace("`", "").lstrip().startswith("provisoria"):
                    ev["decisao-provisoria"] += 1
                if name == "contexto" and len(cells) > 3:
                    mode = fold(cells[3]).replace("`", "").split()
                    if mode and mode[0].strip(":;,.") in ("subagente", "inline"):
                        ev["contexto-" + mode[0].strip(":;,.")] += 1
            m = re.match(r"(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})", cells[0])
            tid = re.search(r"S\d{2}-[A-Z]{2}-\d+", cells[1])
            if m and tid:
                when = datetime.datetime.strptime(m.group(1) + " " + m.group(2), "%Y-%m-%d %H:%M")
                lo, hi = span.get(tid.group(0), (when, when))
                span[tid.group(0)] = (min(lo, when), max(hi, when))
    ev = dict(ev)
    if unknown:
        ev["outros"] = dict(unknown)
    minutes = {k: int((hi - lo).total_seconds() // 60) for k, (lo, hi) in span.items()}
    return ev, minutes


def resolve_repo(cfg, root, ref):
    """Caminho do repositório a partir de `--repo` (caminho, id ou nome do forge.toml)."""
    return ref if os.path.isdir(ref) else context_pack.repo_path(cfg, root, ref) or ref


def finding_track(cfg, sprint, report, f):
    """Trilha de um achado: a do relatório ou, na revisão final, a da task de destino e depois a do repositório em `Onde`."""
    m = re.search(rf"{re.escape(sprint)}-([A-Z]{{2}})-", report) or re.search(rf"{re.escape(sprint)}-([A-Z]{{2}})-", f.get("destino", ""))
    if m:
        return context_pack.track_by_code(cfg, m.group(1))
    rid = context_pack.repo_id(cfg, re.split(r"[:\s]", f["onde"].strip("` "))[0])
    return next(((r.get("tracks") or [rid])[0] for r in cfg.get("repos", []) if rid and r.get("id") == rid), "geral")


def commits(repos, ids):
    n = collections.Counter()
    failed = []
    for r in repos:
        try:
            log = subprocess.run(["git", "-C", r, "log", "--all", "--format=%s"], capture_output=True, text=True, check=True).stdout
        except (OSError, subprocess.CalledProcessError):
            failed.append(r)
            continue
        for s in log.splitlines():
            for i in ids:
                if f"({i})" in s or f"({i}," in s:
                    n[i] += 1
    return dict(n), failed


def config_repos(root):
    """Repositórios de código do forge.toml (pastas irmãs do docs) que existem como repositório git."""
    try:
        with open(os.path.join(root, "forge.toml"), "rb") as f:
            cfg = tomllib.load(f)
    except (OSError, tomllib.TOMLDecodeError):
        return []
    parent = os.path.dirname(os.path.abspath(root))
    out = []
    for r in cfg.get("repos", []):
        if r.get("path"):  # código dentro do repositório de documentação: o git é o do docs
            path = os.path.normpath(os.path.join(os.path.abspath(root), r["path"]))
            if os.path.isdir(path) and os.path.abspath(root) not in out:
                out.append(os.path.abspath(root))
            continue
        path = os.path.join(parent, r.get("name") or r.get("id") or "")
        if os.path.isdir(os.path.join(path, ".git")):
            out.append(path)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--sprint", required=True)
    ap.add_argument("--project-root", default=".")
    ap.add_argument("--repo", action="append", default=[])
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--no-write", action="store_true")
    a = ap.parse_args()
    sdir = os.path.join(a.project_root, "sprints", a.sprint)
    if not os.path.isdir(sdir):
        sys.exit(f"sprint {a.sprint} não existe em {sdir}")
    cfg = load_cfg(a.project_root)
    ts, rv = tasks(sdir, a.sprint, cfg), reviews(sdir)
    dup = duplicates(ts)
    task_reviews = [r for r in rv if r["nivel"] != "sprint"]
    by_track = collections.defaultdict(lambda: collections.Counter())
    for t in ts:
        by_track[t["trilha"]]["total"] += 1
        by_track[t["trilha"]][t["status"] if t["status"] in ("feito", "bloqueado", "pendente") else "outro"] += 1
        by_track[t["trilha"]]["correcoes"] += t["correcao"]
    sev_track = collections.defaultdict(collections.Counter)
    sev = collections.Counter()
    traps = []
    for r in task_reviews:
        for f in r["achados"]:
            tr = finding_track(cfg, a.sprint, r["relatorio"], f)
            sev[f["sev"]] += 1
            sev_track[tr][f["sev"]] += 1
            if f["sev"] in ("GRAVE", "MEDIA"):
                traps.append((r["relatorio"], f["sev"], f["onde"], f["problema"]))
    levels = collections.Counter(r["nivel"] for r in task_reviews)
    batches = sum(1 for r in task_reviews if r["relatorio"].endswith("-lote"))
    inline = sum(f["na_task"] for r in task_reviews for f in r["achados"])
    verdicts = collections.Counter(r["veredito"] for r in task_reviews)
    repos = [resolve_repo(cfg, a.project_root, r) for r in a.repo] or config_repos(a.project_root)
    cm, failed = commits(repos, [t["id"] for t in ts]) if repos else ({}, [])
    dia, minutes = diary(a.project_root, a.sprint)
    warns = []
    if dup:
        warns.append("correções repetidas (mesmo título): " + ", ".join(f"{k} = {v}" for k, v in dup.items()))
    warns += [f"relatório {r['relatorio']} sem nível ou veredito legível" for r in rv if "?" in (r["nivel"], r["veredito"])]
    if not repos:
        warns.append("nenhum repositório de código lido (use --repo ou liste em forge.toml): \"Commits por task\" omitido")
    warns += [f"git falhou em {r}: commits não contados" for r in failed]
    if isinstance(dia.get("outros"), dict):
        warns.append("eventos fora da lista fixa no diário: " + ", ".join(sorted(dia["outros"])))
    ux = ux_summary(sdir, ts)
    data = {"sprint": a.sprint, "ux": ux, "tasks": len(ts), "correcoes": sum(t["correcao"] for t in ts),
            "correcoes_por_origem": dict(collections.Counter(t["origem"] for t in ts if t["correcao"])), "correcoes_repetidas": dup,
            "por_trilha": {k: dict(v) for k, v in by_track.items()}, "revisoes": len(task_reviews),
            "niveis": dict(levels), "vereditos": dict(verdicts), "achados": dict(sev),
            "revisoes_lote": batches, "corrigidos_na_task": inline, "decisoes_provisorias": dia.get("decisao-provisoria", 0),
            "achados_por_trilha": {k: dict(v) for k, v in sev_track.items()}, "diario": dia, "minutos_por_task": minutes, "avisos": warns,
            "commits_por_task": cm, "armadilhas": [{"relatorio": r, "sev": s, "onde": o, "problema": p} for r, s, o, p in traps]}
    L = [f"# Métricas — sprint {a.sprint}", "", "> Gerado por `forge-run/scripts/metrics.py` a partir dos arquivos da sprint. Não edite à mão.", "",
         "## Resumo",
         f"- Tasks: {data['tasks']} ({data['tasks'] - data['correcoes']} planejadas; {data['correcoes']} de correção: "
         f"{data['correcoes_por_origem'].get('revisao', 0)} da revisão, {data['correcoes_por_origem'].get('suite', 0)} dos testes)",
         f"- Revisões: {data['revisoes']} (níveis: {data['niveis'] or '—'}; vereditos: {data['vereditos'] or '—'})",
         f"- Revisões completas por lote: {batches}; achados corrigidos na própria task: {inline}; decisões provisórias: {data['decisoes_provisorias']}",
         f"- Achados: {data['achados'] or 'nenhum'}",
         f"- Diário: {data['diario'] or 'sem diário'}"] + [f"- ⚠ {w}" for w in warns] + ["", "## Tasks por trilha",
         "| Trilha | Total | Feito | Bloqueado | Pendente | De correção |", "|---|---|---|---|---|---|"]
    for k, v in sorted(by_track.items()):
        L.append(f"| {k} | {v['total']} | {v['feito']} | {v['bloqueado']} | {v['pendente']} | {v['correcoes']} |")
    L += ["", "## Achados por severidade e trilha", "| Trilha | GRAVE | MÉDIA | BAIXA |", "|---|---|---|---|"]
    for k, v in sorted(sev_track.items()):
        L.append(f"| {k} | {v['GRAVE']} | {v['MEDIA']} | {v['BAIXA']} |")
    if ux:
        L += ["", "## Etapa UX (operadores fictícios)",
              f"- Sessões (última rodada de cada persona × cenário): {ux['sessoes']}; concluíram: {ux['concluiram']}",
              f"- Achados do relatório: {ux['achados'] or ('nenhum' if ux['relatorio'] else 'sem relatorio.md')}",
              f"- Correções da UX: {ux['correcoes']} ({ux['correcoes_feitas']} feitas)"]
    if cm:
        L += ["", "## Commits por task", "| Task | Commits |", "|---|---|"] + [f"| {k} | {v} |" for k, v in sorted(cm.items())]
    if minutes:
        L += ["", "## Tempo por task (do primeiro ao último evento do diário, em minutos)", "| Task | Minutos |", "|---|---|"] + [f"| {k} | {v} |" for k, v in sorted(minutes.items())]
    L += ["", "## Candidatos a armadilha (para o `CLAUDE.md` dos repositórios de código)",
          "Achados MÉDIA/GRAVE desta sprint. O `forge-run` propõe, com OK do usuário, no máximo 3 regras curtas e gerais (não uma por achado)."]
    L += [f"- `{r}` · {s} · {o}: {p[:200]}" for r, s, o, p in traps] or ["- nenhum"]
    out = "\n".join(L) + "\n"
    if a.json:
        print(json.dumps(data, ensure_ascii=False, indent=2))
    if not a.no_write:
        with open(os.path.join(sdir, "metricas.md"), "w", encoding="utf-8") as f:
            f.write(out)
        if not a.json:
            print(f"gerado sprints/{a.sprint}/metricas.md — {data['tasks']} tasks, {data['revisoes']} revisões, achados {data['achados'] or 'nenhum'}")
    elif not a.json:
        print(out)


if __name__ == "__main__":
    main()
