#!/usr/bin/env python3
"""Prontidão determinística de uma sprint (PASS / CONCERNS / FAIL) antes de liberá-la ao forge-run.

Uso: python3 readiness.py --sprint S03 [--project-root .] [--json]

Confere nos arquivos de sprints/Snn/: ciclo de dependências entre tasks, ordem das trilhas (de forge.toml › sprint.tracks; com
`parallel = false` uma task não depende de task de trilha posterior), ADRs citadas existentes e `Aceito`, DONE WHEN presente,
requisitos citados, placeholders não preenchidos, contrato presente e status do contrato, repositórios da trilha existentes,

tamanho da sprint (com `[sprint] max_tasks` > 0, acima dele = CONCERNS; padrão 0, sem teto)
e de cada task (bloco acima de `[sprint] max_task_kb` = CONCERNS).
FAIL bloqueia; CONCERNS o usuário aceita; PASS libera. O que depende de julgamento (cobertura de UC, contrato × escopo) continua
com a skill forge-sprint. Só usa a biblioteca padrão.
"""
import argparse, glob, json, os, re, sys, tomllib, unicodedata

CODES = {"docs": "DC", "backend": "BE", "frontend": "FE", "testes": "TS"}


def fold(s):
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn").lower()


def read(p):
    try:
        with open(p, encoding="utf-8") as f:
            return f.read()
    except OSError:
        return ""


def code_for(track):
    """Código de duas letras da trilha nos IDs `Snn-XX-nn`: fixos para as quatro padrão; demais, iniciais das palavras (exames-agent → EA)."""
    if track in CODES:
        return CODES[track]
    words = [w for w in re.split(r"[-_ ]+", track) if w]
    return (("".join(w[0] for w in words) if len(words) > 1 else track[:2]) + "XX")[:2].upper()


def parse_tasks(sdir, sprint):
    out = []
    for p in sorted(glob.glob(os.path.join(sdir, "*.md"))):
        if os.path.basename(p) in ("README.md", "metricas.md") or "contrato" in os.path.basename(p):
            continue
        for blk in re.split(r"(?m)^(?=## S\d{2}-[A-Z]{2}-\d+)", read(p)):
            m = re.match(r"## (S\d{2}-([A-Z]{2})-\d+)", blk)
            if not m:
                continue
            f = {}
            for row in re.finditer(r"(?m)^\|\s*([^|\n]+?)\s*\|\s*([^|\n]*?)\s*\|\s*$", blk):
                f[fold(row.group(1))] = row.group(2)
            out.append({"id": m.group(1), "code": m.group(2), "campos": f, "texto": blk, "arquivo": os.path.basename(p)})
    return out


def find_cycle(graph):
    state, stack = {}, []

    def dfs(n):
        state[n] = 1
        stack.append(n)
        for d in graph.get(n, []):
            if d not in graph:
                continue
            if state.get(d) == 1:
                return stack[stack.index(d):] + [d]
            if state.get(d) is None:
                c = dfs(d)
                if c:
                    return c
        stack.pop()
        state[n] = 2
        return None

    for n in graph:
        if state.get(n) is None:
            c = dfs(n)
            if c:
                return c
    return None


def contract_closed(readme):
    """O README diz que o contrato está fechado? Aceita `Contrato: … (fechado)`; recusa `não fechado`, `ainda não está fechado`, `rascunho`."""
    for line in fold(readme).splitlines():
        if "contrato" in line:
            m = re.search(r"contrato[^\n]*", line)
            seg = m.group(0)
            if re.search(r"(nao|sem)\b[^\n]{0,20}fechad|rascunho|aberto", seg):
                continue
            if "fechad" in seg:
                return True
    return False


