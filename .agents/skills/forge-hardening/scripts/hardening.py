#!/usr/bin/env python3
"""Agrupa os itens abertos dos registros do modelo autônomo por funcionalidade, para o /forge-hardening.

Uso (a partir da raiz do X-docs, ou com --project-root):
  python3 hardening.py resumo [--json]            grupos (trecho da funcionalidade antes de `›`) com a contagem por tipo
  python3 hardening.py grupo "Prontuário" [--json]  os itens abertos de um grupo, dos três registros
Lê docs/decisoes-sensiveis.md, docs/perguntas-ao-cliente.md e docs/pendencias-pre-producao.md pelo registros.py.
Só usa a biblioteca padrão.
"""
import argparse, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))


def registros_module(root):
    for p in (os.path.join(root, ".claude", "skills", "forge-discovery", "scripts"),
              os.path.normpath(os.path.join(HERE, "..", "..", "forge-discovery", "scripts"))):
        if os.path.isfile(os.path.join(p, "registros.py")):
            sys.path.insert(0, p)
            import registros  # noqa: E402
            return registros
    sys.exit("registros.py não encontrado (forge-discovery/scripts)")


def group_of(func):
    g = (func or "").split("›")[0].strip()
    return g or "(sem funcionalidade)"


def open_items(root):
    reg = registros_module(root)
    items = []
    for kind in reg.KINDS:
        _, rows, _ = reg.load(reg.path_of(root, kind), kind)
        for r in rows:
            if reg.is_open(r):
                items.append(dict(r, tipo=kind, grupo=group_of(r.get("Funcionalidade"))))
    return items


def summary(items):
    out = {}
    for it in items:
        g = out.setdefault(it["grupo"], {"sensivel": 0, "cliente": 0, "pre-producao": 0})
        g[it["tipo"]] += 1
    return dict(sorted(out.items(), key=lambda kv: (-kv[1]["sensivel"], kv[0])))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--project-root", default=".")
    sub = ap.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("resumo")
    g = sub.add_parser("grupo")
    g.add_argument("nome")
    for p in (r, g):
        p.add_argument("--json", action="store_true")
        p.add_argument("--project-root", default=argparse.SUPPRESS)
    a = ap.parse_args()
    root = os.path.abspath(a.project_root)
    items = open_items(root)
    if a.cmd == "resumo":
        s = summary(items)
        if a.json:
            print(json.dumps(s, ensure_ascii=False, indent=2))
            return 0
        if not s:
            print("nada aberto nos registros: não há o que revisar")
            return 0
        print("| Grupo | Sensíveis | Perguntas ao cliente | Pré-produção |\n|---|---|---|---|")
        for k, v in s.items():
            print(f"| {k} | {v['sensivel']} | {v['cliente']} | {v['pre-producao']} |")
        print(f"\nTotal: {len(items)} item(ns) aberto(s) em {len(s)} grupo(s)")
        return 0
    sel = [it for it in items if it["grupo"].casefold() == a.nome.strip().casefold()]
    if a.json:
        print(json.dumps(sel, ensure_ascii=False, indent=2))
    else:
        for it in sel:
            print(f"- {it['ID']} [{it['tipo']}] {it['Funcionalidade']}: {it['Decisão']}" + (f" — por quê: {it['Por que importa']}" if it.get("Por que importa") else ""))
        if not sel:
            print(f"nenhum item aberto no grupo {a.nome!r}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
