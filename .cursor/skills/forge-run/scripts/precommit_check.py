#!/usr/bin/env python3
"""Checagem determinística do que está prestes a ser commitado (segredos, arquivos proibidos, marcadores de conflito).

Uso (no repositório que será commitado, depois de `git add`):
  python3 precommit_check.py [--repo .] [--task S01-BE-03] [--permitir caminho ...] [--project-root .] [--max-kb 1024] [--json]

`--repo` aceita o caminho ou o id/nome do repositório no forge.toml. Também bloqueia arquivo que não é da task: a configuração do
Claude Code (`.claude/settings*.json`) e, com `--task`, o que já estava mudado antes de ela começar (`task.py start` guarda a lista).
Se o arquivo é mesmo parte do commit, libere-o pelo nome com `--permitir`.

Olha só o que está no índice (`git diff --cached`). Sai com 0 se não há achado bloqueante, 1 se há, 2 em erro.
Nunca imprime o valor de um segredo, só o arquivo, a linha e o tipo. Para marcar um falso positivo
(fixture de teste, valor público), ponha `forge-allow-secret` na mesma linha, em um comentário.
Só usa a biblioteca padrão.
"""
import argparse, fnmatch, json, os, re, subprocess, sys, tomllib

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import context_pack  # noqa: E402

CONFIG = re.compile(r"(^|/)\.claude/settings[^/]*\.json$")

FORBIDDEN = [".env", ".env.*", "*.pem", "*.key", "*.p12", "*.pfx", "*.jks", "*.keystore", "id_rsa", "id_rsa.*",
             "id_ed25519", "id_ed25519.*", "credentials*.json", "service-account*.json", "secrets.*", "*.sqlite", "*.db"]
ALLOWED_NAMES = {".env.example", ".env.sample", ".env.template"}

