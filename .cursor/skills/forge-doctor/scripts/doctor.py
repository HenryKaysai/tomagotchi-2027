#!/usr/bin/env python3
"""Confere se o ambiente do projeto forge está pronto para o fluxo autônomo e diz o que corrigir.

Uso: python3 doctor.py [--project-root .] [--sprint S01 [--testar]] [--json]

Com `--sprint`, confere também o que o loop precisa (`forge-run/scripts/ambiente.py`): ferramentas, telas e escrita nos repositórios;
`--testar` faz uma conversa curta do Claude gravar um arquivo em cada um com as permissões do loop.

Verifica: Python, forge.toml, repositórios irmãos (git e CLAUDE.md), .claude/settings.json (hooks, permissões, diretórios
adicionais), hook de guard rail, .gitignore, STATUS.md em dia, espelhos de skills, manifesto do template,  a confiança do
workspace no Claude Code (sem ela o `claude -p` ignora o settings.json do projeto). Sai com 1 se houver ERRO.
Só usa a biblioteca padrão e só lê arquivos.
"""
import argparse, json, os, re, subprocess, sys, tomllib

LEVELS = {"ok": "OK", "aviso": "AVISO", "erro": "ERRO"}


def read(p):
    try:
        with open(p, encoding="utf-8") as f:
            return f.read()
    except OSError:
        return ""


def repo_dir(root, r):
    """Pasta de um repositório do forge.toml: `path` (relativo ao docs, ex.: código no mesmo repositório) ou a pasta irmã `name`."""
    if r.get("path"):
        return os.path.normpath(os.path.join(root, r["path"]))
    return os.path.join(os.path.dirname(os.path.abspath(root)), r.get("name") or r.get("id") or "")


def boards_repo(root, setting):
    """Repositório central do painel: `[kanban] boards_repo`, `FORGE_KANBAN_BOARDS` ou `~/.config/forge-kanban/config.toml`."""
    if setting:
        return os.path.normpath(os.path.join(root, setting))
    if os.environ.get("FORGE_KANBAN_BOARDS"):
        return os.environ["FORGE_KANBAN_BOARDS"]
    home = os.path.expanduser("~")
    for line in read(os.path.join(home, ".config", "forge-kanban", "config.toml")).splitlines():
        k, _, v = line.partition("=")
        if k.strip() == "boards_repo" and v.strip():
            v = v.strip().strip('"')
            return os.path.join(home, v[2:]) if v.startswith("~/") else v
    return ""


def compose_limits(text, service):
    """(tem limite de CPU, tem limite de memória) do serviço num compose, lendo só a indentação (sem YAML)."""
    lines, block, indent = text.splitlines(), [], None
    for line in lines:
        if indent is None:
            m = re.match(r"^(\s+)" + re.escape(service) + r"\s*:\s*$", line)
            if m:
                indent = len(m.group(1))
            continue
        if line.strip() and not line.lstrip().startswith("#") and len(line) - len(line.lstrip()) <= indent:
            break
        block.append(line)
    if indent is None:
        return None
    body = "\n".join(block)
    return (bool(re.search(r"^\s*cpus\s*:", body, re.M)), bool(re.search(r"^\s*(mem_limit|memory)\s*:", body, re.M)))


