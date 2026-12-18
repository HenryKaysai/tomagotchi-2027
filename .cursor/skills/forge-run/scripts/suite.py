#!/usr/bin/env python3
"""Roda os testes de um repositório de código pelo `forge.toml › [tests]`, poupando a máquina local.

Uso: python3 suite.py --repo <id> fast|db|focused|build|focused_db|db_up|db_down [--filter "<expr>"] [--repeat N] [--project-root .] [--wait-max 3600] [--dry-run] [--full] [--final]
     python3 suite.py lock-status [--project-root .]

`[tests]` (opcional) tem as chaves gerais e uma subtabela por repositório (`[tests.<id do repo>]`):
  nice = "nice -n 10"        prefixo de prioridade (vazio: nenhum)
  max_workers = 2            limite de paralelismo do executor (0: o número de CPUs); entra onde o comando tem {workers}
                             e na variável FORGE_TEST_WORKERS
  db_suite_lock = ""         arquivo da trava (vazio: ~/.cache/forge/db-suite.lock, uma trava para a máquina toda)
  db_at = "sprint"           quando roda o db: "sprint" (padrão) = só no fim da última trilha de código, com --final (sem ele,
                             sai com 5); "trilha" = no fim de cada trilha de código, como antes
  [tests.backend]
  fast = "…"                 suíte rápida, sem banco
  db = "…"                   suíte completa com banco: só uma por vez na máquina (pega a trava; se ocupada, espera)
  focused = "… {filter}"     testes focados; {filter} recebe --filter (sem {filter}, o filtro vai no fim)
  build = "…"                compilação (opcional), com a mesma prioridade baixa e a saída resumida
  focused_db = "… {filter}"  testes focados que precisam do banco (só as classes da task): prova por task os testes de banco
                             novos ou tocados, sem esperar a suíte com banco do fim da sprint; pega a trava como o db
  db_up = "…"                sobe o banco de testes e espera responder (idempotente); roda sozinho antes de db e focused_db,
                             para nenhum agente chamar podman/docker solto (que pede permissão e pode ser negado)
  db_down = "…"              derruba o banco de testes (suite.py --repo <id> db_down, no fim da sprint)
  no_build = "--no-build"    opção que o executor aceita para não recompilar: com o código igual ao da última rodada que
                             compilou (HEAD + mudanças não commitadas), o suite.py a acrescenta e economiza a compilação
  focused_budget = 3         (em [tests]) rodadas focadas por task antes do aviso; --repeat N conta como uma
  db_compose = "compose.test.yml:db"   arquivo e serviço do contêiner do banco de testes (só o forge-doctor lê)

Sem `[tests]`, sem a subtabela do repositório ou sem o comando pedido: sai com 3 ("não configurado") e quem chamou
segue os comandos do `CLAUDE.md` do repositório. Sai com 4 se a trava não ficou livre em --wait-max segundos e com 5 se o db foi
pedido fora de hora (db_at = "sprint" sem --final).
Fora isso, devolve o código de saída do próprio comando.

Saída resumida (padrão): o log inteiro vai para `_bmad-output/forge/tmp/tests/<repo>-<tipo>-<data>.log` e a tela mostra só o
resultado, as linhas de total e, quando falhou, uma linha por teste que falhou (nome, mensagem e `arquivo:linha`, até 10;
formatos de dotnet test, pytest, vitest, jest, go test, cargo test e erro de compilação). Formato não reconhecido: as linhas de
falha soltas e o fim do log, como antes. Log curto (até 40 linhas) aparece inteiro. `--full` mostra tudo na hora, como antes. Só usa a biblioteca padrão.
"""
import argparse, os, re, shlex, subprocess, sys, time, tomllib

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ambiente  # noqa: E402

try:
    import fcntl
except ImportError:  # Windows: sem trava (avisa)
    fcntl = None

NOT_CONFIGURED, LOCK_TIMEOUT, OUT_OF_TIME = 3, 4, 5
KINDS = ("fast", "db", "focused", "build", "focused_db", "db_up", "db_down")
NEEDS_DB = ("db", "focused_db")


