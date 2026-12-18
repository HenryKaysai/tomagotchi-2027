#!/usr/bin/env python3
"""Atualiza os arquivos que pertencem ao template forge em um projeto já criado, sem tocar no que é do projeto.

Uso: python3 upgrade.py --template <pasta do clone do template> [--project-root .] [--apply] [--prune] [--force] [--json]

Pertencem ao template: .claude/skills/*, .claude/hooks/*, tools/*, docs/processo/*.
Nunca são tocados: forge.toml, CLAUDE.md, STATUS.md, README.md, decisions/, epics/, sprints/, docs/ (exceto docs/processo),
design/, meetings/ e _bmad/ (a configuração do projeto); o .claude/settings.json só ganha os hooks que faltam, com --hooks. No
.gitignore, com --apply, só o bloco `# forge:estado` (o que do _bmad-output vai para o git) e as linhas antigas que o anulavam.
Sem --apply só mostra o plano. Com --apply copia os arquivos novos e alterados; --prune apaga os que o template removeu.
Arquivo que o projeto alterou depois do último upgrade (o manifesto `.claude/forge-manifest.json` guarda o hash) é pulado,
a não ser com --force. Depois de aplicar, rode `python3 tools/sync-skills.py` para refazer os espelhos (.agents/.cursor).
Só usa a biblioteca padrão.
"""
import argparse, glob, hashlib, importlib.util, json, os, re, shutil, subprocess, sys, tomllib

OWNED = [".claude/skills", ".claude/hooks", ".claude/forge-version", "tools", "docs/processo"]
SKIP_PARTS = {"__pycache__", ".pytest_cache", ".git", "node_modules"}
MANIFEST = ".claude/forge-manifest.json"


def sha(path):
    with open(path, "rb") as f:
        return hashlib.sha256(f.read()).hexdigest()


def owned_files(root):
    out = {}
    for item in OWNED:
        base = os.path.join(root, item)
        if os.path.isfile(base):
            out[item] = sha(base)
            continue
        for dp, dn, fn in os.walk(base):
            dn[:] = [d for d in dn if d not in SKIP_PARTS]
            for f in fn:
                p = os.path.join(dp, f)
                out[os.path.relpath(p, root).replace(os.sep, "/")] = sha(p)
    return out


SECTIONS_SKIP = {"project", "repos"}  # próprias de cada projeto: nunca acrescentadas


def missing_sections(project_text, template_text):
    """Seções de nível raiz do forge.toml do template que o projeto não tem: [(nome, bloco de texto)]."""
    try:
        have = set(tomllib.loads(project_text))
    except tomllib.TOMLDecodeError:
        return []
    blocks, cur, buf = [], None, []
    for line in template_text.splitlines(keepends=True):
        m = re.match(r"\s*\[\[?([A-Za-z0-9_-]+)\]\]?\s*(#.*)?$", line)
        if m:
            if cur:
                blocks.append((cur, "".join(buf).rstrip() + "\n"))
            cur, buf = m.group(1), [line]
        elif cur:
            buf.append(line)
    if cur:
        blocks.append((cur, "".join(buf).rstrip() + "\n"))
    seen, out = set(), []
    for name, text in blocks:
        if name not in have and name not in SECTIONS_SKIP and name not in seen:
            seen.add(name)
            out.append((name, text))
    return out


def add_sections(project_toml, template_toml):
    """Acrescenta ao fim do forge.toml do projeto só as seções que faltam (nada existente muda). Devolve os nomes."""
    with open(project_toml, encoding="utf-8") as f:
        cur = f.read()
    with open(template_toml, encoding="utf-8") as f:
        miss = missing_sections(cur, f.read())
    if miss:
        with open(project_toml, "a", encoding="utf-8") as f:
            f.write(("" if cur.endswith("\n") else "\n") + "\n# Seções acrescentadas pelo /forge-upgrade (valores padrão do template; revise)\n"
                    + "\n".join(t for _, t in miss))
    return [n for n, _ in miss]


