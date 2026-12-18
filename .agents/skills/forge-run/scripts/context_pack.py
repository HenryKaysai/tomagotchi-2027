#!/usr/bin/env python3
"""Monta o pacote de contexto de UMA task, para ser entregue a um subagente (ou lido pelo executor).

Uso: python3 context_pack.py --sprint S01 --task S01-BE-02 [--project-root .] [--max-kb 40] [--adr-full] [--out ARQUIVO]

O pacote reúne, sem ler o repositório inteiro: o bloco da task, o objetivo e o escopo da sprint, os UCs citados (só o trecho
de cada um), os requisitos do PRD, a seção Decisão das ADRs citadas (`--adr-full`: a ADR inteira), o contrato, as lições da
sprint, o CLAUDE.md do repositório alvo (o do docs só em task de docs) e os arquivos da tabela `## Regras sob demanda` dele
cujas palavras-chave aparecem na task, as armadilhas de `docs/armadilhas.md` (seção do repositório e `## Todos…`), as lacunas que
citam a task (só as abertas), as lacunas aceitas e as decisões provisórias da sprint e os achados das revisões das tasks de que ela depende,
os arquivos prováveis (pelo git log dos commits que citam as dependências, a origem e os UCs) e a passagem de um subagente
anterior da mesma task (`handoff-<task>.md`). Grava em `_bmad-output/forge/<sprint>/pack-<task>.md`.
Seções menos importantes são encurtadas para caber em --max-kb. Só usa a biblioteca padrão.
"""
import argparse, glob, json, os, re, sys, tomllib

HERE_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE_DIR)
import next_tasks  # noqa: E402

TRACK_BY_CODE = {"DC": "docs", "BE": "backend", "FE": "frontend", "TS": "testes"}


def fold_ascii(s):
    import unicodedata
    return "".join(c for c in unicodedata.normalize("NFKD", s.lower()) if not unicodedata.combining(c)).strip()


def slug_of(s):
    """Mesmo nome de arquivo que o tools/design/draw.py dá à superfície."""
    s = fold_ascii(s)
    return re.sub(r"[\s_]+", "-", re.sub(r"[^\w\- ]+", "", s).strip()) or "tela"


def title_of(blk):
    m = re.match(r"\s*#+\s*\S+\s*[—-]\s*(.+)", blk or "")
    return m.group(1).strip() if m else ""


def read(p):
    try:
        with open(p, encoding="utf-8") as f:
            return f.read()
    except OSError:
        return ""


def find_task(sdir, sprint, task):
    for p in sorted(glob.glob(os.path.join(sdir, "*.md"))):
        if os.path.basename(p) in ("README.md", "metricas.md"):
            continue
        parts = re.split(r"(?m)^(?=## " + re.escape(sprint) + r"-[A-Z]{2}-\d+)", read(p))
        for blk in parts:
            if re.match(r"## " + re.escape(task) + r"\b", blk):
                return os.path.basename(p), blk.rstrip() + "\n"
    return None, None


def field(blk, name):
    m = re.search(r"\|\s*" + name + r"\s*\|\s*([^\n]*?)\s*\|\s*$", blk, re.M)
    return m.group(1).strip() if m else ""


def section(text, heading_rx):
    m = re.search(heading_rx, text, re.M)
    if not m:
        return ""
    level = len(re.match(r"#+", m.group(0)).group(0))
    rest = text[m.start():]
    nxt = re.search(r"(?m)^#{1,%d}\s" % level, rest[len(m.group(0)):])
    return rest[: len(m.group(0)) + nxt.start()] if nxt else rest


def gap_closed(row):
    """Lacuna fechada pela última coluna (Status ou Situação): resolvida, decidida, descartada, encerrada…"""
    cells = [c.strip() for c in row.strip().strip("|").split("|") if c.strip()]
    return bool(cells) and bool(re.match(r"^\W*(resolvid|descartad|cancelad|fechad|decidid|aprovad|encerrad|sem objeto|risco aceito)", fold_ascii(cells[-1])))


