#!/usr/bin/env python3
"""Roda a sprint sem você por perto: uma conversa nova do Claude Code a cada corte de sessão, até precisar de você.

Uso (na raiz do X-docs):
  python3 .claude/skills/forge-run/scripts/loop.py --sprint S27 [--max-sessoes 12] [--dry-run] [-- <opções do claude>]
  python3 .claude/skills/forge-run/scripts/loop.py --sprint S27 --detach     em segundo plano (o que o /forge-run faz com
                                                                             [run] loop = true, o padrão)
  python3 .claude/skills/forge-run/scripts/loop.py --sprint S27 --acompanhar  painel e o loop ao vivo (o --detach abre isso
                                                                             numa janela de terminal; --sem-terminal não abre)
  python3 .claude/skills/forge-run/scripts/loop.py --sprint S27 --status     está rodando? últimas linhas do loop.log
  python3 .claude/skills/forge-run/scripts/loop.py --sprint S27 --parar      encerra o loop (a conversa em curso termina)

Cada volta roda `claude -p "/forge-run Snn --retomar --aqui --autonomo"` (a primeira, sem diário, sem `--retomar`) numa conversa
nova, com o contexto limpo e sem as variáveis da conversa de origem (`CLAUDECODE`, `CLAUDE_CODE_*`), e lê o sinal que o `task.py` grava em `_bmad-output/forge/<sprint>/proximo.json`:
  retomar  corte de sessão (fim do lote, fim da trilha, conversa grande): o loop abre a próxima conversa sozinho
  parar    precisa de você (pergunta de produto, GRAVE, nada mais roda sem decisão, trilha que só você roda): o
           `task.py` já avisou pelo `notify.py`; o loop abre uma janela com `claude "/forge-run Snn --retomar"`, que faz as
           perguntas em caixa de diálogo e põe o loop de volta (`[run] loop_ask = false` deixa só o aviso), e encerra
Sem sinal (sprint fechada, pergunta feita na conversa, erro), o loop avisa e encerra. Também encerra depois de --max-sessoes
voltas ou se uma volta não mexeu no diário (para não girar à toa). O que cada conversa respondeu fica em
`_bmad-output/forge/<sprint>/loop/`. Antes de começar, o `ambiente.py` confere ferramentas, telas e permissões (esta com uma
conversa curta de teste): faltando algo, sai com 4 e diz o quê (`--ignorar-ambiente` segue assim mesmo). Cada conversa recebe as
permissões na chamada (`[run] loop_permission_mode`, padrão acceptEdits, `loop_allow` e a pasta de cada repositório). Limite de uso
da conta: o loop espera a hora em que ele volta e continua (`[run] loop_wait_limit_h`, padrão 6; 0 não espera). Opções depois de `--` vão para o `claude` (ex.:
`-- --model sonnet`). O `loop.log` tem uma linha por passo (scripts do forge com o `PRÓXIMO`, subagentes, testes), lida da
saída ao vivo do `claude -p --output-format stream-json`; a saída crua de cada conversa fica em `loop/`. A janela do
`--acompanhar` sai de `[run] loop_terminal` ("auto": ptyxis, kgx, gnome-terminal, konsole, xfce4-terminal, alacritty, kitty,
foot, wezterm ou xterm, no host quando dentro de um distrobox; "nunca"; ou um comando com {cmd}). Usa o mesmo Claude Code da sua conta, sem custo à parte. Só usa a biblioteca padrão.
"""
import argparse, json, os, re, subprocess, sys, time
from types import SimpleNamespace

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import ambiente  # noqa: E402
import notify  # noqa: E402


def clean_env():
    """Ambiente sem as marcas da conversa do Claude Code de onde o loop saiu: cada volta é uma conversa nova e independente."""
    env = {k: v for k, v in ambiente.path_env().items() if not (k == "CLAUDECODE" or k.startswith("CLAUDE_CODE_") or k in ("CLAUDE_PID", "CLAUDE_EFFORT"))}
    env["FORGE_LOOP_CHILD"] = "1"
    return env


