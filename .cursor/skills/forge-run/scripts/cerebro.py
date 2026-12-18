#!/usr/bin/env python3
"""Cérebro do projeto: onde as coisas estão no código (mapa) e para que servem (anotações), para o subagente não redescobrir.

Uso (a partir da raiz do X-docs, ou com --project-root):
  python3 cerebro.py buscar    --repo backend termo [termo ...]         onde está, para que serve, linhas e quem usa
  python3 cerebro.py conferir  --sprint S01 --task S01-BE-02 [--tipo impl|correcao]   o que o resultado deixou sem anotar (sai com 1)
  python3 cerebro.py pendentes --sprint S01                             arquivos mudados na sprint sem anotação atual (sai com 1)
  python3 cerebro.py registrar --repo backend --arquivo notas.json [--origem S01]     grava anotações: {"cerebro": [...]}
  python3 cerebro.py resumo                                             quantos arquivos têm anotação em dia

**Mapa:** lido do código na hora (arquivos, tipos, métodos, rotas HTTP, linhas e o comentário de documentação do tipo), por isso
nunca fica velho. **Anotações:** `docs/cerebro/<repo>.json`, uma linha por arquivo, escritas por quem mudou o arquivo, com o hash do
conteúdo que descrevem. Se o arquivo mudou depois, a anotação não é mostrada até alguém refazê-la; arquivo movido sem mudar leva a
anotação junto; arquivo apagado a perde.

**Obrigatório:** o resultado da task (`result-<task>-impl.json` ou `-correcao.json`) traz `cerebro` com um item por arquivo de código
mudado: {"arquivo", "serve" (para que serve), "cuidado" (o que não dá para ver no nome; opcional)} ou {"arquivo", "manter": true}
quando a anotação que existe continua certa. Faltando algum, o hook `forge_cerebro.py` manda o subagente continuar, o `task.py
ingest` não registra a task e o `task.py fechar` não fecha a sprint. Testes, migrações e código gerado não precisam.
`forge.toml › [run] brain = false` desliga. Só usa a biblioteca padrão.
"""
import argparse, collections, json, math, os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import ambiente  # noqa: E402
import context_pack  # noqa: E402
import escopo  # noqa: E402

CODE = {"cs", "ts", "tsx", "js", "jsx", "mjs", "vue", "svelte", "py", "go", "rs", "java", "kt", "swift", "php", "rb", "dart", "gd", "ex", "exs", "c", "cc",
        "cpp", "h", "hpp"}
GENERATED = re.compile(r"(?i)(^|/)(migrations?|generated|vendor|third_party)/|\.(g|generated|designer|min|d)\.\w+$")
MAX_BYTES = 400_000
MIN_SERVE, MAX_TEXT = 20, 240
OUT_LIMIT = 4000
CHANGE_TALK = re.compile(r"(?i)\b(agora|virou|viraram|passou a|passaram a|(foi|foram) (criad|adicionad|movid)\w+)\b")
WORD_NO = {"if", "for", "foreach", "while", "switch", "catch", "return", "using", "lock", "constructor", "function", "super", "await", "new", "throw", "else"}
MOD = r"(?:(?:public|internal|private|protected|static|sealed|abstract|partial|readonly|async|virtual|override|final|export|default|declare|data|open|suspend)\s+)"
TYPE_RX = re.compile(rf"^\s*{MOD}*(class|interface|record struct|record|struct|enum|trait|object|protocol|module|type)\s+(\w+)")
METHOD_RX = {
    "cs": re.compile(rf"^\s*{MOD}+(?:new\s+)?[\w<>\[\],.?()\s]+?\s+(\w+)\s*(?:<[^>]*>)?\("),
    "ts": re.compile(r"^\s{2,4}(?:(?:public|private|protected|static|async|override|get|set)\s+)*([A-Za-z_]\w*)\s*(?:<[^>]*>)?\((?!.*\);\s*$).*(?:\{|\(|,)\s*$"),
    "py": re.compile(r"^\s*(?:async\s+)?def\s+(\w+)"),
    "go": re.compile(r"^func\s+(?:\([^)]*\)\s*)?(\w+)"),
    "rs": re.compile(r"^\s*(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?fn\s+(\w+)"),
    "any": re.compile(r"^\s*(?:(?:public|private|protected|static|final|override|suspend|open)\s+)*(?:fun|func|def|defp|function)\s+(\w+)"),
}
METHOD_RX["java"] = METHOD_RX["cs"]
for _e in ("tsx", "js", "jsx", "mjs", "vue", "svelte"):
    METHOD_RX[_e] = METHOD_RX["ts"]
