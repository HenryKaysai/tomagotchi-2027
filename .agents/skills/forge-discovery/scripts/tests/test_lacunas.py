import os, subprocess, sys, tempfile, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPT = os.path.normpath(os.path.join(HERE, "..", "lacunas.py"))

BASE = """# Lacunas

Introdução que deve ser preservada.

| ID | Lacuna | Onde aparece | Quem pode responder | Impacto | Status |
|---|---|---|---|---|---|
| LAC-001 | Quantos usuários por equipe? | PRD §2 | cliente | bloqueia ADR de stack | aberta |
| LAC-002 | Método de login | PRD §3 | cliente | bloqueia EP-01 | em parte |
| LAC-003 | Métrica de sucesso | brief | produto | informativo | aberta |
| LAC-004 | Base legal do e-mail | PRD §6 | jurídico | bloqueia ADR de dados | resolvida — ADR-004 |

Status: `aberta` · `em parte` · `resolvida`.
"""


class Lacunas(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = self.tmp.name
        self.path = os.path.join(self.root, "docs", "lacunas.md")
        os.makedirs(os.path.dirname(self.path))

    def tearDown(self):
        self.tmp.cleanup()

    def seed(self, txt=BASE):
        with open(self.path, "w", encoding="utf-8") as f:
            f.write(txt)

    def text(self):
        with open(self.path, encoding="utf-8") as f:
            return f.read()

    def run_cmd(self, *a):
        r = subprocess.run([sys.executable, SCRIPT, "--project-root", self.root, *a], capture_output=True, text=True)
        return r.returncode, r.stdout + r.stderr

    def test_report_counts_and_blockers(self):
        self.seed()
        code, out = self.run_cmd("report")
        self.assertEqual(code, 0)
        self.assertIn("4 lacuna(s): 2 aberta(s), 1 em parte, 1 resolvida(s); 2 bloqueante(s)", out)
        self.assertIn("BLOQUEIA LAC-001", out)
        self.assertNotIn("LAC-004:", out)  # resolvida não bloqueia

    def test_report_by_owner_groups_open_items(self):
        self.seed()
        out = self.run_cmd("report", "--por-quem")[1]
        self.assertIn("cliente (2):", out)
        self.assertIn("[bloqueia] LAC-001", out)
        self.assertNotIn("jurídico", out)  # a única dele está resolvida

    def test_add_assigns_next_id_preserves_text_and_rejects_duplicates(self):
        self.seed()
        code, out = self.run_cmd("add", "--lacuna", "Prazo de retenção dos logs", "--onde", "PRD §6", "--quem", "jurídico", "--impacto", "bloqueia ADR de dados")
        self.assertEqual(code, 0)
        self.assertIn("LAC-005", out)
        t = self.text()
        self.assertIn("Introdução que deve ser preservada.", t)
        self.assertIn("Status: `aberta`", t)
        code, out = self.run_cmd("add", "--lacuna", "Quantos usuários por equipe")
        self.assertEqual(code, 3)
        self.assertIn("LAC-001", out)

    def test_resolve_needs_reference_and_clears_blocker(self):
        self.seed()
        self.assertNotEqual(self.run_cmd("resolve", "LAC-001")[0], 0)
        self.assertEqual(self.run_cmd("resolve", "LAC-001", "--decisao", "reunião 03/11, PRD v0.2")[0], 0)
        self.assertIn("1 bloqueante(s)", self.run_cmd("report")[1])
        self.assertIn("resolvida — reunião 03/11", self.text())

    def test_partial_reopen_and_unknown_id(self):
        self.seed()
        self.run_cmd("partial", "LAC-003", "--nota", "falta o prazo")
        self.assertIn("em parte — falta o prazo", self.text())
        self.run_cmd("reopen", "LAC-004")
        self.assertIn("3 bloqueante(s)", self.run_cmd("report")[1])  # LAC-001, LAC-002 e a reaberta LAC-004
        self.assertEqual(self.run_cmd("reopen", "LAC-999")[0], 1)

    def test_archive_moves_closed_rows_and_keeps_ids_unique(self):
        self.seed()
        with open(os.path.join(self.root, "docs", "outro.md"), "w", encoding="utf-8") as f:
            f.write("ver [LAC-004](lacunas.md#lac-004)\n")
        code, out = self.run_cmd("arquivar")
        self.assertIn("LAC-004", out)
        self.assertIn("LAC-004", self.text())  # sem --aplicar nada muda
        code, out = self.run_cmd("arquivar", "--aplicar")
        self.assertEqual(code, 0, out)
        self.assertNotIn("LAC-004", self.text())
        self.assertIn("LAC-001", self.text())
        self.assertIn("lacunas-arquivo.md", self.text())
        self.assertIn("1 link(s)", out)
        arch = open(os.path.join(self.root, "docs", "lacunas-arquivo.md"), encoding="utf-8").read()
        self.assertIn("| ID | Lacuna |", arch)
        self.assertIn("| LAC-004 |", arch)
        code, out = self.run_cmd("add", "--lacuna", "Nova pergunta bem diferente", "--impacto", "x")
        self.assertIn("LAC-005", out)  # não reaproveita o ID arquivado
        self.assertEqual(self.run_cmd("arquivar")[1].strip(), "nenhuma lacuna fechada para arquivar")

    def test_archive_keeps_foreign_table_format(self):
        foreign = ("# Lacunas\n\n| ID | Tipo | Lacuna | Situação |\n|---|---|---|---|\n"
                   '| <a id="lac-001"></a>LAC-001 | Decisão | nome | Aberta |\n| <a id="lac-002"></a>LAC-002 | Pesquisa | preço | Resolvida em 02/11 (ADR-009) |\n'
                   '| <a id="lac-003"></a>LAC-003 | Decisão | ordem | Decidida em 03/11 |\n')
        self.seed(foreign)
        self.run_cmd("arquivar", "--aplicar")
        t = self.text()
        self.assertIn('<a id="lac-001"></a>LAC-001 | Decisão | nome | Aberta |', t)  # formato da tabela intacto
        self.assertIn("LAC-003", t)  # decidida ainda não foi aplicada: fica
        arch = open(os.path.join(self.root, "docs", "lacunas-arquivo.md"), encoding="utf-8").read()
        self.assertIn("| ID | Tipo | Lacuna | Situação |", arch)
        self.assertIn('<a id="lac-002"></a>LAC-002', arch)

    def test_template_with_only_example_comment_and_no_rows(self):
        self.seed("# Lacunas\n\n| ID | Lacuna | Onde aparece | Quem pode responder | Impacto | Status |\n|---|---|---|---|---|---|\n<!-- exemplo: | LAC-001 | x | y | z | w | aberta | -->\n\nStatus: `aberta`.\n")
        self.assertIn("0 lacuna(s)", self.run_cmd("report")[1])
        self.assertIn("LAC-001", self.run_cmd("add", "--lacuna", "primeira")[1])


if __name__ == "__main__":
    unittest.main()
