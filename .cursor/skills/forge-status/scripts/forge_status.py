#!/usr/bin/env python3
"""Calcula a fase do projeto forge a partir dos arquivos e (opcionalmente) escreve o STATUS.md.

Uso:
  python3 forge_status.py [--project-root .] [--write] [--json] [--gate FASE]

  --write        reescreve STATUS.md (preserva a seção "## Notas" se existir)
  --json         imprime o estado calculado em JSON
  --gate FASE    sai com 0 se todas as fases ANTERIORES a FASE estão cumpridas; senão 1 e lista as pendências
                 (FASE: DISCOVERY, ADR, EPICS, SPRINT, RUN)

Só usa a biblioteca padrão. É a única fonte da regra de fase: as skills chamam este script em vez de decidir sozinhas.
"""
import argparse, glob, importlib.util, json, os, re, sys, tomllib, unicodedata

PHASES = ["BOOTSTRAP", "DISCOVERY", "ADR", "EPICS", "SPRINT", "RUN"]
SKILL = {"BOOTSTRAP": "/forge-bootstrap", "DISCOVERY": "/forge-discovery", "ADR": "/forge-adr",
         "EPICS": "/forge-epics", "SPRINT": "/forge-sprint", "RUN": "/forge-run"}
DEFAULT_ADRS = ["stack", "repositor", "contrato", "teste", "qualidade"]
TEMPLATE_NAME = "meu-projeto"


def fold(s):
    """Minúsculas e sem acentos, para comparar trechos como «repositor» com «repositórios»."""
    return "".join(c for c in unicodedata.normalize("NFKD", s.lower()) if not unicodedata.combining(c))


def read(path):
    try:
        return open(path, encoding="utf-8").read()
    except OSError:
        return ""


def decision_given(root, sprint):
    """True se o diário tem um evento `decisão` depois da última `parada`."""
    last = None
    for line in read(os.path.join(root, "_bmad-output", "forge", sprint, "execucao.md")).splitlines():
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if len(cells) >= 3 and re.match(r"\d{4}-\d{2}-\d{2}", cells[0]):
            w = fold(cells[2]).replace("`", "").split()
            if w and w[0].strip(":;,.") in ("parada", "decisao"):
                last = w[0].strip(":;,.")
    return last == "decisao"


def status_of(text):
    """Lê `> **Status:** x` (modelo forge) ou `status: x` no frontmatter YAML (skills herdadas). `final` vale como `aprovado`."""
    m = re.search(r"\*\*Status:\*\*\s*([^\n·|]+)", text[:3000])
    if not m:
        fm = re.match(r"---\n(.*?)\n---", text, re.S)
        m = re.search(r"(?m)^status:\s*([^\n#]+)", fm.group(1)) if fm else None
    s = fold(m.group(1).strip().strip("\"'")) if m else ""
    return "aprovado" if s == "final" else s


def load_cfg(root):
    try:
        return tomllib.loads(read(os.path.join(root, "forge.toml")))
    except tomllib.TOMLDecodeError:
        return {}


def adrs(root):
    out = []
    for p in sorted(glob.glob(os.path.join(root, "decisions", "ADR-*.md"))):
        t = read(p)
        title = (re.search(r"^#\s*(.+)$", t, re.M) or [None, ""])[1] if t else ""
        out.append({"id": re.search(r"ADR-\d{3}", os.path.basename(p)).group(0),
                    "arquivo": os.path.basename(p), "titulo": title,
                    "status": status_of(t) or "?",
                    "chave": fold(os.path.basename(p) + " " + title)})
    return out


VOCAB = ("rascunho", "em definicao", "pronto para sprint", "em andamento", "entregue", "planejado", "esboco", "roadmap", "futuro",
         "adiado", "backlog", "aprovado", "proposto", "fechada", "aprovada", "em execucao")
FUTURE = ("roadmap", "futuro", "adiado", "backlog")  # épicos de roadmap distante ficam fora do portão EPICS


def short_status(s):
    """Status escrito em prosa (projeto adotado: \"planejado em 14/10; fluxos a confirmar\") vira o rótulo do vocabulário forge
    com que começa; texto livre fora do vocabulário vira `fora do vocabulario` (o usuário reescreve o `> **Status:**`)."""
    s = (s or "").strip()
    for v in sorted(VOCAB, key=len, reverse=True):
        if s.startswith(v):
            return v
    return "?" if s in ("", "?") else "fora do vocabulario"