TOP_FN = re.compile(r"^(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:function\*?|const)\s+(\w+)")
ROUTE_RX = re.compile(r"\[Http(Get|Post|Put|Patch|Delete)(?:\(\s*\"([^\"]*)\")?")
BASE_RX = re.compile(r"\[Route\(\s*\"([^\"]*)\"")
COMMENT = re.compile(r"^\s*(?:///|//|/\*\*?|\*/?|#)")
STOP = set("""para com sem uma que nao dos das nos nas por seu sua the and for com task sprint como deve quando cada mais menos sobre entre onde ser
ter tem sao esta este essa esse pela pelo pelas pelos campo valor status pendente feito objetivo done epico nenhuma repositorio depende origem revisao
get set async string void return public class test tests spec""".split())


def enabled(cfg):
    run = cfg.get("run") if isinstance(cfg.get("run"), dict) else {}
    return run.get("brain", True) is not False


def ext_of(path):
    return path.rsplit(".", 1)[-1].lower() if "." in os.path.basename(path) else ""


def needs_note(path):
    return ext_of(path) in CODE and not escopo.SKIP.search(path) and not GENERATED.search(path)


def words(text):
    """Palavras de um texto, com os nomes compostos também separados, sem acento nem plural."""
    out = []
    for raw in re.findall(r"[^\W_]+", context_pack.fold_ascii(re.sub(r"(?<=[a-z0-9])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])", " ", text)).lower()):
        if len(raw) > 2 and raw not in STOP and not raw.isdigit():
            out.append(raw[:-1] if raw.endswith("s") and len(raw) > 4 else raw)
    return out


# ---------- mapa ----------

def tree(rdir):
    """{caminho: hash do conteúdo} do HEAD, sem os arquivos com mudança ainda não commitada (hash vazio)."""
    r = subprocess.run(["git", "-C", rdir, "ls-tree", "-r", "-z", "HEAD"], capture_output=True, text=True)
    out = {}
    for row in r.stdout.split("\0") if r.returncode == 0 else []:
        meta, _, path = row.partition("\t")
        if path and meta.split()[1] == "blob":
            out[path] = meta.split()[2]
    d = subprocess.run(["git", "-C", rdir, "diff", "--name-only", "-z", "--relative", "HEAD"], capture_output=True, text=True)
    for path in d.stdout.split("\0"):
        if path in out:
            out[path] = ""
    return out


def doc_above(lines, i):
    """Primeira frase do comentário de documentação logo acima da linha `i` (pula atributos e decoradores)."""
    buf, j = [], i - 1
    while j >= 0 and re.match(r"^\s*(\[.*|@\w+.*|\}\)|[\w]+:\s.*,?)\s*$", lines[j]) and not COMMENT.match(lines[j]):
        j -= 1
    while j >= 0 and COMMENT.match(lines[j]) and len(buf) < 12:
        buf.insert(0, re.sub(r"^\s*(?:///|//+|/\*\*?|\*/|\*|#+)\s?|\*/\s*$", "", lines[j]))
        j -= 1
    text = re.sub(r"<param.*", "", " ".join(buf), flags=re.S)
    text = re.sub(r"<see\w*\s+cref=\"(?:\w:)?([^\"]*)\"\s*/>", lambda m: m.group(1).split(".")[-1], text)
    text = " ".join(re.sub(r"</?\w[^>]*>", "", text).split())
    m = re.match(r"(.{25,}?[.;])\s", text + " ")
    return short(m.group(1) if m else text, 160)