def load(root):
    try:
        with open(os.path.join(root, "forge.toml"), "rb") as f:
            return tomllib.load(f)
    except (OSError, tomllib.TOMLDecodeError):
        return {}


def tests_cfg(cfg):
    t = cfg.get("tests", {})
    return t if isinstance(t, dict) else {}


def db_at(t):
    """Quando a suíte com banco roda: "sprint" (padrão) ou "trilha"."""
    v = str(t.get("db_at", "sprint") or "sprint").strip().lower()
    return "trilha" if v == "trilha" else "sprint"


def repo_dir(root, cfg, rid):
    for r in cfg.get("repos", []):
        if r.get("id") == rid or r.get("name") == rid:
            if r.get("path"):
                return os.path.normpath(os.path.join(root, r["path"]))
            return os.path.normpath(os.path.join(os.path.dirname(root), r.get("name") or rid))
    return None


def lock_path(root, cfg):
    p = tests_cfg(cfg).get("db_suite_lock", "") or "~/.cache/forge/db-suite.lock"
    p = os.path.expanduser(p)
    return p if os.path.isabs(p) else os.path.normpath(os.path.join(root, p))


def workers(t):
    try:
        n = int(t.get("max_workers", 0) or 0)
    except (TypeError, ValueError):
        n = 0
    return n if n > 0 else (os.cpu_count() or 1)


def build(t, rid, kind, flt=""):
    """Comando final (lista de argumentos) ou None se não configurado."""
    sub = t.get(rid, {})
    cmd = sub.get(kind, "") if isinstance(sub, dict) else ""
    if not cmd:
        return None
    cmd = cmd.replace("{workers}", str(workers(t)))
    if kind in ("focused", "focused_db"):
        q = shlex.quote(flt) if flt else ""
        cmd = cmd.replace("{filter}", q) if "{filter}" in cmd else (cmd + " " + q).strip()
    prefix = shlex.split(t.get("nice", "") or "")
    return prefix + ["sh", "-c", cmd]


class Lock:
    """Trava exclusiva por arquivo (fcntl.flock). O arquivo guarda quem a segura, para quem espera saber por quê."""

    def __init__(self, path):
        self.path, self.f = path, None

    def holder(self):
        try:
            with open(self.path, encoding="utf-8") as f:
                return f.read().strip()
        except OSError:
            return ""

    def acquire(self, who, wait_max=3600, poll=2.0, out=sys.stderr):
        if fcntl is None:
            print("[aviso] sem fcntl neste sistema: rodando sem a trava da suíte com banco", file=out)
            return True
        os.makedirs(os.path.dirname(self.path), exist_ok=True)
        self.f = open(self.path, "a+", encoding="utf-8")
        start, told = time.time(), False
        while True:
            try:
                fcntl.flock(self.f, fcntl.LOCK_EX | fcntl.LOCK_NB)
                break
            except BlockingIOError:
                if not told:
                    print(f"esperando a suíte com banco que já está rodando ({self.holder() or 'quem: desconhecido'}); "
                          "nunca rodamos duas ao mesmo tempo", file=out)
                    told = True
                if wait_max and time.time() - start >= wait_max:
                    self.f.close()
                    self.f = None
                    return False
                time.sleep(poll)
        self.f.seek(0)
        self.f.truncate()
        self.f.write(f"pid {os.getpid()} · {who} · desde {time.strftime('%Y-%m-%d %H:%M:%S')}\n")
        self.f.flush()
        return True

    def busy(self):
        if fcntl is None or not os.path.exists(self.path):
            return False
        with open(self.path, "a+") as f:
            try:
                fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
                fcntl.flock(f, fcntl.LOCK_UN)
                return False
            except BlockingIOError:
                return True

    def release(self):
        if self.f:
            self.f.seek(0)
            self.f.truncate()
            fcntl.flock(self.f, fcntl.LOCK_UN)
            self.f.close()
            self.f = None


