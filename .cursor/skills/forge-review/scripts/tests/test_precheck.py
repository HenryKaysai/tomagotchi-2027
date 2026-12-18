import json, os, subprocess, sys, tempfile, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPT = os.path.normpath(os.path.join(HERE, "..", "precheck.py"))
ENV = dict(os.environ, GIT_AUTHOR_NAME="t", GIT_AUTHOR_EMAIL="t@t", GIT_COMMITTER_NAME="t", GIT_COMMITTER_EMAIL="t@t")


class Precheck(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.repo = self.tmp.name
        self.sh("init", "-q", "-b", "main")
        self.write("README.md", "# x\n")
        self.commit("base")
        self.base = self.sh("rev-parse", "HEAD").strip()

    def tearDown(self):
        self.tmp.cleanup()

    def sh(self, *a):
        return subprocess.run(["git", "-C", self.repo, *a], capture_output=True, text=True, env=ENV, check=True).stdout

    def write(self, rel, text):
        p = os.path.join(self.repo, rel)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w", encoding="utf-8") as f:
            f.write(text)

    def commit(self, msg):
        self.sh("add", "-A")
        self.sh("commit", "-q", "-m", msg)

    def run_check(self, *extra):
        r = subprocess.run([sys.executable, SCRIPT, "--repo", self.repo, "--base", self.base, "--json", *extra],
                           capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        return json.loads(r.stdout)

    def test_small_change_with_test_is_automatic(self):
        self.write("src/util.py", "def add(a, b):\n    return a + b\n")
        self.write("tests/test_util.py", "from src.util import add\n\ndef test_add():\n    assert add(1, 2) == 3\n")
        self.commit("feat")
        self.assertEqual(self.run_check()["nivel_final"], "automatica")

    def test_docs_only_is_automatic(self):
        self.write("docs/guia.md", "texto\n")
        self.commit("docs")
        self.assertEqual(self.run_check()["nivel_final"], "automatica")

    def test_design_and_binary_files_are_never_automatic(self):
        with open(os.path.join(self.repo, "agenda.fig"), "wb") as f:
            f.write(bytes(range(256)) * 4)
        self.write("design/telas/agenda.json", "{}\n")
        self.commit("desenho")
        r = self.run_check()
        self.assertEqual(r["nivel_final"], "leve")
        self.assertTrue(any("desenho de tela" in x for x in r["motivos"]), r["motivos"])

    def test_code_without_test_is_light(self):
        self.write("src/util.py", "def add(a, b):\n    return a + b\n")
        self.commit("feat")
        r = self.run_check()
        self.assertEqual(r["nivel_final"], "leve")
        self.assertTrue(any("sem nenhum teste" in m for m in r["motivos"]))

    def test_contract_sensitive_deps_and_risk_are_complete(self):
        for rel, text in [("sprints/S01/contrato.md", "x\n"), ("src/auth/login.py", "x = 1\n"),
                          ("requirements.txt", "flask\n"), ("src/run.py", "import os\nos.system(cmd)\n")]:
            self.write(rel, text)
            self.commit(rel)
            r = self.run_check()
            self.assertEqual(r["nivel_final"], "completa", rel)
            self.base = self.sh("rev-parse", "HEAD").strip()

    def test_contract_test_file_is_not_a_contract_change(self):
        self.write("tests/test_contract.py", "def test_contract():\n    assert True\n")
        self.write("src/ok.py", "x = 1\n")
        self.commit("t")
        r = self.run_check()
        self.assertEqual(r["categorias"]["contrato"], [])
        self.assertNotEqual(r["nivel_final"], "completa")

    def test_risk_patterns_ignore_tests(self):
        self.write("tests/test_x.py", "def test_x():\n    eval('1')\n")
        self.commit("t")
        self.assertEqual(self.run_check()["riscos"], [])

    def test_big_diff_is_complete_and_declared_level_wins(self):
        self.write("src/big.py", "\n".join(f"x{i} = {i}" for i in range(500)) + "\n")
        self.write("tests/test_big.py", "def test_ok():\n    assert True\n")
        self.commit("big")
        self.assertEqual(self.run_check()["nivel_final"], "completa")
        self.base = self.sh("rev-parse", "HEAD").strip()
        self.write("src/small.py", "y = 1\n")
        self.write("tests/test_small.py", "def test_s():\n    assert True\n")
        self.commit("small")
        r = self.run_check("--declared", "completa")
        self.assertEqual((r["nivel_sugerido"], r["nivel_final"]), ("automatica", "completa"))

    def test_batch_mode_caps_task_at_light(self):
        self.write("src/auth/login.py", "x = 1\n")
        self.write("tests/test_login.py", "def test_l():\n    assert True\n")
        self.commit("auth")
        r = self.run_check("--full-review", "lote")
        self.assertEqual((r["nivel_sugerido"], r["nivel_final"], r["completa_no_lote"]), ("completa", "leve", True))
        r = self.run_check("--full-review", "lote", "--declared", "completa — dados pessoais")
        self.assertEqual((r["nivel_final"], r["completa_no_lote"]), ("leve", True))
        r = self.run_check()
        self.assertEqual((r["nivel_final"], r["completa_no_lote"]), ("completa", False))

    def test_batch_mode_keeps_small_diffs_automatic(self):
        self.write("src/small.py", "y = 1\n")
        self.write("tests/test_small.py", "def test_s():\n    assert True\n")
        self.commit("small")
        r = self.run_check("--full-review", "lote")
        self.assertEqual((r["nivel_final"], r["completa_no_lote"]), ("automatica", False))

    def test_declared_field_is_parsed_from_free_text(self):
        self.write("src/small.py", "y = 1\n")
        self.write("tests/test_small.py", "def test_s():\n    assert True\n")
        self.commit("small")
        for text, expected in [("auto", "automatica"), ("", "automatica"), ("leve", "leve"), ("Leve (padrão)", "leve"),
                               ("completa (toca contrato e entrada do usuário)", "completa"), ("`completa`", "completa")]:
            self.assertEqual(self.run_check("--declared", text)["nivel_final"], expected, text)

    def test_docs_only_gets_a_bigger_limit(self):
        self.write("docs/guia.md", "linha\n" * 100)
        self.commit("docs")
        self.assertEqual(self.run_check()["nivel_final"], "automatica")
        self.assertEqual(self.run_check("--auto-max-docs-lines", "50")["nivel_final"], "leve")

    def test_extra_sensitive_glob_and_bad_repo(self):
        self.write("src/billing.py", "x = 1\n")
        self.write("tests/test_billing.py", "def test_b():\n    assert True\n")
        self.commit("b")
        self.assertEqual(self.run_check("--sensitive", "billing*")["nivel_final"], "completa")
        with tempfile.TemporaryDirectory() as d:
            r = subprocess.run([sys.executable, SCRIPT, "--repo", d], capture_output=True, text=True)
            self.assertEqual(r.returncode, 2)


if __name__ == "__main__":
    unittest.main()
