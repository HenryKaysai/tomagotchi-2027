import os, subprocess, sys, tempfile, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPT = os.path.normpath(os.path.join(HERE, "..", "claude_md.py"))
sys.path.insert(0, os.path.normpath(os.path.join(HERE, "..", "..", "..", "forge-run", "scripts")))
import context_pack  # noqa: E402

CLAUDE = """# acme-backend

## Idioma
Código em inglês.

## Comandos
dotnet test

## Migrações EF Core
""" + "Regra longa de migração. " * 60 + """

## Filas
Worker com retry.
"""


class ClaudeMd(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.p = os.path.join(self.tmp.name, "CLAUDE.md")
        with open(self.p, "w", encoding="utf-8") as f:
            f.write(CLAUDE)

    def tearDown(self):
        self.tmp.cleanup()

    def run_it(self, *args):
        r = subprocess.run([sys.executable, SCRIPT, *args, "--arquivo", self.p], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        return r.stdout

    def text(self, rel="CLAUDE.md"):
        with open(os.path.join(self.tmp.name, rel), encoding="utf-8") as f:
            return f.read()

    def test_plan_suggests_big_non_core_sections(self):
        out = self.run_it("plano")
        self.assertRegex(out, r"SUGERIDA para sair\s+## Migrações EF Core")
        self.assertRegex(out, r"núcleo\s+## Comandos")

    def test_move_dry_run_then_apply_and_pack_finds_it(self):
        self.run_it("mover", "--secao", "migrações ef core", "--palavras", "migração, EF Core")
        self.assertEqual(self.text(), CLAUDE)
        self.run_it("mover", "--secao", "Migrações EF Core", "--palavras", "migração, EF Core", "--aplicar")
        self.run_it("mover", "--secao", "Filas", "--palavras", "fila, worker", "--aplicar")
        t = self.text()
        self.assertNotIn("Regra longa", t)
        self.assertIn("## Comandos", t)
        self.assertEqual(t.count("## Regras sob demanda"), 1)
        self.assertIn("| docs/regras/migracoes-ef-core.md | migração, EF Core |", t)
        self.assertIn("| docs/regras/filas.md | fila, worker |", t)
        self.assertIn("Regra longa", self.text("docs/regras/migracoes-ef-core.md"))
        found = context_pack.rules_on_demand(t, self.tmp.name, "## S01-BE-02 — Nova migração da agenda")
        self.assertEqual([r for r, _ in found], ["docs/regras/migracoes-ef-core.md"])


if __name__ == "__main__":
    unittest.main()