TOTAL_RX = re.compile(r"(?i)\b(\d+\s+(passed|failed|errors?|skipped|tests?|specs?)\b|tests?:|test suites?:|ran \d+ tests?|^ok\b|^failed\b|total)")
FAIL_RX = re.compile(r"(?i)(\bFAIL(ED|URE)?\b|\bERROR\b|✗|✕|×|AssertionError|Exception:|Traceback|panicked|\bexpected\b.*\b(got|received|actual)\b)")
# Cabeçalho de um teste que falhou, por executor: o grupo `name` é o nome do teste; `msg`, quando a mesma linha já traz a mensagem.
HEAD_RX = [
    re.compile(r"^\s*(?:Failed|Com falha|Falha)\s+(?P<name>[\w.`+<>,\[\]-]+(?:\(.*?\))?)\s*\[[^\]]*\]\s*$"),                  # dotnet test
    re.compile(r"^FAILED\s+(?P<name>\S+::\S+)(?:\s+-\s+(?P<msg>.+))?$"),                              # pytest (resumo curto)
    re.compile(r"^\s*(?:FAIL|×|✗)\s+(?P<name>\S+\.(?:[cm]?[jt]sx?)\s+>\s+.+?)(?:\s+\d+ms)?$"),             # vitest
    re.compile(r"^\s*●\s+(?P<name>.+›.+)$"),                                                             # jest
    re.compile(r"^\s*--- FAIL:\s+(?P<name>\S+)"),                                                         # go test
    re.compile(r"^---- (?P<name>\S+) stdout ----$"),                                                      # cargo test
    re.compile(r"^(?P<loc>[^\s:()]+\.\w+)[(:](?P<line>\d+)[,:)]\S*:?\s*(?:fatal )?error(?: (?P<code>[A-Z]+\d+))?:\s*(?P<msg>.+?)(?:\s+\[[^\]]+\])?$"),  # compilação
]
LOC_RX = re.compile(r"(?P<f>(?:[A-Za-z]:)?[\w./\\@-]*[\w-]\.(?:cs|fs|vb|py|[cm]?[jt]sx?|go|rs|java|kt|rb|php|ex|exs|swift|dart))"
                    r"(?::line |:linha |:|\()(?P<l>\d+)")
SKIP_LOC = re.compile(r"node_modules|site-packages|/usr/|\\Microsoft\.|/dotnet/|<anonymous>|/rustc/|/go/src/|/pkg/mod/", re.I)
SKIP_MSG = re.compile(r"(?i)^(error message:|stack trace:|mensagem de erro:|rastreamento de pilha:|standard output|traceback|at\s|--+|=+$|\[?\d+\s*ms\]?$)")


def failure_digest(lines, cwd=None, max_tests=10, scan=18):
    """[(nome, mensagem, arquivo:linha)] de cada teste que falhou, sem repetir; vazio se o formato não for reconhecido."""
    out, seen = [], set()
    pre = (cwd.rstrip("/\\") + os.sep) if cwd else None
    for i, ln in enumerate(lines):
        m = next((m for rx in HEAD_RX if (m := rx.match(ln.rstrip()))), None)
        if not m:
            continue
        g = m.groupdict()
        if g.get("loc"):  # erro de compilação: a própria linha é a falha
            key = (g["loc"], g["line"], g["msg"])
            if key not in seen:
                seen.add(key)
                out.append(((g.get("code") or "compilação"), g["msg"].strip(), f"{rel(g['loc'], pre)}:{g['line']}"))
            continue
        name, msg, loc = g["name"].strip(), (g.get("msg") or "").strip(), ""
        for nxt in lines[i + 1:i + 1 + scan]:
            k = nxt.strip()
            if not k:
                continue
            if any(rx.match(nxt.rstrip()) for rx in HEAD_RX[:6]):
                break
            if not loc:
                for lm in LOC_RX.finditer(k):
                    if not SKIP_LOC.search(lm.group("f")):
                        loc = f"{rel(lm.group('f'), pre)}:{lm.group('l')}"
                        break
            if not msg and not SKIP_MSG.match(k) and not LOC_RX.fullmatch(k):
                msg = k
            if msg and loc:
                break
        if name in seen:
            continue
        seen.add(name)
        out.append((name, msg[:220], loc))
    return out[:max_tests], len(out)