def epics(root):
    out = []
    for p in sorted(glob.glob(os.path.join(root, "epics", "EP-*", "README.md"))):
        out.append({"id": os.path.basename(os.path.dirname(p)), "status": short_status(status_of(read(p)) or "?")})
    return out


def sprints(root):
    out = []
    for p in sorted(glob.glob(os.path.join(root, "sprints", "S*", "README.md"))):
        out.append({"id": os.path.basename(os.path.dirname(p)), "status": status_of(read(p)) or "?"})
    return out


def legacy_sprints(root):
    """Sprints em arquivo `Snn.md` (formato anterior, não lido pelo forge) e o próximo número livre."""
    names = [os.path.basename(p) for p in glob.glob(os.path.join(root, "sprints", "S*.md"))]
    names += [os.path.basename(p) for p in glob.glob(os.path.join(root, "sprints", "S*")) if os.path.isdir(p)]
    nums = [int(m.group(1)) for n in names for m in [re.match(r"S(\d+)", n)] if m]
    ids = sorted({re.match(r"S\d+[A-Za-z]?", n).group(0) for n in names if re.match(r"S\d+", n)})
    return {"arquivos": sorted(n for n in names if n.endswith(".md")), "proximo": "S%02d" % (max(nums) + 1 if nums else 1), "ids": ids}


def readiness_fails(root, sprint):
    """Itens FAIL da prontidão da sprint (script do forge-sprint), para avisar quando ela está ativa com prontidão vermelha."""
    here = os.path.dirname(os.path.abspath(__file__))
    path = os.path.normpath(os.path.join(here, "..", "..", "forge-sprint", "scripts", "readiness.py"))
    if not os.path.exists(path):
        return []
    try:
        spec = importlib.util.spec_from_file_location("readiness", path)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        return [t for lvl, t in mod.check(root, sprint) if lvl == "FAIL"]
    except Exception:
        return []


