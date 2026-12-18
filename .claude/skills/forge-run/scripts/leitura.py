#!/usr/bin/env python3
"""Confere, pelo registro das conversas do Claude Code, que arquivos a revisão final de fato abriu.

Uso: python3 leitura.py --sprint S01 --repo backend [--project-root .]

Lê os subagentes cujo pedido é a revisão final daquele repositório (`~/.claude/projects/<projeto>/<sessão>/subagents/*.jsonl`, ou
FORGE_TRANSCRIPTS). Conta como aberto: o arquivo lido com Read, o que aparece num diff (`+++ b/<arquivo>`) e o citado num comando que
mostra conteúdo (git diff, git show, cat, sed, head, tail). Busca com grep, `--stat` e chamada que deu erro não contam. O registro
prova que o conteúdo chegou ao revisor, não que ele pensou sobre ele. Só usa a biblioteca padrão.
"""
import argparse, glob, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import usage  # noqa: E402

SHOW = re.compile(r"(?:^|[\s;&|(])(?:git\b[^|;&]*\s(?:diff|show)|cat|sed|head|tail|bat)\s")
NAMES = re.compile(r"--(?:stat|shortstat|numstat|name-only|name-status)\b")


def transcripts(root, tdir=""):
    base = tdir or os.environ.get("FORGE_TRANSCRIPTS") or os.path.join(os.path.expanduser("~"), ".claude", "projects", usage.slug(root))
    return glob.glob(os.path.join(glob.escape(base), "*", "subagents", "*.jsonl"))


def blocks(path):
    """Conteúdo das mensagens, em ordem: texto solto ou bloco."""
    with open(path, encoding="utf-8", errors="replace") as fh:
        for line in fh:
            try:
                c = (json.loads(line).get("message") or {}).get("content")
            except (ValueError, AttributeError):
                continue
            yield from [c] if isinstance(c, str) else [x for x in c or [] if isinstance(x, dict)]


def is_review(first, sprint, rid):
    return bool(re.search(rf"\bfinal {re.escape(sprint)} `?{re.escape(rid)}(?![\w-])", first) or f"forge/{sprint}/revisao/{rid}.md" in first)


def cites(text, rel):
    return bool(re.search(r"(?:^|[\s'\"/:=])" + re.escape(rel) + r"(?=$|[\s'\";|&)])", text))


def opened(root, sprint, rid, folder, files, tdir=""):
    """Conjunto dos `files` (relativos a `folder`) abertos pela revisão; None se não há registro dela."""
    found, seen = False, set()
    for p in transcripts(root, tdir):
        try:
            items = blocks(p)
            first = next(items, "")
            first = first if isinstance(first, str) else str(first.get("text", ""))
            if not is_review(first, sprint, rid):
                continue
            found, calls = True, {}
            for x in items:
                if isinstance(x, str):
                    continue
                if x.get("type") == "tool_use":
                    calls[x.get("id")] = (x.get("name"), x.get("input") or {})
                elif x.get("type") == "tool_result" and not x.get("is_error"):
                    name, inp = calls.get(x.get("tool_use_id"), ("", {}))
                    body = x.get("content")
                    body = body if isinstance(body, str) else "\n".join(str(b.get("text", "")) for b in body or [] if isinstance(b, dict))
                    diff = set(re.findall(r"\+\+\+ b/(\S.*)", body))
                    cmd = str(inp.get("command", "")) if name == "Bash" else ""
                    shows = bool(cmd and SHOW.search(cmd) and not NAMES.search(cmd))
                    read = os.path.normpath(str(inp.get("file_path", ""))) if name == "Read" else ""
                    for f in files:
                        if f not in seen and (read == os.path.join(folder, f) or (shows and cites(cmd, f)) or any(d == f or d.endswith("/" + f) for d in diff)):
                            seen.add(f)
        except OSError:
            continue
    return seen if found else None


def main():
    import escopo
    ap = argparse.ArgumentParser()
    ap.add_argument("--sprint", required=True)
    ap.add_argument("--repo", required=True)
    ap.add_argument("--project-root", default=".")
    a = ap.parse_args()
    root = os.path.abspath(a.project_root)
    s = escopo.load_json(os.path.join(escopo.out_dir(root, a.sprint), "revisao", f"{a.repo}.json"), None)
    if not s:
        sys.exit(f"sem escopo da revisão final de {a.repo}: rode escopo.py --sprint {a.sprint}")
    got = opened(root, a.sprint, a.repo, s["pasta"], s["obrigatorios"])
    if got is None:
        print(f"{a.repo}: nenhum registro da revisão final")
        return 1
    print(f"{a.repo}: {len(got)} de {len(s['obrigatorios'])} arquivo(s) obrigatórios abertos")
    for f in s["obrigatorios"]:
        print(("  ok   " if f in got else "  não  ") + f)
    return 0


if __name__ == "__main__":
    sys.exit(main())
