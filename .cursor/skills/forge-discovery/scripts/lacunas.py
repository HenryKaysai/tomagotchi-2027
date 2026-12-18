#!/usr/bin/env python3
"""Mantém `docs/lacunas.md`: lacunas (LAC-nnn) com ID estável, sem duplicata e com triagem por quem pode responder.

Uso (a partir da raiz do X-docs, ou com --project-root):
  python3 lacunas.py report [--por-quem]          totais por status; bloqueantes abertas; com --por-quem, agrupa para a pauta de reunião
  python3 lacunas.py add --lacuna "texto" --onde "PRD §3" --quem "cliente" --impacto "bloqueia ADR-stack" [--force]
  python3 lacunas.py resolve LAC-003 --decisao "ADR-004" [--onde-decidida "link ou texto"]
  python3 lacunas.py partial LAC-003 --nota "falta confirmar o prazo"
  python3 lacunas.py reopen LAC-003
  python3 lacunas.py arquivar [--aplicar]         move as fechadas (resolvida, descartada, encerrada, sem objeto) para
                                                  docs/lacunas-arquivo.md; sem --aplicar só mostra o que moveria

Tabela: | ID | Lacuna | Onde aparece | Quem pode responder | Impacto | Status |. Status: `aberta`, `em parte`, `resolvida — <onde foi decidida>`.
É **bloqueante** a lacuna não resolvida cujo impacto contém "bloqueia". Saída 3 em `add` = duplicata (use --force).
Só usa a biblioteca padrão.
"""
import argparse, difflib, os, re, sys

HEAD = "| ID | Lacuna | Onde aparece | Quem pode responder | Impacto | Status |\n|---|---|---|---|---|---|"
INTRO = "# Lacunas\n\nInformação que faltou, ainda não foi decidida ou depende de validação. Não invente: registre aqui.\n\n"
FOOT = "Status: `aberta` · `em parte` · `resolvida` (com link para onde foi decidida: PRD, ADR ou reunião)."
SIM = 0.82


def norm(t):
    return " ".join(re.sub(r"[^a-z0-9 ]+", " ", t.lower().replace("`", "")).split())


def fold(s):
    import unicodedata
    return "".join(c for c in unicodedata.normalize("NFKD", s.lower()) if not unicodedata.combining(c))


def load(path):
    text = open(path, encoding="utf-8").read() if os.path.exists(path) else ""
    lines = text.splitlines()
    idx = [i for i, l in enumerate(lines) if re.match(r"\|\s*LAC-\d+\s*\|", l)]
    head_i = next((i for i, l in enumerate(lines) if re.match(r"\|\s*ID\s*\|", l)), None)
    rows = []
    for i in idx:
        c = [x.strip() for x in re.split(r"(?<!\\)\|", lines[i].strip().strip("|"))]
        c += [""] * (6 - len(c))
        rows.append({"id": c[0], "lacuna": c[1], "onde": c[2], "quem": c[3], "impacto": c[4], "status": c[5]})
    if head_i is None:
        return INTRO, rows, FOOT
    first = idx[0] if idx else head_i + 2
    pre = "\n".join(lines[:head_i]).rstrip("\n") + "\n\n"
    # o que vem depois da última linha de tabela (comentários de exemplo ficam antes; rodapé depois)
    last = max(idx) if idx else head_i + 1
    j = last + 1
    while j < len(lines) and lines[j].startswith("|"):
        j += 1
    post = "\n".join(lines[j:]).strip("\n")
    return pre, rows, post or FOOT


def save(path, pre, rows, post):
    body = HEAD + "".join("\n| {id} | {lacuna} | {onde} | {quem} | {impacto} | {status} |".format(
        **{k: v.replace("|", "\\|") for k, v in r.items()}) for r in rows)
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write(pre + body + "\n\n" + post.strip("\n") + "\n")


def kind(r):
    s = fold(r["status"])
    return "resolvida" if s.startswith("resolvid") else "em parte" if s.startswith("em parte") else "aberta"