def check(root, sprint):
    root = os.path.abspath(root)
    sdir = os.path.join(root, "sprints", sprint)
    res = []
    add = lambda lvl, t: res.append((lvl, t))
    try:
        cfg = tomllib.loads(read(os.path.join(root, "forge.toml")))
    except tomllib.TOMLDecodeError:
        cfg = {}
    tracks = cfg.get("sprint", {}).get("tracks", ["docs", "backend", "frontend"])
    parallel = bool(cfg.get("sprint", {}).get("parallel", False))
    order = {code_for(t): i for i, t in enumerate(tracks)}
    tasks = parse_tasks(sdir, sprint)
    if not tasks:
        return [("FAIL", f"nenhuma task encontrada em sprints/{sprint}/")]
    ids = {t["id"] for t in tasks}
    # ciclo e ordem
    graph, bad_order = {}, []
    for t in tasks:
        closing = "roda por ultimo" in fold(t["texto"].splitlines()[0])  # task final de fechamento depende de todas por definição
        deps = [d for d in re.findall(r"S\d{2}-[A-Z]{2}-\d+", t["campos"].get("depende de", "")) if d != t["id"]]
        graph[t["id"]] = deps
        for d in deps:
            dep = next((x for x in tasks if x["id"] == d), None)
            external = "externo" in fold(t["campos"].get("status", "")) or (dep and "externo" in fold(dep["campos"].get("status", "")))
            if dep and not parallel and not closing and not external and order.get(dep["code"], 0) > order.get(t["code"], 0):
                bad_order.append(f"{t['id']} depende de {d} (trilha posterior)")
            if d not in ids:
                add("CONCERNS", f"{t['id']} depende de {d}, que não existe nesta sprint")
    cyc = find_cycle(graph)
    add("FAIL" if cyc else "PASS", ("ciclo de dependências: " + " → ".join(cyc)) if cyc else "dependências sem ciclo")
    if bad_order:
        add("FAIL", "ordem das trilhas violada: " + "; ".join(bad_order[:6]) + (f" (+{len(bad_order) - 6})" if len(bad_order) > 6 else ""))
    else:
        add("PASS", "ordem das trilhas respeitada")
    # ADRs
    adr_status = {}
    for p in glob.glob(os.path.join(root, "decisions", "ADR-*.md")):
        m = re.search(r"\*\*Status:\*\*\s*([^\n·|]+)", read(p)[:3000])
        adr_status[re.match(r"ADR-\d{3}", os.path.basename(p)).group(0)] = fold(m.group(1)) if m else "?"
    cited = {}
    for t in tasks:
        for a in re.findall(r"ADR-\d{3}", t["campos"].get("adrs", "")):
            cited.setdefault(a, []).append(t["id"])
    missing = [a for a in cited if a not in adr_status]
    notacc = [f"{a} ({adr_status[a].split(' ')[0]})" for a in cited if a in adr_status and not adr_status[a].startswith("aceit")]
    if missing:
        add("FAIL", "ADRs citadas que não existem: " + ", ".join(missing))
    if notacc:
        add("FAIL", "ADRs citadas que não estão `Aceito`: " + ", ".join(notacc))
    if not missing and not notacc:
        add("PASS", f"{len(cited)} ADR(s) citada(s), todas `Aceito`")
    # conteúdo das tasks
    nodone = [t["id"] for t in tasks if "done when" not in fold(t["texto"])]
    add("FAIL" if nodone else "PASS", ("tasks sem DONE WHEN: " + ", ".join(nodone[:8])) if nodone else "toda task tem DONE WHEN")
    norf = [t["id"] for t in tasks if not re.search(r"\bRN?F-\d+|\bRNF-\d+|\bRN-\d+|n/a|nao se aplica", fold(t["campos"].get("requisitos", "")).replace("rf-", "RF-") + " " + t["campos"].get("requisitos", ""))]
    if norf:
        add("CONCERNS", f"{len(norf)} task(s) sem requisito (RF/RNF/RN) citado: " + ", ".join(norf[:8]) + ("…" if len(norf) > 8 else ""))
    ph = [t["id"] for t in tasks if re.search(r"\[A PREENCHER\]|\{[^}\n]{2,40}\}", t["texto"])]
    if ph:
        add("CONCERNS", f"{len(ph)} task(s) com placeholder não preenchido ([A PREENCHER] ou {{…}}): " + ", ".join(ph[:8]) + ("…" if len(ph) > 8 else ""))
    # contrato
    readme = read(os.path.join(sdir, "README.md"))
    contr = glob.glob(os.path.join(sdir, "contrato*"))
    if cfg.get("sprint", {}).get("contract_format") == "nenhum":
        add("PASS", "sem contrato entre trilhas (`contract_format = \"nenhum\"`)")
    elif not contr:
        add("FAIL", "contrato ausente (sprints/%s/contrato*)" % sprint)
    elif not contract_closed(readme):
        add("CONCERNS", "contrato ainda não está `fechado` no README da sprint")
    else:
        add("PASS", "contrato fechado")
    # repositórios
    parent = os.path.dirname(root)
    repo_of = {t: r.get("name") for r in cfg.get("repos", []) for t in r.get("tracks", [r.get("id")])}
    dir_of = {r.get("name"): (os.path.join(root, r["path"]) if r.get("path") else os.path.join(parent, r.get("name") or "")) for r in cfg.get("repos", [])}
    absent = sorted({n for t, n in repo_of.items() if n and not os.path.isdir(dir_of.get(n, ""))})
    add("FAIL" if absent else "PASS", ("repositórios ausentes: " + ", ".join(absent)) if absent else "repositórios das trilhas existem")
    # lacunas não entram mais na prontidão (0.26: o forge decide e registra; nada bloqueia a sprint)
    size_check(cfg, tasks, add)
    task_size_check(cfg, tasks, add)
    design_checks(cfg, tasks, graph, parent, repo_of, add, root, dir_of)
    ux_wanted = bool([t for t in tasks if surfaces(t)]) or bool(re.search(r"(?i)\bUX:\s*sim\b", readme))
    ux_checks(cfg, ux_wanted, parent, repo_of, add, root, dir_of)
    return res