def short(text, limit):
    text = " ".join(str(text or "").split())
    return text if len(text) <= limit else text[:limit - 1].rstrip() + "…"


def scan(path, rel):
    """{"doc", "simbolos": [(linha, tipo, nome)]} de um arquivo."""
    try:
        if os.path.getsize(path) > MAX_BYTES:
            return {"doc": "", "simbolos": []}
        with open(path, encoding="utf-8", errors="replace") as f:
            lines = f.read().splitlines()
    except OSError:
        return {"doc": "", "simbolos": []}
    ext, syms, doc, base = ext_of(rel), [], "", ""
    stem, main_doc = "".join(words(os.path.basename(rel).rsplit(".", 1)[0])), ""
    method = METHOD_RX.get(ext, METHOD_RX["any"])
    for i, ln in enumerate(lines):
        if not ln.strip() or COMMENT.match(ln):
            continue
        b, r = BASE_RX.search(ln), ROUTE_RX.search(ln)
        if b and not base:
            base = b.group(1)
        if r:
            syms.append((i + 1, "rota", f"{r.group(1).upper()} {'/'.join(x for x in (base, r.group(2)) if x)}"))
            continue
        t = TYPE_RX.match(ln)
        if t:
            syms.append((i + 1, t.group(1), t.group(2)))
            doc = doc or doc_above(lines, i)
            if not main_doc and "".join(words(t.group(2))) == stem:
                main_doc = doc_above(lines, i)
            continue
        fn = TOP_FN.match(ln) if method is METHOD_RX["ts"] else None
        m = fn or method.match(ln)
        if m and m.group(1) not in WORD_NO:
            syms.append((i + 1, "", m.group(1)))
            doc = doc or (doc_above(lines, i) if fn else "")
    if ext == "py" and lines:
        m = re.match(r'\s*(?:#![^\n]*\n)?\s*"""(.+?)(?:\n\n|""")', "\n".join(lines[:15]), re.S)
        doc = short(m.group(1), 160) if m else doc
    return {"doc": main_doc or doc, "simbolos": syms}


# ---------- anotações ----------

def notes_path(root, rid):
    return os.path.join(root, "docs", "cerebro", f"{rid}.json")


def load_notes(root, rid):
    d = escopo.load_json(notes_path(root, rid), {})
    return d if isinstance(d, dict) else {}


def save_notes(root, rid, notes):
    p = notes_path(root, rid)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    rows = [f"{json.dumps(k, ensure_ascii=False)}: {json.dumps(notes[k], ensure_ascii=False)}" for k in sorted(notes)]
    with open(p, "w", encoding="utf-8") as f:
        f.write("{\n" + ",\n".join(rows) + "\n}\n")


def settle(notes, blobs):
    """Anotações sem os arquivos apagados e com as dos arquivos movidos no caminho novo."""
    gone = {n["hash"]: n for p, n in notes.items() if p not in blobs and n.get("hash")}
    out = {p: n for p, n in notes.items() if p in blobs}
    for p, h in blobs.items():
        if h and h in gone and p not in out:
            out[p] = gone[h]
    return out


def current(notes, blobs):
    """Só as anotações que descrevem o conteúdo atual do arquivo."""
    return {p: n for p, n in settle(notes, blobs).items() if n.get("hash") and n["hash"] == blobs[p]}


def entries(d, rdir=""):
    out = {}
    for x in d.get("cerebro") or [] if isinstance(d.get("cerebro"), list) else []:
        if isinstance(x, dict) and x.get("arquivo"):
            p = str(x["arquivo"]).strip("` ")
            out[(os.path.relpath(p, rdir) if os.path.isabs(p) and rdir else p).removeprefix("./")] = x
    return out