SECRET_PATTERNS = [
    ("chave AWS", re.compile(r"\bAKIA[0-9A-Z]{16}\b")),
    ("chave privada", re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY")),
    ("token GitHub", re.compile(r"\bgh[pousr]_[A-Za-z0-9]{30,}\b")),
    ("token Slack", re.compile(r"\bxox[baprs]-[A-Za-z0-9-]{10,}\b")),
    ("chave Google", re.compile(r"\bAIza[0-9A-Za-z_\-]{35}\b")),
    ("JWT", re.compile(r"\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b")),
    ("credencial em URL", re.compile(r"[a-z][a-z0-9+.-]*://[^/\s:@]+:[^/\s:@]{4,}@")),
    ("atribuição de segredo", re.compile(
        r"(?i)\b(password|passwd|pwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token|private[_-]?key)\b"
        r"\s*[:=]\s*[\"']([^\"'\s]{8,})[\"']")),
]
PLACEHOLDER = re.compile(r"(?i)(<[^>]+>|\{\{|\$\{|%\(|^(?:change.?me|example|sample|dummy|placeholder|your[_-]|xxx+|\*{3,}|todo|fake|secret123|test$|test[_-]))")
CONFLICT = re.compile(r"^(<<<<<<< |>>>>>>> |=======$)")


def git(repo, *args):
    r = subprocess.run(["git", "-C", repo, *args], capture_output=True, text=True)
    if r.returncode != 0:
        raise RuntimeError(r.stderr.strip() or "git falhou")
    return r.stdout


def added_lines(repo):
    """Rende (arquivo, número da linha, texto) das linhas adicionadas no índice."""
    out = git(repo, "diff", "--cached", "--unified=0", "--no-color", "--diff-filter=ACMR")
    path, ln = None, 0
    for line in out.splitlines():
        if line.startswith("+++ "):
            path = line[6:] if line.startswith("+++ b/") else None
        elif line.startswith("@@"):
            m = re.search(r"\+(\d+)", line)
            ln = int(m.group(1)) - 1 if m else 0
        elif line.startswith("+") and not line.startswith("+++"):
            ln += 1
            if path:
                yield path, ln, line[1:]


def resolve(root, ref):
    """Pasta do repositório: caminho que existe ou id/nome do forge.toml."""
    if os.path.isdir(ref):
        return ref
    try:
        cfg = tomllib.loads(context_pack.read(os.path.join(root, "forge.toml")))
    except tomllib.TOMLDecodeError:
        cfg = {}
    return context_pack.repo_path(cfg, root, ref) or ref


def foreign(root, repo, task, files, allowed):
    """(arquivo, motivo) do que está no índice e não é da task."""
    before = set()
    m = re.match(r"(S\d{2})-[A-Z]{2}-\d+$", task or "")
    if m:
        try:
            with open(os.path.join(root, "_bmad-output", "forge", m.group(1), f"antes-{task}.json"), encoding="utf-8") as fh:
                d = json.load(fh)
            if os.path.realpath(d.get("repo", "")) == os.path.realpath(repo):
                before = set(d.get("arquivos", []))
        except (OSError, ValueError):
            pass
    for f in files:
        if f in allowed:
            continue
        if CONFIG.search(f):
            yield f, "configuração do Claude Code, não faz parte da task"
        elif f in before:
            yield f, "já estava mudado antes da task começar"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", default=".")
    ap.add_argument("--task", default="")
    ap.add_argument("--permitir", action="append", default=[], metavar="CAMINHO")
    ap.add_argument("--project-root", default=".")
    ap.add_argument("--max-kb", type=int, default=1024)
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    a.repo = resolve(os.path.abspath(a.project_root), a.repo)
    try:
        files = [f for f in git(a.repo, "diff", "--cached", "--name-only", "-z", "--diff-filter=ACMR").split("\0") if f]
        touched = [f for f in git(a.repo, "diff", "--cached", "--name-only", "-z", "--no-renames").split("\0") if f]
    except RuntimeError as e:
        print("erro:", e, file=sys.stderr)
        sys.exit(2)
    found = []  # (nivel, arquivo, linha, tipo)
    alien = list(foreign(os.path.abspath(a.project_root), a.repo, a.task, touched, set(a.permitir)))
    found += [("bloqueante", f, 0, "arquivo alheio: " + why) for f, why in alien]
    for f in files:
        base = os.path.basename(f)
        if base not in ALLOWED_NAMES and any(fnmatch.fnmatch(base, pat) for pat in FORBIDDEN):
            found.append(("bloqueante", f, 0, "arquivo que não deve ser versionado"))
        try:
            size = int(git(a.repo, "cat-file", "-s", f":{f}").strip())
            if size > a.max_kb * 1024:
                found.append(("aviso", f, 0, f"arquivo grande ({size // 1024} KB)"))
        except (RuntimeError, ValueError):
            pass
    for f, ln, text in added_lines(a.repo):
        if "forge-allow-secret" in text:
            continue
        if CONFLICT.match(text):
            found.append(("bloqueante", f, ln, "marcador de conflito de merge"))
            continue
        for kind, rx in SECRET_PATTERNS:
            m = rx.search(text)
            if not m:
                continue
            value = m.group(m.lastindex) if m.lastindex else m.group(0)
            if kind == "atribuição de segredo" and PLACEHOLDER.search(value):
                continue
            if kind == "credencial em URL" and PLACEHOLDER.search(m.group(0)):
                continue
            found.append(("bloqueante", f, ln, f"possível segredo: {kind}"))
            break
    block = [x for x in found if x[0] == "bloqueante"]
    if a.json:
        print(json.dumps({"resultado": "BLOQUEADO" if block else "OK", "arquivos": len(files),
                          "achados": [dict(zip(("nivel", "arquivo", "linha", "tipo"), x)) for x in found]},
                         ensure_ascii=False, indent=2))
    else:
        print(("BLOQUEADO" if block else "OK") + f" — {len(files)} arquivo(s) no índice, {len(block)} bloqueante(s), "
              f"{len(found) - len(block)} aviso(s)")
        for n, f, ln, t in found:
            print(f"- [{n}] {f}{':' + str(ln) if ln else ''}: {t}")
        if alien:
            print("Arquivo alheio: tire do índice (`git restore --staged <arquivo>`) e deixe como está. Se ele é mesmo parte da task, rode de "
                  "novo com `--permitir <arquivo>` e diga no resumo por quê.")
        if len(block) > len(alien):
            print("Corrija (remova o segredo do código, use variável de ambiente e `.env.example`) e rode `git add` de novo. "
                  "Falso positivo: comente `forge-allow-secret` na linha.")
    sys.exit(1 if block else 0)


if __name__ == "__main__":
    main()
