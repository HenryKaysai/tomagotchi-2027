#!/usr/bin/env python3
"""Sincroniza as skills: `.claude/skills/` é a fonte; `.agents/skills/` (Codex) e `.cursor/skills/` (Cursor) são espelhos.

Uso:
  python3 tools/sync-skills.py            copia da fonte para os espelhos (cria, atualiza e remove o que sobrou)
  python3 tools/sync-skills.py --check    só confere: sai com 1 e lista as diferenças, sem alterar nada
  python3 tools/sync-skills.py --dry-run  mostra o que seria feito

Quais espelhos existem vem de `forge.toml › [project] mirrors` ("codex" = .agents, "cursor" = .cursor; padrão os dois): o espelho
desligado é apagado. Ignora __pycache__ e *.pyc. Só usa a biblioteca padrão.
"""
import argparse, filecmp, os, re, shutil, sys

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
SRC = os.path.join(ROOT, ".claude", "skills")
ALL_MIRRORS = {"codex": os.path.join(ROOT, ".agents", "skills"), "cursor": os.path.join(ROOT, ".cursor", "skills")}


def wanted():
    """Espelhos pedidos em forge.toml › [project] mirrors (sem a chave: os dois)."""
    try:
        text = open(os.path.join(ROOT, "forge.toml"), encoding="utf-8").read()
    except OSError:
        return set(ALL_MIRRORS)
    sec = re.search(r"(?ms)^\[project\]\s*$(.*?)(?=^\[)", text + "\n[")
    m = re.search(r"(?m)^\s*mirrors\s*=\s*\[([^\]]*)\]", sec.group(1)) if sec else None
    return set(re.findall(r'"(\w+)"', m.group(1))) & set(ALL_MIRRORS) if m else set(ALL_MIRRORS)


MIRRORS = [p for k, p in ALL_MIRRORS.items() if k in wanted()]
OFF = [p for k, p in ALL_MIRRORS.items() if k not in wanted()]
IGNORE = shutil.ignore_patterns("__pycache__", "*.pyc", ".pytest_cache")


def diff(a, b, rel=""):
    """Lista (tipo, caminho relativo) das diferenças entre a fonte `a` e o espelho `b`."""
    out = []
    if not os.path.isdir(b):
        return [("falta", rel or ".")]
    d = filecmp.dircmp(a, b, ignore=["__pycache__", ".pytest_cache"])
    out += [("falta", os.path.join(rel, n)) for n in d.left_only if not n.endswith(".pyc")]
    out += [("sobra", os.path.join(rel, n)) for n in d.right_only if not n.endswith(".pyc")]
    out += [("difere", os.path.join(rel, n)) for n in d.diff_files]
    for sub in d.common_dirs:
        out += diff(os.path.join(a, sub), os.path.join(b, sub), os.path.join(rel, sub))
    # arquivos "iguais" por stat podem divergir no conteúdo: compara de verdade
    for n in d.same_files:
        if not filecmp.cmp(os.path.join(a, n), os.path.join(b, n), shallow=False):
            out.append(("difere", os.path.join(rel, n)))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    if not os.path.isdir(SRC):
        sys.exit(f"fonte não encontrada: {SRC}")
    total = 0
    for m in OFF:
        base = os.path.dirname(m)
        if os.path.isdir(m):
            total += 1
            print(f"{os.path.relpath(m, ROOT)}: desligado em forge.toml › [project] mirrors" + ("" if a.check or a.dry_run else ": apagado"))
            if not (a.check or a.dry_run):
                shutil.rmtree(m)
                if not os.listdir(base):
                    os.rmdir(base)
    for m in MIRRORS:
        changes = diff(SRC, m)
        total += len(changes)
        label = os.path.relpath(m, ROOT)
        if a.check or a.dry_run:
            for kind, p in changes[:30]:
                print(f"[{label}] {kind}: {p}")
            if len(changes) > 30:
                print(f"[{label}] ... e mais {len(changes) - 30}")
            continue
        if changes:
            if os.path.isdir(m):
                shutil.rmtree(m)
            shutil.copytree(SRC, m, ignore=IGNORE)
            print(f"{label}: {len(changes)} diferença(s) corrigida(s)")
        else:
            print(f"{label}: já sincronizado")
    if a.check:
        print("espelhos OK" if total == 0 else f"{total} diferença(s): rode python3 tools/sync-skills.py")
        sys.exit(1 if total else 0)
    if a.dry_run:
        print(f"{total} diferença(s) a corrigir")


if __name__ == "__main__":
    main()
