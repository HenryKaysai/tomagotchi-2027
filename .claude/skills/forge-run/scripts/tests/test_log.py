import os, subprocess, sys, tempfile, unittest

SCRIPT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "log.py"))
ENV = dict(os.environ, FORGE_KANBAN="off")

BACKEND = """# Backend

## S01-BE-01 — API
| Campo | Valor |
|---|---|
| Depende de | nenhuma |
| Status | pendente |

## S01-BE-02 — Validação
| Campo | Valor |
|---|---|
| Depende de | S01-BE-01 |
| Status | pendente |
"""


class Log(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = os.path.join(self.tmp.name, "acme-docs")
        self.w("forge.toml", '[project]\nname = "acme"\n[sprint]\ntracks = ["docs", "backend"]\n')
        self.w("sprints/S01/backend.md", BACKEND)
        self.w("sprints/S01/README.md", "# S01\n\n## Decisões provisórias\n| Task | Lacuna | Decisão adotada | Alternativa | Como reverter | Confirmação |\n"
               "|---|---|---|---|---|---|\n| S01-BE-01 | LAC-003 | teto 12 | sem teto | constante | pendente |\n\n## Prontidão\nPASS\n")

    def tearDown(self):
        self.tmp.cleanup()

    def w(self, rel, text):
        p = os.path.join(self.root, rel)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w", encoding="utf-8") as f:
            f.write(text)

    def r(self, rel):
        with open(os.path.join(self.root, rel), encoding="utf-8") as f:
            return f.read()

    def run_log(self, *args):
        return subprocess.run([sys.executable, SCRIPT, *args, "--project-root", self.root], capture_output=True, text=True, env=ENV)

    def test_event_writes_diary_and_status(self):
        p = self.run_log("evento", "--sprint", "S01", "--task", "S01-BE-01", "--evento", "inicio", "--detalhe", "a | b", "--status", "em andamento")
        self.assertEqual(p.returncode, 0, p.stderr)
        d = self.r("_bmad-output/forge/S01/execucao.md")
        self.assertIn("| S01-BE-01 | início | a \\| b |", d)
        self.assertTrue(d.startswith("| Data | Task | Evento | Detalhe |"))
        t = self.r("sprints/S01/backend.md")
        self.assertIn("| Status | em andamento |", t)
        self.assertEqual(t.count("| Status | pendente |"), 1)  # só a BE-01 mudou
        self.assertEqual(self.run_log("evento", "--sprint", "S01", "--task", "S01-BE-01", "--evento", "improviso").returncode, 1)

    def test_trap_added_once_per_repo_section(self):
        for _ in range(2):
            self.assertEqual(self.run_log("armadilha", "--repo", "acme-backend", "--texto", "SHA, não etiqueta").returncode, 0)
        self.run_log("armadilha", "--repo", "todos", "--texto", "datas em UTC")
        t = self.r("docs/armadilhas.md")
        self.assertEqual(t.count("SHA, não etiqueta"), 1)
        self.assertIn("## acme-backend\n- SHA", t)
        self.assertIn("## Todos os repositórios\n- datas em UTC", t)
        for i in range(10):
            p = self.run_log("armadilha", "--repo", "acme-backend", "--texto", f"item {i}")
        self.assertIn("AVISO", p.stdout)

    def test_lesson_is_added_once_before_readiness(self):
        for _ in range(2):
            self.assertEqual(self.run_log("licao", "--sprint", "S01", "--task", "S01-BE-01", "--texto", "validar antes do banco").returncode, 0)
        t = self.r("sprints/S01/README.md")
        self.assertEqual(t.count("- S01-BE-01: validar antes do banco"), 1)
        self.assertLess(t.index("## Lições da sprint"), t.index("## Prontidão"))

    def test_handoff_summarizes_the_sprint(self):
        self.run_log("evento", "--sprint", "S01", "--task", "S01-BE-01", "--evento", "feito", "--status", "feito")
        self.run_log("licao", "--sprint", "S01", "--task", "S01-BE-01", "--texto", "LICAO_X")
        p = self.run_log("passagem", "--sprint", "S01", "--trilha", "backend")
        self.assertEqual(p.returncode, 0, p.stderr)
        t = self.r("_bmad-output/forge/S01/passagem.md")
        self.assertIn("| backend | 1 | 1 |", t)
        self.assertIn("Executáveis agora: S01-BE-02", t)
        self.assertIn("LAC-003", t)
        self.assertIn("LICAO_X", t)
        self.assertIn("## Últimos eventos do diário", t)


if __name__ == "__main__":
    unittest.main()
