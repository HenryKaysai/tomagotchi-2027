import json, os, subprocess, sys, tempfile, unittest

SCRIPT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "next_tasks.py"))


def task(tid, status, deps="nenhuma", title="x", origem=None):
    extra = f"| Origem | revisão {origem} |\n" if origem else ""
    return f"## {tid} — {title}\n| Campo | Valor |\n|---|---|\n{extra}| Depende de | {deps} |\n| Status | {status} |\n\n"


class NextTasks(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = self.tmp.name
        self.w("forge.toml", '[sprint]\ntracks = ["docs", "backend", "frontend", "testes"]\n')
        self.w("sprints/S01/README.md", "# S01\n")

    def tearDown(self):
        self.tmp.cleanup()

    def w(self, rel, text):
        p = os.path.join(self.root, rel)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w", encoding="utf-8") as f:
            f.write(text)

    def run_it(self):
        r = subprocess.run([sys.executable, SCRIPT, "--sprint", "S01", "--project-root", self.root, "--json"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        return json.loads(r.stdout)

    def test_blocked_task_holds_only_its_dependents(self):
        self.w("sprints/S01/docs.md", task("S01-DC-01", "feito") + task("S01-DC-02", "pendente", "S01-BE-01, S01-FE-01", "Fechar (roda por último)"))
        self.w("sprints/S01/backend.md", task("S01-BE-01", "bloqueado") + task("S01-BE-02", "pendente", "S01-DC-01")
               + task("S01-BE-03", "pendente", title="Ajuste (correção da revisão S01-BE-01)"))
        self.w("sprints/S01/frontend.md", task("S01-FE-01", "pendente", "S01-BE-01") + task("S01-FE-02", "pendente", "S01-BE-02"))
        self.w("sprints/S01/testes.md", task("S01-TS-01", "pendente", "S01-FE-01") + task("S01-TS-02", "pendente", "S01-BE-02", origem=None))
        r = self.run_it()
        self.assertEqual(r["bloqueadas"], ["S01-BE-01"])
        self.assertEqual(r["executaveis"], ["S01-BE-02"])
        self.assertEqual(set(r["esperando"]), {"S01-BE-03", "S01-FE-01", "S01-TS-01", "S01-DC-02"})
        self.assertEqual(r["esperando"]["S01-TS-01"], ["S01-BE-01"])  # transitivo, via FE-01
        self.assertEqual(sorted(r["aguardam_dependencia"]), ["S01-FE-02", "S01-TS-02"])

    def test_closing_task_runs_last_and_correction_by_origin_field(self):
        self.w("sprints/S01/docs.md", task("S01-DC-01", "pendente", title="Fechar (roda por último)"))
        self.w("sprints/S01/backend.md", task("S01-BE-01", "feito") + task("S01-BE-02", "pendente", origem="S01-BE-01"))
        r = self.run_it()
        self.assertEqual((r["executaveis"], r["aguardam_dependencia"]), (["S01-BE-02"], ["S01-DC-01"]))
        self.w("sprints/S01/backend.md", task("S01-BE-01", "feito") + task("S01-BE-02", "externo"))
        self.assertEqual(self.run_it()["executaveis"], ["S01-DC-01"])


if __name__ == "__main__":
    unittest.main()