def adr_text(text, full=False):
    """Só o título, o status e a seção Decisão da ADR (o resto fica no arquivo, citado no índice do pacote)."""
    if full or not text:
        return clip(text, 6000)
    head = "\n".join(l for l in text.splitlines()[:6] if l.startswith(("#", ">")))
    dec = section(text, r"(?mi)^#{2,3}\s+(Decis[ãa]o|Decision)\b.*$")
    if not dec:
        return clip(text, 3000)
    return head + "\n\n" + clip(dec, 3000) + "\n\n_(Contexto, opções e consequências: no arquivo da ADR.)_"


NO_SCREEN = ("", "nenhum", "nenhuma", "n/a", "-", "—", "nao se aplica")


def surfaces(blk):
    """Superfícies do campo `Telas` da task."""
    return [s for s in (x.strip(" `") for x in re.split(r"[,;\n]", field(blk or "", "Telas"))) if fold_ascii(s) not in NO_SCREEN]


def screen_rows(root, names):
    """Linhas de design/telas.md das superfícies (`lista-do-dia` e `Lista do dia` são a mesma)."""
    norm = lambda s: re.sub(r"[-_\s]+", " ", fold_ascii(s))
    return [l for l in read(os.path.join(root, "design", "telas.md")).splitlines() if l.startswith("|") and any(norm(s) in norm(l) for s in names)]


def repo_id(cfg, ref):
    """Id do repositório no forge.toml a partir do id, do nome ou do caminho (`../acme-backend`); "" se não é um deles."""
    ref = str(ref or "").strip("` ")
    ids = {r.get("id") for r in cfg.get("repos", [])}
    if ref in ids:
        return ref
    base = os.path.basename(os.path.normpath(ref)) if ref else ""
    return next((r.get("id", "") for r in cfg.get("repos", []) if base and base in (r.get("name"), r.get("path"))), "")


def repo_path(cfg, root, ref):
    """Pasta do repositório (id, nome ou caminho); "" se não está no forge.toml."""
    rid = repo_id(cfg, ref)
    r = next((r for r in cfg.get("repos", []) if rid and r.get("id") == rid), None)
    if not r:
        return ""
    return os.path.normpath(os.path.join(root, r["path"]) if r.get("path") else os.path.join(os.path.dirname(os.path.abspath(root)), r.get("name") or rid))


def track_by_code(cfg, code):
    """Trilha de um código de task (`EA` → `exames-agent`), pelos nomes em sprint.tracks e em [[repos]]."""
    if code in TRACK_BY_CODE:
        return TRACK_BY_CODE[code]
    names = list((cfg.get("sprint") or {}).get("tracks", [])) + [t for r in cfg.get("repos", []) for t in r.get("tracks", [])]
    return next((t for t in names if next_tasks.code_for(t) == code), code.lower())


def resolve_repo(cfg, root, sprint, task, blk):
    """(trilha, nome do repositório de código ou "", pasta dele, id em forge.toml) da task; docs sem campo Repositório = ""."""
    code = re.match(rf"{re.escape(sprint)}-([A-Z]{{2}})-", task).group(1)
    track = track_by_code(cfg, code)
    repo_field = field(blk, "Repositório")
    repo = ""
    for r in cfg.get("repos", []):
        if track in r.get("tracks", []) or r.get("id") == track:
            repo = repo or r.get("name", "")
    if track == "docs":
        repo = ""
    if repo_field and re.fullmatch(r"[\w.-]+", repo_field.strip("` ")) and not repo_field.lower().startswith(("padr", "{")):
        repo = repo_field.strip("` ")
        known = repo_id(cfg, repo)  # aceita o id (`backend`) além do nome
        if known:
            repo = next(r for r in cfg["repos"] if r.get("id") == known).get("name") or known
        elif repo in (os.path.basename(root), "docs"):
            repo = ""
    dir_of = {r.get("name", ""): (os.path.join(root, r["path"]) if r.get("path") else os.path.join(os.path.dirname(root), r.get("name", "")))
              for r in cfg.get("repos", [])}
    rdir = dir_of.get(repo, os.path.join(os.path.dirname(root), repo)) if repo else root
    rid = next((r.get("id") for r in cfg.get("repos", []) if r.get("name") == repo or r.get("id") == repo), "")
    return track, repo, rdir, rid


MAX_TRAPS = 10


