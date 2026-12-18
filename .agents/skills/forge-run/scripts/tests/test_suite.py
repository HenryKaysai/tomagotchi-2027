import os, subprocess, sys, tempfile, threading, time, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPT = os.path.normpath(os.path.join(HERE, "..", "suite.py"))
sys.path.insert(0, os.path.dirname(SCRIPT))
import suite  # noqa: E402

TOML = """[project]
name = "demo"

[[repos]]
id = "backend"
name = "demo-backend"

[[repos]]
id = "game"
name = "demo-game"
path = "game"

[tests]
nice = "nice -n 5"
max_workers = 2
db_suite_lock = "{lock}"

[tests.backend]
fast = "echo fast w={{workers}}"
db = "echo db $FORGE_TEST_WORKERS; sleep {sleep}"
focused = "echo focused {{filter}}"
focused_db = "echo focused_db {{filter}}; cat up.flag"
db_up = "touch up.flag"
db_down = "rm -f up.flag"

[tests.game]
focused = "echo game"
"""


class SuiteTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        base = self.tmp.name
        self.root = os.path.join(base, "demo-docs")
        os.makedirs(os.path.join(self.root, "game"))
        os.makedirs(os.path.join(base, "demo-backend"))
        self.lock = os.path.join(base, "locks", "db.lock")
        self.write(sleep=0)

    def tearDown(self):
        self.tmp.cleanup()

    def write(self, sleep):
        with open(os.path.join(self.root, "forge.toml"), "w") as f:
            f.write(TOML.format(lock=self.lock, sleep=sleep))

    def run_cli(self, *args):
        return subprocess.run([sys.executable, SCRIPT, *args, "--project-root", self.root], capture_output=True, text=True, timeout=60)

    def test_build_applies_nice_workers_and_filter(self):
        cfg = suite.load(self.root)
        t = suite.tests_cfg(cfg)
        self.assertEqual(suite.build(t, "backend", "fast"), ["nice", "-n", "5", "sh", "-c", "echo fast w=2"])
        self.assertEqual(suite.build(t, "backend", "focused", "Users and x")[-1], "echo focused 'Users and x'")
        self.assertEqual(suite.build(t, "game", "focused", "A")[-1], "echo game A")  # sem {filter}: vai no fim
        self.assertIsNone(suite.build(t, "frontend", "fast"))
        self.assertIsNone(suite.build({}, "backend", "db"))
        self.assertEqual(suite.build({"tests": 1, "backend": {"build": "echo b"}}, "backend", "build")[-1], "echo b")
        self.assertIn("build", suite.KINDS)

    def test_repo_dir_sibling_and_inner_path(self):
        cfg = suite.load(self.root)
        self.assertEqual(suite.repo_dir(self.root, cfg, "backend"), os.path.join(os.path.dirname(self.root), "demo-backend"))
        self.assertEqual(suite.repo_dir(self.root, cfg, "game"), os.path.join(self.root, "game"))

    def test_default_lock_is_machine_wide(self):
        self.assertTrue(suite.lock_path(self.root, {}).endswith(os.path.join(".cache", "forge", "db-suite.lock")))

    def test_not_configured_exits_3(self):
        r = self.run_cli("fast", "--repo", "game")
        self.assertEqual(r.returncode, 3, r.stdout + r.stderr)
        self.assertIn("não configurado", r.stdout)
        with open(os.path.join(self.root, "forge.toml"), "w") as f:
            f.write('[project]\nname = "x"\n')
        self.assertEqual(self.run_cli("db", "--repo", "backend", "--final").returncode, 3)

    def test_runs_in_repo_with_workers_env(self):
        early = self.run_cli("db", "--repo", "backend")
        self.assertEqual(early.returncode, 5)  # db_at = "sprint" (padrão): db só com --final
        self.assertIn("só no fim da sprint", early.stderr)
        r = self.run_cli("db", "--repo", "backend", "--final")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("db 2", r.stdout)
        self.assertEqual(self.run_cli("focused", "--repo", "backend").returncode, 2)  # sem --filter

    def test_focused_db_brings_the_database_up_first(self):
        be = os.path.join(self.tmp.name, "demo-backend")
        self.assertEqual(self.run_cli("focused_db", "--repo", "backend").returncode, 2)  # sem --filter
        r = self.run_cli("focused_db", "--repo", "backend", "--filter", "AuditDatabaseTests")
        self.assertEqual(r.returncode, 0, r.stderr)  # o cat do up.flag só passa se o db_up rodou antes
        self.assertIn("focused_db AuditDatabaseTests", r.stdout)
        self.assertEqual(self.run_cli("db_down", "--repo", "backend").returncode, 0)
        self.assertFalse(os.path.exists(os.path.join(be, "up.flag")))
        toml = open(os.path.join(self.root, "forge.toml")).read().replace('db_up = "touch up.flag"', 'db_up = "echo sem banco; exit 7"')
        open(os.path.join(self.root, "forge.toml"), "w").write(toml)
        r = self.run_cli("focused_db", "--repo", "backend", "--filter", "X")
        self.assertEqual(r.returncode, 7)
        self.assertIn("db_up falhou", r.stderr)

    def test_same_code_skips_rebuild_repeat_and_budget(self):
        be = os.path.join(self.tmp.name, "demo-backend")
        subprocess.run(["git", "init", "-q", be], check=True)
        with open(os.path.join(be, "a.txt"), "w") as f:
            f.write("1")
        subprocess.run(["git", "-C", be, "add", "."], check=True)
        subprocess.run(["git", "-C", be, "-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "-m", "x"], check=True)
        toml = open(os.path.join(self.root, "forge.toml")).read().replace('[tests.backend]\n', '[tests.backend]\nno_build = "--nb"\n')
        open(os.path.join(self.root, "forge.toml"), "w").write(toml)
        first = self.run_cli("focused", "--repo", "backend", "--filter", "A")
        self.assertNotIn("--nb", first.stdout)
        second = self.run_cli("focused", "--repo", "backend", "--filter", "A")
        self.assertIn("sem recompilar", second.stdout)
        self.assertIn("--nb", second.stdout)
        with open(os.path.join(be, "a.txt"), "w") as f:
            f.write("2")  # código mudou: recompila
        self.assertNotIn("sem recompilar", self.run_cli("focused", "--repo", "backend", "--filter", "A").stdout)
        toml = toml.replace('focused = "echo focused {filter}"',
                            'focused = "n=$(cat ../cnt 2>/dev/null || echo 0); n=$((n+1)); echo $n > ../cnt; test $n -ne 2 # {filter}"')
        open(os.path.join(self.root, "forge.toml"), "w").write(toml)
        r = self.run_cli("focused", "--repo", "backend", "--filter", "A", "--repeat", "3")
        self.assertIn("repetição: 2 de 3 rodadas passaram; falharam as rodadas 2", r.stdout)
        self.assertNotEqual(r.returncode, 0)
        import shutil, time as _t
        shutil.rmtree(os.path.join(self.root, "_bmad-output", "forge", "tmp", "tests"))
        os.makedirs(os.path.join(self.root, "_bmad-output", "forge", "S01"), exist_ok=True)
        with open(os.path.join(self.root, "_bmad-output", "forge", "S01", "execucao.md"), "w") as f:
            f.write("| Data | Task | Evento | Detalhe |\n|---|---|---|---|\n| " + _t.strftime("%Y-%m-%d %H:%M", _t.localtime(_t.time() - 60)) + " | S01-BE-01 | início |  |\n")
        outs = [self.run_cli("focused", "--repo", "backend", "--filter", "A").stdout for _ in range(3)]
        self.assertFalse(any("AVISO" in o for o in outs[:3 - 1]))
        self.assertIn("rodada focada de backend desde o início da S01-BE-01", self.run_cli("focused", "--repo", "backend", "--filter", "A").stdout)

    def test_long_output_is_summarized_and_logged(self):
        lines = [f"test_{i} ok" for i in range(200)] + ["test_x FAILED: AssertionError expected 1 got 2", "== 1 failed, 200 passed in 3s =="]
        out = suite.summarize(lines, 1, "log.txt")
        text = "\n".join(out)
        self.assertIn("AssertionError", text)
        self.assertIn("1 failed, 200 passed", text)
        self.assertNotIn("test_5 ok", text)
        self.assertLess(len(out), 60)
        self.assertEqual(suite.summarize(["a", "b"], 0, "x"), ["a", "b"])
        r = self.run_cli("fast", "--repo", "backend")
        self.assertIn("fast w=2", r.stdout)
        self.assertIn("resultado: OK", r.stdout)
        logs = os.listdir(os.path.join(self.root, "_bmad-output", "forge", "tmp", "tests"))
        self.assertTrue(any(n.startswith("backend-fast-") for n in logs))

    def test_failure_digest_one_line_per_failed_test(self):
        pad = [f"  Passed Acme.Tests.T{i} [1 ms]" for i in range(60)]
        dotnet = pad + [
            "  Failed Acme.Tests.AgendaTests.Cria_rejeita_conflito [12 ms]",
            "  Error Message:",
            "   Assert.Equal() Failure: Expected 409, Actual 201",
            "  Stack Trace:",
            "     at Xunit.Assert.Equal(Int32 expected, Int32 actual)",
            "     at Acme.Tests.AgendaTests.Cria_rejeita_conflito() in /w/acme-backend/tests/AgendaTests.cs:line 42",
            "  Failed Acme.Tests.AgendaTests.Cria_rejeita_conflito [12 ms]",
            "Failed!  - Failed:     1, Passed:    60, Skipped:     0, Total:    61",
        ] + [f"log {i}" for i in range(40)]
        out = "\n".join(suite.summarize(dotnet, 1, "x.log", cwd="/w/acme-backend"))
        self.assertIn("✗ Acme.Tests.AgendaTests.Cria_rejeita_conflito — Assert.Equal() Failure: Expected 409, Actual 201 (tests/AgendaTests.cs:42)", out)
        self.assertEqual(out.count("✗ "), 1)
        self.assertNotIn("log 39", out)  # sem o fim do log quando o resumo reconheceu as falhas
        self.assertIn("Total:    61", out)
        ptbr = pad + ["  Com falha Acme.Tests.LoginTests.Recusa [8 ms]", "  Mensagem de erro:", "   Assert.Equal() Failure: Expected 403, Actual 200",
                      "  Rastreamento de pilha:", "     em Acme.Tests.LoginTests.Recusa() em /w/acme-backend/tests/LoginTests.cs:linha 17",
                      "Com falha!  – Com falha:     1, Aprovado:    60, Total:    61"]
        self.assertIn("✗ Acme.Tests.LoginTests.Recusa — Assert.Equal() Failure: Expected 403, Actual 200 (tests/LoginTests.cs:17)",
                      "\n".join(suite.summarize(ptbr, 1, "x", cwd="/w/acme-backend")))
        pytest = pad + ["tests/test_api.py:31: AssertionError", "FAILED tests/test_api.py::test_lista - assert 2 == 3", "== 1 failed, 60 passed =="]
        self.assertIn("✗ tests/test_api.py::test_lista — assert 2 == 3", "\n".join(suite.summarize(pytest, 1, "x")))
        vitest = pad + [" FAIL  src/agenda.test.ts > Agenda > mostra vazio", "AssertionError: expected 'a' to be 'b'",
                        " ❯ src/agenda.test.ts:18:22", " Test Files  1 failed (1)"]
        self.assertIn("✗ src/agenda.test.ts > Agenda > mostra vazio — AssertionError: expected 'a' to be 'b' (src/agenda.test.ts:18)",
                      "\n".join(suite.summarize(vitest, 1, "x")))
        go = pad + ["--- FAIL: TestLista (0.00s)", "    lista_test.go:12: esperado 3, veio 2", "FAIL"]
        self.assertIn("✗ TestLista — lista_test.go:12: esperado 3, veio 2 (lista_test.go:12)", "\n".join(suite.summarize(go, 1, "x")))
        build = pad + ["/w/acme-backend/src/Agenda.cs(14,9): error CS0103: The name 'x' does not exist in the current context [/w/acme-backend/src/Acme.csproj]"]
        self.assertIn("✗ CS0103 — The name 'x' does not exist in the current context (src/Agenda.cs:14)",
                      "\n".join(suite.summarize(build, 1, "x", cwd="/w/acme-backend")))
        unknown = pad + ["boom FAILED somewhere"] + [f"t{i}" for i in range(30)]
        u = "\n".join(suite.summarize(unknown, 1, "x"))
        self.assertIn("linhas de falha", u)
        self.assertIn("fim do log", u)

    def test_db_suites_never_overlap(self):
        self.write(sleep=2)
        res = {}

        def first():
            res["a"] = self.run_cli("db", "--repo", "backend", "--final")

        th = threading.Thread(target=first)
        th.start()
        time.sleep(0.8)
        self.assertIn("ocupada", self.run_cli("lock-status").stdout)
        t0 = time.time()
        b = self.run_cli("db", "--repo", "backend", "--final")
        th.join()
        self.assertEqual(b.returncode, 0)
        self.assertIn("esperando", b.stderr)
        self.assertGreater(time.time() - t0, 0.8)
        self.assertEqual(res["a"].returncode, 0)
        self.assertIn("livre", self.run_cli("lock-status").stdout)

    def test_wait_max_gives_up_with_4(self):
        cfg = suite.load(self.root)
        holder = suite.Lock(suite.lock_path(self.root, cfg))
        self.assertTrue(holder.acquire("teste", 1))
        try:
            r = self.run_cli("db", "--repo", "backend", "--final", "--wait-max", "1")
            self.assertEqual(r.returncode, 4)
            self.assertIn("teste", r.stderr)
            self.assertFalse(suite.wait_free(self.root, cfg, "app", wait_max=1))
        finally:
            holder.release()
        self.assertTrue(suite.wait_free(self.root, cfg, "app", wait_max=1))


if __name__ == "__main__":
    unittest.main()
