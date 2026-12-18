#!/usr/bin/env python3
"""Guard rails do fluxo forge, executados como hook PreToolUse do Claude Code.

Lê do stdin o JSON do hook (tool_name, tool_input, cwd) e **bloqueia** (saída 2, motivo no stderr, que o agente lê) o que o fluxo proíbe:
  1. editar ADR `Aceito` (só vale a edição que a marca `Substituído por ADR-nnn`; crie uma ADR nova que a substitua);
  2. editar o contrato de uma sprint depois de `fechado`, salvo acrescentar um adendo (linhas novas numa seção `## Adendos`, ou uma
     seção `## Adendo …` no fim do arquivo, sem tocar em nada do que já estava escrito);
  3. gravar `.env` real (só `.env.example`);
  4. editar os espelhos `.agents/skills` e `.cursor/skills` à mão (a fonte é `.claude/skills`; depois `tools/sync-skills.py`);
  5. gravar nos arquivos `_bmad-output/forge/allow-*` (autorizações são do usuário);
  6. Bash: `git commit`/`git push` com `--no-verify`; `git push --force`; `git commit` direto em branch protegida (main/master)
     enquanto uma sprint está `em execução`;
  7. Bash, com sprint `em execução` e `forge.toml › [tests]` configurado: chamar direto o executor de testes ou de build que o
     `[tests]` já cobre (ex.: `dotnet test`, `npm test`, `pytest`, `dotnet build`) em vez do `suite.py`, que aplica prioridade
     baixa, limite de paralelismo, a trava da suíte com banco e a saída resumida. Exceção pontual: o usuário cria
     `_bmad-output/forge/allow-direct-tests`.
Desligue tudo com a variável de ambiente FORGE_GUARD=off (é uma escolha do usuário, não do agente). Autorização pontual de edição do
contrato: o usuário cria `_bmad-output/forge/allow-contract-edit`.
Qualquer erro interno **não bloqueia** (falha aberta). Só usa a biblioteca padrão.
"""
import json, os, re, subprocess, sys, unicodedata

try:
    import tomllib
except ImportError:  # Python < 3.11: a regra 7 fica desligada
    tomllib = None

RUNNERS = [  # (padrão no comando, nome mostrado)
    (r"\bdotnet\s+test\b", "dotnet test"), (r"\bdotnet\s+build\b", "dotnet build"),
    (r"\b(npm|pnpm|yarn|bun)\s+(run\s+)?test\b", "npm test"), (r"\b(npx\s+|pnpm\s+exec\s+)?(vitest|jest)\b", "vitest/jest"),
    (r"\b(python3?\s+-m\s+)?pytest\b", "pytest"), (r"\bgo\s+test\b", "go test"), (r"\bcargo\s+test\b", "cargo test"),
    (r"\b(mvn|\./mvnw)\b[^|;&]*\btest\b", "mvn test"), (r"\b(gradle|\./gradlew)\b[^|;&]*\btest\b", "gradle test"),
    (r"\b(bundle\s+exec\s+)?rspec\b", "rspec"), (r"\bphpunit\b", "phpunit"), (r"\bmix\s+test\b", "mix test"),
]

ALLOWED_ENV = {".env.example", ".env.sample", ".env.template"}


def fold(s):
    return "".join(c for c in unicodedata.normalize("NFKD", s.lower()) if not unicodedata.combining(c))


def read(p):
    try:
        with open(p, encoding="utf-8") as f:
            return f.read()
    except OSError:
        return ""


def block(msg):
    print("[forge-guard] " + msg, file=sys.stderr)
    sys.exit(2)


def find_root(start):
    d = os.path.abspath(start)
    while True:
        if os.path.exists(os.path.join(d, "forge.toml")):
            return d
        parent = os.path.dirname(d)
        if parent == d:
            return None
        d = parent


def status_of(text):
    m = re.search(r"\*\*Status:\*\*\s*([^\n·|]+)", text[:3000])
    return fold(m.group(1).strip()) if m else ""


def sprint_running(root):
    for p in os.listdir(os.path.join(root, "sprints")) if os.path.isdir(os.path.join(root, "sprints")) else []:
        if status_of(read(os.path.join(root, "sprints", p, "README.md"))).startswith("em execucao"):
            return True
    return False