# Padrões que mudaram entre versões: (seção, chave) → (padrão antigo, padrão novo, por quê). O projeto que ainda tem o valor
# antigo foi criado com ele (raramente é escolha): o plano avisa e `--novos-padroes` troca, com o OK do usuário.
DEFAULT_CHANGES = {
    ("review", "auto_max_lines"): (40, 120, "mais diffs pequenos com teste caem na revisão automática (0.11.0)"),
    ("run", "subagent_max_calls"): (60, 40, "subagente menor relê menos contexto a cada chamada (0.30.0)"),
    ("run", "isolate_tasks"): ("auto", "sempre", "toda task e revisão em subagente: o orquestrador não incha (0.13.0)"),
    ("kanban", "version"): ("0.11.0", "0.12.0", "forge-kanban 0.12.0: o painel pega projetos registrados sem reiniciar (0.19.1)"),
    ("kanban", "install"): (
        "CARGO_NET_GIT_FETCH_WITH_CLI=true cargo install --git ssh://git@github.com/forgewind/forge-kanban --tag v0.11.0 --locked",
        "CARGO_NET_GIT_FETCH_WITH_CLI=true cargo install --git ssh://git@github.com/forgewind/forge-kanban --tag v0.12.0 --locked",
        "instala o forge-kanban 0.12.0 (0.19.1)",
    ),
}
HEADER_RX = re.compile(r"\s*\[\[?([A-Za-z0-9_.-]+)\]\]?\s*(#.*)?$")
KEY_RX = re.compile(r"\s*([A-Za-z0-9_-]+)\s*=")


def section_keys(text):
    """{seção de nível raiz: [(chave, linha)]} das tabelas simples (subtabelas como [tests.backend] e [[repos]] ficam de fora)."""
    out, cur = {}, None
    for line in text.splitlines():
        m = HEADER_RX.match(line)
        if m:
            cur = m.group(1) if not line.strip().startswith("[[") and "." not in m.group(1) else None
            if cur:
                out.setdefault(cur, [])
            continue
        k = KEY_RX.match(line)
        if cur and k and not line.lstrip().startswith("#"):
            out[cur].append((k.group(1), line.rstrip()))
    return out


def missing_keys(project_text, template_text):
    """Chaves do template ausentes em seções que o projeto já tem: [(seção, chave, linha do template com o comentário)]."""
    try:
        have = tomllib.loads(project_text)
    except tomllib.TOMLDecodeError:
        return []
    out = []
    for sec, keys in section_keys(template_text).items():
        if sec in SECTIONS_SKIP or not isinstance(have.get(sec), dict):
            continue
        for k, line in keys:
            if k not in have[sec]:
                out.append((sec, k, line.strip()))
    return out


def add_keys(project_toml, template_toml):
    """Acrescenta no fim de cada seção do projeto as chaves que faltam (valores e comentários do template). Devolve 'seção.chave'."""
    with open(project_toml, encoding="utf-8") as f:
        cur = f.read()
    with open(template_toml, encoding="utf-8") as f:
        miss = missing_keys(cur, f.read())
    if not miss:
        return []
    lines = cur.splitlines()
    for sec in dict.fromkeys(s for s, _, _ in miss):
        start = next((i for i, l in enumerate(lines) if HEADER_RX.match(l) and HEADER_RX.match(l).group(1) == sec and not l.strip().startswith("[[")), None)
        if start is None:
            continue
        end = next((i for i in range(start + 1, len(lines)) if HEADER_RX.match(lines[i])), len(lines))
        while end > start + 1 and not lines[end - 1].strip():
            end -= 1
        new = [line for s2, _, line in miss if s2 == sec]
        lines[end:end] = ["# acrescentadas pelo /forge-upgrade (padrão do template; revise)"] + new
    with open(project_toml, "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")
    return [f"{s}.{k}" for s, k, _ in miss]


def old_defaults(project_text):
    """Chaves do projeto que ainda têm um padrão antigo: [(seção, chave, antigo, novo, motivo)]."""
    try:
        cfg = tomllib.loads(project_text)
    except tomllib.TOMLDecodeError:
        return []
    return [(s, k, old, new, why) for (s, k), (old, new, why) in DEFAULT_CHANGES.items() if isinstance(cfg.get(s), dict) and cfg[s].get(k) == old]


def apply_new_defaults(project_toml):
    with open(project_toml, encoding="utf-8") as f:
        text = f.read()
    changed = []
    for s, k, old, new, _ in old_defaults(text):
        lines, cur = text.splitlines(), None
        for i, line in enumerate(lines):
            m = HEADER_RX.match(line)
            if m:
                cur = m.group(1)
                continue
            km = KEY_RX.match(line)
            if cur == s and km and km.group(1) == k:
                val = f'"{new}"' if isinstance(new, str) else str(new)
                lines[i] = re.sub(r"=\s*(\"[^\"]*\"|[^\s#]+)", "= " + val, line, count=1)
                changed.append(f"{s}.{k}: {old} → {new}")
                break
        text = "\n".join(lines) + "\n"
    with open(project_toml, "w", encoding="utf-8") as f:
        f.write(text)
    return changed