def size_check(cfg, tasks, add):
    """Teto de tasks planejadas (`forge.toml › [sprint] max_tasks`, padrão 20; 0 desliga). Não contam correções, externas e o fechamento."""
    try:
        cap = int(cfg.get("sprint", {}).get("max_tasks", 0))  # 0 (padrão, 0.27): sem teto; o MVP cabe em até 2 sprints longas
    except (TypeError, ValueError):
        cap = 20
    planned = [t for t in tasks if not re.search(r"correcao", fold(t["texto"].splitlines()[0])) and "revisao" not in fold(t["campos"].get("origem", ""))
               and "externo" not in fold(t["campos"].get("status", "")) and "roda por ultimo" not in fold(t["texto"].splitlines()[0])]
    if cap <= 0:
        return
    if len(planned) > cap:
        add("CONCERNS", f"{len(planned)} tasks planejadas, acima do teto de {cap} (`[sprint] max_tasks`): divida o escopo em duas sprints; "
            "uma parada perto do fim prende tudo o que já foi feito sem PR")
    else:
        add("PASS", f"{len(planned)} tasks planejadas (teto {cap})")


def task_size_check(cfg, tasks, add):
    """Bloco de task acima de `[sprint] max_task_kb` (padrão 3; 0 desliga) = CONCERNS: texto copiado de UC/contrato ou duas tasks."""
    try:
        kb = float(cfg.get("sprint", {}).get("max_task_kb", 3))
    except (TypeError, ValueError):
        kb = 3.0
    if kb <= 0:
        return
    big = [f"{t['id']} ({len(t['texto'].encode('utf-8')) / 1024:.1f} KB)" for t in tasks if len(t["texto"].encode("utf-8")) > kb * 1024]
    if big:
        add("CONCERNS", f"{len(big)} task(s) com bloco acima de {kb:g} KB (`[sprint] max_task_kb`): cite UC, contrato e ADR pelo ID em vez de "
            "copiar o texto e deixe no DONE WHEN só o que vai além dos critérios do UC: " + ", ".join(big[:8]) + ("…" if len(big) > 8 else ""))


def surfaces(t):
    v = t["campos"].get("telas", "")
    out = [s.strip(" `") for s in re.split(r"[,;]", v) if s.strip(" `")]
    return [s for s in out if fold(s) not in ("nenhum", "nenhuma", "n/a", "-", "—", "nao se aplica") and not s.startswith("{")]