def say(logf, line):
    """Uma linha para quem acompanha: no terminal e no loop.log (no --detach, a saída já é o loop.log)."""
    print(line, flush=True)
    if not os.environ.get("FORGE_LOOP_LOGGED"):
        with open(logf, "a", encoding="utf-8") as f:
            f.write(line + "\n")


FORGE_SCRIPTS = re.compile(r"(task|log|next_tasks|suite|lacunas|backlog|forge_status|readiness|usage|metrics)\.py\b(.*)", re.S)


class Formatter:
    """Linhas legíveis a partir do stream-json do `claude -p`: scripts do forge, subagentes, testes e o PRÓXIMO."""

    def __init__(self, n):
        self.n, self.calls = n, {}

    def stamp(self, sub=False):
        return f"[{time.strftime('%H:%M')}] c{self.n}" + ("   ↳" if sub else " ·")

    def feed(self, ev):
        out, sub = [], bool(ev.get("parent_tool_use_id"))
        if ev.get("event") == "step_update":
            su = ev.get("step_update") or {}
            if su.get("step_type") == "agent_response" and su.get("state") == "DONE" and su.get("text_delta", "").strip():
                out.append(f"{self.stamp()} {' '.join(su['text_delta'].split())[:180]}")
            return out
        msg = ev.get("message") or {}
        if ev.get("type") == "assistant":
            for b in msg.get("content") or []:
                if b.get("type") == "tool_use":
                    name, inp = b.get("name", ""), b.get("input") or {}
                    if name in ("Agent", "Task"):
                        self.calls[b.get("id")] = "agent"
                        out.append(f"{self.stamp(sub)} ◆ subagente: {inp.get('description') or inp.get('subagent_type') or ''}")
                    elif name == "Bash":
                        m = FORGE_SCRIPTS.search(inp.get("command", ""))
                        if m:
                            args = re.sub(r"--project-root\s+\S+|\s+", " ", m.group(2)).strip()
                            self.calls[b.get("id")] = m.group(1)
                            out.append(f"{self.stamp(sub)} ▶ {m.group(1)}.py {args[:110]}")
                elif b.get("type") == "text" and not sub and b.get("text", "").strip():
                    out.append(f"{self.stamp()} {' '.join(b['text'].split())[:180]}")
        elif ev.get("type") == "user":
            content = msg.get("content")
            for b in content if isinstance(content, list) else []:
                if b.get("type") != "tool_result" or b.get("tool_use_id") not in self.calls:
                    continue
                kind = self.calls.pop(b.get("tool_use_id"))
                c = b.get("content")
                text = c if isinstance(c, str) else " ".join(x.get("text", "") for x in c or [] if isinstance(x, dict))
                lines = [l.strip() for l in text.splitlines() if l.strip()]
                pick = [l for l in lines if l.startswith(("PRÓXIMO:", "resultado:", "repetição:", "AVISO", "✗"))][:4]
                if kind == "agent":
                    pick = [" ".join(text.split())[:160]] if text.strip() else []
                elif not pick and lines:
                    pick = [lines[0][:160]]
                out += [f"{self.stamp(sub)}   {l[:200]}" for l in pick]
        return out


COLORS = [("■", "\033[1;31m"), ("PRÓXIMO: fim", "\033[36m"), ("PRÓXIMO: parada", "\033[1;31m"), ("PRÓXIMO:", "\033[33m"),
          ("══", "\033[1;37m"), ("◆", "\033[34m"), ("FALHOU", "\033[31m"), ("✗", "\033[31m"), ("resultado: OK", "\033[32m"),
          ("AVISO", "\033[35m")]


def paint(line):
    if not sys.stdout.isatty():
        return line
    for key, color in COLORS:
        if key in line:
            return color + line + "\033[0m"
    return line


def board(root, sprint):
    """Resumo do quadro: tasks por status, pelo next_tasks.py."""
    try:
        import next_tasks
        ts = next_tasks.parse(os.path.join(root, "sprints", sprint))
    except (SystemExit, Exception):  # noqa: BLE001 - o painel nunca derruba o acompanhamento
        return ""
    c = {}
    for t in ts:
        c[t["status"]] = c.get(t["status"], 0) + 1
    order = ["feito", "em andamento", "pendente", "bloqueado", "externo"]
    return " · ".join(f"{c[k]} {k}" for k in order if c.get(k))