KANBAN_MARK = "<!-- forge:kanban -->"


def kanban_block(tpl):
    """Bloco "Tasks (forge-kanban)" do AGENTS.md do template, entre marcadores."""
    try:
        with open(os.path.join(tpl, "AGENTS.md"), encoding="utf-8") as f:
            text = f.read()
    except OSError:
        return ""
    i = text.find("## Tasks (forge-kanban)")
    return f"{KANBAN_MARK}\n{text[i:].strip()}\n{KANBAN_MARK}\n" if i >= 0 else ""


def kanban_connect(tpl, prj, dry=False):
    """Conecta o projeto ao quadro: garante o bloco do kanban no AGENTS.md e inscreve o projeto no painel
    (`forge-kanban register --commit`). O push do repositório central fica para o usuário. Devolve mensagens."""
    import shutil, subprocess
    out = []
    agents = os.path.join(prj, "AGENTS.md")
    block = kanban_block(tpl)
    cur = ""
    if os.path.isfile(agents):
        with open(agents, encoding="utf-8") as f:
            cur = f.read()
    if block and "forge-kanban" not in cur:
        if not dry:
            if cur:
                with open(agents, "a", encoding="utf-8") as f:
                    f.write(("" if cur.endswith("\n") else "\n") + "\n" + block)
            else:
                shutil.copy2(os.path.join(tpl, "AGENTS.md"), agents)
        out.append("AGENTS.md: " + ("bloco do forge-kanban acrescentado" if cur else "criado (Codex, Gemini e Cursor seguem o quadro)"))
    exe = shutil.which("forge-kanban")
    if not exe:
        out.append("forge-kanban não instalado: instale com o comando de `forge.toml › [kanban] install` e rode `forge-kanban register --commit`")
        return out
    if dry:
        out.append("forge-kanban register --commit (inscrição no painel) roda no --apply")
        return out
    r = subprocess.run([exe, "register", "--commit"], cwd=prj, capture_output=True, text=True, timeout=60)
    msg = (r.stdout or r.stderr).strip().splitlines()
    out.append("painel: " + (msg[-1] if msg else ("registrado" if r.returncode == 0 else "inscrição falhou")).replace("forge-kanban: ", ""))
    if r.returncode == 0 and os.path.isdir(os.path.join(prj, "sprints")):
        subprocess.run([exe, "board", "--write"], cwd=prj, capture_output=True, text=True, timeout=60)
    return out


def missing_hooks(template, project, write=False):
    """Hooks do template que o .claude/settings.json do projeto não tem; com write, acrescenta-os sem mudar o que existe."""
    src = os.path.join(template, ".claude", "skills", "forge-bootstrap", "scripts", "personalize.py")
    p = os.path.join(project, ".claude", "settings.json")
    if not os.path.isfile(src) or not os.path.isfile(p):
        return []
    spec = importlib.util.spec_from_file_location("personalize", src)
    pz = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(pz)
    try:
        with open(p, encoding="utf-8") as f:
            cur = json.load(f)
    except ValueError:
        return []
    have = {(ev, g.get("matcher"), h.get("command")) for ev, gs in cur.get("hooks", {}).items() for g in gs for h in g.get("hooks", [])}
    miss = [f"{ev} ({it['matcher']}): {os.path.basename(it['command'].split(chr(34))[1])}"
            for ev, its in pz.HOOKS.items() for it in its if (ev, it["matcher"], it["command"]) not in have]
    if write and miss:
        pz.merge_settings(cur, [], [], with_permissions=False)
        with open(p, "w", encoding="utf-8") as f:
            f.write(json.dumps(cur, indent=2, ensure_ascii=False) + "\n")
    return miss