def design_checks(cfg, tasks, graph, parent, repo_of, add, root, dir_of=None):
    """Sprint com telas (campo `Telas`, OpenPencil): task de desenho, dependência dela e pré-requisitos da etapa UX."""
    with_screens = [t for t in tasks if surfaces(t)]
    design = cfg.get("design", {})
    if not with_screens or design.get("tool", "open-pencil") not in ("open-pencil", "claude-design") or "design" not in cfg:
        return
    drawing = [t for t in with_screens if fold(t["texto"].splitlines()[0]).split("—", 1)[-1].strip().startswith("desenhar telas")]
    drawn = {fold(s) for t in drawing for s in surfaces(t)}
    if not drawing:
        add("CONCERNS", "há tasks com `Telas` mas nenhuma task **Desenhar telas** (forge-design) nesta sprint: "
            + ", ".join(t["id"] for t in with_screens[:6]))
    else:
        def reach(a, seen=None):
            seen = seen or set()
            for d in graph.get(a, []):
                if d not in seen:
                    seen.add(d)
                    reach(d, seen)
            return seen
        ids = {t["id"] for t in drawing}
        bad = [t["id"] for t in with_screens if t not in drawing and not (reach(t["id"]) & ids)]
        missing = sorted({s for t in with_screens if t not in drawing for s in surfaces(t) if fold(s) not in drawn})
        if bad:
            add("CONCERNS", "tasks de tela que não dependem da task de desenho: " + ", ".join(bad[:8]))
        if missing:
            add("CONCERNS", "superfícies citadas que nenhuma task de desenho cobre: " + ", ".join(missing[:8]))
        if not bad and not missing:
            add("PASS", f"{len(drawing)} task(s) de desenho cobrem as {len(drawn)} superfície(s) das tasks de tela")


def ux_checks(cfg, wanted, parent, repo_of, add, root, dir_of=None):
    """Pré-requisitos da etapa de UX quando ela vai rodar: `[ux] mode = sempre`, ou `auto` com telas ou `UX: sim` no README."""
    mode = cfg.get("ux", {}).get("mode", "auto") if "ux" in cfg else "nunca"
    if mode == "nunca" or (mode == "auto" and not wanted):
        return
    if cfg.get("ux", {}).get("driver") == "jogo":
        gd = cfg["ux"].get("game_driver", "")
        add("PASS" if gd else "CONCERNS", f"etapa UX no jogo pelo driver `{gd}`" if gd else "etapa UX no jogo sem `[ux] game_driver`: o operador não tem como agir na janela")
        if not cfg["ux"].get("start") and not cfg["ux"].get("ready_cmd"):
            add("CONCERNS", "etapa UX no jogo sem `[ux] start` nem `ready_cmd`: o operador não sabe abrir o jogo")
        return
    fe = repo_of.get("frontend")
    fe_dir = (dir_of or {}).get(fe) or (os.path.join(parent, fe) if fe else "")
    pkg = read(os.path.join(fe_dir, "package.json")) if fe else ""
    if fe and os.path.isdir(fe_dir) and not re.search(r'"(playwright|@playwright/test)"\s*:', pkg):
        add("CONCERNS", f"etapa UX prevista (`[ux] mode = {mode}`), mas {fe} não tem Playwright no package.json: o operador fictício não roda")
    else:
        add("PASS", f"etapa UX prevista (`[ux] mode = {mode}`) com Playwright no frontend")
    ux = cfg.get("ux", {})
    if not ux.get("start") and not ux.get("app_url"):
        add("CONCERNS", "etapa UX sem `[ux] start` nem `app_url`: o operador não sabe subir o app (a etapa vai parar para perguntar)")
    acc = ux.get("test_accounts", "")
    accs = [x for x in ([acc] if isinstance(acc, str) else list(acc)) if x]
    missing = [x for x in accs if not os.path.isfile(os.path.normpath(os.path.join(root, x)))]
    if not accs:
        add("CONCERNS", "etapa UX sem `[ux] test_accounts`: se o app tem login, o operador não entra (ignore se não houver login)")
    elif missing:
        add("CONCERNS", "`[ux] test_accounts` aponta para arquivo que não existe: " + ", ".join(missing))


def verdict(res):
    levels = [l for l, _ in res]
    return "FAIL" if "FAIL" in levels else "CONCERNS" if "CONCERNS" in levels else "PASS"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--sprint", required=True)
    ap.add_argument("--project-root", default=".")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    res = check(a.project_root, a.sprint)
    v = verdict(res)
    if a.json:
        print(json.dumps({"veredito": v, "itens": [{"nivel": l, "texto": t} for l, t in res]}, ensure_ascii=False, indent=2))
    else:
        print(f"Prontidão {a.sprint}: {v}")
        for l, t in res:
            print(f"- [{l}] {t}")
    sys.exit(1 if v == "FAIL" else 0)


if __name__ == "__main__":
    main()