def problems(files, given, old):
    """{arquivo: motivo} dos `files` sem anotação que preste em `given`."""
    bad, texts = {}, collections.Counter(context_pack.fold_ascii(short(x.get("serve"), 999)).lower() for x in given.values() if x.get("serve"))
    for f in files:
        x = given.get(f)
        if not x:
            bad[f] = "sem anotação"
        elif x.get("manter") is True and not x.get("serve"):
            if not old.get(f):
                bad[f] = "`manter` sem anotação anterior: escreva `serve`"
        else:
            s = short(x.get("serve"), 999)
            stem = set(words(os.path.basename(f).rsplit(".", 1)[0]))
            if len(s) < MIN_SERVE:
                bad[f] = "`serve` vazio ou curto demais"
            elif len(s) > MAX_TEXT or len(short(x.get("cuidado"), 999)) > MAX_TEXT:
                bad[f] = f"`serve` e `cuidado` têm até {MAX_TEXT} caracteres cada"
            elif not set(words(s)) - stem:
                bad[f] = "`serve` só repete o nome do arquivo"
            elif CHANGE_TALK.search(s + " " + short(x.get("cuidado"), 999)):
                bad[f] = "conta o que mudou: descreva o arquivo como ele é (sem `agora`, `virou`, `passou a`)"
            elif texts[context_pack.fold_ascii(s).lower()] > 1:
                bad[f] = "`serve` igual ao de outro arquivo: diga o que este faz"
    return bad


def store(root, rid, rdir, given, origin):
    """Grava as anotações dadas para o conteúdo do HEAD; devolve quantas."""
    blobs = {p: h for p, h in tree(rdir).items()}
    notes, n = settle(load_notes(root, rid), blobs), 0
    for p, x in given.items():
        if not blobs.get(p):
            continue
        old = notes.get(p, {})
        serve = short(x.get("serve"), MAX_TEXT) or old.get("serve", "")
        if not serve:
            continue
        care = short(x.get("cuidado"), MAX_TEXT) if x.get("serve") else old.get("cuidado", "")
        notes[p] = {k: v for k, v in (("serve", serve), ("cuidado", care), ("hash", blobs[p]), ("task", origin)) if v}
        n += 1
    if n:
        save_notes(root, rid, notes)
    return n


# ---------- o que a task e a sprint devem anotar ----------

def task_files(root, cfg, sprint, tid, d):
    """(id, pasta, arquivos de código que os commits da task mudaram e que ainda existem); id vazio se não é repositório de código."""
    _, blk = context_pack.find_task(os.path.join(root, "sprints", sprint), sprint, tid)
    if not blk:
        return "", "", []
    _, _, rdir, rid = context_pack.resolve_repo(cfg, root, sprint, tid, blk)
    if not rid or not os.path.isdir(rdir):
        return "", "", []
    shas = [m.group(0) for c in (d.get("commits") or []) for m in [re.match(r"[0-9a-f]{7,40}\b", str(c))] if m]
    bs = [b for b in escopo.bases(root, sprint) if escopo.git(rdir, "cat-file", "-t", b) == "commit"]
    if bs:
        shas += escopo.git(rdir, "log", "--format=%H", "--fixed-strings", f"--grep=({tid})", f"{bs[0]}..HEAD").split()
    files = []
    for s in dict.fromkeys(shas):
        files += escopo.git(rdir, "show", "--name-only", "--no-renames", "--relative", "--format=", s).splitlines()
    blobs = tree(rdir)
    return rid, rdir, [f for f in dict.fromkeys(files) if f in blobs and needs_note(f)]


def check_task(root, cfg, sprint, tid, d):
    """(id, pasta, {arquivo: motivo}, anotações dadas) do resultado de uma task."""
    if not enabled(cfg):
        return "", "", {}, {}
    rid, rdir, files = task_files(root, cfg, sprint, tid, d)
    if not files:
        return rid, rdir, {}, {}
    given, notes, blobs = entries(d, rdir), load_notes(root, rid), tree(rdir)
    ok = current(notes, blobs)  # já anotado para este conteúdo (registro repetido ou passagem anterior)
    return rid, rdir, problems([f for f in files if f not in ok or f in given], given, settle(notes, blobs)), given


