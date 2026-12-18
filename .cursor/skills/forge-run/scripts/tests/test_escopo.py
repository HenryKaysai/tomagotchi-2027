import os, subprocess, sys, tempfile, unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import ambiente  # noqa: E402
import escopo  # noqa: E402


class Escopo(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = os.path.join(self.tmp.name, "acme-docs")
        self.repo = os.path.join(self.tmp.name, "acme-backend")
        os.makedirs(self.repo)
        self.git("init", "-q")
        base = self.commit("init", {"README.md": 1})
        self.w("forge.toml", '[review]\nfinal_max_files = 2\n[[repos]]\nid = "backend"\nname = "acme-backend"\ntracks = ["backend"]\n')
        self.w("sprints/S01/backend.md", "# B\n\n## S01-BE-01 — A\n| Campo | Valor |\n|---|---|\n| Revisão | completa — contrato |\n| Status | feito |\n\n"
               "## S01-BE-02 — B\n| Campo | Valor |\n|---|---|\n| Revisão | auto |\n| Status | feito |\n")
        self.w("_bmad-output/forge/S01/execucao.md", f"| Data | Task | Evento | Detalhe |\n|---|---|---|---|\n| 2026-12-12 | S01-BE-01 | base | {base} |\n")
        self.cfg = ambiente.cfg_of(self.root)

    def tearDown(self):
        self.tmp.cleanup()

    def git(self, *a):
        return subprocess.run(["git", "-C", self.repo, "-c", "user.email=t@t", "-c", "user.name=t", *a], check=True, capture_output=True, text=True).stdout.strip()

    def w(self, rel, text):
        p = os.path.join(self.root, rel)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w", encoding="utf-8") as f:
            f.write(text)

    def commit(self, msg, files):
        for name, n in files.items():
            p = os.path.join(self.repo, name)
            os.makedirs(os.path.dirname(p), exist_ok=True)
            with open(p, "w") as f:
                f.write("x\n" * n)
        self.git("add", "-A")
        self.git("commit", "-q", "-m", msg)
        return self.git("rev-parse", "HEAD")

    def test_full_review_tasks_first_then_sensitive_without_tests_and_docs(self):
        self.assertEqual(escopo.build(self.root, self.cfg, "S01"), [])  # nada mudou
        self.commit("feat(S01-BE-01): a", {"src/a.cs": 1, "tests/aTests.cs": 9, "docs/a.md": 9})
        self.commit("feat(S01-BE-02): b", {"src/grande.cs": 50, "src/AuthGuard.cs": 2})
        s = escopo.build(self.root, self.cfg, "S01")[0]
        self.assertEqual((s["completas"], s["arquivos"]), (["S01-BE-01"], 3))
        self.assertEqual(s["obrigatorios"], ["src/a.cs", "src/AuthGuard.cs"])

    def test_suite_gaps(self):
        gap = lambda: escopo.suite_gaps(self.root, self.cfg, "S01")
        self.assertEqual(gap(), {})
        self.commit("feat(S01-BE-01): a", {"src/a.cs": 1})
        self.assertIn("não rodou", gap()["backend"])
        escopo.record_suite(self.root, self.cfg, "S01", "acme-backend", "fast", False, "1 falha")
        self.assertIn("1 falha", gap()["backend"])
        escopo.record_suite(self.root, self.cfg, "S01", "backend", "fast", True, "OK")
        self.assertEqual(gap(), {})
        self.commit("fix(S01-BE-01): b", {"src/a.cs": 2})
        self.assertIn("depois da última rodada", gap()["backend"])


if __name__ == "__main__":
    unittest.main()