def tests_checks(root, cfg, add):
    """forge.toml › [tests]: prioridade, paralelismo e limite do contêiner do banco de testes (só quando há suíte com banco)."""
    t = cfg.get("tests")
    covered = {k for k, v in (t or {}).items() if isinstance(v, dict) and any(v.get(c) for c in ("fast", "db", "focused"))} if isinstance(t, dict) else set()
    code = [r for r in cfg.get("repos", []) if r.get("id")]
    loose = [r["id"] for r in code if r["id"] not in covered]
    if code and loose:
        add("aviso", "testes fora do suite.py em: " + ", ".join(loose) + " (sem prioridade baixa, sem resumo das falhas por teste, sem o bloqueio do hook "
            "contra o executor direto; cada comando de teste passa pelo classificador de permissão: uma negação devolve a task e duas param o /forge-run)",
            "configure tests.<id> (fast, db, focused) no forge.toml para rodar tudo numa chamada python3, ou libere o comando de teste em permissions.allow")
    elif code:
        add("ok", "testes de todos os repositórios pelo suite.py (uma chamada python3, sem pedido de permissão)")
    if not isinstance(t, dict):
        return
    repos = {k: v for k, v in t.items() if isinstance(v, dict)}
    with_db = {k: v for k, v in repos.items() if v.get("db")}
    if not with_db:
        add("ok", "[tests] sem suíte com banco configurada (testes pelos comandos do CLAUDE.md)" if not repos else "[tests] sem suíte com banco")
        return
    add("aviso", "suíte com banco em " + ", ".join(with_db) + ": o modelo atual só roda testes unitários, uma vez por sprint",
        "tire db e db_compose do forge.toml e os testes com banco do repositório (/forge-purge faz as duas coisas)")
    add("ok" if t.get("nice") else "aviso", f"testes com prioridade baixa ({t['nice']})" if t.get("nice") else "[tests] nice vazio: a suíte com banco disputa a CPU com você",
        "" if t.get("nice") else 'defina [tests] nice = "nice -n 10"')
    cmds = " ".join(str(v.get(k, "")) for v in repos.values() for k in ("fast", "db", "focused"))
    try:
        mw = int(t.get("max_workers", 0) or 0)
    except (TypeError, ValueError):
        mw = 0
    if mw <= 0:
        add("aviso", "[tests] max_workers = 0: o executor usa todas as CPUs", "defina [tests] max_workers (ex.: metade das CPUs) e use {workers} no comando")
    elif "{workers}" not in cmds:
        add("aviso", f"[tests] max_workers = {mw}, mas nenhum comando usa {{workers}}",
            "ponha {workers} na opção de paralelismo do executor (ou faça-o ler FORGE_TEST_WORKERS)")
    else:
        add("ok", f"paralelismo dos testes limitado a {mw}")
    for rid, v in with_db.items():
        spec = v.get("db_compose", "")
        if not spec:
            add("aviso", f"[tests.{rid}] sem db_compose: não confiro o limite do contêiner do banco",
                'defina db_compose = "<arquivo do compose>:<serviço>" (relativo ao repositório)')
            continue
        fname, _, svc = spec.rpartition(":")
        repo = next((r for r in cfg.get("repos", []) if r.get("id") == rid), {"name": rid})
        path = os.path.join(repo_dir(root, repo), fname or spec)
        text = read(path)
        lim = compose_limits(text, svc) if text and svc else None
        if not text:
            add("aviso", f"[tests.{rid}] db_compose não encontrado: {path}", "corrija o caminho (arquivo:serviço)")
        elif lim is None:
            add("aviso", f"serviço {svc} não está em {fname}", "corrija o serviço em db_compose")
        elif all(lim):
            add("ok", f"contêiner do banco de testes ({rid}) com limite de CPU e memória")
        else:
            falta = " e ".join(n for n, ok in zip(("CPU (cpus:)", "memória (mem_limit: ou deploy.resources.limits.memory)"), lim) if not ok)
            add("aviso", f"contêiner do banco de testes ({rid}) sem limite de {falta}", f"acrescente o limite no serviço {svc} de {fname}")


SIZE_LIMITS = [  # (arquivo relativo, KB, por que pesa, o que fazer)
    ("CLAUDE.md", 6, "é carregado em toda sessão e em todo subagente", "python3 .claude/skills/forge-doctor/scripts/claude_md.py plano --arquivo CLAUDE.md (núcleo curto + regras sob demanda)"),
    ("docs/lacunas.md", 60, "o forge-sprint e a prontidão percorrem a tabela inteira", "python3 .claude/skills/forge-discovery/scripts/lacunas.py arquivar --aplicar"),
    ("decisions/README.md", 15, "o índice das ADRs é lido no planejamento", "deixe uma linha por ADR (ID, título, status) e tire os resumos"),
]


def size_checks(root, cfg, add):
    """Arquivos que entram no contexto com frequência e cresceram demais."""
    targets = [(rel, kb, why, fix, os.path.join(root, rel)) for rel, kb, why, fix in SIZE_LIMITS]
    for r in cfg.get("repos", []):
        if r.get("name"):
            targets.append((f"{r['name']}/CLAUDE.md", 6, "é carregado em toda sessão e subagente desse repositório",
                            f"python3 .claude/skills/forge-doctor/scripts/claude_md.py plano --arquivo {os.path.relpath(os.path.join(repo_dir(root, r), 'CLAUDE.md'), root)}", os.path.join(repo_dir(root, r), "CLAUDE.md")))
    big = []
    for rel, kb, why, fix, path in targets:
        try:
            size = os.path.getsize(path)
        except OSError:
            continue
        if size > kb * 1024:
            big.append(rel)
            add("aviso", f"{rel} tem {size / 1024:.1f} KB (acima de {kb} KB): {why}", fix)
    if not big:
        add("ok", "arquivos lidos com frequência dentro do tamanho (CLAUDE.md, lacunas, índice de ADRs)")


