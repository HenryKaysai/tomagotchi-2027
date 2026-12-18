import json, os, subprocess, sys, tempfile, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPT = os.path.normpath(os.path.join(HERE, "..", "hardening.py"))
REG = os.path.normpath(os.path.join(HERE, "..", "..", "..", "forge-discovery", "scripts", "registros.py"))


class Hardening(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = self.tmp.name

    def tearDown(self):
        self.tmp.cleanup()

    def reg(self, *args):
        subprocess.run([sys.executable, REG, "--project-root", self.root, *args], check=True, capture_output=True)

    def run_(self, *args):
        return subprocess.run([sys.executable, SCRIPT, "--project-root", self.root, *args], capture_output=True, text=True).stdout

    def test_groups_by_feature_and_skips_reviewed(self):
        self.reg("add", "--tipo", "sensivel", "--funcionalidade", "Prontuário › anexo", "--decisao", "criptografa")
        self.reg("add", "--tipo", "sensivel", "--funcionalidade", "Prontuário › histórico", "--decisao", "guarda 20 anos")
        self.reg("add", "--tipo", "cliente", "--funcionalidade", "Agenda", "--decisao", "encaixe: sim")
        self.reg("add", "--tipo", "pre-producao", "--funcionalidade", "Agenda › lembrete", "--decisao", "custo do WhatsApp")
        self.reg("add", "--tipo", "sensivel", "--funcionalidade", "Login", "--decisao", "2FA")
        self.reg("resolve", "DS-003", "--nota", "mantido")
        s = json.loads(self.run_("resumo", "--json"))
        self.assertEqual(list(s), ["Prontuário", "Agenda"])
        self.assertEqual(s["Prontuário"], {"sensivel": 2, "cliente": 0, "pre-producao": 0})
        self.assertEqual(s["Agenda"], {"sensivel": 0, "cliente": 1, "pre-producao": 1})
        g = json.loads(self.run_("grupo", "agenda", "--json"))
        self.assertEqual(sorted(x["ID"] for x in g), ["PC-001", "PP-001"])

    def test_empty(self):
        self.assertIn("nada aberto", self.run_("resumo"))


if __name__ == "__main__":
    unittest.main()