def rel(path, pre):
    return path[len(pre):] if pre and path.startswith(pre) else path


def summarize(lines, code, log, short=40, max_fail=30, tail=25, cwd=None):
    """Resumo do log de testes: tudo se curto; senão totais e, se falhou, uma linha por teste que falhou (nome, mensagem e
    arquivo:linha). Só quando o formato não é reconhecido entram as linhas de falha soltas e o fim do log."""
    if len(lines) <= short:
        return lines
    out = [f"[{len(lines)} linhas no log: {log}]"]
    digest, n = failure_digest(lines, cwd) if code != 0 else ([], 0)
    if digest:
        out.append(f"-- falhas ({n}{', primeiras ' + str(len(digest)) if n > len(digest) else ''}): nome — mensagem (arquivo:linha)")
        out += [f"✗ {nm} — {msg or '?'}" + (f" ({loc})" if loc else "") for nm, msg, loc in digest]
    else:
        fails, seen = [], set()
        for ln in lines:
            k = ln.strip()
            if k and FAIL_RX.search(k) and k not in seen:
                seen.add(k)
                fails.append(ln)
        if fails:
            out.append(f"-- linhas de falha ({len(fails)}{', primeiras ' + str(max_fail) if len(fails) > max_fail else ''}):")
            out += fails[:max_fail]
    totals = [ln for ln in lines[-80:] if TOTAL_RX.search(ln.strip())][-6:]
    if totals:
        out.append("-- totais:")
        out += totals
    if code != 0 and not digest:
        out.append(f"-- fim do log ({tail} linhas):")
        out += lines[-tail:]
    elif code != 0:
        out.append(f"-- detalhe de uma falha: grep -n -A20 '<nome do teste>' {log}")
    return out