def sprint_gaps(root, cfg, sprint):
    """{id: [arquivos de código mudados na sprint sem anotação atual]}."""
    out = {}
    if not enabled(cfg):
        return out
    for rid, (path, base, head) in escopo.changed(root, cfg, sprint).items():
        files = escopo.git(path, "diff", "--name-only", "--no-renames", "--diff-filter=AM", "--relative", base, head).splitlines()
        blobs = tree(path)
        ok = current(load_notes(root, rid), blobs)
        miss = [f for f in files if f in blobs and needs_note(f) and f not in ok]
        if miss:
            out[rid] = miss
    return out


def ask(bad, limit=40):
    rows = [f"- {f}: {why}" for f, why in list(bad.items())[:limit]]
    return "\n".join(rows + ([f"- … e mais {len(bad) - limit}"] if len(bad) > limit else []))


# ---------- busca ----------

def index(root, rid, rdir):
    blobs = tree(rdir)
    notes = current(load_notes(root, rid), blobs)
    out = {}
    for p in blobs:
        if ext_of(p) in CODE and not GENERATED.search(p):
            out[p] = dict(scan(os.path.join(rdir, p), p), nota=notes.get(p))
    return out


def rank(idx, terms, seeds=()):
    """Arquivos do mais ao menos ligado aos termos: nome do arquivo e tipos valem mais, depois anotação e comentário, depois métodos."""
    bags, df = {}, collections.Counter()
    for p, x in idx.items():
        w = collections.Counter()
        for t in set(words(os.path.basename(p).rsplit(".", 1)[0]) + [y for _, k, n in x["simbolos"] if k for y in words(n)]):
            w[t] = 3
        note = x["nota"] or {}
        for t in set(words(" ".join((note.get("serve", ""), note.get("cuidado", ""), x["doc"])))):
            w[t] = max(w[t], 2)
        for t in set(words(" ".join([n for _, k, n in x["simbolos"] if not k] + [os.path.dirname(p)]))):
            w[t] = max(w[t], 1)
        bags[p] = w
        df.update(w.keys())
    n, want, score = len(idx) or 1, collections.Counter(terms), {}
    for p, w in bags.items():
        s = sum(w[t] * math.log(1 + n / df[t]) * min(2, want[t]) for t in want if t in w)
        s += 12 / (1 + list(seeds).index(p) / 4) if p in seeds else 0
        if s:
            score[p] = s * (0.4 if escopo.SKIP.search(p) else 1)
    return sorted(score, key=lambda p: (-score[p], p)), score


def card(p, x, terms=(), max_syms=8):
    """Um arquivo em até três linhas: para que serve, cuidado e os símbolos com a linha."""
    note = x["nota"] or {}
    text = note.get("serve") or x["doc"]
    out = [f"- `{p}`" + (f" — {text}" if text else "")]
    if note.get("cuidado"):
        out.append(f"  cuidado: {note['cuidado']}")
    want = set(terms)
    syms = x["simbolos"]
    hit = [s for s in syms if want & set(words(s[2]))]
    pick = sorted((hit or syms)[:max_syms])
    if pick:
        rest = len(syms) - len(pick)
        out.append("  " + " · ".join(f"{(k + ' ') if k else ''}{n}:{ln}" for ln, k, n in pick) + (f" · +{rest}" if rest else ""))
    return "\n".join(out)


def users(rdir, name, own):
    """Arquivos que citam um nome exato (inclui registro de dependência e template), sem os que o definem."""
    r = subprocess.run(["git", "-C", rdir, "grep", "-lwF", "-e", name], capture_output=True, text=True)
    return [f for f in r.stdout.splitlines() if f not in own and not GENERATED.search(f) and not f.endswith((".md", ".json", ".lock"))]