def protected_branches(root):
    m = re.search(r"(?m)^\[guard\][^\[]*?protected_branches\s*=\s*\[([^\]]*)\]", read(os.path.join(root, "forge.toml")), re.S)
    return re.findall(r"[\"']([^\"']+)[\"']", m.group(1)) if m else ["main", "master"]


def edited(old, ti):
    """Texto do arquivo depois de Write, Edit ou MultiEdit; None se não dá para saber."""
    if "content" in ti:
        return ti["content"]
    for e in ti.get("edits") or [ti]:
        a, b = e.get("old_string"), e.get("new_string")
        if not a or b is None or a not in old:
            return None
        old = old.replace(a, b) if e.get("replace_all") else old.replace(a, b, 1)
    return old


ADDENDUM = re.compile(r"##\s+(?:\d+\.\s*)?Adendos?\b", re.I)


def headings(lines):
    """Títulos de nível 1 e 2, fora de bloco de código."""
    fence = False
    for l in lines:
        if l.lstrip().startswith("```"):
            fence = not fence
        elif not fence and re.match(r"##?\s", l):
            yield l


def only_addendum(old, new):
    """True se `new` é `old` com um trecho a mais, todo dentro de uma seção de adendo."""
    if new is None:
        return False
    a, b = old.rstrip().splitlines(), new.rstrip().splitlines()
    i = 0
    while i < min(len(a), len(b)) and a[i] == b[i]:
        i += 1
    tail = len(a) - i
    if len(b) < len(a) or (tail and b[-tail:] != a[i:]):
        return False
    added = [l for l in b[i:len(b) - tail]]
    if not any(l.strip() for l in added):
        return True
    heads = list(headings(added))
    if any(not ADDENDUM.match(h) for h in heads):
        return False
    inside = list(headings(a[:i]))
    first = next(l for l in added if l.strip())
    return bool(inside and ADDENDUM.match(inside[-1])) or (tail == 0 and bool(ADDENDUM.match(first)))


def check_edit(root, cwd, ti):
    raw = ti.get("file_path") or ti.get("notebook_path") or ""
    if not raw:
        return
    path = os.path.normpath(raw if os.path.isabs(raw) else os.path.join(cwd, raw))
    base = os.path.basename(path)
    if re.fullmatch(r"\.env(\..+)?", base) and base not in ALLOWED_ENV:
        block(f"não grave `{base}`: segredos ficam no ambiente do usuário. Documente a variável em `.env.example`, sem valor real.")
    if root is None:
        return
    rel = os.path.relpath(path, root).replace(os.sep, "/")
    if rel.startswith(".."):
        return
    if re.match(r"_bmad-output/forge/allow-[^/]+$", rel):
        block("as autorizações em `_bmad-output/forge/allow-*` são do usuário: peça a ele que as crie.")
    if re.match(r"\.(agents|cursor)/skills/", rel) and os.path.exists(os.path.join(root, "tools", "sync-skills.py")):
        block("os espelhos `.agents/skills` e `.cursor/skills` não se editam à mão: altere `.claude/skills/...` e rode `python3 tools/sync-skills.py`.")
    if re.fullmatch(r"decisions/ADR-\d{3}-[^/]+\.md", rel) and os.path.exists(path):
        if status_of(read(path)).startswith("aceit"):
            new = " ".join([ti.get("new_string", ""), ti.get("content", "")] + [e.get("new_string", "") for e in ti.get("edits", []) if isinstance(e, dict)])
            if "substituido por adr-" not in fold(new):
                block(f"`{os.path.basename(path)}` está `Aceito` e ADR aceita não se edita. Crie uma ADR nova com `Substitui: ADR-nnn` (`/forge-adr`); "
                      "na antiga só se marca `Status: Substituído por ADR-nnn`.")
    m = re.fullmatch(r"sprints/(S\d{2})/contrato[^/]*", rel)
    if m and os.path.exists(path):
        readme = fold(read(os.path.join(root, "sprints", m.group(1), "README.md")))
        if re.search(r"contrato[^\n]*fechado", readme) and not os.path.exists(os.path.join(root, "_bmad-output", "forge", "allow-contract-edit")) \
                and not only_addendum(read(path), edited(read(path), ti)):
            block(f"o contrato da sprint {m.group(1)} está `fechado`: o que está escrito não muda. Acrescente a mudança na seção `## Adendos`, no fim do "
                  "arquivo (data, task, motivo e a forma nova), registre o evento `desvio` e siga; não é parada. Reescrever o contrato só com o "
                  "usuário criando `_bmad-output/forge/allow-contract-edit`.")


