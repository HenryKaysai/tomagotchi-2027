#!/usr/bin/env python3
"""O que a sprint precisa para rodar sem ninguém por perto: ferramentas, permissões e telas, conferidos antes do loop.

Uso: python3 ambiente.py --sprint S01 [--project-root .] [--testar] [--claude claude]
Sai com 0 se está tudo pronto e com 1 se falta algo (uma linha por pendência).

- Ferramentas: o que os comandos de `[tests.<id>]` chamam ou, sem eles, o que o manifesto do repositório pede (Cargo.toml → cargo).
  Ferramenta instalada fora do PATH (ex.: ~/.cargo/bin) não é pendência: `path_env` põe a pasta no PATH do loop e do suite.py.
- Permissões: `claude_args` monta as opções que o loop passa a cada conversa, sem depender do settings.json. `--testar` faz uma
  conversa curta gravar um arquivo em cada repositório com essas opções (o resultado bom fica guardado até algo mudar).
- Telas: o loop não tem o servidor de artifacts; superfície citada em `Telas` sem link em design/telas.md é pendência.
Só usa a biblioteca padrão.
"""
import argparse, glob, hashlib, json, os, re, shutil, subprocess, sys, tomllib

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import context_pack  # noqa: E402
import next_tasks  # noqa: E402

TOOL_DIRS = ["~/.cargo/bin", "~/.dotnet", "~/.dotnet/tools", "~/.local/bin", "~/go/bin", "/usr/local/go/bin", "~/.bun/bin", "~/.deno/bin",
             "~/.local/share/pnpm", "/usr/local/bin", "/opt/homebrew/bin"]
TOOLS = ("dotnet", "npm", "npx", "pnpm", "yarn", "bun", "node", "cargo", "go", "pytest", "uv", "ruff", "mvn", "gradle", "php", "composer",
         "bundle", "flutter", "godot", "mix")
MANIFESTS = [("Cargo.toml", "cargo"), ("package.json", "npm"), ("go.mod", "go"), ("pom.xml", "mvn"), ("composer.json", "composer"),
             ("Gemfile", "bundle"), ("pubspec.yaml", "flutter"), ("mix.exs", "mix"), ("*.sln", "dotnet"), ("*.slnx", "dotnet"), ("*.csproj", "dotnet")]
MODES = ("acceptEdits", "auto", "dontAsk", "manual")
BASH = ["git", "python3", "ls", "cat", "mkdir", "grep", "rg", "find", "sed", "head", "tail", "wc", "sort", "uniq", "diff", "echo", "pwd",
        "touch", "cp", "mv", "which", "test", "bash -n"]


def cfg_of(root):
    try:
        return tomllib.loads(context_pack.read(os.path.join(root, "forge.toml")) or "")
    except tomllib.TOMLDecodeError:
        return {}


def run_of(cfg):
    return cfg.get("run", {}) if isinstance(cfg.get("run"), dict) else {}


def is_agy(cli):
    return os.path.basename(str(cli or "")).startswith("agy")


def default_cli(cfg):
    cli = os.environ.get("FORGE_CLAUDE") or str(run_of(cfg).get("loop_cli") or "claude")
    return "" if cli == "perguntar" else cli


def path_env(env=None):
    """Cópia do ambiente com as pastas de ferramentas que existem e não estão no PATH, no fim dele."""
    env = dict(os.environ if env is None else env)
    have = env.get("PATH", "").split(os.pathsep)
    extra = [d for d in map(os.path.expanduser, TOOL_DIRS) if d not in have and os.path.isdir(d)]
    env["PATH"] = os.pathsep.join([x for x in have if x] + extra)
    return env


def sprint_repos(root, cfg, sprint):
    """Ids dos repositórios de código que alguma task da sprint usa (na ordem do forge.toml)."""
    used = set()
    sdir = os.path.join(root, "sprints", sprint)
    for t in next_tasks.parse(sdir) if os.path.isdir(sdir) else []:
        _, blk = context_pack.find_task(sdir, sprint, t["id"])
        if blk:
            used.add(context_pack.resolve_repo(cfg, root, sprint, t["id"], blk)[3])
    return [r["id"] for r in cfg.get("repos", []) if r.get("id") in used]


