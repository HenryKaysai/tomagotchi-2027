#!/usr/bin/env python3
"""Mede tokens e tamanho de contexto de uma sprint a partir dos registros do Claude Code (sem estimativa).

Uso: python3 usage.py --sprint S01 [--project-root .] [--transcripts DIR] [--json] [--no-write] [--todas-sessoes]
     python3 usage.py --desde "2026-11-01" [--ate "2026-11-03 18:00"] [--filtro "forge-sprint|forge-discovery"] [--out ARQ]

Lê as sessões do projeto em `~/.claude/projects/<caminho do projeto com não alfanuméricos trocados por "-">/` (`<sessão>.jsonl`
e os subagentes em `<sessão>/subagents/agent-*.jsonl`), fica com as mensagens do assistente dentro da janela da sprint (do
primeiro ao último evento do diário `_bmad-output/forge/<sprint>/execucao.md`) e grava `sprints/<sprint>/uso.md`:
  - tokens de entrada (novos + cache criado + cache lido) e de saída, do orquestrador e dos subagentes;
  - contexto do orquestrador: maior, médio e quantas chamadas passaram de 100 mil e de 150 mil tokens, por sessão (fatia);
  - por task (janela do primeiro ao último evento dela no diário): tokens e o maior contexto de subagente.
Só entram as sessões que tocaram a sprint (citam `--sprint Snn`, `forge-run Snn`, `forge/Snn/` ou `sprints/Snn/`), com os
subagentes delas; `--todas-sessoes` desliga o filtro e `--filtro REGEX` troca o critério. Com `--desde`/`--ate` (horário local)
a janela é a informada, sem precisar de sprint: serve para medir o planejamento (ex.: `--filtro forge-sprint`).
Uma mensagem repetida no registro (mesmo id) conta uma vez. Só usa a biblioteca padrão.
"""
import argparse, collections, datetime, glob, json, os, re, sys

BIG, HUGE = 100_000, 150_000


def slug(path):
    return re.sub(r"[^A-Za-z0-9]", "-", os.path.abspath(path))


def parse_local(s):
    return datetime.datetime.strptime(s, "%Y-%m-%d %H:%M")


def diary_windows(root, sprint):
    """(início, fim) da sprint e {task: (início, fim)} pelo diário; horários locais, sem fuso."""
    p = os.path.join(root, "_bmad-output", "forge", sprint, "execucao.md")
    try:
        text = open(p, encoding="utf-8").read()
    except OSError:
        return None, {}
    spans, all_t = {}, []
    for line in text.splitlines():
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if len(cells) < 3:
            continue
        m = re.match(r"(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})", cells[0])
        if not m:
            continue
        when = parse_local(m.group(1) + " " + m.group(2))
        all_t.append(when)
        tid = re.search(r"S\d{2}-[A-Z]{2}-\d+", cells[1])
        if tid:
            lo, hi = spans.get(tid.group(0), (when, when))
            spans[tid.group(0)] = (min(lo, when), max(hi, when))
    if not all_t:
        return None, {}
    return (min(all_t), max(all_t) + datetime.timedelta(minutes=1)), spans


def task_starts(root, sprint):
    """[(quando, task)] dos eventos `início` do diário, em ordem: a chamada do orquestrador conta para a última task iniciada."""
    p = os.path.join(root, "_bmad-output", "forge", sprint or "", "execucao.md")
    out = []
    try:
        lines = open(p, encoding="utf-8").read().splitlines()
    except OSError:
        return out
    for line in lines:
        c = [x.strip() for x in line.strip().strip("|").split("|")]
        m = re.match(r"(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})", c[0]) if len(c) >= 3 else None
        tid = re.search(r"S\d{2}-[A-Z]{2}-\d+", c[1]) if m else None
        if tid and re.sub(r"\W", "", c[2].lower()).startswith(("início", "inicio")):
            out.append((parse_local(m.group(1) + " " + m.group(2)), tid.group(0)))
    return sorted(out)


def task_at(starts, when):
    cur = "—"
    for t, tid in starts:
        if t > when:
            break
        cur = tid
    return cur


def agent_id(f):
    return os.path.splitext(os.path.basename(f))[0].replace("agent-", "")