def follow(root, sprint, sdir, logf, poll=1.0, idle_exit=None):
    """Painel e o loop.log ao vivo; sai sozinho quando o loop para (depois de mostrar o fim)."""
    print(paint(f"══ forge · {sprint} · acompanhando o loop (Ctrl+C fecha esta janela; o loop continua) ══"))
    pos, last_board, quiet = 0, "", 0.0
    tail = read(logf).splitlines()[-25:]
    for line in tail:
        print(paint(line))
    pos = os.path.getsize(logf) if os.path.exists(logf) else 0
    try:
        while True:
            b = board(root, sprint)
            if b and b != last_board:
                print(paint(f"── quadro: {b}"))
                last_board = b
            if os.path.exists(logf) and os.path.getsize(logf) > pos:
                with open(logf, encoding="utf-8", errors="replace") as f:
                    f.seek(pos)
                    chunk = f.read()
                    pos = f.tell()
                for line in chunk.splitlines():
                    print(paint(line), flush=True)
                quiet = 0.0
            else:
                quiet += poll
            if not running(sdir) and quiet >= 3 * poll:
                print(paint(f"■ o loop da {sprint} parou. " + (read(os.path.join(sdir, "proximo.json")) or "")))
                if sys.stdin.isatty():
                    try:
                        input("Enter fecha esta janela. ")
                    except EOFError:
                        pass
                return 0
            if idle_exit and quiet >= idle_exit:
                return 0
            time.sleep(poll)
    except KeyboardInterrupt:
        return 0


TERMINALS = [  # (programa, como passar o comando)
    ("ptyxis", ["--new-window", "--"]), ("kgx", ["--"]), ("gnome-terminal", ["--"]), ("konsole", ["-e"]),
    ("xfce4-terminal", ["-x"]), ("alacritty", ["-e"]), ("kitty", []), ("foot", []), ("wezterm", ["start", "--"]),
    ("xterm", ["-e"]), ("x-terminal-emulator", ["-e"]),
]