def wait_free(root, cfg, who, wait_max=3600):
    """Espera nenhuma suíte com banco estar rodando (pega e solta a trava). Usado por quem sobe o app ou o banco."""
    lk = Lock(lock_path(root, cfg))
    ok = lk.acquire(who, wait_max)
    lk.release()
    return ok


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("kind", choices=KINDS + ("lock-status",))
    ap.add_argument("--repo", default="")
    ap.add_argument("--filter", default="")
    ap.add_argument("--project-root", default=".")
    ap.add_argument("--wait-max", type=int, default=3600, help="segundos esperando a trava (0: sem limite)")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--full", action="store_true", help="mostra a saída inteira na hora, sem resumo")
    ap.add_argument("--repeat", type=int, default=1, help="roda N vezes numa chamada (teste de corrida): compila uma vez e diz quantas passaram")
    ap.add_argument("--final", action="store_true", help="db: a rodada do fim da sprint (com [tests] db_at = \"sprint\", o padrão, db só roda com --final)")
    a = ap.parse_args(argv)
    root = os.path.abspath(a.project_root)
    cfg = load(root)
    t = tests_cfg(cfg)
    if a.kind == "lock-status":
        lk = Lock(lock_path(root, cfg))
        print(f"trava {lk.path}: " + (f"ocupada ({lk.holder()})" if lk.busy() else "livre"))
        return 0
    if not a.repo:
        print("passe --repo <id do repositório no forge.toml>", file=sys.stderr)
        return 2
    if a.kind in ("focused", "focused_db") and not a.filter:
        print(f"{a.kind} precisa de --filter (o campo `Teste focado` da task)", file=sys.stderr)
        return 2
    if a.kind == "db" and not a.final and db_at(t) == "sprint":
        print("suíte com banco só no fim da sprint ([tests] db_at = \"sprint\"): por task use focused, no fim da trilha fast. "
              "A rodada do fim da sprint passa --final (o PRÓXIMO do task.py diz quando).", file=sys.stderr)
        return OUT_OF_TIME
    cmd = build(t, a.repo, a.kind, a.filter)
    if cmd is None:
        print(f"não configurado: forge.toml › [tests.{a.repo}] {a.kind}. Use os comandos do CLAUDE.md do repositório.")
        return NOT_CONFIGURED
    cwd = repo_dir(root, cfg, a.repo)
    if not cwd or not os.path.isdir(cwd):
        print(f"repositório {a.repo} não encontrado (forge.toml › [[repos]])", file=sys.stderr)
        return 2
    no_build = (t.get(a.repo, {}) or {}).get("no_build", "") if isinstance(t.get(a.repo), dict) else ""
    fp = fingerprint(cwd)
    reuse = bool(no_build) and a.kind not in ("build", "db_up", "db_down") and fp and fp == last_build(root, a.repo)
    if reuse:
        cmd = cmd[:-1] + [cmd[-1] + " " + no_build]
    print("$ " + shlex.join(cmd) + f"   (em {cwd})" + ("   [código igual ao da última compilação: sem recompilar]" if reuse else ""), flush=True)
    if a.dry_run:
        return 0
    env = dict(ambiente.path_env(), FORGE_TEST_WORKERS=str(workers(t)))
    if a.kind in NEEDS_DB:
        up = build(t, a.repo, "db_up")
        if up:
            r = subprocess.run(up, cwd=cwd, env=env, capture_output=True, text=True)
            if r.returncode != 0:
                print(f"db_up falhou (saída {r.returncode}): o banco de testes não subiu.\n" + (r.stdout + r.stderr).strip()[-1500:], file=sys.stderr)
                return r.returncode
    budget_warning(root, t, a)
    lk = None
    if a.kind in NEEDS_DB:
        lk = Lock(lock_path(root, cfg))
        who = f"{cfg.get('project', {}).get('name', os.path.basename(root))}/{a.repo} {a.kind}"
        if not lk.acquire(who, a.wait_max):
            print(f"a trava continua ocupada depois de {a.wait_max} s ({lk.holder()}): é parada, não rode em paralelo", file=sys.stderr)
            return LOCK_TIMEOUT
    try:
        if a.full:
            return subprocess.run(cmd, cwd=cwd, env=env).returncode
        logdir = os.path.join(root, "_bmad-output", "forge", "tmp", "tests")
        os.makedirs(logdir, exist_ok=True)
        runs = max(1, a.repeat)
        results = []
        for i in range(runs):
            stamp, k = time.strftime('%Y%m%d-%H%M%S'), 1
            log = os.path.join(logdir, f"{a.repo}-{a.kind}-{stamp}{'-r%d' % (i + 1) if runs > 1 else ''}.log")
            while os.path.exists(log):  # duas rodadas no mesmo segundo não se sobrescrevem
                k += 1
                log = os.path.join(logdir, f"{a.repo}-{a.kind}-{stamp}-{k}{'-r%d' % (i + 1) if runs > 1 else ''}.log")
            with open(log, "w", encoding="utf-8", errors="replace") as f:
                code = subprocess.run(cmd, cwd=cwd, env=env, stdout=f, stderr=subprocess.STDOUT).returncode
            with open(log, encoding="utf-8", errors="replace") as f:
                lines = f.read().splitlines()
            if code == 0 or any(TOTAL_RX.search(ln.strip()) for ln in lines[-80:]):
                save_build(root, a.repo, fp)  # compilou (os testes rodaram): a próxima rodada com o mesmo código não recompila
                if no_build and i == 0 and runs > 1 and not reuse:
                    cmd = cmd[:-1] + [cmd[-1] + " " + no_build]
            results.append((code, lines, log))
        if runs == 1:
            code, lines, log = results[0]
            print("\n".join(summarize(lines, code, os.path.relpath(log, root), cwd=cwd)))
            print(f"resultado: {'OK' if code == 0 else 'FALHOU'} (saída {code}) · log: {os.path.relpath(log, root)}")
            return code
        bad = [(i + 1, c, ln, lg) for i, (c, ln, lg) in enumerate(results) if c != 0]
        print(f"repetição: {runs - len(bad)} de {runs} rodadas passaram" + (f"; falharam as rodadas {', '.join(str(b[0]) for b in bad)}" if bad else ""))
        if bad:
            _, c, ln, lg = bad[0]
            print(f"-- primeira rodada que falhou ({bad[0][0]}):")
            print("\n".join(summarize(ln, c, os.path.relpath(lg, root), cwd=cwd)))
        print(f"resultado: {'OK' if not bad else 'FALHOU'} ({runs - len(bad)}/{runs}) · logs: {os.path.relpath(logdir, root)}")
        return 0 if not bad else bad[0][1] or 1
    finally:
        if lk:
            lk.release()