def prompt_task(f, sprint):
    """Task citada no primeiro pedido do subagente (`Implemente a task S24-BE-03…`); lote = a primeira com `+N`."""
    rx = re.compile((re.escape(sprint) if sprint else r"S\d{2}") + r"-[A-Z]{2}-\d+")
    try:
        with open(f, encoding="utf-8", errors="replace") as fh:
            for line in fh:
                if '"user"' not in line:
                    continue
                try:
                    o = json.loads(line)
                except ValueError:
                    continue
                if o.get("type") != "user":
                    continue
                c = (o.get("message") or {}).get("content")
                text = c if isinstance(c, str) else " ".join(x.get("text", "") for x in c or [] if isinstance(x, dict))
                head = text[:1500]
                idp = rx.pattern
                m = re.search(r"\b(?:tasks?|correcoes|grupo)\b[^.\n]{0,40}?((?:" + idp + r")(?:\s*(?:,|e|and)\s*`?(?:" + idp + r"))*)", head)
                ids = list(dict.fromkeys(rx.findall(m.group(1)))) if m else rx.findall(head)[:1]
                if not ids:
                    return None
                return ids[0] + (f" +{len(ids) - 1}" if len(ids) > 1 else "")
    except OSError:
        pass
    return None


def subagent_tasks(tdir, sessions, sprint):
    """{id do subagente: task do prompt} (None quando o prompt não cita task)."""
    out = {}
    for f in glob.glob(os.path.join(tdir, "*", "subagents", "*.jsonl")):
        if sessions is None or session_of(f) in sessions:
            out[agent_id(f)] = prompt_task(f, sprint)
    return out


def session_of(f):
    """Sessão dona do arquivo: o nome do `.jsonl` de topo, ou a pasta da sessão para os subagentes."""
    if os.sep + "subagents" + os.sep in f:
        return os.path.basename(os.path.dirname(os.path.dirname(f)))
    return os.path.splitext(os.path.basename(f))[0]


def sprint_filter(sprint):
    s = re.escape(sprint)
    return rf"(--sprint[ =]{s}\b|forge-run {s}\b|forge/{s}/|sprints/{s}/)"


def matching_sessions(tdir, rx):
    """Sessões cujo arquivo de topo (ou de algum subagente) contém o padrão."""
    pat, found = re.compile(rx), set()
    for f in glob.glob(os.path.join(tdir, "*.jsonl")) + glob.glob(os.path.join(tdir, "*", "subagents", "*.jsonl")):
        sid = session_of(f)
        if sid in found:
            continue
        try:
            with open(f, encoding="utf-8", errors="replace") as fh:
                if any(pat.search(line) for line in fh):
                    found.add(sid)
        except OSError:
            continue
    return found


def load_messages(tdir, sessions=None):
    """[(quando local, é subagente, sessão, agente, entrada, saída, contexto)] sem repetir o id da mensagem."""
    files = glob.glob(os.path.join(tdir, "*.jsonl")) + glob.glob(os.path.join(tdir, "*", "subagents", "*.jsonl"))
    out = {}
    for f in files:
        if sessions is not None and session_of(f) not in sessions:
            continue
        sub_file = os.sep + "subagents" + os.sep in f
        try:
            fh = open(f, encoding="utf-8", errors="replace")
        except OSError:
            continue
        with fh:
            for line in fh:
                if '"assistant"' not in line or '"usage"' not in line:
                    continue
                try:
                    o = json.loads(line)
                except ValueError:
                    continue
                if o.get("type") != "assistant":
                    continue
                msg = o.get("message") or {}
                u = msg.get("usage") or {}
                ts = o.get("timestamp")
                if not u or not ts:
                    continue
                try:
                    when = datetime.datetime.fromisoformat(ts.replace("Z", "+00:00")).astimezone().replace(tzinfo=None)
                except ValueError:
                    continue
                ctx = int(u.get("input_tokens", 0) or 0) + int(u.get("cache_creation_input_tokens", 0) or 0) + int(u.get("cache_read_input_tokens", 0) or 0)
                key = msg.get("id") or o.get("uuid") or f"{f}:{ts}"
                out[key] = (when, bool(o.get("isSidechain")) or sub_file, o.get("sessionId", "") or session_of(f), agent_id(f) if sub_file else (o.get("agentId") or ""),
                            ctx, int(u.get("output_tokens", 0) or 0), ctx)
    return sorted(out.values())


