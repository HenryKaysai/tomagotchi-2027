#!/usr/bin/env python3
"""Registros do modelo autônomo do forge: o que antes virava lacuna e travava o fluxo agora é decidido e anotado aqui.

Três arquivos em `docs/`, cada um com ID estável e próprio:
  sensivel      docs/decisoes-sensiveis.md     DS-nnn  decisão jurídica, LGPD, segurança ou dado pessoal que o agente tomou
                                                       (com pesquisa) para seguir; revista no /forge-hardening
  cliente       docs/perguntas-ao-cliente.md   PC-nnn  o que só o cliente responde; o agente adotou a opção mais provável
  pre-producao  docs/pendencias-pre-producao.md PP-nnn  o que precisa existir antes de produção (advogado, custo, contrato,
                                                       registro, certificação); nunca bloqueia o desenvolvimento

Nada aqui bloqueia task, sprint ou fase. O `/forge-hardening` lê os três e decide com o usuário o que muda.

Uso (a partir da raiz do X-docs, ou com --project-root):
  python3 registros.py add --tipo sensivel --funcionalidade "Prontuário › anexar exame" --decisao "…" \
          [--porque "…"] [--fonte "…"] [--reverter "…"] [--sprint S05] [--origem "S05-BE-03"]
  python3 registros.py add --tipo cliente --funcionalidade "…" --decisao "pergunta: …; adotado: …" [...]
  python3 registros.py add --tipo pre-producao --funcionalidade "…" --decisao "o que falta" [...]
  python3 registros.py resolve DS-004 --nota "revisto no hardening de 12/2026: mantido"
  python3 registros.py report [--sprint S05]        abertos por arquivo; com --sprint, quantos a sprint criou
Saída 3 em `add` = quase igual a um aberto do mesmo arquivo (use --force). Só usa a biblioteca padrão.
"""
import argparse, difflib, os, re, sys, time

KINDS = {
    "sensivel": ("decisoes-sensiveis.md", "DS", "Decisões sensíveis",
                 "Decisões jurídicas, de LGPD, de segurança ou de dado pessoal que os agentes tomaram sozinhos, com pesquisa, para o "
                 "desenvolvimento não parar. Cada linha diz **qual funcionalidade** é afetada e **por que** isso importa: sem alerta "
                 "genérico. Nada aqui bloqueia o desenvolvimento; tudo é revisto no `/forge-hardening`."),
    "cliente": ("perguntas-ao-cliente.md", "PC", "Perguntas ao cliente",
                "O que só o cliente responde. O agente adotou a opção mais provável e seguiu; a resposta do cliente confirma ou vira "
                "mudança. Use como pauta da próxima conversa."),
    "pre-producao": ("pendencias-pre-producao.md", "PP", "Pendências antes de produção",
                     "O que precisa existir antes de ir para produção (parecer jurídico, custo aprovado, contrato, registro, "
                     "certificação, `ENFORCE_COMPLIANCE` ligado). Nunca bloqueia o desenvolvimento."),
}
COLS = ["ID", "Funcionalidade", "Decisão", "Por que importa", "Fonte", "Como reverter", "Origem", "Data", "Situação"]
SIM = 0.85


def fold(s):
    import unicodedata
    return "".join(c for c in unicodedata.normalize("NFKD", s.lower()) if not unicodedata.combining(c))


def path_of(root, kind):
    return os.path.join(root, "docs", KINDS[kind][0])


def load(path, kind):
    fname, prefix, title, intro = KINDS[kind]
    text = open(path, encoding="utf-8").read() if os.path.exists(path) else ""
    rows, pre, post = [], f"# {title}\n\n{intro}\n\n", "Situação: `aberta` · `revista — <nota>`."
    lines = text.splitlines()
    head = next((i for i, l in enumerate(lines) if re.match(r"\|\s*ID\s*\|", l)), None)
    if head is not None:
        pre = "\n".join(lines[:head]).rstrip("\n") + "\n\n"
        j = head + 2
        while j < len(lines) and lines[j].startswith("|"):
            c = [x.strip() for x in re.split(r"(?<!\\)\|", lines[j].strip().strip("|"))]
            c += [""] * (len(COLS) - len(c))
            rows.append(dict(zip(COLS, c)))
            j += 1
        post = "\n".join(lines[j:]).strip("\n") or post
    return pre, rows, post