def needed_tools(root, cfg, rid):
    sub = (cfg.get("tests") or {}).get(rid) if isinstance(cfg.get("tests"), dict) else None
    cmds = " ; ".join(str(sub.get(k, "")) for k in ("fast", "build", "focused")) if isinstance(sub, dict) else ""
    hit = [t for t in TOOLS if re.search(rf"(?:^|[\s;&|'\"(]){t}(?=\s|$)", cmds)]
    if hit:
        return hit
    path = context_pack.repo_path(cfg, root, rid)
    out = [tool for pat, tool in MANIFESTS if path and glob.glob(os.path.join(glob.escape(path), pat))]
    return list(dict.fromkeys(out))


def missing_tools(root, cfg, sprint):
    path = path_env()["PATH"]
    return [(rid, t) for rid in sprint_repos(root, cfg, sprint) for t in needed_tools(root, cfg, rid) if not shutil.which(t, path=path)]


def missing_screens(root, cfg, sprint):
    """Superfícies de tasks ainda não feitas sem link em design/telas.md."""
    if (cfg.get("design") or {}).get("tool", "claude-design") != "claude-design":
        return []
    sdir, out = os.path.join(root, "sprints", sprint), []
    for t in next_tasks.parse(sdir) if os.path.isdir(sdir) else []:
        if t["status"] in next_tasks.DONE:
            continue
        _, blk = context_pack.find_task(sdir, sprint, t["id"])
        for s in context_pack.surfaces(blk):
            if s not in out and not any("http" in l for l in context_pack.screen_rows(root, [s])):
                out.append(s)
    return out


def claude_args(root, cfg, extra=(), cli="claude"):
    """Opções de permissão de cada conversa do loop. O que vier em `extra` (depois de `--`) ganha das nossas."""
    run, extra, out = run_of(cfg), list(extra), []
    mode = str(run.get("loop_permission_mode") or "acceptEdits")
    if mode not in MODES:  # bypassPermissions nunca sai do forge.toml: é escolha de quem chama o loop, por `-- --permission-mode`
        print(f"AVISO: [run] loop_permission_mode = {mode!r} não é aceito; usando acceptEdits", file=sys.stderr)
        mode = "acceptEdits"
    ids = [r.get("id") for r in cfg.get("repos", []) if r.get("id")]
    dirs = [d for d in dict.fromkeys(context_pack.repo_path(cfg, root, i) for i in ids) if d and os.path.isdir(d) and not d.startswith(root + os.sep)]
    if is_agy(cli):
        agy_mode = {"acceptEdits": "accept-edits", "auto": "accept-edits", "dontAsk": "accept-edits", "manual": "plan"}.get(mode, "accept-edits")
        if not any(x.split("=")[0] == "--mode" or x == "--dangerously-skip-permissions" for x in extra):
            out += ["--mode", agy_mode]
        m_impl = str(run.get("model_impl") or "")
        if m_impl and not any(x.split("=")[0] == "--model" for x in extra):
            out += ["--model", m_impl]
        for d in dirs:
            out += ["--add-dir", d]
        return out
    if not any(x.split("=")[0] == "--permission-mode" or x == "--dangerously-skip-permissions" for x in extra):
        out += ["--permission-mode", mode]
    if dirs:
        out += ["--add-dir", *dirs]
    tools = list(dict.fromkeys(t for i in ids for t in needed_tools(root, cfg, i)))
    more = run.get("loop_allow") if isinstance(run.get("loop_allow"), list) else []
    allow = [f"Bash({b}:*)" for b in BASH + tools] + ["WebSearch", "WebFetch"] + [str(x) for x in more]
    if run.get("auto_push"):
        allow.append("Bash(gh pr create:*)")
    else:
        out += ["--disallowedTools", "Bash(git push:*)"]
    return out + ["--allowedTools", ",".join(allow)]