READ_TOOLS = {"grep", "rg", "sed", "cat", "head", "tail", "find", "ls", "wc", "awk", "nl"}


def is_read(cmd):
    """Comando de leitura: o primeiro comando de verdade (depois de atribuições e cd) é grep, sed, cat…"""
    for seg in re.split(r"&&|;|\n", cmd or ""):
        seg = re.sub(r"^\s*(?:[A-Za-z_][A-Za-z0-9_]*=(?:\"[^\"]*\"|'[^']*'|\S*)\s*)+", "", seg).strip()
        if not seg or seg.startswith(("cd ", "export ")) or seg == "cd":
            continue
        return seg.split()[0].rsplit("/", 1)[-1] in READ_TOOLS
    return False
SUB_WARN = 200_000
SEARCH_RX = re.compile(r"(^|[\s;&|(])(grep|egrep|rg|git grep)\s")


def subagent_stats(tdir, sessions, window, starts, sub_task, top=10):
    """Os subagentes mais caros da janela: task (a do prompt; sem ela, a última iniciada), chamadas, contexto máximo e leituras."""
    lo, hi = window
    rows = []
    for f in glob.glob(os.path.join(tdir, "*", "subagents", "*.jsonl")):
        if sessions is not None and session_of(f) not in sessions:
            continue
        seen, ctx, reads, first = set(), [], 0, None
        searches = brain = 0
        opened, edited = [], set()
        try:
            fh = open(f, encoding="utf-8", errors="replace")
        except OSError:
            continue
        with fh:
            for line in fh:
                if '"assistant"' not in line:
                    continue
                try:
                    o = json.loads(line)
                except ValueError:
                    continue
                m = o.get("message") or {}
                if o.get("type") != "assistant" or m.get("id") in seen:
                    continue
                seen.add(m.get("id"))
                try:
                    when = datetime.datetime.fromisoformat(o["timestamp"].replace("Z", "+00:00")).astimezone().replace(tzinfo=None)
                except (KeyError, ValueError, AttributeError):
                    continue
                if not lo <= when <= hi:
                    continue
                first = first or when
                u = m.get("usage") or {}
                if u:
                    ctx.append(int(u.get("input_tokens", 0) or 0) + int(u.get("cache_creation_input_tokens", 0) or 0) + int(u.get("cache_read_input_tokens", 0) or 0))
                for b in m.get("content") or []:
                    if isinstance(b, dict) and b.get("type") == "tool_use":
                        n, cmd = b.get("name", ""), (b.get("input") or {}).get("command", "")
                        reads += n in ("Read", "Grep", "Glob") or (n == "Bash" and is_read(cmd))
                        searches += n == "Grep" or (n == "Bash" and bool(SEARCH_RX.search(cmd or "")) and "cerebro.py" not in (cmd or ""))
                        brain += n == "Bash" and "cerebro.py buscar" in (cmd or "")
                        fp = (b.get("input") or {}).get("file_path") or ""
                        if n == "Read" and fp:
                            opened.append(fp)
                        elif n in ("Edit", "Write", "MultiEdit") and fp:
                            edited.add(fp)
        if not ctx:
            continue
        task = sub_task.get(agent_id(f)) or task_at(starts, first)
        rows.append({"agente": agent_id(f)[:10], "task": task, "chamadas": len(ctx),
                     "contexto_max": max(ctx), "entrada": sum(ctx), "leituras": reads, "buscas": searches, "cerebro": brain,
                     "releituras": len(opened) - len(set(opened)), "editados": sorted(edited)})
    rows.sort(key=lambda r: -r["entrada"])
    return rows[:top]