def traps(root, names):
    """Itens de `docs/armadilhas.md` das seções `## Todos…` e `## <repositório>` (nome ou id), até MAX_TRAPS por seção."""
    text = read(os.path.join(root, "docs", "armadilhas.md"))
    out = []
    want = {fold_ascii(n) for n in names if n}
    for m in re.finditer(r"(?m)^##\s+(.+?)\s*$", text):
        title = fold_ascii(m.group(1))
        if not (title.startswith("todos") or title.strip("` ") in want):
            continue
        body = section(text, r"(?m)^" + re.escape(m.group(0).strip()) + r"\s*$")
        items = [l for l in body.splitlines()[1:] if re.match(r"\s*[-*]\s+\S", l)][:MAX_TRAPS]
        if items:
            out.append(f"**{m.group(1).strip()}**\n" + "\n".join(items))
    return "\n\n".join(out)


def rules_on_demand(claude_text, repo_dir, task_text):
    """Arquivos da tabela `## Regras sob demanda` do CLAUDE.md cujas palavras-chave aparecem na task (ou marcados `sempre`)."""
    sec = section(claude_text, r"(?mi)^##\s+Regras sob demanda.*$")
    hay = fold_ascii(task_text)
    found = []
    for row in re.finditer(r"(?m)^\|\s*`?([^|`\n]+\.md)`?\s*\|\s*([^|\n]*)\|", sec):
        rel, keys = row.group(1).strip(), [fold_ascii(k) for k in re.split(r"[,;]", row.group(2)) if k.strip()]
        if any(k == "sempre" or (k and k in hay) for k in keys):
            found.append((rel, read(os.path.join(repo_dir, rel))))
    return found


def likely_files(rdir, ids, limit=20):
    """Arquivos alterados pelos commits que citam os IDs (tasks de que esta depende, task de origem, a própria task, UCs), do
    mais tocado ao menos; só os que ainda existem. Poupa o subagente de procurar onde mexer."""
    import collections, subprocess
    count = collections.Counter()
    for i in ids:
        try:
            r = subprocess.run(["git", "-C", rdir, "log", "-n", "40", "--name-only", "--pretty=format:", "-F", f"--grep={i}"],
                               capture_output=True, text=True, timeout=20)
        except (OSError, subprocess.SubprocessError):
            return []
        for f in r.stdout.splitlines():
            f = f.strip()
            if f and os.path.isfile(os.path.join(rdir, f)):
                count[f] += 1
    return [f for f, _ in count.most_common(limit)]