def save(path, pre, rows, post):
    body = "| " + " | ".join(COLS) + " |\n|" + "---|" * len(COLS)
    for r in rows:
        body += "\n| " + " | ".join(str(r.get(k, "")).replace("|", "\\|").replace("\n", " ") for k in COLS) + " |"
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write(pre + body + "\n\n" + post + "\n")


def is_open(r):
    return fold(r.get("Situação", "")).startswith("aberta")


def cmd_add(a, root):
    p = path_of(root, a.tipo)
    pre, rows, post = load(p, a.tipo)
    prefix = KINDS[a.tipo][1]
    key = fold(f"{a.funcionalidade} {a.decisao}")
    if not a.force:
        for r in rows:
            if is_open(r) and difflib.SequenceMatcher(None, key, fold(f"{r['Funcionalidade']} {r['Decisão']}")).ratio() >= SIM:
                print(f"quase igual a {r['ID']}: {r['Decisão']} (use --force para gravar mesmo assim)")
                return 3
    nums = [int(m.group(1)) for r in rows for m in [re.match(rf"{prefix}-(\d+)", r["ID"])] if m]
    rid = f"{prefix}-{(max(nums) + 1 if nums else 1):03d}"
    origem = " · ".join(x for x in (a.sprint, a.origem) if x)
    rows.append({"ID": rid, "Funcionalidade": a.funcionalidade, "Decisão": a.decisao, "Por que importa": a.porque or "",
                 "Fonte": a.fonte or "", "Como reverter": a.reverter or "", "Origem": origem,
                 "Data": time.strftime("%Y-%m-%d"), "Situação": "aberta"})
    save(p, pre, rows, post)
    print(rid)
    return 0


def cmd_resolve(a, root):
    prefix = a.id.split("-")[0]
    kind = next((k for k, v in KINDS.items() if v[1] == prefix), None)
    if not kind:
        sys.exit(f"ID desconhecido: {a.id}")
    p = path_of(root, kind)
    pre, rows, post = load(p, kind)
    for r in rows:
        if r["ID"] == a.id:
            r["Situação"] = f"revista — {a.nota}"
            save(p, pre, rows, post)
            print(f"{a.id} revista")
            return 0
    sys.exit(f"{a.id} não encontrado em docs/{KINDS[kind][0]}")


def counts(root, sprint=None):
    out = {}
    for kind in KINDS:
        _, rows, _ = load(path_of(root, kind), kind)
        out[kind] = {"abertos": sum(is_open(r) for r in rows),
                     "da_sprint": sum(1 for r in rows if sprint and r.get("Origem", "").split(" · ")[0] == sprint)}
    return out


def cmd_report(a, root):
    c = counts(root, a.sprint)
    for kind, v in c.items():
        extra = f" · {v['da_sprint']} criado(s) na {a.sprint}" if a.sprint else ""
        print(f"{KINDS[kind][0]}: {v['abertos']} aberto(s){extra}")
    return 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--project-root", default=".")
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("add")
    s.add_argument("--tipo", required=True, choices=list(KINDS))
    s.add_argument("--funcionalidade", required=True)
    s.add_argument("--decisao", required=True)
    for k in ("porque", "fonte", "reverter", "sprint", "origem"):
        s.add_argument(f"--{k}", default="")
    s.add_argument("--force", action="store_true")
    r = sub.add_parser("resolve")
    r.add_argument("id")
    r.add_argument("--nota", required=True)
    rp = sub.add_parser("report")
    rp.add_argument("--sprint")
    for p in (s, r, rp):
        p.add_argument("--project-root", default=argparse.SUPPRESS)
    a = ap.parse_args()
    root = os.path.abspath(a.project_root)
    return {"add": cmd_add, "resolve": cmd_resolve, "report": cmd_report}[a.cmd](a, root)


if __name__ == "__main__":
    sys.exit(main())