def summarize(msgs, window, starts, sub_task=None):
    lo, hi = window
    inside = [m for m in msgs if lo <= m[0] <= hi]
    main = [m for m in inside if not m[1]]
    subs = [m for m in inside if m[1]]
    tot = lambda ms: {"chamadas": len(ms), "entrada": sum(m[4] for m in ms), "saida": sum(m[5] for m in ms)}
    sessions = collections.OrderedDict()
    for m in main:
        sessions.setdefault(m[2], []).append(m[6])
    per_session = [{"sessao": s[:8], "chamadas": len(v), "contexto_max": max(v), "contexto_medio": sum(v) // len(v),
                    "acima_100k": sum(x > BIG for x in v), "acima_150k": sum(x > HUGE for x in v)} for s, v in sessions.items()]
    sub_task = sub_task or {}
    groups = collections.OrderedDict()
    for m in inside:
        key = (sub_task.get(m[3]) if m[1] else None) or task_at(starts, m[0])
        groups.setdefault(key, []).append(m)
    tasks = {}
    for tid in sorted(groups, key=lambda k: (k == "—", k)):
        ms = groups[tid]
        sub_ctx = [m[6] for m in ms if m[1]]
        tasks[tid] = {"entrada": sum(m[4] for m in ms), "saida": sum(m[5] for m in ms), "subagente_contexto_max": max(sub_ctx) if sub_ctx else 0,
                      "chamadas_orquestrador": sum(1 for m in ms if not m[1]),
                      "subagentes": len({m[3] for m in ms if m[1]})}
    return {"janela": [lo.strftime("%Y-%m-%d %H:%M"), hi.strftime("%Y-%m-%d %H:%M")], "orquestrador": tot(main), "subagentes": tot(subs),
            "subagentes_distintos": len({(m[2], m[3]) for m in subs}), "sessoes": per_session, "tasks": tasks}


def fmt(n):
    return f"{n / 1_000_000:.1f} M" if n >= 1_000_000 else f"{n / 1000:.0f} mil" if n >= 1000 else str(n)


def render(sprint, d):
    o, s = d["orquestrador"], d["subagentes"]
    L = [f"# Uso de tokens — {'sprint ' + sprint if sprint else 'período'}", "", "> Gerado por `forge-run/scripts/usage.py` a partir dos registros do Claude Code. Não edite à mão.", "",
         f"Janela: {d['janela'][0]} → {d['janela'][1]} ({d.get('origem_janela', 'diário da sprint')}). Sessões: {d.get('filtro', 'todas')}.", "", "## Resumo", "| Quem | Chamadas | Entrada | Saída |", "|---|---|---|---|",
         f"| Orquestrador | {o['chamadas']} | {fmt(o['entrada'])} | {fmt(o['saida'])} |",
         f"| Subagentes ({d['subagentes_distintos']}) | {s['chamadas']} | {fmt(s['entrada'])} | {fmt(s['saida'])} |", "",
         "## Contexto do orquestrador por sessão", "| Sessão | Chamadas | Contexto máx. | Contexto médio | > 100 mil | > 150 mil |", "|---|---|---|---|---|---|"]
    L += [f"| {x['sessao']} | {x['chamadas']} | {fmt(x['contexto_max'])} | {fmt(x['contexto_medio'])} | {x['acima_100k']} | {x['acima_150k']} |" for x in d["sessoes"]] or ["| — | 0 | — | — | — | — |"]
    if d.get("subagentes_top"):
        L += ["", "## Subagentes mais caros", "| Subagente | Task | Chamadas | Leituras | Contexto máx. | Entrada |", "|---|---|---|---|---|---|"]
        L += [f"| {x['agente']} | {x['task']} | {x['chamadas']} | {x['leituras']} | {fmt(x['contexto_max'])}{' ⚠' if x['contexto_max'] > SUB_WARN else ''} | {fmt(x['entrada'])} |"
              for x in d["subagentes_top"]]
        n = sum(x["contexto_max"] > SUB_WARN for x in d["subagentes_top"])
        if n:
            L.append(f"\n⚠ {n} subagente(s) passaram de {fmt(SUB_WARN)} de contexto: confira o teto `[run] subagent_max_calls` e o tamanho das tasks.")
    b = d.get("cerebro")
    if b and (b["buscas"] or b["editados"]):
        L += ["", "## Cérebro do projeto", "| Buscas (grep) | Consultas ao cérebro | Releituras | Arquivos de código editados | Já estavam no pacote |", "|---|---|---|---|---|",
              f"| {b['buscas']} | {b['consultas']} | {b['releituras']} | {b['editados']} | {b['no_pacote']}"
              + (f" ({100 * b['no_pacote'] // b['editados']}%)" if b["editados"] else "") + " |",
              "", "Releitura = o mesmo arquivo aberto de novo pelo mesmo subagente. Pacote baixo indica cérebro que não acha os arquivos da task."]
    if d["tasks"]:
        L += ["", "## Por task (orquestrador: a última task iniciada; subagente: a task do prompt; `+N` = lote)", "| Task | Chamadas do orquestrador | Entrada | Saída | Subagentes | Maior contexto de subagente | Rodadas de teste (min) |", "|---|---|---|---|---|---|---|"]
        L += [f"| {t} | {v['chamadas_orquestrador']} | {fmt(v['entrada'])} | {fmt(v['saida'])} | {v['subagentes']} | {fmt(v['subagente_contexto_max'])} | "
              + (f"{v['testes']} ({v['testes_min']:g}){' ⚠' if v['testes'] > 6 else ''}" if v.get("testes") else "—") + " |" for t, v in sorted(d["tasks"].items(), key=lambda x: (x[0] == "—", x[0]))]
    L += ["", "Entrada = tokens novos + cache criado + cache lido em cada chamada (o cache lido custa menos, mas ocupa o contexto)."]
    return "\n".join(L) + "\n"