def blocking(r):
    return kind(r) != "resolvida" and "bloqueia" in fold(r["impacto"])


ARCHIVE = "lacunas-arquivo.md"
LAC_ROW = re.compile(r"\|\s*(?:<a[^>]*>\s*</a>\s*)?\**\[?(LAC-\d+)")
CLOSED_RX = re.compile(r"^\W*(resolvid|descartad|cancelad|encerrad|fechad|sem objeto)")


def archive_ids(path):
    p = os.path.join(os.path.dirname(path), ARCHIVE)
    text = open(p, encoding="utf-8").read() if os.path.exists(p) else ""
    return [m.group(1) for m in (LAC_ROW.match(l) for l in text.splitlines()) if m]


def archive(path, apply=False, project_root="."):
    """Move as linhas fechadas da tabela para docs/lacunas-arquivo.md, linha a linha (vale para qualquer formato de tabela:
    o arquivo de destino recebe o mesmo cabeçalho). Devolve (ids movidos, referências a âncoras movidas em outros .md)."""
    lines = open(path, encoding="utf-8").read().splitlines()
    moved, keep, header = [], [], None
    for i, l in enumerate(lines):
        m = LAC_ROW.match(l)
        if m and header is None:
            j = i - 1
            while j > 0 and not (lines[j].startswith("|") and re.match(r"^\|[\s:|-]+\|$", lines[j].strip())):
                j -= 1
            header = lines[j - 1:j + 1] if j > 0 else [HEAD.split("\n")[0], HEAD.split("\n")[1]]
        cells = [c.strip() for c in l.strip().strip("|").split("|") if c.strip()] if m else []
        if m and cells and CLOSED_RX.match(fold(cells[-1])):
            moved.append((m.group(1), l))
        else:
            keep.append(l)
    refs = 0
    if moved:
        ids = {i.lower() for i, _ in moved}
        for dp, dn, fn in os.walk(project_root):
            dn[:] = [d for d in dn if not d.startswith(".") and d not in ("_bmad-output", "node_modules")]
            for f in fn:
                if f.endswith(".md") and f not in (os.path.basename(path), ARCHIVE):
                    t = open(os.path.join(dp, f), encoding="utf-8", errors="replace").read()
                    refs += sum(1 for m in re.finditer(r"lacunas\.md#(lac-\d+)", t, re.I) if m.group(1).lower() in ids)
    if apply and moved:
        ap = os.path.join(os.path.dirname(path), ARCHIVE)
        old = open(ap, encoding="utf-8").read() if os.path.exists(ap) else ("# Lacunas arquivadas\n\nLacunas fechadas, tiradas de `lacunas.md` para "
                                                                         "ela ficar curta. Os IDs continuam valendo e não são reaproveitados.\n\n" + "\n".join(header) + "\n")
        with open(ap, "w", encoding="utf-8") as f:
            f.write(old.rstrip("\n") + "\n" + "\n".join(l for _, l in moved) + "\n")
        note = f"> Lacunas fechadas ficam em [{ARCHIVE}]({ARCHIVE})."
        if note not in keep:
            k = next((i for i, l in enumerate(keep) if l.startswith("|")), len(keep))
            keep[k:k] = [note, ""]
        with open(path, "w", encoding="utf-8") as f:
            f.write("\n".join(keep) + "\n")
    return [i for i, _ in moved], refs


