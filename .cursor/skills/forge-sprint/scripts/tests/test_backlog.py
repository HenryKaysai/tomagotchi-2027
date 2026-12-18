import os, subprocess, sys, tempfile, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPT = os.path.normpath(os.path.join(HERE, "..", "backlog.py"))

LEGACY = """# Backlog de melhorias

Itens de severidade baixa vindos das revisões.

| Origem | Item | Repositório |
|---|---|---|
| S01 · revisão S01-BE-02 | Corpo do POST aceita UTF-16 e UTF-32; decodificar como UTF-8. | acme-backend |
| S01 · revisão S01-BE-02 | Corpo do POST aceita UTF-16 e UTF-32, decodificar como UTF-8 | acme-backend |
| S01 · revisão sprint | README diz "todas as respostas são JSON" sem a ressalva da requisição malformada. | acme-backend |
"""


class Backlog(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = self.tmp.name
        self.path = os.path.join(self.root, "sprints", "backlog.md")
        os.makedirs(os.path.dirname(self.path))

    def tearDown(self):
        self.tmp.cleanup()

    def run_cmd(self, *args):
        r = subprocess.run([sys.executable, SCRIPT, "--project-root", self.root, *args], capture_output=True, text=True)
        return r.returncode, r.stdout + r.stderr

    def text(self):
        with open(self.path, encoding="utf-8") as f:
            return f.read()

    def seed(self, txt=LEGACY):
        with open(self.path, "w", encoding="utf-8") as f:
            f.write(txt)

    def test_report_finds_duplicates_and_migrates_on_write(self):
        self.seed()
        code, out = self.run_cmd("report")
        self.assertEqual(code, 0)
        self.assertIn("3 item(ns)", out)
        self.assertIn("B-001 ≈ B-002", out)
        self.run_cmd("add", "--origem", "S02", "--item", "Adicionar limite de tamanho do corpo", "--repo", "acme-backend", "--date", "2026-11-05")
        t = self.text()
        self.assertIn("| ID | Origem | Item | Repositório | Desde |", t)
        self.assertIn("B-004", t)
        self.assertIn("Itens de severidade baixa", t)  # introdução preservada

    def test_add_refuses_duplicates_unless_forced(self):
        self.seed()
        code, out = self.run_cmd("add", "--origem", "S02", "--item", "Corpo do POST aceita UTF-16 e UTF-32: decodificar como UTF-8")
        self.assertEqual(code, 3)
        self.assertIn("duplicado de B-001", out)
        self.assertEqual(self.run_cmd("add", "--origem", "S02", "--item", "Corpo do POST aceita UTF-16 e UTF-32: decodificar como UTF-8", "--force")[0], 0)

    def test_dedupe_keeps_oldest_and_ids_are_stable(self):
        self.seed()
        self.run_cmd("report")
        code, out = self.run_cmd("dedupe")
        self.assertIn("1 duplicata(s) fundida(s)", out)
        t = self.text()
        self.assertIn("B-001", t)
        self.assertNotIn("B-002", t)
        self.assertIn("B-003", t)  # id do terceiro não é reaproveitado nem renumerado

    def test_drop_and_promote(self):
        self.seed()
        self.run_cmd("report")
        code, out = self.run_cmd("promote", "B-003")
        self.assertIn("semente da task", out)
        self.assertNotIn("B-003", self.text())
        code, out = self.run_cmd("drop", "B-001", "--motivo", "não vale")
        self.assertIn("removido B-001", out)
        self.assertEqual(self.run_cmd("drop", "B-999")[0], 1)

    def test_limit_warning_and_empty_file(self):
        self.seed()
        self.assertIn("ACIMA do limite", self.run_cmd("report", "--max", "2")[1])
        os.remove(self.path)
        self.assertEqual(self.run_cmd("add", "--origem", "S01", "--item", "primeiro item")[0], 0)
        self.assertIn("B-001", self.text())


if __name__ == "__main__":
    unittest.main()