def test_runs(root, window, starts):
    """{task: (rodadas, minutos)} dos logs do suite.py na janela, pela última task iniciada (repetição conta uma vez)."""
    out = collections.defaultdict(lambda: [0, 0.0])
    ldir = os.path.join(root, "_bmad-output", "forge", "tmp", "tests")
    lo, hi = window
    for f in os.listdir(ldir) if os.path.isdir(ldir) else []:
        m = re.match(r".+?-(fast|db|focused_db|focused|build)-(\d{8}-\d{6})(?:-\d+)?(?:-r(\d+))?\.log$", f)
        if not m:
            continue
        t0 = datetime.datetime.strptime(m.group(2), "%Y%m%d-%H%M%S")
        if not lo <= t0 <= hi:
            continue
        dur = max(0.0, (datetime.datetime.fromtimestamp(os.path.getmtime(os.path.join(ldir, f))) - t0).total_seconds())
        k = task_at(starts, t0)
        out[k][0] += m.group(3) in (None, "1")
        out[k][1] += dur / 60
    return {k: (n, round(mn, 1)) for k, (n, mn) in out.items()}


def sprint_tasks(root, sprint):
    """(tasks, de correção) da sprint pelos arquivos das trilhas."""
    n = fixes = 0
    for p in glob.glob(os.path.join(root, "sprints", sprint, "*.md")):
        text = open(p, encoding="utf-8", errors="replace").read()
        for blk in re.split(r"(?m)^(?=## " + re.escape(sprint) + r"-[A-Z]{2}-\d+)", text)[1:]:
            n += 1
            fixes += bool(re.search(r"(?m)^\|\s*Origem\s*\|\s*[^|\s]", blk))
    return n, fixes


def measure(root, tdir, sprint, todas=False):
    window, _ = diary_windows(root, sprint)
    if not window:
        sys.exit(f"sem diário com datas em _bmad-output/forge/{sprint}/execucao.md")
    sessions = None if todas else matching_sessions(tdir, sprint_filter(sprint))
    starts, sub_task = task_starts(root, sprint), subagent_tasks(tdir, sessions, sprint)
    d = summarize(load_messages(tdir, sessions), window, starts, sub_task)
    d["subagentes_top"] = subagent_stats(tdir, sessions, window, starts, sub_task, top=1000)
    d["cerebro"] = brain_stats(root, sprint, d["subagentes_top"])
    return d