def coverage(root):
    """Roda o validador de cobertura do forge-epics, se estiver disponível."""
    here = os.path.dirname(os.path.abspath(__file__))
    path = os.path.normpath(os.path.join(here, "..", "..", "forge-epics", "scripts", "check_coverage.py"))
    if not os.path.exists(path):
        return None
    import contextlib, io
    spec = importlib.util.spec_from_file_location("check_coverage", path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    buf = io.StringIO()
    old = sys.argv
    sys.argv = ["check_coverage.py", "--project-root", root, "--json"]
    try:
        with contextlib.redirect_stdout(buf):
            try:
                mod.main()
            except SystemExit:
                pass
    finally:
        sys.argv = old
    try:
        return json.loads(buf.getvalue())
    except json.JSONDecodeError:
        return None


def registros(root):
    """Abertos em cada registro do modelo autônomo (docs/decisoes-sensiveis.md, perguntas-ao-cliente.md, pendencias-pre-producao.md)."""
    out = {}
    for kind, fname, prefix in (("sensivel", "decisoes-sensiveis.md", "DS"), ("cliente", "perguntas-ao-cliente.md", "PC"),
                                ("pre-producao", "pendencias-pre-producao.md", "PP")):
        rows = [l for l in read(os.path.join(root, "docs", fname)).splitlines() if re.match(rf"\|\s*{prefix}-\d+", l)]
        out[kind] = sum(1 for l in rows if fold(l.rstrip().rstrip("|").rsplit("|", 1)[-1]).strip().startswith("aberta"))
    return out


def lacunas(root):
    """Contagem das lacunas de docs/lacunas.md: abertas, em parte, resolvidas e bloqueantes (não resolvidas com \"bloqueia\" no impacto)."""
    k = {"abertas": 0, "em_parte": 0, "resolvidas": 0, "bloqueantes": []}
    for line in read(os.path.join(root, "docs", "lacunas.md")).splitlines():
        if not re.match(r"\|\s*LAC-\d+\s*\|", line):
            continue
        c = [x.strip() for x in re.split(r"(?<!\\)\|", line.strip().strip("|"))] + [""] * 6
        st = fold(c[5])
        if st.startswith("resolvid"):
            k["resolvidas"] += 1
            continue
        k["em_parte" if st.startswith("em parte") else "abertas"] += 1
        if "bloqueia" in fold(c[4]):
            k["bloqueantes"].append(c[0])
    return k


def compute(root):
    root = os.path.abspath(root)
    cfg = load_cfg(root)
    name = cfg.get("project", {}).get("name", TEMPLATE_NAME)
    parent = os.path.dirname(root)
    missing_repos = [r.get("name") for r in cfg.get("repos", []) if r.get("name")
                     and not os.path.isdir(os.path.join(root, r["path"]) if r.get("path") else os.path.join(parent, r["name"]))]
    required = cfg.get("gates", {}).get("required_adrs", DEFAULT_ADRS)

    done, pend = {}, {p: [] for p in PHASES}

    # BOOTSTRAP
    if name == TEMPLATE_NAME:
        pend["BOOTSTRAP"].append("forge.toml ainda é o modelo (project.name = meu-projeto): rode /forge-bootstrap")
    done["BOOTSTRAP"] = not pend["BOOTSTRAP"]

    # DISCOVERY
    brief = any(os.path.exists(os.path.join(root, "docs", "produto", n)) for n in ("brief.md", "briefing.md"))
    prd_t = read(os.path.join(root, "docs", "produto", "prd.md"))
    if not brief:
        pend["DISCOVERY"].append("falta docs/produto/brief.md")
    if not prd_t:
        pend["DISCOVERY"].append("falta docs/produto/prd.md")
    elif not status_of(prd_t).startswith("aprovad"):
        pend["DISCOVERY"].append("PRD ainda não está `aprovado` (status atual: %s)" % (status_of(prd_t) or "?"))
    done["DISCOVERY"] = not pend["DISCOVERY"]

    # ADR
    lst = adrs(root)
    for key in required:
        hit = [a for a in lst if fold(key) in a["chave"] and not a["status"].startswith(("substituid", "rejeitad", "depreciad", "obsolet"))]
        if not hit:
            pend["ADR"].append(f"falta ADR de «{key}» (obrigatória)")
        elif not any(a["status"].startswith("aceit") for a in hit):
            pend["ADR"].append(f"ADR de «{key}» existe mas não está `Aceito` ({hit[0]['id']}: {hit[0]['status']})")
    done["ADR"] = not pend["ADR"]

    # EPICS
    eps = epics(root)
    cov = coverage(root) if eps else None
    ready = ("pronto para sprint", "em andamento", "entregue")  # já sem acento (status_of normaliza)
    if not eps:
        pend["EPICS"].append("nenhum épico criado")
    else:
        notready = [e["id"] for e in eps if not e["status"].startswith(ready) and not e["status"].startswith(FUTURE)]
        if notready:
            pend["EPICS"].append("épicos ainda `em definição` (ou com status fora do vocabulário; use `roadmap` para os distantes): " + ", ".join(notready))
        if not any(e["status"].startswith(ready) for e in eps):
            pend["EPICS"].append("nenhum épico `pronto para sprint`, `em andamento` ou `entregue`")
        if cov and cov["resultado"] == "FAIL":
            fails = [a["texto"] for a in cov.get("achados", []) if a.get("nivel") == "FAIL"]
            pend["EPICS"].append("validação de cobertura em FAIL (%s/%s requisitos cobertos)%s" % (cov.get("cobertos"), cov.get("requisitos"),
                                 (": " + "; ".join(fails[:3]) + (f" (+{len(fails) - 3})" if len(fails) > 3 else "")) if fails else " (rode check_coverage.py)"))
    done["EPICS"] = not pend["EPICS"]

    # SPRINT / RUN
    sps = sprints(root)
    active = [s for s in sps if s["status"].startswith(("aprovad", "em execucao"))]
    planned = [s for s in sps if s["status"].startswith("planejad")]
    remaining = [e for e in eps if not e["status"].startswith("entregue")]
    if active:
        done["SPRINT"] = True
    else:
        done["SPRINT"] = False
        if planned:
            pend["SPRINT"].append(f"sprint {planned[-1]['id']} está só como rascunho `planejada`: confira a prontidão e aprove")
        elif sps and remaining:
            pend["SPRINT"].append("sprints anteriores fechadas e ainda há épicos não entregues: planejar a próxima")
        elif not sps:
            lg = legacy_sprints(root)
            pend["SPRINT"].append("nenhuma sprint planejada" + (f" (há {len(lg['arquivos'])} sprint(s) legada(s) em `sprints/Snn.md`, fora do formato forge; a próxima é {lg['proximo']})" if lg["arquivos"] else ""))
    concluido = bool(sps) and not active and not planned and not remaining and bool(eps)
    if concluido:
        done["SPRINT"] = True
        pend["SPRINT"] = []
    blocked, external = [], []
    for p in sorted(glob.glob(os.path.join(root, "sprints", "S*", "*.md"))):
        if os.path.basename(p) in ("README.md", "metricas.md") or "contrato" in os.path.basename(p):
            continue
        for blk in re.split(r"(?m)^(?=## S\d{2}-[A-Z]{2}-\d+)", read(p)):
            m = re.match(r"## (S\d{2}-[A-Z]{2}-\d+)", blk)
            st = re.search(r"\|\s*Status\s*\|\s*([^|\n]+)\|", blk)
            if m and st and fold(st.group(1).strip()).startswith("bloquead"):
                blocked.append(m.group(1))
            elif m and st and fold(st.group(1).strip()).startswith("externo"):
                external.append(m.group(1))
    if blocked and active:
        dec = decision_given(root, active[-1]["id"])
        if dec:
            pend["RUN"].append("tasks `bloqueado` com decisão já registrada no diário: " + ", ".join(blocked) + " (continue com `/forge-run %s --retomar`)" % active[-1]["id"])
        else:
            pend["RUN"].append("tasks `bloqueado` aguardando decisão sua: " + ", ".join(blocked) + " (veja o último relatório de revisão e o diário; depois `/forge-run %s --retomar`)" % active[-1]["id"])
    if external and active:
        pend["RUN"].append("ações externas (tasks `externo`, fora do repositório; o forge-run não as executa): " + ", ".join(external[:12]) + (f" (+{len(external) - 12})" if len(external) > 12 else ""))
    open_gates = [p for p in PHASES[:PHASES.index("RUN")] if not done[p]]
    if active and open_gates:
        pend["RUN"].insert(0, f"atenção: a sprint {active[-1]['id']} existe, mas os portões {', '.join(open_gates)} estão abertos; resolva-os antes de `/forge-run`")
    if active:
        fails = readiness_fails(root, active[-1]["id"])
        if fails:
            pend["RUN"].insert(0, f"prontidão da {active[-1]['id']} em FAIL ({len(fails)}): " + "; ".join(fails[:3]) + (" …" if len(fails) > 3 else "") + f" (rode readiness.py --sprint {active[-1]['id']})")
    if active:
        s = active[-1]
        pend["RUN"].append(("retomar" if s["status"].startswith("em execucao") else "executar") +
                           f" a sprint {s['id']} com /forge-run {s['id']}")
        if missing_repos:
            pend["RUN"].append("repositórios de código ausentes: " + ", ".join(missing_repos))
    done["RUN"] = concluido

    phase = "CONCLUÍDO" if all(done.values()) else next(p for p in PHASES if not done[p])
    # RUN só é "fase atual" com sprint ativa; pendência de RUN com repositórios ausentes continua listada.
    prox = []
    if phase != "CONCLUÍDO":
        prox = pend[phase]
    comando = SKILL.get(phase, "")
    if phase == "RUN" and active:
        comando = f"/forge-run {active[-1]['id']}"
    return {
        "projeto": name, "fase": phase, "feito": done, "pendencias": pend, "proximos_passos": prox,
        "comando": comando,
        "resumo": {
            "prd": status_of(prd_t) or "ausente",
            "adrs": {"aceitas": sum(a["status"].startswith("aceit") for a in lst),
                     "propostas": sum(a["status"].startswith("propost") for a in lst), "total": len(lst)},
            "epicos": {"total": len(eps), "por_status": {s: sum(e["status"] == s for e in eps) for s in sorted({e["status"] for e in eps})}},
            "cobertura": cov and dict({k: cov[k] for k in ("resultado", "requisitos", "cobertos", "casos_de_uso")}, achados=[a["texto"] for a in cov.get("achados", [])][:8]),
            "sprints": [f"{s['id']}: {s['status']}" for s in sps],
            "sprints_legadas": legacy_sprints(root),
            "repositorios_ausentes": missing_repos,
            "tasks_bloqueadas": blocked,
            "tasks_externas": external,
            "lacunas": lacunas(root),
            "registros": registros(root),
        },
    }


def provisional_pending(root):
    """Linhas de `## Decisões provisórias` nos READMEs das sprints com a confirmação vazia ou `pendente`."""
    out = []
    for p in sorted(glob.glob(os.path.join(root, "sprints", "S*", "README.md"))):
        t = read(p)
        m = re.search(r"(?m)^##\s+Decis[õo]es provis[óo]rias.*$", t)
        if not m:
            continue
        rest = t[m.end():]
        nxt = re.search(r"(?m)^##\s", rest)
        for line in (rest[: nxt.start()] if nxt else rest).splitlines():
            cells = [c.strip() for c in line.strip().strip("|").split("|")]
            if not line.startswith("|") or len(cells) < 3 or re.match(r"^[-: ]+$", cells[0]) or fold(cells[0]) == "task" or cells[0].startswith("{"):
                continue
            if fold(cells[-1]) in ("", "pendente"):
                out.append((os.path.basename(os.path.dirname(p)), " · ".join(c for c in cells[:3] if c)))
    return out


def queue(root, st):
    """Tudo que espera uma decisão sua, em um lugar só: (tipo, item, como resolver)."""
    q = []
    r = st["resumo"]
    if r["prd"] and not fold(r["prd"]).startswith("aprovad") and not fold(r["prd"]).startswith("final") and r["prd"] != "ausente":
        q.append(("PRD", f"status {r['prd']}", "revise e aprove o PRD (`/forge-discovery`)"))
    for t in r.get("tasks_bloqueadas", []):
        q.append(("Parada", t, "decida e rode `/forge-run <Snn> --retomar --decisao \"…\"`"))
    for a in adrs(root):
        if a["status"].startswith("propost"):
            q.append(("ADR proposta", a["id"], "aceite ou rejeite (`/forge-adr`)"))
    for sp in r.get("sprints", []):
        if "planejada" in fold(sp):
            q.append(("Sprint", sp, "aprove o plano (`/forge-sprint`)"))
    for p in sorted(glob.glob(os.path.join(root, "meetings", "*.md"))):
        if re.search(r"(?mi)^\|[^\n]*\|\s*proposto\s*\|", read(p)):
            q.append(("Reunião", os.path.basename(p), "aprove, edite ou rejeite as propostas (`/forge-meeting`)"))
    return q


def render(st, notes=""):
    ph = st["fase"]
    L = ["# Status do projeto", "",
         "> Gerado por `forge-status` a partir dos arquivos do repositório. **Não edite à mão**: rode "
         "`python3 .claude/skills/forge-status/scripts/forge_status.py --write`. Anotações livres vão em `## Notas`.", "",
         f"**Projeto:** {st['projeto']}  ", f"**Fase atual:** {ph}  ",
         f"**Próximo passo:** {st['comando']}" if st["comando"] else "**Próximo passo:** nada pendente"]
    if st["proximos_passos"]:
        L += ["", "## Pendências da fase atual"] + [f"{i}. {x}" for i, x in enumerate(st["proximos_passos"], 1)]
    outras = [(p, v) for p, v in st["pendencias"].items() if v and p != ph and not st["feito"][p]]
    if outras:
        L += ["", "## Pendências das fases seguintes"]
        for p, v in outras:
            L += [f"- **{p}**: " + "; ".join(v)]
    L += ["", "| Fase | Skill | Situação |", "|---|---|---|"]
    for p in PHASES:
        sit = "concluída" if st["feito"][p] else ("**atual**" if p == ph else "pendente")
        L.append(f"| {p} | `{SKILL[p]}` | {sit} |")
    r = st["resumo"]
    L += ["", "## Resumo", f"- PRD: {r['prd']}",
          f"- ADRs: {r['adrs']['aceitas']} aceitas, {r['adrs']['propostas']} propostas, {r['adrs']['total']} no total",
          f"- Épicos: {r['epicos']['total']} " + (str(r["epicos"]["por_status"]) if r["epicos"]["total"] else ""),
          f"- Sprints: " + ("; ".join(r["sprints"]) if r["sprints"] else "nenhuma")]
    if r["cobertura"]:
        c = r["cobertura"]
        L.append(f"- Cobertura dos requisitos: {c['resultado']} ({c['cobertos']}/{c['requisitos']} requisitos, {c['casos_de_uso']} UCs)")
    rg = r.get("registros") or {}
    if any(rg.values()):
        L.append(f"- Decisões dos agentes (abertas): {rg.get('sensivel', 0)} sensível(is), {rg.get('cliente', 0)} pergunta(s) ao cliente, "
                 f"{rg.get('pre-producao', 0)} pendência(s) de pré-produção" + (" — revise com `/forge-hardening` quando quiser" if rg.get("sensivel") else ""))
    lc = r.get("lacunas") or {}
    if lc and (lc["abertas"] or lc["em_parte"]):
        L.append(f"- Lacunas no formato antigo: {lc['abertas'] + lc['em_parte']} não resolvida(s) (não bloqueiam; `/forge-purge` converte)")
    if r.get("tasks_bloqueadas"):
        L.append("- Tasks bloqueadas: " + ", ".join(r["tasks_bloqueadas"]))
    if r["repositorios_ausentes"]:
        L.append("- Repositórios de código ausentes: " + ", ".join(r["repositorios_ausentes"]))
    if notes.strip():
        L += ["", "## Notas", notes.strip()]
    return "\n".join(L) + "\n"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--project-root", default=".")
    ap.add_argument("--write", action="store_true")
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--gate")
    ap.add_argument("--fila", action="store_true", help="lista o que espera uma decisão do usuário")
    ap.add_argument("--brief", action="store_true", help="3 linhas para o hook SessionStart")
    a = ap.parse_args()
    st = compute(a.project_root)
    if a.fila:
        q = queue(os.path.abspath(a.project_root), st)
        if a.json:
            print(json.dumps([{"tipo": t, "item": i, "como": c} for t, i, c in q], ensure_ascii=False, indent=2))
        elif q:
            print("Esperando você:")
            for t, i, c in q:
                print(f"- [{t}] {i} → {c}")
        else:
            print("Nada espera decisão sua.")
        return
    if a.brief:
        n = len(st["proximos_passos"])
        lc = st["resumo"].get("lacunas") or {}
        line = f"[forge] projeto {st['projeto']} · fase {st['fase']}" + (f" · próximo: {st['comando']}" if st["comando"] else "")
        extra = []
        if st["proximos_passos"]:
            extra.append(f"pendência: {st['proximos_passos'][0]}" + (f" (+{n - 1})" if n > 1 else ""))
        if st["resumo"].get("tasks_bloqueadas"):
            extra.append("tasks bloqueadas: " + ", ".join(st["resumo"]["tasks_bloqueadas"]))
        nq = len(queue(os.path.abspath(a.project_root), st))
        if nq:
            extra.append(f"{nq} item(ns) esperam sua decisão: `python3 .claude/skills/forge-status/scripts/forge_status.py --fila`")
        print(line + "".join("\n[forge] " + e for e in extra))
        return
    if a.gate:
        g = a.gate.upper()
        if g not in PHASES:
            print("fase inválida:", g, file=sys.stderr); sys.exit(2)
        before = PHASES[:PHASES.index(g)]
        bad = [(p, x) for p in before if not st["feito"][p] for x in st["pendencias"][p]]
        if bad:
            print(f"Portão {g} fechado. Pendências:")
            for p, x in bad:
                print(f"- [{p}] {x}")
            sys.exit(1)
        print(f"Portão {g} aberto.")
        sys.exit(0)
    notes = ""
    sp = os.path.join(a.project_root, "STATUS.md")
    m = re.search(r"^## Notas\s*\n(.*)\Z", read(sp), re.M | re.S)
    if m:
        notes = m.group(1)
    out = json.dumps(st, ensure_ascii=False, indent=2) if a.json else render(st, notes)
    if a.write:
        open(sp, "w", encoding="utf-8").write(render(st, notes))
        print(f"STATUS.md atualizado: fase {st['fase']}")
    else:
        print(out)


if __name__ == "__main__":
    main()