def fingerprint(cwd):
    """Impressão do código do repositório (HEAD + mudanças não commitadas); "" sem git."""
    import hashlib
    def g(*args):
        r = subprocess.run(["git", "-C", cwd, *args], capture_output=True)
        return r.stdout if r.returncode == 0 else None
    head = g("rev-parse", "HEAD")
    if head is None:
        return ""
    h = hashlib.sha256(head)
    for args in (("diff", "HEAD", "--binary"), ("ls-files", "--others", "--exclude-standard")):
        h.update(g(*args) or b"")
    for rel in (g("ls-files", "--others", "--exclude-standard") or b"").decode(errors="replace").splitlines():
        try:
            with open(os.path.join(cwd, rel), "rb") as f:
                h.update(f.read())
        except OSError:
            pass
    return h.hexdigest()


def build_state(root, rid):
    return os.path.join(root, "_bmad-output", "forge", "tmp", "tests", f"{rid}-build.txt")


def last_build(root, rid):
    try:
        return open(build_state(root, rid), encoding="utf-8").read().strip()
    except OSError:
        return ""


def save_build(root, rid, fp):
    if fp:
        os.makedirs(os.path.dirname(build_state(root, rid)), exist_ok=True)
        with open(build_state(root, rid), "w", encoding="utf-8") as f:
            f.write(fp)


def budget_warning(root, t, a):
    """Avisa quando a task em curso já gastou o orçamento de rodadas focadas ([tests] focused_budget, padrão 3)."""
    if a.kind not in ("focused", "focused_db"):
        return
    try:
        cap = int(t.get("focused_budget", 3))
    except (TypeError, ValueError):
        cap = 3
    if cap <= 0:
        return
    task, since = current_task(root)
    if not task:
        return
    logdir = os.path.join(root, "_bmad-output", "forge", "tmp", "tests")
    n = 0
    for f in os.listdir(logdir) if os.path.isdir(logdir) else []:
        m = re.match(rf"{re.escape(a.repo)}-focused(?:_db)?-(\d{{8}}-\d{{6}})(?:-\d+)?(?:-r(\d+))?\.log$", f)
        if m and (m.group(2) in (None, "1")) and time.strptime(m.group(1), "%Y%m%d-%H%M%S") >= since:
            n += 1
    if n >= cap:
        print(f"AVISO: {n + 1}ª rodada focada de {a.repo} desde o início da {task} ([tests] focused_budget = {cap}): rode o focado ao "
              "terminar e uma vez por ciclo de correção; teste de corrida usa --repeat N numa chamada só", flush=True)


def current_task(root):
    """(task, início) da última task iniciada na sprint cujo diário mudou por último; (None, None) sem diário."""
    base = os.path.join(root, "_bmad-output", "forge")
    diaries = [os.path.join(base, d, "execucao.md") for d in (os.listdir(base) if os.path.isdir(base) else [])
               if os.path.isfile(os.path.join(base, d, "execucao.md"))]
    if not diaries:
        return None, None
    text = open(max(diaries, key=os.path.getmtime), encoding="utf-8", errors="replace").read()
    for line in reversed(text.splitlines()):
        c = [x.strip() for x in line.strip().strip("|").split("|")]
        if len(c) >= 3 and c[2].lower().startswith(("início", "inicio")) and re.match(r"\d{4}-\d{2}-\d{2} \d{2}:\d{2}", c[0]):
            return c[1], time.strptime(c[0][:16], "%Y-%m-%d %H:%M")
    return None, None

if __name__ == "__main__":
    sys.exit(main())