def brain_stats(root, sprint, rows):
    """Uso do cérebro na sprint: buscas, consultas ao cérebro, releituras e quantos arquivos editados o pacote da task já mostrava."""
    hit = total = 0
    for r in rows:
        edited = r.pop("editados", [])
        tid = (r.get("task") or "").split(" ")[0]
        try:
            pack = open(os.path.join(root, "_bmad-output", "forge", sprint, f"pack-{tid}.md"), encoding="utf-8").read()
        except OSError:
            continue
        shown = set(re.findall(r"^- `([^`]+)`", pack, re.M))
        code = [f for f in edited if not re.search(r"(?i)(^|/)tests?/|\.(spec|test)\.|tests?\.\w+$", f)]
        total += len(code)
        hit += sum(any(f.endswith("/" + s) or f == s for s in shown) for f in code)
    return {"buscas": sum(r.get("buscas", 0) for r in rows), "consultas": sum(r.get("cerebro", 0) for r in rows),
            "releituras": sum(r.get("releituras", 0) for r in rows), "editados": total, "no_pacote": hit}


def parse_num(x):
    x = x.strip().replace(",", ".")
    m = re.match(r"([\d.]+)\s*(M|mil)?", x)
    if not m:
        return 0
    v = float(m.group(1))
    return int(v * 1_000_000) if m.group(2) == "M" else int(v * 1000) if m.group(2) == "mil" else int(v)


