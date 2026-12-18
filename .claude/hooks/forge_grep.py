#!/usr/bin/env python3
"""Limita a saída das buscas (grep, rg, git grep) dos subagentes, como hook PostToolUse do Claude Code.

Cada linha que uma busca traz fica no contexto do subagente e é relida em todas as chamadas seguintes. Quando a saída passa de
`forge.toml › [run] subagent_grep_max_chars` (padrão 4000; 0 desliga), o subagente recebe as primeiras linhas, quantas ficaram de
fora e em que arquivos elas estão, para refinar a busca. Com o cérebro do projeto ligado (`[run] brain`), vem junto, para os
arquivos que mais aparecem, para que servem (anotação em dia ou comentário do código): muitas vezes isso basta para não abrir nada.

Só age em subagente (`agent_id` no JSON do hook) e só quando o comando é apenas busca, com filtros como `head` e `sort`:
`git diff`, `cat`, `sed`, testes e build saem inteiros. A conversa do usuário e a do orquestrador não mudam.
Qualquer erro interno deixa a saída como está. Só usa a biblioteca padrão.
"""
import collections, json, os, re, shlex, sys

DEFAULT = 4000
MAX_LINE = 300   # linha de arquivo minificado ou gerado
MAX_FILES = 12   # arquivos citados no aviso
SEARCH = {"grep", "egrep", "fgrep", "rg"}
FILTERS = {"head", "tail", "sort", "uniq", "cut", "wc", "tr"}
NEUTRAL = {"cd", "echo", "true"}


def limit_of(start):
    """Limite do forge.toml mais próximo de `start`, subindo as pastas; None fora de um projeto forge."""
    d = os.path.abspath(start)
    while True:
        p = os.path.join(d, "forge.toml")
        if os.path.exists(p):
            with open(p, encoding="utf-8") as f:
                m = re.search(r"(?m)^\s*subagent_grep_max_chars\s*=\s*(\d+)", f.read())
            return int(m.group(1)) if m else DEFAULT
        if os.path.dirname(d) == d:
            return None
        d = os.path.dirname(d)


def only_search(command):
    """True se o comando só busca: cada parte é busca, filtro de busca ou cd/echo."""
    lex = shlex.shlex(command.replace("\n", " ; "), posix=True, punctuation_chars=True)
    lex.whitespace_split = True
    lex.commenters = ""
    parts, sep = [[]], [""]
    for tok in lex:
        if tok and set(tok) <= set(";|&"):
            parts.append([])
            sep.append(tok)
        else:
            parts[-1].append(tok)
    found = False
    for words, before in zip(parts, sep):
        if not words:
            continue
        name = os.path.basename(words[0])
        if name in SEARCH or (name == "git" and "grep" in words[1:4]):
            found = True
        elif name == "xargs" and before == "|" and SEARCH & set(words[1:5]):
            found = True
        elif not (name in NEUTRAL or (name in FILTERS and before == "|")):
            return False
    return found


def file_of(line):
    """Arquivo de uma linha de busca (`caminho:12:texto`, `caminho:texto` ou só `caminho`); vazio se não der para saber."""
    m = re.match(r"([^\s:]*[/.][^\s:]*)(?::|$)", line)
    return m.group(1) if m else ""


def shorten(text, limit):
    """Saída com até `limit` caracteres de resultado mais o aviso; None se já cabe."""
    if len(text) <= limit:
        return None
    lines = text.splitlines()
    kept, size = [], 0
    for ln in lines:
        if len(ln) > MAX_LINE:
            ln = ln[:MAX_LINE] + "…"
        if size + len(ln) + 1 > limit:
            break
        kept.append(ln)
        size += len(ln) + 1
    rest = lines[len(kept):]
    if not rest:  # só as linhas longas foram encurtadas
        return "\n".join(kept) + f"\n\n[forge] Linhas com mais de {MAX_LINE} caracteres foram encurtadas."
    note = f"\n\n[forge] Busca longa: {len(kept)} de {len(lines)} linhas. Ficaram de fora {len(rest)}."
    files = collections.Counter(f for f in map(file_of, rest) if f)
    if len(files) > 1 and len(files) < len(rest):
        top = files.most_common(MAX_FILES)
        note += " Onde estão: " + ", ".join(f"{f} ({n})" for f, n in top)
        note += f" e mais {len(files) - len(top)} arquivo(s)." if len(files) > len(top) else "."
    return "\n".join(kept) + note + " Se precisar delas, refine: padrão mais específico, uma pasta ou um arquivo só, ou grep -l."


def project_of(start):
    d = os.path.abspath(start)
    while not os.path.exists(os.path.join(d, "forge.toml")):
        if os.path.dirname(d) == d:
            return ""
        d = os.path.dirname(d)
    return d


def brain_note(start, cwd, command, text, top=6):
    """O que o cérebro sabe dos arquivos que mais aparecem na busca; vazio se ele está desligado ou não sabe nada."""
    try:
        root = project_of(start)
        scripts = os.path.join(root, ".claude", "skills", "forge-run", "scripts")
        if not root or not os.path.isfile(os.path.join(scripts, "cerebro.py")):
            return ""
        m = re.match(r"\s*cd\s+(\"[^\"]+\"|'[^']+'|\S+)\s*(?:&&|;)", command)
        base = os.path.join(cwd, m.group(1).strip("\"'")) if m else cwd
        files = collections.Counter(f for f in map(file_of, text.splitlines()) if f)
        paths = [os.path.normpath(os.path.join(base, f)) for f, _ in files.most_common(top * 3)]
        sys.path.insert(0, scripts)
        import cerebro
        lines = cerebro.describe(root, [p for p in paths if os.path.isfile(p)][: top * 2])[:top]
    except Exception:
        return ""
    return "\n\n[forge] O cérebro do projeto sobre os arquivos que mais aparecem:\n" + "\n".join(lines) if lines else ""


def main():
    data = json.load(sys.stdin)
    out = data.get("tool_response")
    if data.get("tool_name") != "Bash" or not data.get("agent_id") or not isinstance(out, dict):
        return
    text = out.get("stdout")
    if not isinstance(text, str) or not only_search((data.get("tool_input") or {}).get("command") or ""):
        return
    limit = limit_of(os.environ.get("CLAUDE_PROJECT_DIR") or data.get("cwd") or ".")
    new = shorten(text, limit) if limit else None
    if new is not None and len(new) < len(text):
        new += brain_note(os.environ.get("CLAUDE_PROJECT_DIR") or data.get("cwd") or ".", data.get("cwd") or ".", (data.get("tool_input") or {}).get("command") or "", text)
        print(json.dumps({"hookSpecificOutput": {"hookEventName": "PostToolUse", "updatedToolOutput": dict(out, stdout=new)}}))


if __name__ == "__main__":
    try:
        main()
    except Exception:  # falha aberta: a saída original segue
        pass
    sys.exit(0)