def clip(text, limit):
    b = text.encode("utf-8")
    if len(b) <= limit:
        return text
    return b[:limit].decode("utf-8", "ignore").rstrip() + "\n\n[... cortado para caber no pacote; leia o arquivo original se precisar do resto]\n"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--sprint", required=True)
    ap.add_argument("--task", required=True)
    ap.add_argument("--project-root", default=".")
    ap.add_argument("--max-kb", type=int, default=40)
    ap.add_argument("--adr-full", action="store_true", help="ADR inteira em vez de só a seção Decisão")
    ap.add_argument("--out")
    a = ap.parse_args()
    root = os.path.abspath(a.project_root)
    sdir = os.path.join(root, "sprints", a.sprint)
    fname, blk = find_task(sdir, a.sprint, a.task)
    if not blk:
        sys.exit(f"task {a.task} não encontrada em sprints/{a.sprint}/")
    cfg = tomllib.loads(read(os.path.join(root, "forge.toml")) or "") if os.path.exists(os.path.join(root, "forge.toml")) else {}
    uc_ids = sorted(set(re.findall(r"UC-\d{2}\.\d{2}", field(blk, r"Épico / UC") + " " + field(blk, "UC"))))
    req_ids = sorted(set(re.findall(r"\b(?:RF|RNF)-\d{3}\b|\bRN-\d{2}\b", field(blk, "Requisitos"))))
    adr_ids = sorted(set(re.findall(r"ADR-\d{3}", field(blk, "ADRs"))))
    deps = sorted(set(re.findall(r"S\d{2}-[A-Z]{2}-\d+", field(blk, "Depende de"))))
    origin = sorted(set(re.findall(r"S\d{2}-[A-Z]{2}-\d+", field(blk, "Origem") + " " + title_of(blk))) - {a.task})
    track, repo, _, rid = resolve_repo(cfg, root, a.sprint, a.task, blk)
    repo_field = field(blk, "Repositório")
    absent, parts = [], []

    def add(title, body, prio, source=""):
        if body and body.strip():
            parts.append([title, body.strip() + "\n", prio, source])
        else:
            absent.append(title + (f" ({source})" if source else ""))

    add(f"Task {a.task}", blk, 0, f"sprints/{a.sprint}/{fname}")
    handoff = read(os.path.join(root, "_bmad-output", "forge", a.sprint, f"handoff-{a.task}.md"))
    if handoff.strip():
        add("Passagem do subagente anterior (continue daqui; não refaça o que já foi commitado)", clip(handoff, 8000), 0,
            f"_bmad-output/forge/{a.sprint}/handoff-{a.task}.md")
    _, _, rdir0, _ = resolve_repo(cfg, root, a.sprint, a.task, blk)
    if os.path.isdir(os.path.join(rdir0, ".git")) or os.path.isfile(os.path.join(rdir0, ".git")):
        lf = likely_files(rdir0, deps + origin + [a.task] + uc_ids)
        if lf:
            add("Arquivos prováveis (alterados pelos commits das dependências, da origem e dos mesmos UCs; comece por eles antes de procurar)",
                "\n".join(f"- `{f}`" for f in lf), 1, f"git log de {os.path.basename(rdir0)}")
        import cerebro  # aqui, e não no topo: o cerebro importa este módulo
        if rid and cerebro.enabled(cfg):
            add("Cérebro do projeto: onde mexer", cerebro.pack_section(root, rid, rdir0, " ".join([title_of(blk), blk]), lf), 1, f"cerebro.py e docs/cerebro/{rid}.json")
    tcfg = cfg.get("tests", {}) if isinstance(cfg.get("tests"), dict) else {}
    if rid and isinstance(tcfg.get(rid), dict) and any(tcfg[rid].get(k) for k in ("fast", "db", "focused")):
        flt = field(blk, "Teste focado").strip("` ") or "<filtro da área da task>"
        s = "python3 .claude/skills/forge-run/scripts/suite.py"
        parts.append(["Testes nesta máquina (forge.toml › [tests])", "\n".join([
            f"- Verifique a task **só com os testes focados**: `{s} --repo {rid} focused --filter \"{flt}\"` (também em cada ciclo de correção).",
            f"- **Não rode a suíte completa com banco** (`{s} --repo {rid} db`): ela roda uma vez no fim da trilha, pelo orquestrador, "
            "e só uma por vez na máquina (o script espera a trava). Saída 4 = trava ocupada por tempo demais: é parada.",
            "- Rode os testes sempre pelo `suite.py` (ele aplica a prioridade baixa e o limite de paralelismo); nunca chame o executor direto "
            "com mais paralelismo. Saída 3 = não configurado: use o comando do `CLAUDE.md` do repositório.",
        ]) + "\n", 0, "forge.toml"])
    sr = read(os.path.join(sdir, "README.md"))
    add("Sprint: objetivo e escopo", "\n".join(filter(None, [section(sr, r"(?m)^## Objetivo.*$"), section(sr, r"(?m)^## Escopo.*$"),
                                                              section(sr, r"(?m)^## Decisões aplicáveis.*$")])), 1, f"sprints/{a.sprint}/README.md")
    epics = {p: read(p) for p in glob.glob(os.path.join(root, "epics", "EP-*", "README.md"))}
    ucs = []
    for uc in uc_ids:
        for p, t in epics.items():
            s = section(t, r"(?m)^#{2,4}\s+" + re.escape(uc) + r"\b.*$")
            if s:
                ucs.append(s.strip())
                break
    add("Casos de uso citados", "\n\n".join(ucs), 1, ", ".join(uc_ids))
    prd = read(os.path.join(root, "docs", "produto", "prd.md"))
    rows = [l for l in prd.splitlines() if any(re.match(r"\|\s*" + re.escape(r) + r"\s*\|", l) for r in req_ids)]
    add("Requisitos do PRD citados", "| ID | ... |\n|---|---|\n" + "\n".join(rows) if rows else "", 1, ", ".join(req_ids))
    for adr in adr_ids:
        p = (glob.glob(os.path.join(root, "decisions", adr + "-*.md")) or [""])[0]
        add(adr, adr_text(read(p), a.adr_full), 2, os.path.relpath(p, root) if p else adr)
    for p in sorted(glob.glob(os.path.join(sdir, "contrato*"))):
        add("Contrato da sprint", clip(read(p), 40000), 1, os.path.relpath(p, root))
    telas = surfaces(blk)
    if telas:
        desenho = bool(re.match(r"(?i)\s*desenhar telas", title_of(blk)))
        idx = screen_rows(root, telas)
        lines = ["Superfícies: " + ", ".join(telas), "",
                 "Esta é a task de **desenho**: rode `forge-design` (uma tela por superfície no Claude Design, índice em `design/telas.md`)."
                 if desenho else "Implemente a partir da tela de cada superfície no Claude Design (`read_artifact` com o link abaixo): "
                 "estrutura, textos e estados, na arquitetura e com os componentes do app. Sem validação visual: diferença de pixel não é defeito.",
                 ""] + (idx or ["(nenhuma linha em design/telas.md para estas superfícies: implemente pelo UC e pelo DESIGN.md e anote)"])
        add("Telas desta task (Claude Design)", "\n".join(lines), 1, "design/telas.md")
        for rel, lim in (("design/ux/DESIGN.md", 8000), ("design/ux/EXPERIENCE.md", 8000)):
            add(f"Design: {rel}", clip(read(os.path.join(root, rel)), lim), 2, rel)
    if track == "docs":
        dtext = read(os.path.join(root, "CLAUDE.md"))
        add("CLAUDE.md do repositório de documentação", clip(dtext, 6000), 2, "CLAUDE.md")
        for rel, body in rules_on_demand(dtext, root, blk):
            add(f"Regra sob demanda: {rel}", clip(body, 6000), 1, rel)
    lessons = section(sr, r"(?m)^## Lições da sprint.*$")
    if re.search(r"(?m)^\s*[-*|]\s*\S", lessons.split("\n", 1)[-1] if lessons else ""):
        add("Lições da sprint (erros já achados pelas revisões: não repita)", lessons, 0, f"sprints/{a.sprint}/README.md")
    dir_of = {r.get("name", ""): (os.path.join(root, r["path"]) if r.get("path") else os.path.join(os.path.dirname(root), r.get("name", "")))
              for r in cfg.get("repos", [])}
    trap_text = traps(root, [repo, rid] if repo else ["docs", "documentação", "documentacao"])
    if trap_text:
        add("Armadilhas conhecidas (confira o diff contra elas antes do commit)", trap_text, 0, "docs/armadilhas.md")
    if track != "docs":
        own = read(os.path.join(os.path.dirname(HERE_DIR), "references", "autorrevisao.md"))
        if own:
            add("Autorrevisão antes do commit (critérios da revisão)", own, 0, "forge-run/references/autorrevisao.md")
    if repo and not (track == "docs" and not repo_field):
        rd = dir_of.get(repo, os.path.join(os.path.dirname(root), repo))
        ctext = read(os.path.join(rd, "CLAUDE.md"))
        add(f"CLAUDE.md do repositório de código ({repo})", clip(ctext, 6000), 2, os.path.relpath(os.path.join(rd, "CLAUDE.md"), root))
        for rel, body in rules_on_demand(ctext, rd, blk):
            add(f"Regra sob demanda: {rel}", clip(body, 6000), 1, os.path.relpath(os.path.join(rd, rel), root))
    elif track == "docs":
        # task de docs sem campo Repositório: pode escrever em qualquer repositório de código; leve as regras de todos
        for r in cfg.get("repos", []):
            n = r.get("name", "")
            rd = dir_of.get(n, os.path.join(os.path.dirname(root), n))
            add(f"CLAUDE.md do repositório de código ({n}) — a task pode escrever aqui", clip(read(os.path.join(rd, "CLAUDE.md")), 6000), 2, os.path.relpath(os.path.join(rd, "CLAUDE.md"), root))
    keys = [re.compile(re.escape(k) + r"(?![\d.])") for k in uc_ids + req_ids + adr_ids + [a.task]]
    lac = [l for l in read(os.path.join(root, "docs", "lacunas.md")).splitlines()
           if re.match(r"\|\s*(?:<a[^>]*>\s*</a>\s*)?\**\[?LAC-\d+", l) and not gap_closed(l) and any(k.search(l) for k in keys)]
    if os.path.exists(os.path.join(root, "docs", "lacunas.md")):  # só projeto antigo, até o /forge-purge
        add("Lacunas abertas relacionadas", "\n".join(lac), 3, "docs/lacunas.md")
    for fname, title in (("decisoes-sensiveis.md", "Decisões sensíveis já tomadas nesta sprint (siga-as)"),
                         ("perguntas-ao-cliente.md", "Perguntas ao cliente já respondidas pelo agente nesta sprint (siga-as)")):
        rows = [l for l in read(os.path.join(root, "docs", fname)).splitlines()
                if re.match(r"\|\s*(DS|PC)-\d+", l) and (f"| {a.sprint}" in l or any(k.search(l) for k in keys))]
        add(title, "\n".join(rows[-30:]), 2, f"docs/{fname}")
    gaps = "\n".join(filter(None, [section(sr, r"(?m)^## Lacunas aceitas.*$"), section(sr, r"(?m)^## Decisões provisórias.*$")]))
    if re.search(r"LAC-\d+", gaps):
        add("Lacunas aceitas e decisões provisórias da sprint (siga os padrões já adotados)", gaps, 1, f"sprints/{a.sprint}/README.md")
    for d in deps:
        rp = os.path.join(sdir, "revisoes", d + ".md")
        add(f"Achados da revisão de {d} (dependência)", clip(section(read(rp), r"(?m)^## Achados.*$"), 4000), 2, os.path.relpath(rp, root))
    limit = a.max_kb * 1024
    total = sum(len(p[1].encode("utf-8")) for p in parts)
    if total > limit:  # encurta primeiro o que tem menor prioridade (maior número)
        for prio in (3, 2, 1):
            for p in parts:
                if p[2] == prio and total > limit:
                    new = clip(p[1], max(2000, len(p[1].encode("utf-8")) // 3))
                    total -= len(p[1].encode("utf-8")) - len(new.encode("utf-8"))
                    p[1] = new
    head = [f"# Pacote de contexto — {a.task}", "",
            f"> Sprint **{a.sprint}** · trilha **{track}** · repositório de código: `{repo or 'a definir'}` · gerado por `forge-run/scripts/context_pack.py`.",
            "> Este pacote é tudo o que você precisa para implementar **esta task**. Não amplie o escopo. Faça do jeito correto desde o "
            "começo. Só pare (devolva em `duvidas`, sem implementar aquela parte) por pergunta que muda o formato do produto, cobrança real ou segredo.",
            "> Falta de documento, tema jurídico, LGPD, segurança ou custo: **decida e siga**. Tema sensível: pesquise com a skill "
            "`forge-deep-recon`, implemente o que ela mostrar ser o certo e devolva em `sensiveis` (funcionalidade, decisao, porque, fonte, "
            "reverter); o que só o cliente responde, adote a opção mais provável e devolva em `cliente`; o que só advogado ou custo "
            "aprovado resolve, em `pre_producao`. Nunca crie bloqueio no código por esses temas: no máximo atrás de `ENFORCE_COMPLIANCE`.", "", "## Índice"]
    head += [f"- {p[0]}" + (f" — `{p[3]}`" if p[3] else "") for p in parts]
    if absent:
        head += ["", "**Ausente (não encontrado):** " + "; ".join(absent)]
    body = "\n".join(head) + "\n\n" + "\n\n".join(f"---\n\n## {p[0]}\n\n{p[1]}" for p in parts)
    out = a.out or os.path.join(root, "_bmad-output", "forge", a.sprint, f"pack-{a.task}.md")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, "w", encoding="utf-8") as f:
        f.write(body)
    print(f"{os.path.relpath(out, root)} — {len(body.encode('utf-8')) // 1024} KB, {len(parts)} seção(ões)" + (f", ausentes: {len(absent)}" if absent else ""))


if __name__ == "__main__":
    main()