def stored(root, sprint):
    """O que o fechamento gravou: `uso.json` (desde a 0.21) ou, nas sprints antigas, as tabelas do `uso.md`. None se nada."""
    base = os.path.join(root, "sprints", sprint)
    try:
        with open(os.path.join(base, "uso.json"), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        pass
    try:
        text = open(os.path.join(base, "uso.md"), encoding="utf-8").read()
    except OSError:
        return None
    d = {"orquestrador": {}, "subagentes": {}, "sessoes": [], "subagentes_top": []}
    for who, key in (("Orquestrador", "orquestrador"), (r"Subagentes \(\d+\)", "subagentes")):
        m = re.search(r"(?m)^\| " + who + r" \| (\d+) \| ([^|]+) \| ([^|]+) \|", text)
        if m:
            d[key] = {"chamadas": int(m.group(1)), "entrada": parse_num(m.group(2)), "saida": parse_num(m.group(3))}
    sec = text.split("## Contexto do orquestrador por sessão", 1)[-1].split("\n## ", 1)[0]
    for m in re.finditer(r"(?m)^\| ([0-9a-f]{6,}) \| (\d+) \| ([^|]+) \| ([^|]+) \| (\d+) \| (\d+) \|", sec):
        d["sessoes"].append({"sessao": m.group(1), "chamadas": int(m.group(2)), "contexto_max": parse_num(m.group(3)),
                             "contexto_medio": parse_num(m.group(4)), "acima_100k": int(m.group(5)), "acima_150k": int(m.group(6))})
    sec = text.split("## Subagentes mais caros", 1)[-1].split("\n## ", 1)[0] if "## Subagentes mais caros" in text else ""
    for m in re.finditer(r"(?m)^\| (\w+) \| ([^|]+) \| (\d+) \| (\d+) \| ([^|⚠]+)", sec):
        d["subagentes_top"].append({"agente": m.group(1), "task": m.group(2).strip(), "chamadas": int(m.group(3)), "leituras": int(m.group(4)),
                                    "contexto_max": parse_num(m.group(5)), "entrada": 0})
    return d if d["orquestrador"] else None


def best(root, tdir, sprint, todas=False):
    """A medição mais completa: a ao vivo, ou a do fechamento quando as sessões da sprint já sumiram do disco."""
    live = measure(root, tdir, sprint, todas)
    st = stored(root, sprint)
    tot = lambda d: d["orquestrador"].get("entrada", 0) + d["subagentes"].get("entrada", 0)
    if st and tot(st) > tot(live) * 1.05:
        st["fonte"] = "fechamento"
        return st
    live["fonte"] = "ao vivo"
    return live


def compare(root, tdir, sprints, todas=False):
    """Tabela de várias sprints, por task: o tamanho muda de uma sprint para outra, o custo por task não deveria."""
    cols = []
    for sp in sprints:
        d, (n, fx) = best(root, tdir, sp, todas), sprint_tasks(root, sp)
        o, sb = d["orquestrador"], d["subagentes"]
        k = max(n, 1)
        cols.append({"sprint": sp + (" *" if d.get("fonte") == "fechamento" else ""), "tasks": n, "correcoes": fx, "orq_task": o["entrada"] / k, "sub_task": sb["entrada"] / k,
                     "total_task": (o["entrada"] + sb["entrada"]) / k, "cham_orq_task": o["chamadas"] / k, "cham_sub_task": sb["chamadas"] / k,
                     "ctx_orq": max((x["contexto_max"] for x in d["sessoes"]), default=0),
                     "acima_150k": sum(x["acima_150k"] for x in d["sessoes"]),
                     "sub_200k": sum(x["contexto_max"] > SUB_WARN for x in d["subagentes_top"]),
                     "sub_max_chamadas": max((x["chamadas"] for x in d["subagentes_top"]), default=0)})
    rows = [("Tasks (de correção)", lambda c: f"{c['tasks']} ({c['correcoes']}, {100 * c['correcoes'] // max(c['tasks'], 1)}%)"),
            ("Entrada do orquestrador por task", lambda c: fmt(int(c["orq_task"]))),
            ("Entrada dos subagentes por task", lambda c: fmt(int(c["sub_task"]))),
            ("**Entrada total por task**", lambda c: f"**{fmt(int(c['total_task']))}**"),
            ("Chamadas do orquestrador por task", lambda c: f"{c['cham_orq_task']:.1f}"),
            ("Chamadas dos subagentes por task", lambda c: f"{c['cham_sub_task']:.1f}"),
            ("Maior contexto do orquestrador", lambda c: fmt(c["ctx_orq"])),
            ("Chamadas do orquestrador acima de 150 mil", lambda c: str(c["acima_150k"])),
            ("Subagentes acima de 200 mil", lambda c: str(c["sub_200k"])),
            ("Mais chamadas num subagente", lambda c: str(c["sub_max_chamadas"]))]
    head = ["Por task"] + [c["sprint"] for c in cols] + (["Última × primeira"] if len(cols) > 1 else [])
    L = [f"# Comparação de uso — {', '.join(sprints)}", "", "> Gerado por `forge-run/scripts/usage.py --comparar`. Valores por task, porque o tamanho das sprints muda.", "",
         "| " + " | ".join(head) + " |", "|" + "---|" * len(head)]
    for title, f in rows:
        cells = [f(c) for c in cols]
        if len(cols) > 1:
            key = {"**Entrada total por task**": "total_task", "Entrada do orquestrador por task": "orq_task", "Entrada dos subagentes por task": "sub_task",
                   "Chamadas do orquestrador por task": "cham_orq_task", "Chamadas dos subagentes por task": "cham_sub_task", "Maior contexto do orquestrador": "ctx_orq"}.get(title)
            a0, a1 = (cols[0][key], cols[-1][key]) if key else (0, 0)
            cells.append(f"{100 * (a1 - a0) / a0:+.0f}%" if key and a0 else "")
        L.append(f"| {title} | " + " | ".join(cells) + " |")
    if any(c["sprint"].endswith(" *") for c in cols):
        L.append("\n\\* do `uso` gravado no fechamento: as sessões dessa sprint já não estão no disco (o Claude Code apaga as antigas).")
    return "\n".join(L) + "\n", cols


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--sprint")
    ap.add_argument("--comparar", nargs="+", metavar="SPRINT", help="compara sprints por task (ex.: --comparar S23 S24)")
    ap.add_argument("--desde", help="início da janela, horário local (AAAA-MM-DD ou AAAA-MM-DD HH:MM)")
    ap.add_argument("--ate", help="fim da janela, horário local (padrão: agora)")
    ap.add_argument("--filtro", help="regex: só sessões que a contêm (padrão com --sprint: as que tocaram a sprint)")
    ap.add_argument("--todas-sessoes", action="store_true")
    ap.add_argument("--out", help="grava o relatório neste arquivo (padrão com --sprint: sprints/<sprint>/uso.md)")
    ap.add_argument("--project-root", default=".")
    ap.add_argument("--transcripts", help="pasta das sessões (padrão: ~/.claude/projects/<slug do projeto>)")
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--no-write", action="store_true")
    a = ap.parse_args()
    root = os.path.abspath(a.project_root)
    tdir = a.transcripts or os.path.join(os.path.expanduser("~"), ".claude", "projects", slug(root))
    if a.comparar:
        if not os.path.isdir(tdir):
            sys.exit(f"pasta de sessões não encontrada: {tdir} (use --transcripts)")
        out, cols = compare(root, tdir, a.comparar, a.todas_sessoes)
        if a.json:
            print(json.dumps(cols, ensure_ascii=False, indent=2))
        elif a.out:
            with open(a.out, "w", encoding="utf-8") as f:
                f.write(out)
            print(f"gerado {a.out}")
        else:
            print(out)
        return
    if not a.sprint and not a.desde:
        sys.exit("informe --sprint ou --desde")
    window, _ = diary_windows(root, a.sprint) if a.sprint else (None, {})
    starts = task_starts(root, a.sprint) if a.sprint else []
    origin = "diário da sprint"
    if a.desde:
        def when(x, end=False):
            try:
                return datetime.datetime.strptime(x, "%Y-%m-%d %H:%M")
            except ValueError:
                d0 = datetime.datetime.strptime(x, "%Y-%m-%d")
                return d0 + datetime.timedelta(days=1) if end else d0
        window, origin = (when(a.desde), when(a.ate, True) if a.ate else datetime.datetime.now()), "informada"
    if not window:
        sys.exit(f"sem diário com datas em _bmad-output/forge/{a.sprint}/execucao.md: não há janela para medir (use --desde)")
    if not os.path.isdir(tdir):
        sys.exit(f"pasta de sessões não encontrada: {tdir} (use --transcripts)")
    rx = None if a.todas_sessoes else (a.filtro or (sprint_filter(a.sprint) if a.sprint else None))
    sessions = matching_sessions(tdir, rx) if rx else None
    sub_task = subagent_tasks(tdir, sessions, a.sprint)
    d = summarize(load_messages(tdir, sessions), window, starts, sub_task)
    for tid, (n, mn) in test_runs(root, window, starts).items():
        d["tasks"].setdefault(tid, {"entrada": 0, "saida": 0, "subagente_contexto_max": 0, "chamadas_orquestrador": 0, "subagentes": 0})
        d["tasks"][tid]["testes"], d["tasks"][tid]["testes_min"] = n, mn
    d["subagentes_top"] = subagent_stats(tdir, sessions, window, starts, sub_task, top=1000)
    d["cerebro"] = brain_stats(root, a.sprint, d["subagentes_top"]) if a.sprint else None
    d["subagentes_top"] = d["subagentes_top"][:10]
    for x in d["subagentes_top"]:
        x.pop("editados", None)
    d["origem_janela"], d["filtro"] = origin, (f"as que contêm `{a.filtro}`" if a.filtro and not a.todas_sessoes else
                                               f"as que tocaram {a.sprint}" if rx else "todas")
    if a.json:
        print(json.dumps(d, ensure_ascii=False, indent=2))
    out = render(a.sprint, d)
    target = a.out or (os.path.join(root, "sprints", a.sprint, "uso.md") if a.sprint else None)
    if not a.no_write and target:
        p = target
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w", encoding="utf-8") as f:
            f.write(out)
        if a.sprint and not a.out:  # números para o --comparar, que não dependem das sessões continuarem no disco
            keep = {k: d[k] for k in ("janela", "orquestrador", "subagentes", "subagentes_distintos", "sessoes", "subagentes_top", "tasks", "cerebro") if k in d}
            with open(os.path.join(os.path.dirname(p), "uso.json"), "w", encoding="utf-8") as f:
                json.dump(keep, f, ensure_ascii=False, indent=1)
        if not a.json:
            o = d["orquestrador"]
            mx = max((x["contexto_max"] for x in d["sessoes"]), default=0)
            print(f"gerado {os.path.relpath(p, root)} — orquestrador {fmt(o['entrada'])} de entrada, contexto máx. {fmt(mx)}; subagentes {fmt(d['subagentes']['entrada'])}")
    elif not a.json:
        print(out)


if __name__ == "__main__":
    main()