def next_id(rows, path=None):
    ids = [r["id"] for r in rows] + (archive_ids(path) if path else [])
    n = max((int(i[4:]) for i in ids if re.fullmatch(r"LAC-\d+", i)), default=0)
    return f"LAC-{n + 1:03d}"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["report", "add", "resolve", "partial", "reopen", "arquivar"])
    ap.add_argument("id", nargs="?")
    ap.add_argument("--project-root", default=".")
    ap.add_argument("--file", default="docs/lacunas.md")
    ap.add_argument("--lacuna", default="")
    ap.add_argument("--onde", default="")
    ap.add_argument("--quem", default="")
    ap.add_argument("--impacto", default="")
    ap.add_argument("--decisao", default="")
    ap.add_argument("--onde-decidida", default="")
    ap.add_argument("--nota", default="")
    ap.add_argument("--por-quem", action="store_true")
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--aplicar", action="store_true", help="arquivar: move de fato (sem ele, só mostra)")
    a = ap.parse_args()
    path = os.path.join(a.project_root, a.file)
    if a.cmd == "arquivar":
        if not os.path.exists(path):
            sys.exit(f"{a.file} não existe")
        before = os.path.getsize(path)
        ids, refs = archive(path, a.aplicar, a.project_root)
        if not ids:
            print("nenhuma lacuna fechada para arquivar")
            return
        verb = "movidas" if a.aplicar else "seriam movidas (use --aplicar)"
        print(f"{len(ids)} lacuna(s) fechada(s) {verb} para docs/{ARCHIVE}: {', '.join(ids[:12])}{' …' if len(ids) > 12 else ''}")
        if a.aplicar:
            print(f"{a.file}: {before // 1024} KB → {os.path.getsize(path) // 1024} KB")
        if refs:
            print(f"aviso: {refs} link(s) `lacunas.md#lac-nnn` em outros documentos apontam para lacunas arquivadas; troque por `{ARCHIVE}#lac-nnn` se quiser o link exato")
        return
    pre, rows, post = load(path)

    if a.cmd == "report":
        k = {"aberta": 0, "em parte": 0, "resolvida": 0}
        for r in rows:
            k[kind(r)] += 1
        bl = [r for r in rows if blocking(r)]
        print(f"{len(rows)} lacuna(s): {k['aberta']} aberta(s), {k['em parte']} em parte, {k['resolvida']} resolvida(s); {len(bl)} bloqueante(s) não resolvida(s)")
        for r in bl:
            print(f"- BLOQUEIA {r['id']}: {r['lacuna'][:90]} → {r['impacto'][:60]} (quem: {r['quem'] or '?'})")
        if a.por_quem:
            by = {}
            for r in rows:
                if kind(r) != "resolvida":
                    by.setdefault(r["quem"] or "(sem responsável)", []).append(r)
            print("\nPauta por responsável (não resolvidas):")
            for q, lst in sorted(by.items(), key=lambda x: -len(x[1])):
                print(f"\n{q} ({len(lst)}):")
                for r in sorted(lst, key=lambda r: not blocking(r)):
                    print(f"  {'[bloqueia] ' if blocking(r) else ''}{r['id']}: {r['lacuna'][:100]}")
        return
    if a.cmd == "add":
        if not a.lacuna.strip():
            sys.exit("--lacuna é obrigatório")
        for r in rows:
            if not a.force and difflib.SequenceMatcher(None, norm(r["lacuna"]), norm(a.lacuna)).ratio() >= SIM:
                print(f"duplicada de {r['id']}: nada adicionado")
                sys.exit(3)
        new = {"id": next_id(rows, path), "lacuna": a.lacuna.strip(), "onde": a.onde, "quem": a.quem, "impacto": a.impacto, "status": "aberta"}
        rows.append(new)
        save(path, pre, rows, post)
        print(f"adicionada {new['id']}")
        return
    hit = next((r for r in rows if r["id"] == a.id), None)
    if not hit:
        sys.exit(f"lacuna {a.id} não existe")
    if a.cmd == "resolve":
        if not (a.decisao or a.onde_decidida):
            sys.exit("informe --decisao (ou --onde-decidida): lacuna só é resolvida com a referência de onde foi decidida")
        hit["status"] = "resolvida — " + (a.decisao or a.onde_decidida)
    elif a.cmd == "partial":
        hit["status"] = "em parte" + (f" — {a.nota}" if a.nota else "")
    else:
        hit["status"] = "aberta"
    save(path, pre, rows, post)
    print(f"{hit['id']}: {hit['status']}")


if __name__ == "__main__":
    main()