def repo_cwd(cmd, cwd):
    m = re.search(r"git\s+-C\s+(\"[^\"]+\"|'[^']+'|\S+)", cmd) or re.search(r"\bcd\s+(\"[^\"]+\"|'[^']+'|\S+)\s*(?:&&|;)", cmd)
    if m:
        p = m.group(1).strip("\"'")
        return os.path.normpath(p if os.path.isabs(p) else os.path.join(cwd, p))
    return cwd


def covered_runners(root):
    """{nome: padrão} dos executores que aparecem em algum comando de `[tests.<repo>]` (fast, db, focused, build)."""
    if tomllib is None:
        return {}
    try:
        t = tomllib.loads(read(os.path.join(root, "forge.toml"))).get("tests", {})
    except Exception:
        return {}
    cmds = " ;; ".join(str(v.get(k, "")) for v in (t.values() if isinstance(t, dict) else []) if isinstance(v, dict)
                       for k in ("fast", "db", "focused", "build", "focused_db"))
    return {name: rx for rx, name in RUNNERS if re.search(rx, cmds)}


def check_tests(root, cmd):
    if not root or "suite.py" in cmd or os.path.exists(os.path.join(root, "_bmad-output", "forge", "allow-direct-tests")):
        return
    hits = [n for n, rx in covered_runners(root).items() if re.search(rx, cmd)]
    if hits and sprint_running(root):
        kind = "build" if hits == ["dotnet build"] else "focused --filter \"<Teste focado>\""
        block(f"`{hits[0]}` direto não: o `forge.toml › [tests]` já cobre este repositório. Use "
              f"`python3 .claude/skills/forge-run/scripts/suite.py --repo <id> {kind}` (prioridade baixa, paralelismo limitado, saída resumida; "
              "em primeiro plano, sem `Monitor`; teste com banco da task: `focused_db`). Sem o comando no `[tests]`, o script sai com 3: aí use o do `CLAUDE.md`.")


def check_bash(root, cwd, ti):
    cmd = ti.get("command", "")
    check_tests(root, cmd)
    if not re.search(r"\bgit\b", cmd):
        return
    if re.search(r"git\b[^|;&]*\b(commit|push)\b[^|;&]*--no-verify", cmd) or re.search(r"git\b[^|;&]*\bcommit\b[^|;&]*\s-n\b", cmd):
        block("não use `--no-verify`: as verificações do repositório existem para valer. Corrija o que elas apontam.")
    if re.search(r"git\b[^|;&]*\bpush\b[^|;&]*(--force\b|--force-with-lease|\s-f\b)", cmd):
        block("`git push --force` não é permitido pelo fluxo. Se for mesmo necessário, é decisão do usuário, fora do agente.")
    if root and re.search(r"git\b[^|;&]*\bcommit\b", cmd) and sprint_running(root):
        target = repo_cwd(cmd, cwd)
        try:
            # symbolic-ref funciona também em repositório recém-criado, ainda sem nenhum commit
            br = subprocess.run(["git", "-C", target, "symbolic-ref", "--short", "-q", "HEAD"], capture_output=True, text=True, timeout=5).stdout.strip()
        except (OSError, subprocess.SubprocessError):
            return
        if br in protected_branches(root):
            block(f"há uma sprint `em execução` e o repositório está na branch protegida `{br}`. Trabalhe na branch da trilha "
                  "(`branch_pattern` do forge.toml, ex.: feat/S01-backend) e não commite direto aí.")


def main():
    if os.environ.get("FORGE_GUARD", "").lower() == "off":
        return
    try:
        data = json.load(sys.stdin)
        cwd = data.get("cwd") or os.getcwd()
        root = find_root(os.environ.get("CLAUDE_PROJECT_DIR") or cwd)
        tool, ti = data.get("tool_name", ""), data.get("tool_input") or {}
        if tool in ("Edit", "Write", "MultiEdit", "NotebookEdit"):
            check_edit(root, cwd, ti)
        elif tool == "Bash":
            check_bash(root, cwd, ti)
    except SystemExit:
        raise
    except Exception as e:  # falha aberta: o guard nunca derruba o trabalho por erro próprio
        print(f"[forge-guard] aviso: erro interno ignorado ({e})", file=sys.stderr)


if __name__ == "__main__":
    main()
