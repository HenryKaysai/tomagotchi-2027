#!/usr/bin/env python3
"""Personaliza o repositório de documentação (X-docs) a partir do template e cria os repositórios de código irmãos.

Uso:
  python3 personalize.py --name acme --org minha-org --user "Fulano" \
      --repo backend="API" --repo frontend="Painel web" [--repo agent="Agente local"] \
      [--project-root .] [--create-repos] [--dry-run]

O que faz (idempotente; nunca sobrescreve pasta de repositório irmão que já existe):
  * forge.toml: project.name/org e um [[repos]] por --repo (name = <name>-<id>)
  * CLAUDE.md: troca {projeto}, remove a nota inicial do modelo
  * README.md: substitui pelo README do projeto (assets/readme-projeto.md)
  * .claude/settings.json: additionalDirectories com os repositórios irmãos e permissões mínimas para o /forge-run
    (allow: git, python3, ls, cat, mkdir + os --allow; deny: git push, rm -rf) e os hooks de guard rail
    (.claude/hooks/forge_guard.py), de limite das buscas (forge_grep.py), do cérebro (forge_cerebro.py) e de resumo de sessão, mesclando com o que já existir
  * _bmad/config.toml, _bmad/bmm/config.yaml, _bmad/core/config.yaml: project_name e user_name
  * apaga legado/ (histórico do template, sem uso num projeto) e os espelhos de skills que o projeto não usa (--espelhos;
    padrão codex,cursor), gravando a escolha em forge.toml › [project] mirrors
  * --create-repos: cria <pasta pai>/<name>-<id> com CLAUDE.md, README.md, .gitignore, .env.example e um commit inicial
Não cria nada no GitHub, não faz push e não escolhe stack.
"""
import argparse, json, os, re, shutil, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.normpath(os.path.join(HERE, "..", "assets"))
# Permissões mínimas para o /forge-run autônomo; acrescente o toolchain da stack com --allow (ex.: "Bash(npm:*)").
DEFAULT_ALLOW = ["Bash(git:*)", "Bash(python3:*)", "Bash(ls:*)", "Bash(cat:*)", "Bash(mkdir:*)"]
DEFAULT_DENY = ["Bash(git push:*)", "Bash(rm -rf:*)"]
# Ferramentas liberadas por stack (--stack, repetível): o /forge-run roda testes, lint e build sem parar para pedir aprovação.
STACKS = {
    "node": ["Bash(npm:*)", "Bash(npx:*)", "Bash(node:*)", "Bash(pnpm:*)", "Bash(yarn:*)"],
    "python": ["Bash(pytest:*)", "Bash(python:*)", "Bash(pip:*)", "Bash(uv:*)", "Bash(ruff:*)"],
    "go": ["Bash(go:*)"],
    "java": ["Bash(mvn:*)", "Bash(gradle:*)", "Bash(./gradlew:*)", "Bash(java:*)"],
    "rust": ["Bash(cargo:*)"],
    "dotnet": ["Bash(dotnet:*)"],
    "php": ["Bash(composer:*)", "Bash(php:*)"],
    "ruby": ["Bash(bundle:*)", "Bash(ruby:*)", "Bash(rake:*)"],
    "godot": ["Bash(godot:*)", "Bash(flatpak run:*)", "Bash(godot4:*)"],
}
# Hooks do Claude Code (guard rails e resumo no início da sessão). O caminho vai entre aspas: o projeto pode ter espaços/acentos.
HOOKS = {
    "PreToolUse": [
        {"matcher": "Edit|Write|MultiEdit|NotebookEdit", "command": 'python3 "$CLAUDE_PROJECT_DIR/.claude/hooks/forge_guard.py"'},
        {"matcher": "Bash", "command": 'python3 "$CLAUDE_PROJECT_DIR/.claude/hooks/forge_guard.py"'},
    ],
    "PostToolUse": [  # limita a saída das buscas dos subagentes ([run] subagent_grep_max_chars)
        {"matcher": "Bash", "command": 'python3 "$CLAUDE_PROJECT_DIR/.claude/hooks/forge_grep.py"'},
    ],
    "SubagentStop": [  # o subagente de task não termina sem atualizar o cérebro do projeto ([run] brain)
        {"matcher": "", "command": 'python3 "$CLAUDE_PROJECT_DIR/.claude/hooks/forge_cerebro.py"'},
    ],
    "SessionStart": [
        {"matcher": "startup|resume|clear|compact",
         "command": 'python3 "$CLAUDE_PROJECT_DIR/.claude/skills/forge-status/scripts/forge_status.py" --project-root "$CLAUDE_PROJECT_DIR" --brief'},
    ],
}
NAME_RE = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")


