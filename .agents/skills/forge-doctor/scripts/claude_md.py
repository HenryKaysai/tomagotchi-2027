#!/usr/bin/env python3
"""Deixa o CLAUDE.md curto: um núcleo que todo agente lê e regras por tema lidas sob demanda.

Uso:
  python3 claude_md.py plano --arquivo ../acme-backend/CLAUDE.md
  python3 claude_md.py mover --arquivo ../acme-backend/CLAUDE.md --secao "Migrações" --palavras "migração, migration, EF Core" [--aplicar]

`plano` lista as seções `##` com o tamanho e sugere as que podem sair do núcleo (grandes e fora dos temas que toda task usa:
idioma, segurança, comandos, testes, fluxo, decisões).
`mover` tira a seção do CLAUDE.md para `docs/regras/<slug>.md` (relativo à pasta do CLAUDE.md) e registra a linha na tabela
`## Regras sob demanda` (`| Arquivo | Palavras-chave |`). O `forge-run/scripts/context_pack.py` leva o arquivo ao subagente
quando alguma palavra-chave aparece no bloco da task (`sempre` = toda task). Sem `--aplicar`, só mostra o que faria.
Só usa a biblioteca padrão.
"""
import argparse, os, re, sys, unicodedata

CORE_RX = re.compile(r"idioma|escrita|seguran|segredo|comando|teste|fluxo|decis|regras? gera|commit|branch|ids? rastre")
TABLE_TITLE = "## Regras sob demanda"
TABLE_HEAD = "| Arquivo | Palavras-chave |\n|---|---|\n"
SUGGEST_BYTES = 800


def fold(s):
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn").lower().strip()


def slug(s):
    return re.sub(r"-+", "-", re.sub(r"[^a-z0-9]+", "-", fold(s))).strip("-") or "regra"


def read(p):
    try:
        with open(p, encoding="utf-8") as f:
            return f.read()
    except OSError:
        sys.exit(f"arquivo não encontrado: {p}")


def sections(text):
    """[(título, início, fim)] das seções de nível 2."""
    hs = [(m.group(1).strip(), m.start()) for m in re.finditer(r"(?m)^##\s+(.+?)\s*$", text)]
    return [(t, s, hs[i + 1][1] if i + 1 < len(hs) else len(text)) for i, (t, s) in enumerate(hs)]


def cmd_plano(a):
    text = read(a.arquivo)
    total = len(text.encode("utf-8"))
    print(f"{a.arquivo}: {total / 1024:.1f} KB")
    for t, s, e in sections(text):
        n = len(text[s:e].encode("utf-8"))
        core = bool(CORE_RX.search(fold(t))) or fold(t).startswith("regras sob demanda")
        tag = "núcleo" if core else ("SUGERIDA para sair" if n >= SUGGEST_BYTES else "pequena")
        print(f"  {n / 1024:5.1f} KB  {tag:18}  ## {t}")
    print("Mova com: claude_md.py mover --arquivo <CLAUDE.md> --secao \"<título>\" --palavras \"<termos que aparecem nas tasks do tema>\" --aplicar")
    return 0


def cmd_mover(a):
    text = read(a.arquivo)
    base = os.path.dirname(os.path.abspath(a.arquivo))
    sec = {fold(t): (t, s, e) for t, s, e in sections(text)}
    hit = sec.get(fold(a.secao))
    if not hit:
        sys.exit(f"seção não encontrada: ## {a.secao} (veja `plano`)")
    title, s, e = hit
    if fold(title).startswith("regras sob demanda"):
        sys.exit("a tabela de regras sob demanda fica no núcleo")
    keys = ", ".join(k.strip() for k in re.split(r"[,;]", a.palavras) if k.strip())
    if not keys:
        sys.exit("--palavras vazio: diga os termos que aparecem nas tasks do tema (ou `sempre`)")
    rel = a.destino or f"docs/regras/{slug(title)}.md"
    dest = os.path.join(base, rel)
    body = text[s:e].rstrip("\n")
    moved = "# " + body.lstrip("#").strip() + "\n\n> Saiu do `CLAUDE.md` do repositório (regra sob demanda). O pacote de contexto leva este arquivo às tasks que citam: " + keys + ".\n"
    new = (text[:s] + text[e:]).rstrip("\n") + "\n"
    row = f"| {rel} | {keys} |\n"
    t2 = [x for x in sections(new) if fold(x[0]).startswith("regras sob demanda")]
    if t2:
        _, ts, te = t2[0]
        block = new[ts:te].rstrip("\n")
        if "| Arquivo |" not in block:
            block += "\n\n" + TABLE_HEAD.rstrip("\n")
        if rel not in block:
            block += "\n" + row.rstrip("\n")
        new = new[:ts] + block + "\n" + ("\n" + new[te:].lstrip("\n") if new[te:].strip() else "")
    else:
        new += f"\n{TABLE_TITLE}\nO `context_pack.py` leva o arquivo quando uma palavra-chave aparece na task (`sempre` = toda task).\n\n{TABLE_HEAD}{row}"
    before, after = len(text.encode("utf-8")), len(new.encode("utf-8"))
    print(f"## {title} → {rel} ({len(body.encode('utf-8')) / 1024:.1f} KB); CLAUDE.md {before / 1024:.1f} KB → {after / 1024:.1f} KB; palavras-chave: {keys}")
    if not a.aplicar:
        print("(plano: nada foi gravado; use --aplicar)")
        return 0
    if os.path.exists(dest):
        sys.exit(f"{rel} já existe: escolha outro --destino")
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    with open(dest, "w", encoding="utf-8") as f:
        f.write(moved)
    with open(a.arquivo, "w", encoding="utf-8") as f:
        f.write(new)
    print("aplicado")
    return 0


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("plano")
    p.add_argument("--arquivo", default="CLAUDE.md")
    m = sub.add_parser("mover")
    m.add_argument("--arquivo", default="CLAUDE.md")
    m.add_argument("--secao", required=True)
    m.add_argument("--palavras", required=True)
    m.add_argument("--destino")
    m.add_argument("--aplicar", action="store_true")
    a = ap.parse_args()
    return {"plano": cmd_plano, "mover": cmd_mover}[a.cmd](a)


if __name__ == "__main__":
    sys.exit(main())