def probe(root, cfg, claude, extra=(), timeout=240):
    """Uma conversa curta grava um arquivo em cada repositório, com as opções do loop. Devolve as pendências ([] = tudo certo)."""
    args = claude_args(root, cfg, extra, cli=claude)
    h = hashlib.sha256(json.dumps([claude] + args + list(extra)).encode())
    for n in ("settings.json", "settings.local.json"):
        h.update(context_pack.read(os.path.join(root, ".claude", n)).encode())
    mark = os.path.join(root, "_bmad-output", "forge", "sonda-ok")
    if context_pack.read(mark).strip() == h.hexdigest():
        return []
    dirs = [os.path.join(root, "_bmad-output", "forge")] + [context_pack.repo_path(cfg, root, r["id"]) for r in cfg.get("repos", []) if r.get("id")]
    files = [os.path.join(d, f"sonda-forge-{os.getpid()}.tmp") for d in dict.fromkeys(dirs) if d and (os.path.isdir(d) or d == dirs[0])]
    os.makedirs(dirs[0], exist_ok=True)
    prompt = ("Teste de permissões. Crie cada arquivo abaixo com o conteúdo ok (não use Bash, não leia nada, não "
              "tente outro caminho se for negado). Depois responda só: fim.\n" + "\n".join(files))
    env = {k: v for k, v in path_env().items() if not (k == "CLAUDECODE" or k.startswith("CLAUDE_CODE_"))}
    model_args = [] if is_agy(claude) else ["--model", "haiku"]
    try:
        r = subprocess.run([claude, "-p", prompt, *model_args, *args, *extra], cwd=root, env=env, capture_output=True, text=True,
                           timeout=timeout, stdin=subprocess.DEVNULL)
        denied = [f for f in files if not os.path.exists(f)]
        if r.returncode != 0 and len(denied) == len(files):
            return ["o teste de permissões não rodou: " + " ".join((r.stdout + r.stderr).split())[-200:]]
    except (OSError, subprocess.TimeoutExpired) as e:
        return [f"o teste de permissões não rodou: {e}"[:240]]
    finally:
        for f in files:
            if os.path.exists(f):
                os.remove(f)
    if denied:
        return ["o loop não consegue gravar em " + ", ".join(os.path.dirname(f) for f in denied) + ": confira permissions.deny no .claude/settings.json"]
    with open(mark, "w", encoding="utf-8") as fh:
        fh.write(h.hexdigest())
    return []


def check(root, cfg, sprint, claude="", extra=()):
    """Pendências que fariam o loop parar no meio. Com `claude`, inclui o teste real de escrita."""
    out = [f"{rid} precisa de `{t}`, que não está instalado" for rid, t in missing_tools(root, cfg, sprint)]
    tl = missing_screens(root, cfg, sprint)
    if tl:
        out.append("telas sem link em design/telas.md: " + ", ".join(tl) + f" (rode /forge-design {sprint} nesta conversa: o loop não tem o servidor de artifacts)")
    for r in cfg.get("repos", []):
        d = context_pack.repo_path(cfg, root, r.get("id"))
        if r.get("id") in sprint_repos(root, cfg, sprint) and not (d and os.path.isdir(d) and os.access(d, os.W_OK)):
            out.append(f"repositório {r.get('id')} não existe ou não aceita escrita: {d}")
    if claude and not out and run_of(cfg).get("loop_probe", True) is not False and os.environ.get("FORGE_LOOP_PROBE") != "nunca":
        out += probe(root, cfg, claude, extra)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--sprint", required=True)
    ap.add_argument("--project-root", default=".")
    ap.add_argument("--testar", action="store_true", help="faz uma conversa curta testar a escrita em cada repositório")
    ap.add_argument("--claude", default="")
    a = ap.parse_args()
    root = os.path.abspath(a.project_root)
    cfg = cfg_of(root)
    cli = a.claude or default_cli(cfg) or "claude"
    bad = check(root, cfg, a.sprint, cli if a.testar else "")
    print("\n".join("FALTA: " + x for x in bad) or "ambiente pronto para a " + a.sprint)
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
