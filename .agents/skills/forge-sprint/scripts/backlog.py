#!/usr/bin/env python3
"""Mantém `sprints/backlog.md`: itens de baixa severidade vindos das revisões, sem duplicata e com IDs estáveis.

Uso (a partir da raiz do X-docs, ou com --project-root):
  python3 backlog.py report [--max 15]            situação: total, por repositório, duplicatas, mais antigos
  python3 backlog.py add --origem "S01 · revisão S01-BE-02" --item "texto" [--repo acme-backend] [--force]
  python3 backlog.py drop B-003 [--motivo "..."]  remove o item (descartado pelo usuário)
  python3 backlog.py promote B-003                remove o item e imprime a linha para virar task na sprint
  python3 backlog.py dedupe                       funde duplicatas óbvias (mantém o item mais antigo)

Formato da tabela: | ID | Origem | Item | Repositório | Desde |. Tabelas antigas (| Origem | Item | Repositório |) são migradas
sozinhas na primeira escrita. Só usa a biblioteca padrão. Saída 3 em `add` = duplicata (use --force para ignorar).
"""
import argparse, datetime, difflib, os, re, sys

HEAD = "| ID | Origem | Item | Repositório | Desde |\n|---|---|---|---|---|"
INTRO = ("# Backlog de melhorias\n\nItens de severidade baixa vindos das revisões. Entram na próxima sprint se o usuário aprovar.\n"
         "Triagem: `python3 .claude/skills/forge-sprint/scripts/backlog.py report`.\n\n")
SIM = 0.82


def norm(t):
    return " ".join(re.sub(r"[^a-z0-9 ]+", " ", t.lower().replace("`", "")).split())


def load(path):
    text = open(path, encoding="utf-8").read() if os.path.exists(path) else ""
    lines = text.splitlines()
    rows, start, end = [], None, None
    for i, l in enumerate(lines):
        if l.startswith("|"):
            if start is None:
                start = i
            end = i
    if start is None:
        return INTRO, [], ""
    pre = "\n".join(lines[:start]).rstrip("\n") + "\n\n" if lines[:start] else INTRO
    post = "\n".join(lines[end + 1:]).strip("\n")
    header = [c.strip().lower() for c in lines[start].strip("|").split("|")]
    for l in lines[start + 2:end + 1]:
        cells = [c.strip() for c in re.split(r"(?<!\\)\|", l.strip().strip("|"))]
        if len(cells) < 3 or set("".join(cells)) <= set("-: "):
            continue
        d = dict(zip(header, cells))
        rows.append({"id": d.get("id", ""), "origem": d.get("origem", ""), "item": d.get("item", ""),
                     "repo": d.get("repositório", d.get("repositorio", "")), "desde": d.get("desde", "")})
    return pre, rows, post


def assign_ids(rows):
    used = {int(r["id"][2:]) for r in rows if re.fullmatch(r"B-\d{3,}", r["id"])}
    n = max(used, default=0)
    for r in rows:
        if not re.fullmatch(r"B-\d{3,}", r["id"]):
            n += 1
            r["id"] = f"B-{n:03d}"
    return rows


def save(path, pre, rows, post):
    body = HEAD + "".join(
        "\n| {id} | {origem} | {item} | {repo} | {desde} |".format(**{k: v.replace("|", "\\|") for k, v in r.items()}) for r in rows)
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write(pre + body + "\n" + (("\n" + post + "\n") if post else ""))


def similar(a, b):
    return difflib.SequenceMatcher(None, norm(a), norm(b)).ratio()


def dup_pairs(rows):
    out = []
    for i, a in enumerate(rows):
        for b in rows[i + 1:]:
            s = similar(a["item"], b["item"])
            if s >= SIM:
                out.append((a["id"], b["id"], round(s, 2)))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["report", "add", "drop", "promote", "dedupe"])
    ap.add_argument("id", nargs="?")
    ap.add_argument("--project-root", default=".")
    ap.add_argument("--file", default="sprints/backlog.md")
    ap.add_argument("--origem", default="")
    ap.add_argument("--item", default="")
    ap.add_argument("--repo", default="")
    ap.add_argument("--motivo", default="")
    ap.add_argument("--max", type=int, default=15)
    ap.add_argument("--date", default=datetime.date.today().isoformat())
    ap.add_argument("--force", action="store_true")
    a = ap.parse_args()
    path = os.path.join(a.project_root, a.file)
    pre, rows, post = load(path)
    rows = assign_ids(rows)

    if a.cmd == "report":
        print(f"{len(rows)} item(ns) no backlog" + (f" — ACIMA do limite de {a.max}: faça a triagem" if len(rows) > a.max else ""))
        by = {}
        for r in rows:
            by[r["repo"] or "(sem repositório)"] = by.get(r["repo"] or "(sem repositório)", 0) + 1
        for k, v in sorted(by.items()):
            print(f"- {k}: {v}")
        d = dup_pairs(rows)
        if d:
            print("Possíveis duplicatas:")
            for x, y, s in d:
                print(f"- {x} ≈ {y} (similaridade {s})")
        old = sorted((r for r in rows if r["desde"]), key=lambda r: r["desde"])[:3]
        if old:
            print("Mais antigos: " + "; ".join(f"{r['id']} ({r['desde']})" for r in old))
        for r in rows:
            print(f"{r['id']} | {r['origem']} | {r['item'][:110]}")
        return
    if a.cmd == "add":
        if not a.item.strip():
            sys.exit("--item é obrigatório")
        for r in rows:
            if not a.force and similar(r["item"], a.item) >= SIM:
                print(f"duplicado de {r['id']}: nada adicionado")
                sys.exit(3)
        new = {"id": "", "origem": a.origem, "item": a.item.strip(), "repo": a.repo, "desde": a.date}
        rows.append(new)
        rows = assign_ids(rows)
        save(path, pre, rows, post)
        print(f"adicionado {rows[-1]['id']}")
        return
    if a.cmd == "dedupe":
        ordered = sorted(rows, key=lambda r: (r["desde"] or "9999-99-99", r["id"]))
        kept, merged = [], []
        for r in ordered:
            m = next((k for k in kept if similar(k["item"], r["item"]) >= SIM), None)
            if m:
                merged.append((r, m))
            else:
                kept.append(r)
        keep_ids = {k["id"] for k in kept}
        save(path, pre, [r for r in rows if r["id"] in keep_ids], post)
        print(f"{len(merged)} duplicata(s) fundida(s)")
        for r, m in merged:
            print(f"- {r['id']} fundido em {m['id']}")
        return
    # drop / promote
    hit = next((r for r in rows if r["id"] == a.id), None)
    if not hit:
        sys.exit(f"item {a.id} não existe")
    rest = [r for r in rows if r is not hit]
    save(path, pre, rest, post)
    if a.cmd == "drop":
        print(f"removido {hit['id']}" + (f" ({a.motivo})" if a.motivo else ""))
    else:
        print(f"promovido {hit['id']} — semente da task: {hit['item']} (origem: {hit['origem']}; repositório: {hit['repo'] or '?'})")


if __name__ == "__main__":
    main()
