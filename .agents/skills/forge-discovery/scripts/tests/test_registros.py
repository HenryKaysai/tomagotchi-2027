import os, subprocess, sys, tempfile, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPT = os.path.normpath(os.path.join(HERE, "..", "registros.py"))


class Registros(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = self.tmp.name

    def tearDown(self):
        self.tmp.cleanup()

    def run_(self, *args):
        return subprocess.run([sys.executable, SCRIPT, "--project-root", self.root, *args], capture_output=True, text=True)

    def test_add_numbers_and_report(self):
        r = self.run_("add", "--tipo", "sensivel", "--funcionalidade", "Prontuário › anexo", "--decisao", "criptografa em repouso",
                      "--porque", "dado de saúde", "--sprint", "S05")
        self.assertEqual(r.stdout.strip(), "DS-001", r.stderr)
        r = self.run_("add", "--tipo", "sensivel", "--funcionalidade", "Agenda", "--decisao", "guarda 5 anos", "--sprint", "S06")
        self.assertEqual(r.stdout.strip(), "DS-002")
        text = open(os.path.join(self.root, "docs", "decisoes-sensiveis.md"), encoding="utf-8").read()
        self.assertIn("| DS-001 | Prontuário › anexo | criptografa em repouso | dado de saúde |", text)
        rep = self.run_("report", "--sprint", "S05").stdout
        self.assertIn("decisoes-sensiveis.md: 2 aberto(s) · 1 criado(s) na S05", rep)

    def test_duplicate_and_resolve(self):
        self.run_("add", "--tipo", "cliente", "--funcionalidade", "Agenda", "--decisao", "pergunta: encaixe? adotado: sim")
        r = self.run_("add", "--tipo", "cliente", "--funcionalidade", "Agenda", "--decisao", "pergunta: encaixe? adotado: sim.")
        self.assertEqual(r.returncode, 3)
        self.assertEqual(self.run_("resolve", "PC-001", "--nota", "confirmado").returncode, 0)
        text = open(os.path.join(self.root, "docs", "perguntas-ao-cliente.md"), encoding="utf-8").read()
        self.assertIn("revista — confirmado", text)
        self.assertIn("0 aberto(s)", self.run_("report").stdout.splitlines()[1])


if __name__ == "__main__":
    unittest.main()