def search(root, rid, rdir, query, top=8, limit=OUT_LIMIT):
    idx = index(root, rid, rdir)
    terms = words(" ".join(query))
    order, _ = rank(idx, terms)
    names = [q for q in re.findall(r"[A-Za-z_]\w{3,}", " ".join(query)) if any(n == q for x in idx.values() for _, _, n in x["simbolos"])]
    exact = [p for p, x in idx.items() if any(n in names for _, _, n in x["simbolos"])]
    out, size = [], 0
    for q in dict.fromkeys(names[:3]):
        use = users(rdir, q, {p for p, x in idx.items() if any(n == q and k for _, k, n in x["simbolos"])})
        prod, test = [f for f in use if not escopo.SKIP.search(f)], [f for f in use if escopo.SKIP.search(f)]
        if use:
            out.append(f"`{q}` é citado em: " + ", ".join(prod[:12]) + (f" e mais {len(prod) - 12}" if len(prod) > 12 else "")
                       + (f"{'; ' if prod else ''}testes: " + ", ".join(os.path.basename(t) for t in test[:6]) + (f" +{len(test) - 6}" if len(test) > 6 else "") if test else ""))
    size = sum(map(len, out))
    for p in list(dict.fromkeys(exact + order))[:max(top, min(len(exact), top))]:
        c = card(p, idx[p], terms)
        if size + len(c) > limit:
            break
        out.append(c)
        size += len(c) + 1
    return "\n".join(out) or "nada no cérebro para estes termos: use grep -n (o código é em inglês)"


def describe(root, paths, limit=900):
    """Uma linha por arquivo (caminhos absolutos) com o que o cérebro sabe dele: anotação em dia ou comentário do código. Serve ao hook do grep."""
    cfg = ambiente.cfg_of(root)
    if not enabled(cfg):
        return []
    repos = [(r.get("id"), context_pack.repo_path(cfg, root, r.get("id"))) for r in cfg.get("repos", []) if r.get("id")]
    cache, out, size = {}, [], 0
    for ap in paths:
        rid, rdir = next(((i, d) for i, d in repos if d and (ap + os.sep).startswith(d + os.sep)), (None, None))
        if not rid:
            continue
        rel = os.path.relpath(ap, rdir)
        if not needs_note(rel) or escopo.SKIP.search(rel):
            continue
        if rid not in cache:
            cache[rid] = current(load_notes(root, rid), tree(rdir))
        note = cache[rid].get(rel) or {}
        text = note.get("serve") or scan(ap, rel)["doc"]
        if not text:
            continue
        line = f"- `{rel}` — {short(text, 140)}" + (f" Cuidado: {short(note['cuidado'], 100)}" if note.get("cuidado") else "")
        if size + len(line) > limit:
            break
        out.append(line)
        size += len(line) + 1
    return out


def history(rdir, commits=600, max_files=40):
    """Conjuntos de arquivos de código que mudaram juntos nos últimos commits (fora merges e commits enormes)."""
    try:
        log = subprocess.run(["git", "-C", rdir, "log", "-n", str(commits), "--no-merges", "--name-only", "--pretty=format:@@"],
                             capture_output=True, text=True, timeout=30).stdout
    except (OSError, subprocess.SubprocessError):
        return []
    out = []
    for chunk in log.split("@@"):
        fs = [f for f in dict.fromkeys(chunk.split()) if needs_note(f)]
        if 1 < len(fs) <= max_files:
            out.append(fs)
    return out


def together(idx, rdir, base, k=5, extra=10):
    """Arquivos que costumam mudar junto com os `k` primeiros de `base` (histórico do git) e que não estão em `base`."""
    first, seen, add = base[:k], set(base), collections.Counter()
    for fs in history(rdir):
        hit = len(set(fs) & set(first))
        if hit:
            for f in fs:
                if f not in seen and f in idx and not escopo.SKIP.search(f):
                    add[f] += hit / math.log2(2 + len(fs))
    return [f for f, _ in add.most_common(extra)]


