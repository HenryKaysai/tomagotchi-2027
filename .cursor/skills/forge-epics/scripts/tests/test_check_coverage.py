import json, os, subprocess, sys, tempfile, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPT = os.path.normpath(os.path.join(HERE, "..", "check_coverage.py"))

PRD = "# PRD\n\n| ID | Requisito |\n|---|---|\n| RF-001 | a |\n| RF-002 | b |\n| RNF-001 | c |\n| RN-01 | d |\n"
UC_OK = ("### UC-01.01 — Listar\n- RF-001 RNF-001\n- **Critérios de aceite:**\n  - Dado x, quando y, então z.\n\n"
         "### UC-01.02 — Criar\n- RF-002 RN-01 ADR-001\n- **Critérios de aceite:**\n  - Dado x, quando y, então z.\n")
ADR = "# ADR-{n}\n\n> **Tipo:** x · **Status:** {st}\n"


class Coverage(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = self.tmp.name
        self.w("docs/produto/prd.md", PRD)
        self.w("epics/EP-01-x/README.md", "# EP-01\n\n" + UC_OK)
        self.w("decisions/ADR-001-stack.md", ADR.format(n="001", st="Aceito (01/11/2026)"))

    def tearDown(self):
        self.tmp.cleanup()

    def w(self, rel, text):
        p = os.path.join(self.root, rel)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w", encoding="utf-8") as f:
            f.write(text)

    def run_check(self):
        r = subprocess.run([sys.executable, SCRIPT, "--project-root", self.root, "--json"], capture_output=True, text=True)
        return r.returncode, json.loads(r.stdout)

    def test_pass(self):
        code, d = self.run_check()
        self.assertEqual((code, d["resultado"], d["cobertos"], d["requisitos"], d["casos_de_uso"]), (0, "PASS", 4, 4, 2))

    def test_uncovered_requirement_fails(self):
        self.w("epics/EP-01-x/README.md", "# EP-01\n\n" + UC_OK.replace("RF-002 RN-01 ", ""))
        code, d = self.run_check()
        self.assertEqual((code, d["resultado"]), (2, "FAIL"))
        self.assertTrue(any("RF-002" in a["texto"] for a in d["achados"]))

    def test_uc_without_acceptance_criteria_is_concern(self):
        self.w("epics/EP-01-x/README.md", "# EP-01\n\n" + UC_OK + "\n### UC-01.03 — Sem critério\n- RF-001\n")
        code, d = self.run_check()
        self.assertEqual((code, d["resultado"]), (1, "CONCERNS"))

    def test_duplicate_uc_fails(self):
        self.w("epics/EP-02-y/README.md", "# EP-02\n\n### UC-01.01 — Repetido\n- RF-001\n- **Critérios de aceite:**\n  - Dado x, quando y, então z.\n")
        code, d = self.run_check()
        self.assertEqual(d["resultado"], "FAIL")
        self.assertTrue(any("duplicado" in a["texto"] for a in d["achados"]))

    def test_adr_references_are_checked(self):
        self.w("epics/EP-01-x/README.md", "# EP-01\n\n" + UC_OK.replace("ADR-001", "ADR-001 ADR-009"))
        self.assertEqual(self.run_check()[1]["resultado"], "FAIL")  # ADR-009 não existe
        self.w("epics/EP-01-x/README.md", "# EP-01\n\n" + UC_OK)
        self.w("decisions/ADR-001-stack.md", ADR.format(n="001", st="Substituído por ADR-002"))
        self.assertEqual(self.run_check()[1]["resultado"], "CONCERNS")
        self.w("decisions/ADR-001-stack.md", ADR.format(n="001", st="Proposto"))
        self.assertEqual(self.run_check()[1]["resultado"], "CONCERNS")

    def test_missing_prd_and_epics_fail(self):
        with tempfile.TemporaryDirectory() as d:
            r = subprocess.run([sys.executable, SCRIPT, "--project-root", d, "--json"], capture_output=True, text=True)
            self.assertEqual(r.returncode, 2)


if __name__ == "__main__":
    unittest.main()