def load_manifest(project):
    try:
        with open(os.path.join(project, MANIFEST), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def plan(template, project, exclude=()):
    t = owned_files(template)
    p = owned_files(project)
    t = {k: v for k, v in t.items() if not k.startswith(tuple(exclude))}
    p = {k: v for k, v in p.items() if not k.startswith(tuple(exclude))}
    mf = load_manifest(project)
    known = None if mf is None else mf.get("files", {})
    add, change, local, remove, same = [], [], [], [], 0
    for rel, h in sorted(t.items()):
        if rel not in p:
            add.append(rel)
        elif p[rel] == h:
            same += 1
        elif known is not None and rel in known and p[rel] != known[rel]:
            local.append(rel)  # o projeto mexeu depois do último upgrade
        else:
            change.append(rel)
    for rel in sorted(p):
        if rel not in t and (known is None or rel in known):
            remove.append(rel)
    return {"novos": add, "alterados": change, "alterados_localmente": local, "removidos_no_template": remove,
            "iguais": same, "primeiro_upgrade": known is None}, t


def version(root):
    try:
        with open(os.path.join(root, ".claude", "forge-version"), encoding="utf-8") as f:
            return f.read().strip() or "?"
    except OSError:
        return "desconhecida"


GITIGNORE_START, GITIGNORE_END = "# forge:estado", "# forge:estado-fim"
OLD_IGNORES = {"_bmad-output/", "_bmad-output", "_bmad-output/forge/", "_bmad-output/forge", "/_bmad-output/", "/_bmad-output/forge/"}


def gitignore_block(template):
    """O bloco do template entre `# forge:estado` e `# forge:estado-fim` (o que do _bmad-output vai para o git)."""
    try:
        text = open(os.path.join(template, ".gitignore"), encoding="utf-8").read()
    except OSError:
        return ""
    m = re.search(r"(?ms)^" + re.escape(GITIGNORE_START) + r"\b.*?^" + re.escape(GITIGNORE_END) + r"\n?", text)
    return m.group(0).rstrip("\n") + "\n" if m else ""


def fix_gitignore(template, project, write=False):
    """Põe no .gitignore do projeto o bloco do template e tira as linhas antigas que escondiam o _bmad-output inteiro (com elas, o
    diário e a passagem da sprint nunca iriam para o git). Devolve True se havia o que mudar."""
    block = gitignore_block(template)
    if not block:
        return False
    p = os.path.join(project, ".gitignore")
    try:
        text = open(p, encoding="utf-8").read()
    except OSError:
        text = ""
    m = re.search(r"(?ms)^" + re.escape(GITIGNORE_START) + r"\b.*?^" + re.escape(GITIGNORE_END) + r"\n?", text)
    rest = text[:m.start()] + text[m.end():] if m else text
    rest = "\n".join(l for l in rest.split("\n") if l.strip() not in OLD_IGNORES)
    new = rest.rstrip("\n") + ("\n\n" if rest.strip() else "") + block
    if new == text:
        return False
    if write:
        with open(p, "w", encoding="utf-8") as f:
            f.write(new)
    return True


DEFAULT_REPO, DEFAULT_BRANCH = "git@github.com:forgewind/bmad-forgewind.git", "main"


def fetch_template(project, repo="", branch=""):
    """Clone raso e atualizado do template num cache (~/.cache/forge-template/<repo>), pelo git do sistema (usa a chave do usuário).
    Repositório e branch: argumentos, depois forge.toml › [template], depois o padrão. Devolve (pasta, commit) ou sai com erro."""
    try:
        cfg = tomllib.loads(open(os.path.join(project, "forge.toml"), encoding="utf-8").read())
    except (OSError, tomllib.TOMLDecodeError):
        cfg = {}
    t = cfg.get("template") if isinstance(cfg.get("template"), dict) else {}
    repo, branch = repo or t.get("repo") or DEFAULT_REPO, branch or t.get("branch") or DEFAULT_BRANCH
    cache = os.path.join(os.environ.get("XDG_CACHE_HOME") or os.path.expanduser("~/.cache"), "forge-template", re.sub(r"[^A-Za-z0-9]+", "-", repo).strip("-"))
    git = lambda *x: subprocess.run(["git", *x], capture_output=True, text=True, timeout=300)
    if os.path.isdir(os.path.join(cache, ".git")):
        r = git("-C", cache, "fetch", "--depth", "1", "origin", branch)
        r = r if r.returncode else git("-C", cache, "reset", "--hard", "--quiet", "FETCH_HEAD")
    else:
        shutil.rmtree(cache, ignore_errors=True)
        os.makedirs(os.path.dirname(cache), exist_ok=True)
        r = git("clone", "--quiet", "--depth", "1", "--branch", branch, repo, cache)
    if r.returncode:
        sys.exit(f"não consegui baixar o template de {repo} ({branch}): {r.stderr.strip()[:300]}\n"
                 "confira o acesso (ssh -T git@github.com) ou passe --template <pasta de um clone>")
    return cache, git("-C", cache, "rev-parse", "--short", "HEAD").stdout.strip()


RULES = [  # (o que precisa estar no CLAUDE.md do projeto, regra do modelo atual, seção do template de onde trazer)
    (r"ENFORCE_COMPLIANCE", "nenhum bloqueio no código por tema jurídico/LGPD; o que só vale em produção fica atrás de ENFORCE_COMPLIANCE", "Autonomia"),
    (r"decisoes-sensiveis", "decisões sensíveis registradas em docs/decisoes-sensiveis.md, nunca travando o fluxo", "Autonomia"),
    (r"perguntas-ao-cliente", "o que só o cliente responde: adotar a opção mais provável e registrar em docs/perguntas-ao-cliente.md", "Autonomia"),
    (r"(?i)testes? unit[aá]rios", "só testes unitários, uma rodada no fim da sprint", "Regras de segurança"),
    (r"(?i)sem ci de testes|deploy_only", "sem CI de testes: CI só no deploy", "Regras de segurança"),
    (r"forge-hardening", "decisões sensíveis revistas no /forge-hardening", "Autonomia"),
]


def claude_md_gaps(tpl, prj):
    """Regras do modelo atual que o CLAUDE.md do projeto não tem, e seções de mesmo título que mudaram no template.
    O agente mescla; o script nunca edita o CLAUDE.md."""
    def secs(text):
        return {m.group(1).strip(): " ".join(re.sub(r"\{[^}]*\}|`[^`]*`", "", m.group(2)).split())
                for m in re.finditer(r"(?ms)^## (.+?)\n(.*?)(?=^## |\Z)", text)}
    try:
        t, p = (open(os.path.join(x, "CLAUDE.md"), encoding="utf-8").read() for x in (tpl, prj))
    except OSError:
        return []
    for extra in sorted(glob.glob(os.path.join(prj, "docs", "regras", "*.md"))) + [os.path.join(prj, "AGENTS.md")]:
        try:
            p += "\n" + open(extra, encoding="utf-8").read()  # regra movida para fora do CLAUDE.md (claude_md.py mover) também vale
        except OSError:
            pass
    out = [f"falta a regra: {why} (traga da seção `{sec}` do template)" for rx, why, sec in RULES if re.search(rx, t) and not re.search(rx, p)]
    ts, ps = secs(t), secs(p)
    out += [f"a seção `{n}` mudou no template: compare e traga o que for regra nova" for n in ts if n in ps and ts[n] not in ps[n]]
    return out


def agent_todo(tpl, prj, pl):
    """O que o script não faz sozinho e o agente precisa fazer depois do upgrade, do mais ao menos importante."""
    todo = []
    for rel in pl.get("alterados_localmente", []):
        todo.append(f"arquivo do template alterado no projeto, mantido: {rel}. Compare com `diff {os.path.join(tpl, rel)} {rel}`; se a mudança local "
                    f"for só versão velha, rode de novo com --forcar {rel}; se for do projeto, refaça-a sobre o arquivo novo")
    for s in claude_md_gaps(tpl, prj):
        todo.append(f"CLAUDE.md: {s}; o do template está em {os.path.join(tpl, 'CLAUDE.md')}. Mantenha o que é do projeto")
    if os.path.isdir(os.path.join(prj, "legado")):
        todo.append("legado/ é histórico do template e não serve ao projeto: git rm -r legado")
    try:
        cfg = tomllib.loads(open(os.path.join(prj, "forge.toml"), encoding="utf-8").read())
    except (OSError, tomllib.TOMLDecodeError):
        cfg = {}
    tests = cfg.get("tests") if isinstance(cfg.get("tests"), dict) else {}
    old = []
    lac = os.path.join(prj, "docs", "lacunas.md")
    if os.path.exists(lac) and re.search(r"(?m)^\|.*\bLAC-\d+", open(lac, encoding="utf-8").read()):
        old.append("docs/lacunas.md")
    if any(isinstance(v, dict) and v.get("db") for v in tests.values()):
        old.append("suíte de testes com banco no [tests]")
    pens = [f for b, _, fs in os.walk(os.path.join(prj, "design")) for f in fs if f.endswith((".pen", ".fig"))]
    if (cfg.get("design") or {}).get("tool") == "open-pencil" or pens:
        old.append("telas no OpenPencil (" + (f"{len(pens)} arquivo(s) .pen/.fig em design/" if pens else "[design] tool") + ")")
    if old:
        todo.append("restos do modelo antigo (" + "; ".join(old) + "): rode /forge-purge, que converte e desmonta com um plano só")
    tracked = subprocess.run(["git", "-C", prj, "ls-files", "_bmad-output"], capture_output=True, text=True).stdout.split()
    keep = re.compile(r"^_bmad-output/forge/S\d+[^/]*/(execucao\.md|passagem\.md|fechamento\.json)$")
    extra = [f for f in tracked if not keep.match(f)]
    if extra:
        todo.append(f"{len(extra)} arquivo(s) de _bmad-output versionados que o .gitignore novo deixa de fora (ex.: {extra[0]}): "
                    "git rm -r --cached " + " ".join(sorted({'/'.join(f.split('/')[:2]) for f in extra})) + " (os arquivos ficam no disco)")
    state = subprocess.run(["git", "-C", prj, "status", "--porcelain", "--", "_bmad-output", ".gitignore"], capture_output=True, text=True).stdout.split("\n")
    if any(l.strip() for l in state):
        todo.append("commite junto o .gitignore e o estado das sprints que passou a ir para o git (_bmad-output/forge/Snn/execucao.md, passagem.md, fechamento.json)")
    todo.append("commit numa branch própria (chore/forge-upgrade-" + pl.get("versao_template", "?") + "), sem push sem pedido")
    return todo


def run_after(prj):
    """Depois de aplicar: espelhos, fase e diagnóstico. Devolve as linhas de ERRO/AVISO do doctor."""
    out = []
    for cmd in (["tools/sync-skills.py"], [".claude/skills/forge-status/scripts/forge_status.py", "--write"]):
        if os.path.exists(os.path.join(prj, cmd[0])):
            r = subprocess.run([sys.executable, *cmd], cwd=prj, capture_output=True, text=True, timeout=300)
            if r.returncode:
                out.append(f"{cmd[0]} falhou: {(r.stderr or r.stdout).strip()[-200:]}")
    doc = os.path.join(prj, ".claude", "skills", "forge-doctor", "scripts", "doctor.py")
    if os.path.exists(doc):
        r = subprocess.run([sys.executable, doc], cwd=prj, capture_output=True, text=True, timeout=300)
        out += [l.strip() for l in r.stdout.splitlines() if l.strip().startswith(("ERRO", "AVISO", "[ERRO]", "[AVISO]"))]
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--template", help="pasta de um clone do template; sem ela, baixa de forge.toml › [template] repo (padrão forgewind/bmad-forgewind)")
    ap.add_argument("--repo", default="", help="repositório git do template (troca o do forge.toml)")
    ap.add_argument("--branch", default="", help="branch do template (padrão main)")
    ap.add_argument("--tudo", action="store_true", help="aplica tudo numa passada: --apply --prune --forge-toml --novos-padroes --hooks, refaz os espelhos, "
                    "a fase e o diagnóstico, e lista o que o agente ainda precisa fazer")
    ap.add_argument("--forcar", action="append", default=[], help="sobrescreve este arquivo alterado localmente (repetível); --force faz com todos")
    ap.add_argument("--project-root", default=".")
    ap.add_argument("--apply", action="store_true")
    ap.add_argument("--prune", action="store_true")
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--exclude", action="append", default=[], help="caminho (ou prefixo) do template que este projeto não usa; fica gravado no manifesto e vale nos próximos upgrades")
    ap.add_argument("--forge-toml", action="store_true", help="acrescenta ao forge.toml do projeto as seções e as chaves novas do template (só as que faltam; nada existente muda)")
    ap.add_argument("--novos-padroes", action="store_true", help="troca no forge.toml os valores que ainda são um padrão antigo pelo padrão novo (lista no plano)")
    ap.add_argument("--hooks", action="store_true", help="acrescenta ao .claude/settings.json os hooks do template que faltam (nada existente muda); use junto com --apply ou depois dele")
    ap.add_argument("--sem-kanban", action="store_true", help="não conecta o projeto ao quadro (AGENTS.md e inscrição no painel do forge-kanban)")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    if a.tudo:
        a.apply = a.prune = a.forge_toml = a.novos_padroes = a.hooks = True
    prj = os.path.abspath(a.project_root)
    commit = ""
    if a.template:
        tpl = os.path.abspath(a.template)
    else:
        tpl, commit = fetch_template(prj, a.repo, a.branch)
    newer = os.path.join(tpl, ".claude", "skills", "forge-upgrade", "scripts", "upgrade.py")
    vt = lambda v: tuple(int(x) for x in re.findall(r"\d+", v)[:3]) or (0,)
    mine = version(os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "..")))
    if (os.path.isfile(newer) and os.path.abspath(__file__) != os.path.abspath(newer) and sha(newer) != sha(os.path.abspath(__file__))
            and vt(version(tpl)) > vt(mine) and not os.environ.get("FORGE_UPGRADE_REEXEC")):
        os.environ["FORGE_UPGRADE_REEXEC"] = "1"
        # o upgrade.py do projeto é de uma versão anterior: quem sabe atualizar para o template novo é o script do template novo
        args = [x for x in sys.argv[1:]]
        if not a.template:
            args += ["--template", tpl]
        os.execv(sys.executable, [sys.executable, newer, *args])
    if not os.path.isdir(os.path.join(tpl, ".claude", "skills")):
        sys.exit(f"{tpl} não parece o template forge (sem .claude/skills)")
    if os.path.samefile(tpl, prj):
        sys.exit("o template e o projeto são a mesma pasta")
    if vt(version(tpl)) < vt(version(prj)) and not a.force:
        sys.exit(f"o template ({version(tpl)}) é mais velho que o projeto ({version(prj)}): nada a atualizar. Confira a branch "
                 "(forge.toml › [template] branch, --branch) ou use --force para voltar de versão")
    mf0 = load_manifest(prj) or {}
    exclude = sorted(set(mf0.get("exclude", [])) | set(a.exclude))
    pl, thash = plan(tpl, prj, exclude)
    pl["excluidos"] = exclude
    pl["versao_projeto"] = version(prj)
    if a.apply:
        todo = pl["novos"] + pl["alterados"] + [r for r in pl["alterados_localmente"] if a.force or r in a.forcar]
        pl["alterados_localmente"] = [r for r in pl["alterados_localmente"] if r not in todo]
        for rel in todo:
            dst = os.path.join(prj, rel)
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            shutil.copy2(os.path.join(tpl, rel), dst)
        if a.prune:
            for rel in pl["removidos_no_template"]:
                os.remove(os.path.join(prj, rel))
                d = os.path.dirname(os.path.join(prj, rel))
                while d != prj and os.path.isdir(d) and not os.listdir(d):  # pasta de skill removida não fica vazia na lista
                    os.rmdir(d)
                    d = os.path.dirname(d)
        mf = os.path.join(prj, MANIFEST)
        os.makedirs(os.path.dirname(mf), exist_ok=True)
        # o manifesto só guarda o que veio do template: arquivos do projeto em pastas compartilhadas (ex.: docs/processo) nunca entram
        # e, por isso, nunca aparecem como "removidos no template"
        now = {k: v for k, v in owned_files(prj).items() if not k.startswith(tuple(exclude)) and (k in thash or k in (load_manifest(prj) or {}).get("files", {}))}
        with open(mf, "w", encoding="utf-8") as f:
            json.dump({"files": now, "exclude": exclude}, f, indent=1, sort_keys=True)
        pl["aplicado"] = len(todo)
    pl["versao_template"] = version(tpl)
    tpl_toml = os.path.join(tpl, ".claude", "skills", "forge-discovery", "assets", "forge.toml")
    prj_toml = os.path.join(prj, "forge.toml")
    if os.path.isfile(tpl_toml) and os.path.isfile(prj_toml):
        if a.forge_toml:
            pl["secoes_acrescentadas"] = add_sections(prj_toml, tpl_toml)
            pl["chaves_acrescentadas"] = add_keys(prj_toml, tpl_toml)
        if a.novos_padroes:
            pl["padroes_trocados"] = apply_new_defaults(prj_toml)
        with open(prj_toml, encoding="utf-8") as f, open(tpl_toml, encoding="utf-8") as g:
            ptxt, ttxt = f.read(), g.read()
        pl["secoes_faltando"] = [n for n, _ in missing_sections(ptxt, ttxt)]
        pl["chaves_faltando"] = [f"{s}.{k}" for s, k, _ in missing_keys(ptxt, ttxt)]
        pl["padroes_antigos"] = [{"chave": f"{s}.{k}", "atual": old, "novo": new, "motivo": why} for s, k, old, new, why in old_defaults(ptxt)]
    miss = missing_hooks(tpl, prj)
    if a.hooks and all(os.path.exists(os.path.join(prj, rel)) for rel in thash if rel.startswith(".claude/hooks/")):
        missing_hooks(tpl, prj, write=True)
        pl["hooks_acrescentados"], miss = miss, []
    pl["hooks_faltando"] = miss
    pl["gitignore"] = fix_gitignore(tpl, prj, write=a.apply)
    pl["kanban"] = [] if a.sem_kanban else kanban_connect(tpl, prj, dry=not a.apply)
    pl["template"] = {"pasta": tpl, "commit": commit} if commit else {"pasta": tpl}
    if a.tudo:
        pl["diagnostico"] = run_after(prj)
    pl["agente_deve"] = agent_todo(tpl, prj, pl)
    if a.json:
        print(json.dumps(pl, ensure_ascii=False, indent=2))
        return
    print(f"Template {pl['versao_projeto']} → {pl['versao_template']}" + (f" (commit {commit} de {tpl})" if commit else ""))
    print(("APLICADO" if a.apply else "PLANO (nada foi alterado; use --apply)") + (" — primeiro upgrade: sem manifesto, todo arquivo diferente é tratado como do template" if pl["primeiro_upgrade"] else ""))
    for k in ("novos", "alterados", "alterados_localmente", "removidos_no_template"):
        print(f"- {k.replace('_', ' ')}: {len(pl[k])}")
        for rel in pl[k][:15]:
            print(f"    {rel}")
        if len(pl[k]) > 15:
            print(f"    … +{len(pl[k]) - 15}")
    print(f"- iguais: {pl['iguais']}")
    if pl["gitignore"]:
        print("- .gitignore: " + ("atualizado: " if a.apply else "precisa do bloco novo: ") + "diário, passagem e fechamento da sprint passam a ir para o git")
    if pl["alterados_localmente"] and not a.force:
        print("  (alterados localmente ficam como estão; revise a diferença à mão ou use --force para sobrescrever)")
    if pl["removidos_no_template"] and not (a.apply and a.prune):
        print("  (removidos no template só são apagados com --apply --prune)")
    if a.apply:
        print("Próximo: python3 tools/sync-skills.py && python3 tools/check-template.py")
    if pl.get("secoes_acrescentadas"):
        print("forge.toml: seções acrescentadas: " + ", ".join(f"[{n}]" for n in pl["secoes_acrescentadas"]) + " (valores padrão; revise)")
    for m in pl.get("kanban", []):
        print("kanban: " + m)
    if pl.get("chaves_acrescentadas"):
        print("forge.toml: chaves acrescentadas: " + ", ".join(pl["chaves_acrescentadas"]) + " (valores padrão; revise)")
    for c in pl.get("padroes_trocados", []):
        print("forge.toml: padrão trocado: " + c)
    if pl.get("chaves_faltando"):
        print("AVISO: forge.toml sem as chaves novas do template: " + ", ".join(pl["chaves_faltando"]) + " → rode com --forge-toml (só acrescenta)")
    if pl.get("hooks_acrescentados"):
        print("settings.json: hooks acrescentados: " + "; ".join(pl["hooks_acrescentados"]))
    if pl["hooks_faltando"]:
        print("AVISO: .claude/settings.json sem os hooks do template: " + "; ".join(pl["hooks_faltando"]) + " → rode com --apply --hooks (só acrescenta)")
    for d in pl.get("padroes_antigos", []):
        print(f"AVISO: {d['chave']} = {d['atual']} é o padrão antigo; o novo é {d['novo']} ({d['motivo']}) → --novos-padroes troca")
    if pl.get("secoes_faltando"):
        print("AVISO: forge.toml sem as seções novas do template: " + ", ".join(f"[{n}]" for n in pl["secoes_faltando"])
              + " → rode de novo com --forge-toml (só acrescenta; nada existente muda)")
    for l in pl.get("diagnostico", []):
        print("doctor: " + l)
    if pl["agente_deve"]:
        print("\nO AGENTE AINDA PRECISA:")
        for i, x in enumerate(pl["agente_deve"], 1):
            print(f"  {i}. {x}")


if __name__ == "__main__":
    main()
