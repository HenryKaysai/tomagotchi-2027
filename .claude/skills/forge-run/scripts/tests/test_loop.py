import io, json, os, stat, subprocess, sys, tempfile, unittest
from contextlib import redirect_stdout
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import loop  # noqa: E402

SCRIPT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "loop.py"))

FAKE = """#!/bin/sh
# claude falso: cada chamada grava uma linha no diário e o sinal da vez (lista em plan.txt, uma ação por linha)
d=_bmad-output/forge/S01
mkdir -p $d
n=$(cat calls 2>/dev/null || echo 0); n=$((n+1)); echo $n > calls
echo "$2" >> prompts
echo "| 2026-12-05 10:0$n | S01-BE-0$n | feito | x |" >> $d/execucao.md
act=$(sed -n "${n}p" plan.txt)
[ -n "$act" ] && [ "$act" != "nada" ] && printf '{"acao": "%s", "motivo": "m%s"}' "$act" "$n" > $d/proximo.json
echo '{"result": "ok"}'
"""


class Loop(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = self.tmp.name
        with open(os.path.join(self.root, "forge.toml"), "w") as f:
            f.write('[project]\nname = "acme"\n')
        self.fake = os.path.join(self.root, "fake-claude")
        with open(self.fake, "w") as f:
            f.write(FAKE)
        os.chmod(self.fake, os.stat(self.fake).st_mode | stat.S_IEXEC)

    def tearDown(self):
        self.tmp.cleanup()

    def run_loop(self, plan, *args):
        with open(os.path.join(self.root, "plan.txt"), "w") as f:
            f.write("\n".join(plan) + "\n")
        env = dict(os.environ, FORGE_LOOP_TEST="1", FORGE_LOOP_PROBE="nunca", FORGE_NOTIFY="off", FORGE_LOOP_TERMINAL="nunca")
        return subprocess.run([sys.executable, SCRIPT, "--sprint", "S01", "--claude", self.fake, "--project-root", self.root, *args],
                              capture_output=True, text=True, env=env, cwd=self.root)

    def prompts(self):
        return open(os.path.join(self.root, "prompts")).read().splitlines()

    def test_resumes_until_it_needs_the_user(self):
        r = self.run_loop(["retomar", "retomar", "parar"])
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("parou esperando você: m3", r.stdout)
        self.assertEqual(self.prompts(), ["/forge-run S01 --aqui --autonomo", "/forge-run S01 --retomar --aqui --autonomo", "/forge-run S01 --retomar --aqui --autonomo"])

    def test_stops_without_signal_and_at_the_cap(self):
        self.assertIn("sem sinal de retomada", self.run_loop(["nada"]).stdout)
        os.remove(os.path.join(self.root, "calls"))
        r = self.run_loop(["retomar"] * 5, "--max-sessoes", "2")
        self.assertIn("limite de 2 conversas", r.stdout)

    def test_detach_runs_in_background_with_clean_env_status_and_stop(self):
        with open(self.fake, "a") as f:
            f.write("env | grep -c '^CLAUDECODE=' > ../envcheck 2>/dev/null; sleep 30\n")
        with open(os.path.join(self.root, "plan.txt"), "w") as f:
            f.write("retomar\n")
        env = dict(os.environ, CLAUDECODE="1", CLAUDE_CODE_SESSION_ID="x", FORGE_LOOP_PROBE="nunca", FORGE_NOTIFY="off", FORGE_LOOP_TERMINAL="nunca")
        env.pop("FORGE_LOOP_TEST", None)
        r = subprocess.run([sys.executable, SCRIPT, "--sprint", "S01", "--claude", self.fake, "--project-root", self.root, "--detach"],
                           capture_output=True, text=True, env=env)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("rodando em segundo plano", r.stdout)
        import time
        for _ in range(50):
            if os.path.exists(os.path.join(self.root, "prompts")):
                break
            time.sleep(0.1)
        st = subprocess.run([sys.executable, SCRIPT, "--sprint", "S01", "--project-root", self.root, "--status"], capture_output=True, text=True, env=env)
        self.assertIn("rodando (pid", st.stdout)
        again = subprocess.run([sys.executable, SCRIPT, "--sprint", "S01", "--claude", self.fake, "--project-root", self.root, "--detach"],
                               capture_output=True, text=True, env=env)
        self.assertEqual(again.returncode, 3)  # um loop por sprint
        self.assertIn("encerrado", subprocess.run([sys.executable, SCRIPT, "--sprint", "S01", "--project-root", self.root, "--parar"],
                                                  capture_output=True, text=True, env=env).stdout)
        self.assertIn("parado", subprocess.run([sys.executable, SCRIPT, "--sprint", "S01", "--project-root", self.root, "--status"],
                                               capture_output=True, text=True, env=env).stdout)

    def test_formatter_shows_forge_steps_subagents_and_next(self):
        f = loop.Formatter(2)
        evs = [
            {"type": "assistant", "message": {"content": [{"type": "tool_use", "id": "t1", "name": "Bash",
             "input": {"command": "python3 .claude/skills/forge-run/scripts/task.py start --sprint S27 --task S27-BE-03 --project-root /x"}}]}},
            {"type": "user", "message": {"content": [{"type": "tool_result", "tool_use_id": "t1", "content": "S27-BE-03 — Agenda\n  pacote: 18 KB\nPRÓXIMO: subagente de implementação"}]}},
            {"type": "assistant", "message": {"content": [{"type": "tool_use", "id": "t2", "name": "Agent", "input": {"description": "Implementar S27-BE-03"}}]}},
            {"type": "assistant", "parent_tool_use_id": "t2", "message": {"content": [{"type": "tool_use", "id": "t3", "name": "Bash",
             "input": {"command": "python3 .claude/skills/forge-run/scripts/suite.py --repo backend focused --filter Agenda"}}]}},
            {"type": "user", "parent_tool_use_id": "t2", "message": {"content": [{"type": "tool_result", "tool_use_id": "t3", "content": "...\nresultado: OK (saída 0)"}]}},
            {"type": "assistant", "message": {"content": [{"type": "tool_use", "id": "t4", "name": "Bash", "input": {"command": "git status"}}]}},
        ]
        out = [l for e in evs for l in f.feed(e)]
        text = "\n".join(out)
        self.assertIn("c2 · ▶ task.py start --sprint S27 --task S27-BE-03", text)
        self.assertNotIn("/x", text)
        self.assertIn("PRÓXIMO: subagente de implementação", text)
        self.assertIn("◆ subagente: Implementar S27-BE-03", text)
        self.assertIn("↳ ▶ suite.py --repo backend focused --filter Agenda", text)
        self.assertIn("resultado: OK", text)
        self.assertNotIn("git status", text)

    def test_follow_prints_the_log_and_custom_terminal_command(self):
        sdir = os.path.join(self.root, "_bmad-output", "forge", "S01")
        os.makedirs(sdir)
        logf = os.path.join(sdir, "loop.log")
        with open(logf, "w") as fh:
            fh.write("[10:00] ══ conversa 1: /forge-run S01\n[10:01] c1 ·   PRÓXIMO: revisão\n")
        buf = io.StringIO()
        with redirect_stdout(buf):
            loop.follow(self.root, "S01", sdir, logf, poll=0.05)
        self.assertIn("PRÓXIMO: revisão", buf.getvalue())
        self.assertIn("o loop da S01 parou", buf.getvalue())
        mark = os.path.join(self.root, "aberto.txt")
        os.environ.pop("FORGE_LOOP_TERMINAL", None)
        self.assertEqual(loop.open_terminal(self.root, "S01", f"echo {{cmd}} > {mark}"), "comando próprio")
        import time
        for _ in range(30):
            if os.path.exists(mark) and os.path.getsize(mark):
                break
            time.sleep(0.1)
        self.assertIn("--acompanhar", open(mark).read())
        self.assertEqual(loop.open_terminal(self.root, "S01", "nunca"), "")

    def test_passes_permissions_unless_the_caller_did(self):
        with open(self.fake, "a") as f:
            f.write('echo "$@" >> args\n')
        args = lambda: open(os.path.join(self.root, "args")).read().splitlines()[-1]
        self.run_loop(["parar"])
        self.assertIn("--permission-mode acceptEdits", args())
        self.assertIn("Bash(python3:*)", args())
        self.assertIn("--disallowedTools Bash(git push:*)", args())
        os.remove(os.path.join(self.root, "calls"))
        self.run_loop(["parar"], "--", "--permission-mode", "dontAsk")
        self.assertEqual(args().count("--permission-mode"), 1)
        self.assertIn("--permission-mode dontAsk", args())

    def test_limit_reset_time(self):
        import datetime as dt
        from zoneinfo import ZoneInfo
        tz = ZoneInfo("America/Sao_Paulo")
        at = lambda *x: dt.datetime(*x, tzinfo=tz).timestamp()
        msg = "You've hit your 5-hour limit · resets 9:50pm (America/Sao_Paulo)"
        self.assertEqual(loop.limit_reset(msg, at(2026, 12, 12, 20, 0)), at(2026, 12, 12, 21, 50))
        self.assertEqual(loop.limit_reset(msg.replace("9:50pm", "6:20am"), at(2026, 12, 12, 23, 0)), at(2026, 12, 13, 6, 20))
        self.assertLess(loop.limit_reset(msg, at(2026, 12, 12, 21, 52)), at(2026, 12, 12, 21, 52))  # acabou de voltar
        self.assertEqual(loop.limit_reset("You've hit your weekly limit · resets Jan 3, 4pm (America/Sao_Paulo)", at(2026, 12, 30, 9, 0)), at(2027, 1, 3, 16, 0))
        self.assertIsNone(loop.limit_reset("tudo certo"))

    def limit(self, when):
        with open(self.fake, "a") as f:
            f.write('[ "$n" = 1 ] && echo \'{"type": "result", "is_error": true, "result": "You have hit your 5-hour limit · resets %s"}\' && exit 1\nexit 0\n' % when)

    def test_waits_for_the_limit_and_resumes(self):
        import time
        self.limit(time.strftime("%I:%M%p", time.localtime(time.time() - 60)).lower())
        r = self.run_loop(["nada", "parar"], "--max-sessoes", "1")  # a conversa cortada não conta no teto
        self.assertIn("esperando até", r.stdout)
        self.assertIn("parou esperando você: m2", r.stdout)

    def test_limit_too_far_stops(self):
        import time
        with open(os.path.join(self.root, "forge.toml"), "a") as f:
            f.write("[run]\nloop_wait_limit_h = 1\n")
        self.limit(time.strftime("%I:%M%p", time.localtime(time.time() + 3 * 3600)).lower())
        r = self.run_loop(["nada", "parar"])
        self.assertIn("fim do loop", r.stdout)
        self.assertEqual(len(self.prompts()), 1)

    def test_refuses_inside_a_claude_code_conversation(self):
        env = dict(os.environ, CLAUDECODE="1", FORGE_NOTIFY="off")
        env.pop("FORGE_LOOP_TEST", None)
        r = subprocess.run([sys.executable, SCRIPT, "--sprint", "S01", "--project-root", self.root], capture_output=True, text=True, env=env)
        self.assertEqual(r.returncode, 2)


if __name__ == "__main__":
    unittest.main()