def open_terminal(root, sprint, setting="auto", follow_cmd=None):
    """Abre uma janela de terminal com o --acompanhar (ou `follow_cmd`). Dentro de um distrobox/toolbox, abre no host.
    Devolve o terminal ou ""."""
    import shutil
    setting = str(os.environ.get("FORGE_LOOP_TERMINAL") or setting or "auto").strip()  # FORGE_LOOP_TERMINAL=nunca: testes
    if setting in ("nunca", "false", "off", ""):
        return ""
    follow_cmd = follow_cmd or [sys.executable if not os.path.exists("/run/.containerenv") else "python3", os.path.abspath(__file__),
                                "--sprint", sprint, "--project-root", root, "--acompanhar"]
    host = ["distrobox-host-exec"] if os.path.exists("/run/.containerenv") and shutil.which("distrobox-host-exec") else []
    if setting != "auto":
        import shlex
        cmd = ["sh", "-c", setting.replace("{cmd}", " ".join(shlex.quote(x) for x in follow_cmd))]
        subprocess.Popen(host + cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
        return "comando próprio"
    for prog, flag in TERMINALS:
        found = (subprocess.run(host + ["sh", "-c", f"command -v {prog}"], capture_output=True).returncode == 0) if host else bool(shutil.which(prog))
        if found:
            subprocess.Popen(host + [prog, *flag, *follow_cmd], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
            return prog
    return ""


def ask_window(root, sprint, claude="claude"):
    """Parada que precisa do usuário: abre uma conversa interativa do Claude Code numa janela de terminal com
    `/forge-run Snn --retomar`, que mostra as perguntas em caixa de diálogo, grava as respostas e põe o loop de volta.
    `[run] loop_ask = false` desliga (fica só o aviso)."""
    try:
        run = __import__("tomllib").loads(read(os.path.join(root, "forge.toml")) or "").get("run", {})
    except Exception:  # noqa: BLE001
        run = {}
    if run.get("loop_ask", True) is False:
        return ""
    import shlex
    m_impl = str(run.get("model_impl") or "")
    agy_flags = f"-i " + (f"--model {shlex.quote(m_impl)} " if m_impl else "") if ambiente.is_agy(claude) else ""
    inner = f"cd {shlex.quote(root)} && {shlex.quote(claude)} {agy_flags}{shlex.quote(f'/forge-run {sprint} --retomar')}"
    return open_terminal(root, sprint, run.get("loop_terminal", "auto"), ["sh", "-c", inner])


def pid_alive(pid):
    try:
        os.kill(pid, 0)
        return True
    except (OSError, ValueError):
        return False


def running(sdir):
    """PID do loop desta sprint, se estiver vivo."""
    try:
        pid = int(read(os.path.join(sdir, "loop.pid")).strip())
    except ValueError:
        return None
    return pid if pid_alive(pid) else None


def read(p):
    try:
        with open(p, encoding="utf-8") as f:
            return f.read()
    except OSError:
        return ""


LIMIT = re.compile(r"(?i)hit your [^\n]{0,40}limit[^\n]*?resets\s+(?:([A-Z][a-z]{2})[a-z]*\s+(\d{1,2})(?:,| at)?\s+)?(\d{1,2})(?::(\d{2}))?\s*([ap]m)(?:\s*\(([\w/+-]+)\))?")


def limit_reset(text, now=None):
    """Instante (epoch) em que o limite de uso volta, pela mensagem do Claude Code; None se não é mensagem de limite."""
    import datetime as dt
    m = LIMIT.search(text or "")
    if not m:
        return None
    try:
        tz = __import__("zoneinfo").ZoneInfo(m.group(6)) if m.group(6) else None
    except Exception:  # noqa: BLE001 - fuso desconhecido: o da máquina
        tz = None
    cur = dt.datetime.fromtimestamp(time.time() if now is None else now, tz)
    when = cur.replace(hour=int(m.group(3)) % 12 + (12 if m.group(5).lower() == "pm" else 0), minute=int(m.group(4) or 0), second=0, microsecond=0)
    if m.group(1):
        months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]
        if m.group(1).lower() not in months:
            return None
        when = when.replace(month=months.index(m.group(1).lower()) + 1, day=int(m.group(2)))
        if when < cur - dt.timedelta(days=1):
            when = when.replace(year=when.year + 1)
    elif when < cur - dt.timedelta(minutes=10):  # passou há pouco: já voltou; senão, é amanhã
        when += dt.timedelta(days=1)
    return when.timestamp()


def closed(root, sprint):
    head = "\n".join(read(os.path.join(root, "sprints", sprint, "README.md")).splitlines()[:12]).lower()
    return bool(re.search(r"status[^\n]{0,20}fechada", head))


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    extra = argv[argv.index("--") + 1:] if "--" in argv else []
    argv = argv[:argv.index("--")] if "--" in argv else argv
    ap = argparse.ArgumentParser()
    ap.add_argument("--sprint", required=True)
    ap.add_argument("--max-sessoes", type=int, default=12)
    ap.add_argument("--claude", default="")
    ap.add_argument("--project-root", default=".")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--detach", action="store_true", help="roda em segundo plano, separado do terminal ou da conversa")
    ap.add_argument("--status", action="store_true")
    ap.add_argument("--parar", action="store_true")
    ap.add_argument("--acompanhar", action="store_true", help="painel e o loop.log ao vivo (o --detach abre isso num terminal)")
    ap.add_argument("--ignorar-ambiente", action="store_true", help="começa mesmo com pendência de ferramenta, tela ou permissão")
    ap.add_argument("--sem-terminal", action="store_true", help="--detach sem abrir a janela do --acompanhar")
    a = ap.parse_args(argv)
    root = os.path.abspath(a.project_root)
    sdir = os.path.join(root, "_bmad-output", "forge", a.sprint)
    os.makedirs(sdir, exist_ok=True)
    logf = os.path.join(sdir, "loop.log")
    pid = running(sdir)
    if a.acompanhar:
        return follow(root, a.sprint, sdir, logf)
    if a.status:
        print(f"loop da {a.sprint}: " + (f"rodando (pid {pid})" if pid else "parado"))
        print("\n".join(read(logf).splitlines()[-15:]))
        return 0
    if a.parar:
        if not pid:
            print(f"loop da {a.sprint}: não está rodando")
            return 0
        import signal as _sig
        os.killpg(os.getpgid(pid), _sig.SIGTERM)
        print(f"loop da {a.sprint} encerrado (pid {pid})")
        return 0
    if pid and pid != os.getpid():
        print(f"o loop da {a.sprint} já está rodando (pid {pid}): veja --status ou encerre com --parar", file=sys.stderr)
        return 3
    cfg = ambiente.cfg_of(root)
    cli = a.claude or ambiente.default_cli(cfg)
    if not cli:
        if sys.stdin.isatty():
            ans = input("Qual CLI usar no loop? [1] agy (Antigravity, padrão) / [2] claude: ").strip().lower()
            cli = "claude" if ans in ("2", "claude", "c") else "agy"
        else:
            print("loop_cli = \"perguntar\" no forge.toml: informe --claude agy ou --claude claude.", file=sys.stderr)
            return 2
    if a.detach and not a.dry_run and not a.ignorar_ambiente:
        bad = ambiente.check(root, cfg, a.sprint, cli, extra)
        if bad:
            print("o loop não começou:\n" + "\n".join("FALTA: " + x for x in bad) + "\nResolva e rode de novo, ou use --ignorar-ambiente.", file=sys.stderr)
            return 4
    if a.detach and not a.dry_run:
        args = [sys.executable, os.path.abspath(__file__), "--sprint", a.sprint, "--project-root", root, "--max-sessoes", str(a.max_sessoes),
                "--claude", cli] + (["--"] + extra if extra else [])
        with open(logf, "a", encoding="utf-8") as out:
            out.write(f"\n=== {time.strftime('%Y-%m-%d %H:%M')} loop iniciado em segundo plano ===\n")
            p = subprocess.Popen(args, cwd=root, env=dict(clean_env(), FORGE_LOOP_LOGGED="1"), stdout=out, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL,
                                 start_new_session=True)
        with open(os.path.join(sdir, "loop.pid"), "w") as f:
            f.write(str(p.pid))
        try:
            setting = __import__("tomllib").loads(read(os.path.join(root, "forge.toml")) or "").get("run", {}).get("loop_terminal", "auto")
        except Exception:  # noqa: BLE001
            setting = "auto"
        term = "" if a.sem_terminal else open_terminal(root, a.sprint, setting)
        print(f"loop da {a.sprint} rodando em segundo plano (pid {p.pid})."
              + (f" Abri uma janela ({term}) acompanhando ao vivo." if term else
                 f" Para acompanhar ao vivo: python3 .claude/skills/forge-run/scripts/loop.py --sprint {a.sprint} --acompanhar.")
              + f" Situação: --status; encerrar: --parar. Você recebe um aviso quando ele precisar de você.")
        return 0
    if os.environ.get("CLAUDECODE") and not os.environ.get("FORGE_LOOP_TEST"):
        print("de dentro de uma conversa do Claude Code, use --detach (o loop abre as conversas sozinho, fora desta)", file=sys.stderr)
        return 2
    with open(os.path.join(sdir, "loop.pid"), "w") as f:
        f.write(str(os.getpid()))
    diary, sig, logdir = os.path.join(sdir, "execucao.md"), os.path.join(sdir, "proximo.json"), os.path.join(sdir, "loop")
    name = __import__("tomllib").loads(read(os.path.join(root, "forge.toml")) or "").get("project", {}).get("name") or os.path.basename(root)
    title = f"forge · {name} {a.sprint}"
    try:
        wait_h = float(ambiente.run_of(cfg).get("loop_wait_limit_h", 6))
    except (TypeError, ValueError):
        wait_h = 6.0
    n = waits = 0
    while n < a.max_sessoes:
        n += 1
        if closed(root, a.sprint):
            notify.send(root, title, "sprint fechada")
            say(logf, f"{a.sprint} fechada: fim do loop")
            return 0
        prompt = f"/forge-run {a.sprint}" + (" --retomar" if os.path.exists(diary) else "") + " --aqui --autonomo"
        verbose = [] if ambiente.is_agy(cli) else ["--verbose"]
        cmd = [cli, "-p", prompt, "--output-format", "stream-json", *verbose, *ambiente.claude_args(root, cfg, extra, cli=cli), *extra]
        say(logf, f"[{time.strftime('%H:%M')}] ══ conversa {n}: {prompt}")
        if a.dry_run:
            return 0
        if os.path.exists(sig):
            os.remove(sig)
        before = read(diary)
        os.makedirs(logdir, exist_ok=True)
        raw = open(os.path.join(logdir, f"{time.strftime('%Y%m%d-%H%M%S')}-conversa{n}.jsonl"), "w", encoding="utf-8")
        proc = subprocess.Popen(cmd, cwd=root, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, env=clean_env(), bufsize=1)
        said, failed, fmt = "", False, Formatter(n)
        for line in proc.stdout:
            raw.write(line)
            try:
                ev = json.loads(line)
            except ValueError:
                if line.strip():
                    say(logf, f"[{time.strftime('%H:%M')}] c{n} · {line.strip()[:200]}")
                continue
            if ev.get("type") == "result":
                said, failed = str(ev.get("result", "")), bool(ev.get("is_error"))
            elif ev.get("event") == "result":
                res = ev.get("result") or {}
                said, failed = str(res.get("response", "")), res.get("status") != "SUCCESS"
            for out in fmt.feed(ev):
                say(logf, out)
        raw.close()
        r = SimpleNamespace(returncode=proc.wait())
        if said:
            say(logf, f"[{time.strftime('%H:%M')}] c{n} ■ " + said.strip().replace("\n", " ")[:400])
        back = limit_reset(said) if failed or r.returncode != 0 else None
        if back is not None:
            left, at = max(0.0, back - time.time()), time.strftime("%d/%m %H:%M", time.localtime(back))
            if left > wait_h * 3600 or waits >= 5:
                notify.send(root, title, f"limite de uso da conta; volta em {at}. Rode /forge-run {a.sprint} --retomar depois")
                say(logf, f"■ limite de uso da conta, volta em {at}: fim do loop")
                return 0
            waits, n = waits + 1, n - 1  # a conversa cortada pelo limite não conta
            notify.send(root, title, f"limite de uso da conta: o loop espera e continua sozinho em {at}")
            say(logf, f"[{time.strftime('%H:%M')}] limite de uso da conta: esperando até {at}")
            time.sleep(left + (0 if os.environ.get("FORGE_LOOP_TEST") else 90))
            continue
        waits = 0
        if r.returncode != 0:
            notify.send(root, title, f"a conversa do loop saiu com erro ({r.returncode}); veja {os.path.relpath(logdir, root)}")
            return r.returncode
        try:
            s = json.loads(read(sig) or "{}")
        except ValueError:
            s = {}
        if s.get("acao") == "parar":
            say(logf, f"■ parou esperando você: {s.get('motivo', '')}")
            ask = ask_window(root, a.sprint, cli)
            if ask:
                say(logf, f"■ abri uma janela ({ask}) com as perguntas: responda lá e o loop volta a rodar sozinho")
            return 0
        if s.get("acao") != "retomar":
            if closed(root, a.sprint):
                continue
            notify.send(root, title, "o run terminou sem pedir retomada: veja a última conversa do loop")
            say(logf, "■ sem sinal de retomada: fim do loop (veja a resposta acima)")
            return 0
        if read(diary) == before:
            notify.send(root, title, "uma volta do loop não mexeu no diário: parei para não girar à toa")
            say(logf, "■ a volta não mexeu no diário: fim do loop")
            return 1
    notify.send(root, title, f"o loop chegou a {a.max_sessoes} conversas; rode de novo para continuar")
    say(logf, f"■ limite de {a.max_sessoes} conversas: fim do loop")
    return 0


if __name__ == "__main__":
    sys.exit(main())