def pack_section(root, rid, rdir, text, seeds, limit=5000, top=12, extra=10):
    """Cartões dos arquivos mais ligados à task e, numa linha cada, os que costumam mudar junto com eles."""
    idx = index(root, rid, rdir)
    if not idx:
        return ""
    terms = words(text)
    order, _ = rank(idx, terms, [s for s in seeds if s in idx])
    out, size, base = [], 0, []
    for p in [p for p in order if not escopo.SKIP.search(p)][:top]:
        c = card(p, idx[p], terms, 6)
        if size + len(c) > limit:
            break
        out.append(c)
        base.append(p)
        size += len(c) + 1
    if not out:
        return ""
    more = together(idx, rdir, base, extra=extra)
    if more:
        out.append("\nCostumam mudar junto com esses (histórico do git); confira se a task também pede:")
        for p in more:
            x = idx[p]
            out.append(f"- `{p}`" + (f" — {short((x['nota'] or {}).get('serve') or x['doc'], 110)}" if (x["nota"] or {}).get("serve") or x["doc"] else ""))
    return ("Arquivos mais ligados a esta task, com a linha de cada parte (`nome:linha`). Abra só o trecho que precisar. Para achar outra coisa, antes do "
            f"grep: `python3 .claude/skills/forge-run/scripts/cerebro.py buscar --repo {rid} <nomes ou assunto>` (para que serve, linhas e quem usa).\n\n" + "\n".join(out))


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    cmds = {k: sub.add_parser(k) for k in ("buscar", "conferir", "pendentes", "registrar", "resumo")}
    for p in cmds.values():
        p.add_argument("--project-root", default=".")
    for k in ("buscar", "registrar"):
        cmds[k].add_argument("--repo", required=True)
    for k in ("conferir", "pendentes"):
        cmds[k].add_argument("--sprint", required=True)
    cmds["buscar"].add_argument("termos", nargs="+")
    cmds["conferir"].add_argument("--task", required=True)
    cmds["conferir"].add_argument("--tipo", default="impl", choices=["impl", "correcao"])
    cmds["registrar"].add_argument("--arquivo", required=True)
    cmds["registrar"].add_argument("--origem", default="")
    a = ap.parse_args()
    root = os.path.abspath(a.project_root)
    cfg = ambiente.cfg_of(root)
    if a.cmd in ("buscar", "registrar"):
        rid = context_pack.repo_id(cfg, a.repo)
        rdir = context_pack.repo_path(cfg, root, rid)
        if not rid or not os.path.isdir(rdir):
            sys.exit(f"repositório {a.repo} não está no forge.toml ou não existe")
        if a.cmd == "buscar":
            print(search(root, rid, rdir, a.termos))
            return 0
        given = entries(escopo.load_json(a.arquivo, {}), rdir)
        if not given:
            sys.exit(f'{a.arquivo}: esperado {{"cerebro": [{{"arquivo": "", "serve": "", "cuidado": ""}}]}}')
        blobs = tree(rdir)
        bad = problems(list(given), given, settle(load_notes(root, rid), blobs))
        bad.update({f: "não existe no HEAD ou tem mudança sem commit" for f in given if not blobs.get(f)})
        n = store(root, rid, rdir, {f: x for f, x in given.items() if f not in bad}, a.origem)
        print(f"{n} anotação(ões) gravada(s) em docs/cerebro/{rid}.json" + (f"; recusadas:\n{ask(bad)}" if bad else ""))
        return 1 if bad else 0
    if a.cmd == "conferir":
        p = os.path.join(escopo.out_dir(root, a.sprint), f"result-{a.task}-{a.tipo}.json")
        bad = check_task(root, cfg, a.sprint, a.task, escopo.load_json(p, {}))[2]
        print(ask(bad) if bad else "cérebro em dia para esta task")
        return 1 if bad else 0
    if a.cmd == "pendentes":
        gaps = sprint_gaps(root, cfg, a.sprint)
        for rid, files in gaps.items():
            print(f"{rid}:\n" + "\n".join(f"- {f}" for f in files))
        if not gaps:
            print("cérebro em dia para a sprint")
        return 1 if gaps else 0
    for r in cfg.get("repos", []):
        rdir = context_pack.repo_path(cfg, root, r.get("id"))
        if rdir and os.path.isdir(rdir):
            blobs, notes = tree(rdir), load_notes(root, r["id"])
            files = [f for f in blobs if needs_note(f)]
            ok = current(notes, blobs)
            print(f"{r['id']}: {len([f for f in files if f in ok])} de {len(files)} arquivos de código com anotação em dia; "
                  f"{len(settle(notes, blobs)) - len(ok)} desatualizada(s)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