def merge_settings(cur, extra_dirs, extra_allow, with_permissions=True, with_hooks=True):
    """Mescla (sem apagar nada do que já existe) diretórios adicionais, permissões e hooks em um dict de settings.json."""
    dirs = cur.setdefault("permissions", {}).setdefault("additionalDirectories", [])
    for path in extra_dirs:
        if path not in dirs:
            dirs.append(path)
    if with_permissions:
        perms = cur["permissions"]
        for key, items in (("allow", DEFAULT_ALLOW + extra_allow), ("deny", DEFAULT_DENY)):
            lst = perms.setdefault(key, [])
            for it in items:
                if it not in lst:
                    lst.append(it)
    if with_hooks:
        hooks = cur.setdefault("hooks", {})
        for event, items in HOOKS.items():
            groups = hooks.setdefault(event, [])
            for it in items:
                if not any(h.get("command") == it["command"] and g.get("matcher") == it["matcher"]
                           for g in groups for h in g.get("hooks", [])):
                    groups.append({"matcher": it["matcher"], "hooks": [{"type": "command", "command": it["command"]}]})
    return cur


def rd(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


def wr(p, t, dry):
    if dry:
        print("[dry-run] escreveria", p)
        return
    os.makedirs(os.path.dirname(p) or ".", exist_ok=True)
    with open(p, "w", encoding="utf-8") as f:
        f.write(t)


def tracks_for(rid):
    return {"backend": ["backend", "testes"], "frontend": ["frontend", "testes"]}.get(rid, [rid])


def forge_toml(text, name, org, repos):
    text = re.sub(r'(^\[project\][^\[]*?\bname\s*=\s*)"[^"]*"', lambda m: f'{m.group(1)}"{name}"', text, count=1, flags=re.M | re.S)
    text = re.sub(r'(^org\s*=\s*)"[^"]*"', lambda m: f'{m.group(1)}"{org}"', text, count=1, flags=re.M)
    blocks = "".join(
        f'[[repos]]\nid = "{rid}"\nname = "{name}-{rid}"\ntracks = {json.dumps(tracks_for(rid))}\n\n' for rid, _ in repos)
    first = text.find("[[repos]]")
    nxt = text.find("\n[", first + 1) if first >= 0 else -1
    while nxt >= 0 and text.startswith("[[repos]]", nxt + 1):
        nxt = text.find("\n[", nxt + 1)
    if first >= 0 and nxt >= 0:
        text = text[:first] + blocks.rstrip("\n") + "\n" + text[nxt:]
    return set_sprint_tracks(text, repos)


def sprint_tracks(repos):
    """docs primeiro, depois a trilha de cada repositório (na ordem dada), testes por último se algum repositório os tem."""
    order = ["docs"]
    has_tests = False
    for rid, _ in repos:
        for t in tracks_for(rid):
            if t == "testes":
                has_tests = True
            elif t not in order:
                order.append(t)
    return order + (["testes"] if has_tests else [])


def set_sprint_tracks(text, repos):
    i = text.find("[sprint]")
    if i < 0:
        return text
    head, tail = text[:i], text[i:]
    tail = re.sub(r'^(tracks\s*=\s*)\[[^\]]*\]', lambda m: m.group(1) + json.dumps(sprint_tracks(repos), ensure_ascii=False),
                  tail, count=1, flags=re.M)
    return head + tail


def claude_md(text, name):
    text = text.replace("{projeto}", name)
    # remove a nota do modelo: blockquote logo após o título
    text = re.sub(r"(\A# [^\n]*\n\n)(?:>[^\n]*\n)+\n", r"\1", text, count=1)
    return text


def set_yaml(text, key, value):
    if re.search(rf"^{key}:", text, re.M):
        return re.sub(rf"^({key}:).*$", lambda m: f"{m.group(1)} {value}", text, flags=re.M)
    return text.rstrip("\n") + f"\n{key}: {value}\n"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--project-root", default=".")
    ap.add_argument("--name", required=True)
    ap.add_argument("--org", default="")
    ap.add_argument("--user", default="")
    ap.add_argument("--repo", action="append", default=[], help="id=descrição (repetível)")
    ap.add_argument("--allow", action="append", default=[], help="permissão extra de ferramenta, ex.: \"Bash(npm:*)\" (repetível)")
    ap.add_argument("--stack", action="append", default=[], choices=sorted(STACKS), help="libera as ferramentas da stack (repetível): " + ", ".join(sorted(STACKS)))
    ap.add_argument("--no-hooks", action="store_true", help="não escreve os hooks de guard rail e de resumo de sessão")
    ap.add_argument("--no-permissions", action="store_true", help="não escreve allow/deny em .claude/settings.json")
    ap.add_argument("--espelhos", default="codex,cursor", help='cópias das skills para outros agentes: "codex,cursor" (padrão), "codex", "cursor" ou "nenhum"')
    ap.add_argument("--create-repos", action="store_true")
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    if not NAME_RE.match(a.name):
        sys.exit("nome inválido: use kebab-case sem acento (ex.: acme-tarefas)")
    repos = []
    for r in a.repo or ["backend=API", "frontend=Painel web"]:
        rid, _, desc = r.partition("=")
        if not NAME_RE.match(rid):
            sys.exit(f"id de repositório inválido: {rid}")
        repos.append((rid, desc or rid))
    root = os.path.abspath(a.project_root)
    parent = os.path.dirname(root)
    d = a.dry_run

    # forge.toml
    p = os.path.join(root, "forge.toml")
    wr(p, forge_toml(rd(p), a.name, a.org, repos), d)
    mirrors = [m for m in re.split(r"[,\s]+", a.espelhos.lower()) if m in ("codex", "cursor")]
    p = os.path.join(root, "forge.toml")
    toml = rd(p) if not d else forge_toml(rd(p), a.name, a.org, repos)
    new = re.sub(r'(?m)^mirrors\s*=\s*\[[^\]]*\]', "mirrors = [" + ", ".join(f'"{m}"' for m in mirrors) + "]", toml, count=1)
    if "mirrors" not in toml:
        new = re.sub(r"(?m)^(\[project\]\n)", lambda mm: mm.group(1) + "mirrors = [" + ", ".join(f'"{m}"' for m in mirrors) + "]\n", toml, count=1)
    wr(p, new, d)
    for gone in ["legado"] + [x for k, x in (("codex", ".agents"), ("cursor", ".cursor")) if k not in mirrors]:
        if os.path.isdir(os.path.join(root, gone)):
            print(("apagaria " if d else "apagado ") + gone + "/")
            if not d:
                shutil.rmtree(os.path.join(root, gone))
    # CLAUDE.md
    p = os.path.join(root, "CLAUDE.md")
    if os.path.exists(p):
        wr(p, claude_md(rd(p), a.name), d)
    # README
    table = "\n".join(f"| `{a.name}-{rid}` | {desc} |" for rid, desc in repos)
    readme = rd(os.path.join(ASSETS, "readme-projeto.md")).replace("{X}", a.name)
    readme = re.sub(r"\| `[^`]*-backend` \| \{descrição\} \|\n\| `[^`]*-frontend` \| \{descrição\} \|", table, readme)
    readme = re.sub(r"\| `[^`]*-backend` \| [^\n]*\n\| `[^`]*-frontend` \| [^\n]*", table, readme) if "{descrição}" in readme else readme
    wr(os.path.join(root, "README.md"), readme, d)
    # settings.json
    p = os.path.join(root, ".claude", "settings.json")
    cur = json.loads(rd(p)) if os.path.exists(p) else {}
    merge_settings(cur, [f"../{a.name}-{rid}" for rid, _ in repos], [x for st in a.stack for x in STACKS[st]] + a.allow,
                   with_permissions=not a.no_permissions, with_hooks=not a.no_hooks)
    wr(p, json.dumps(cur, indent=2, ensure_ascii=False) + "\n", d)
    # motor
    p = os.path.join(root, "_bmad", "config.toml")
    if os.path.exists(p):
        wr(p, re.sub(r'(^project_name\s*=\s*)"[^"]*"', lambda m: f'{m.group(1)}"{a.name}"', rd(p), flags=re.M), d)
    for rel in ("_bmad/bmm/config.yaml", "_bmad/core/config.yaml"):
        p = os.path.join(root, rel)
        if os.path.exists(p):
            t = set_yaml(rd(p), "project_name", a.name)
            if a.user:
                t = set_yaml(t, "user_name", a.user)
            wr(p, t, d)
    # repositórios irmãos
    if a.create_repos:
        for rid, desc in repos:
            repo = f"{a.name}-{rid}"
            path = os.path.join(parent, repo)
            if os.path.exists(path):
                print(f"pulado (já existe): {path}")
                continue
            files = {"CLAUDE.md": "repo-claude.md", "README.md": "repo-readme.md", ".gitignore": "gitignore", ".env.example": "env.example"}
            for dst, src in files.items():
                t = rd(os.path.join(ASSETS, src)).replace("{X}", a.name).replace("{id}", rid).replace("{descrição}", desc)
                wr(os.path.join(path, dst), t, d)
            if not d:
                env = dict(os.environ, GIT_AUTHOR_NAME=os.environ.get("GIT_AUTHOR_NAME", "forge"),
                           GIT_AUTHOR_EMAIL=os.environ.get("GIT_AUTHOR_EMAIL", "forge@localhost"))
                env.update(GIT_COMMITTER_NAME=env["GIT_AUTHOR_NAME"], GIT_COMMITTER_EMAIL=env["GIT_AUTHOR_EMAIL"])
                try:
                    subprocess.run(["git", "init", "-q", "-b", "main"], cwd=path, check=True)
                    subprocess.run(["git", "add", "-A"], cwd=path, check=True)
                    subprocess.run(["git", "commit", "-q", "-m", "chore: bootstrap do repositório"], cwd=path, check=True, env=env)
                except (OSError, subprocess.CalledProcessError) as e:
                    print(f"aviso: git não pôde inicializar {repo}: {e}")
            print(f"criado: {path}")
    print("ok")


if __name__ == "__main__":
    main()