def loop_checks(root, cfg, sprint, probe, add):
    """Ferramentas de cada repositório e, com a sprint, as pendências que parariam o loop."""
    d = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "forge-run", "scripts"))
    if not os.path.isfile(os.path.join(d, "ambiente.py")):
        return
    sys.path.insert(0, d)
    import ambiente
    if sprint:
        bad = ambiente.check(root, cfg, sprint, "claude" if probe else "")
        for x in bad:
            add("erro", x, "o loop não começa assim")
        if not bad:
            add("ok", f"ambiente pronto para o loop da {sprint}" + ("" if probe else " (escrita não testada: --testar)"))
        return
    import shutil
    path = ambiente.path_env()["PATH"]
    miss = [f"{t} ({r['id']})" for r in cfg.get("repos", []) if r.get("id") for t in ambiente.needed_tools(root, cfg, r["id"]) if not shutil.which(t, path=path)]
    add("aviso" if miss else "ok", "ferramentas não instaladas: " + ", ".join(miss) if miss else "ferramentas dos repositórios instaladas",
        "instale antes do /forge-run: os testes do fim da sprint não rodam sem elas" if miss else "")


def check(root, home=None, sprint="", probe=False):
    root = os.path.abspath(root)
    out = []
    add = lambda lvl, what, fix="": out.append({"nivel": lvl, "item": what, "corrigir": fix})
    if sys.version_info >= (3, 11):
        add("ok", "Python " + ".".join(map(str, sys.version_info[:3])))
    else:
        add("erro", "Python abaixo de 3.11", "instale Python 3.11 ou mais novo")
    cfg = {}
    try:
        with open(os.path.join(root, "forge.toml"), "rb") as f:
            cfg = tomllib.load(f)
        add("ok", "forge.toml lido")
    except OSError:
        add("erro", "forge.toml ausente", "rode /forge-bootstrap")
    except tomllib.TOMLDecodeError as e:
        add("erro", f"forge.toml inválido ({e})", "corrija a sintaxe TOML")
    parent = os.path.dirname(root)
    for r in cfg.get("repos", []):
        name = r.get("name") or r.get("id", "?")
        path = repo_dir(root, r)
        inside = bool(r.get("path"))  # código dentro do próprio repositório de documentação: o git é o do docs
        if not os.path.isdir(path):
            add("erro", f"repositório {name} não existe" + (f" em {r['path']}" if inside else " ao lado do docs"),
                f"crie a pasta {r['path']}" if inside else "rode /forge-bootstrap --create-repos ou clone-o em " + parent)
        elif not inside and not os.path.isdir(os.path.join(path, ".git")):
            add("erro", f"{name} não é um repositório git", f"git -C {path} init")
        elif not os.path.isfile(os.path.join(path, "CLAUDE.md")):
            add("aviso", f"{name} sem CLAUDE.md", "crie-o com as regras do repositório (o forge-bootstrap tem o modelo)")
        else:
            add("ok", f"repositório {name}")
    try:
        with open(os.path.join(root, ".claude", "settings.json"), encoding="utf-8") as f:
            st = json.load(f)
    except (OSError, ValueError):
        st = None
        add("erro", ".claude/settings.json ausente ou inválido", "rode personalize.py (forge-bootstrap) ou use /forge-upgrade")
    if st is not None:
        perm = st.get("permissions", {})
        dirs = perm.get("additionalDirectories", [])
        want = [f"../{r.get('name')}" for r in cfg.get("repos", []) if r.get("name") and not r.get("path")]
        miss = [d for d in want if d not in dirs]
        add("ok" if not miss else "erro", "additionalDirectories cobre os repositórios" if not miss else "additionalDirectories sem " + ", ".join(miss),
            "" if not miss else "adicione-os em .claude/settings.json")
        allow = " ".join(perm.get("allow", []))
        add("ok" if "Bash(git:" in allow and "Bash(python3:" in allow else "aviso", "permissões git/python3" if "Bash(git:" in allow else "sem allow de git/python3: o /forge-run vai pedir aprovação a cada comando",
            "" if "Bash(git:" in allow else "personalize.py --stack <sua stack> ou edite permissions.allow")
        deny = " ".join(perm.get("deny", []))
        if (cfg.get("run") or {}).get("auto_push"):
            add("aviso" if "git push" in deny else "ok", "auto_push = true, mas permissions.deny barra `git push`" if "git push" in deny else "push liberado (auto_push = true)",
                "tire Bash(git push:*) de permissions.deny ou desligue auto_push" if "git push" in deny else "")
        else:
            add("ok" if "git push" in deny else "aviso", "push bloqueado por deny" if "git push" in deny else "sem deny de `git push`", "" if "git push" in deny else "acrescente Bash(git push:*) em permissions.deny")
        hooks = json.dumps(st.get("hooks", {}))
        add("ok" if "forge_guard.py" in hooks else "aviso", "hook de guard rail ligado" if "forge_guard.py" in hooks else "hook de guard rail não ligado", "" if "forge_guard.py" in hooks else "/forge-upgrade com --hooks")
        add("ok" if "forge_grep.py" in hooks else "aviso", "hook que limita as buscas dos subagentes ligado" if "forge_grep.py" in hooks else "hook que limita as buscas dos subagentes não ligado",
            "" if "forge_grep.py" in hooks else "/forge-upgrade com --hooks")
        add("ok" if "forge_cerebro.py" in hooks else "aviso", "hook do cérebro do projeto ligado" if "forge_cerebro.py" in hooks else "hook do cérebro do projeto não ligado (o task.py ainda cobra)",
            "" if "forge_cerebro.py" in hooks else "/forge-upgrade com --hooks")
        add("ok" if "forge_status.py" in hooks else "aviso", "hook de resumo de sessão ligado" if "forge_status.py" in hooks else "hook SessionStart não ligado")
    has_guard = os.path.isfile(os.path.join(root, ".claude", "hooks", "forge_guard.py"))
    add("ok" if has_guard else "erro", "forge_guard.py presente" if has_guard else "forge_guard.py ausente", "" if has_guard else "rode /forge-upgrade")
    gi = read(os.path.join(root, ".gitignore"))
    for pat in ("_bmad-output/", "meetings/_brutas/"):
        if pat == "_bmad-output/" and "_bmad-output/forge/" in gi:
            add("ok", ".gitignore tem _bmad-output/forge/ (projeto versiona o resto de _bmad-output)")
            continue
        add("ok" if pat in gi else "aviso", f".gitignore tem {pat}" if pat in gi else f".gitignore sem {pat}", "" if pat in gi else f"acrescente `{pat}` (estado interno / transcrições)")
    try:
        r = subprocess.run([sys.executable, os.path.join(root, ".claude", "skills", "forge-status", "scripts", "forge_status.py"), "--project-root", root],
                           capture_output=True, text=True, timeout=60)
        cur = read(os.path.join(root, "STATUS.md"))
        fase = re.search(r"\*\*Fase atual:\*\*\s*(\S+)", r.stdout)
        fase_f = re.search(r"\*\*Fase atual:\*\*\s*(\S+)", cur)
        if fase and fase_f and fase.group(1) == fase_f.group(1):
            add("ok", f"STATUS.md em dia (fase {fase.group(1)})")
        else:
            add("aviso", "STATUS.md desatualizado", "python3 .claude/skills/forge-status/scripts/forge_status.py --write")
    except (OSError, subprocess.TimeoutExpired):
        add("aviso", "não consegui rodar o forge-status")
    sync = os.path.join(root, "tools", "sync-skills.py")
    if os.path.isfile(sync):
        r = subprocess.run([sys.executable, sync, "--check"], capture_output=True, text=True, cwd=root)
        add("ok" if r.returncode == 0 else "aviso", "espelhos .agents/.cursor em dia" if r.returncode == 0 else "espelhos de skills desatualizados", "" if r.returncode == 0 else "python3 tools/sync-skills.py")
    add("ok" if os.path.isfile(os.path.join(root, ".claude", "forge-manifest.json")) else "aviso", "manifesto do template presente" if os.path.isfile(os.path.join(root, ".claude", "forge-manifest.json")) else "sem manifesto do template (nunca rodou /forge-upgrade)", "" if os.path.isfile(os.path.join(root, ".claude", "forge-manifest.json")) else "normal em projeto novo; o primeiro /forge-upgrade cria")
    ver = read(os.path.join(root, ".claude", "forge-version")).strip()
    add("ok" if ver else "aviso", f"versão do template {ver}" if ver else "sem .claude/forge-version", "" if ver else "rode /forge-upgrade")
    asset = os.path.join(root, ".claude", "skills", "forge-discovery", "assets", "forge.toml")
    upg = os.path.join(root, ".claude", "skills", "forge-upgrade", "scripts", "upgrade.py")
    if cfg and os.path.isfile(asset) and os.path.isfile(upg):
        try:
            import importlib.util
            spec = importlib.util.spec_from_file_location("forge_upgrade", upg)
            mod = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(mod)
            miss = [n for n, _ in mod.missing_sections(read(os.path.join(root, "forge.toml")), read(asset))]
        except Exception:
            miss = []
        add("ok" if not miss else "aviso", "forge.toml com as seções do template" if not miss else "forge.toml sem as seções novas do template: " + ", ".join(f"[{n}]" for n in miss),
            "" if not miss else "/forge-upgrade com --forge-toml (só acrescenta as que faltam, com valores padrão)")
    kb = cfg.get("kanban", {})
    if kb.get("version"):
        import shutil
        exe = shutil.which("forge-kanban")
        got = ""
        if exe:
            try:
                got = subprocess.run([exe, "version"], capture_output=True, text=True, timeout=20).stdout.strip().split()[-1]
            except (OSError, subprocess.TimeoutExpired, IndexError):
                got = ""
        if not exe:
            add("aviso", "forge-kanban não instalado (o quadro das tasks)", kb.get("install") or "veja forge.toml › [kanban] install")
        elif got != kb["version"]:
            add("aviso", f"forge-kanban {got or '?'} instalado, fixado {kb['version']}", kb.get("install") or "reinstale a versão fixada")
        else:
            add("ok", f"forge-kanban {got} (quadro das tasks)")
        agents = read(os.path.join(root, "AGENTS.md"))
        add("ok" if "forge-kanban" in agents else "aviso", "AGENTS.md ensina o quadro a outros agentes" if "forge-kanban" in agents
            else "AGENTS.md sem o bloco do forge-kanban (Codex, Gemini e Cursor não sabem usar o quadro)",
            "" if "forge-kanban" in agents else "/forge-upgrade (acrescenta o bloco)")
        central = boards_repo(root, kb.get("boards_repo", ""))
        reg = read(os.path.join(central, "projects.toml")) if central else ""
        try:
            origin = subprocess.run(["git", "-C", root, "remote", "get-url", "origin"], capture_output=True, text=True, timeout=20).stdout.strip()
        except (OSError, subprocess.TimeoutExpired):
            origin = ""
        if not central:
            add("aviso", "repositório central do painel não configurado", "clone forgewind/forge-kanban e defina boards_repo em ~/.config/forge-kanban/config.toml")
        elif origin and origin in reg:
            add("ok", "projeto inscrito no painel (projects.toml)")
        else:
            add("aviso", "projeto não inscrito no painel" + ("" if origin else " (sem remoto origin)"), "forge-kanban register --commit e push do repositório central")
    tests_checks(root, cfg, add)
    loop_checks(root, cfg, sprint, probe, add)
    size_checks(root, cfg, add)
    home = home or os.path.expanduser("~")
    try:
        with open(os.path.join(home, ".claude.json"), encoding="utf-8") as f:
            projects = json.load(f).get("projects", {})
        trusted = bool(projects.get(root, {}).get("hasTrustDialogAccepted"))
        add("ok" if trusted else "aviso", "workspace confiável no Claude Code" if trusted else "workspace ainda não confiável: o settings.json (permissões e hooks) é ignorado no modo `claude -p`", "" if trusted else "abra `claude` nesta pasta uma vez e aceite o diálogo de confiança")
    except (OSError, ValueError):
        add("aviso", "não consegui ler ~/.claude.json para checar a confiança do workspace")
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--project-root", default=".")
    ap.add_argument("--sprint", default="")
    ap.add_argument("--testar", action="store_true")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    res = check(a.project_root, sprint=a.sprint, probe=a.testar)
    if a.json:
        print(json.dumps(res, ensure_ascii=False, indent=2))
    else:
        for r in res:
            print(f"[{LEVELS[r['nivel']]}] {r['item']}" + (f" → {r['corrigir']}" if r["corrigir"] else ""))
        n = {k: sum(r["nivel"] == k for r in res) for k in LEVELS}
        print(f"\n{n['ok']} ok · {n['aviso']} aviso(s) · {n['erro']} erro(s)")
    sys.exit(1 if any(r["nivel"] == "erro" for r in res) else 0)


if __name__ == "__main__":
    main()
