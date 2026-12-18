import os, stat, sys, tempfile, unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import ambiente  # noqa: E402

# claude falso: grava os arquivos pedidos, menos os de pastas com "negado" no nome
FAKE = """#!/bin/sh
echo x >> calls
echo "$2" | grep '^/' | while read f; do case "$f" in *negado*) ;; *) echo ok > "$f";; esac; done
"""


class Ambiente(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = os.path.join(self.tmp.name, "acme-docs")
        self.w("sprints/S01/frontend.md", "# F\n\n## S01-FE-01 — Tela\n| Campo | Valor |\n|---|---|\n| Telas | lista-do-dia |\n| Status | pendente |\n")
        self.setup_repo("acme-frontend")
        self.fake = os.path.join(self.tmp.name, "claude")
        with open(self.fake, "w") as f:
            f.write(FAKE)
        os.chmod(self.fake, os.stat(self.fake).st_mode | stat.S_IEXEC)

    def tearDown(self):
        self.tmp.cleanup()

    def w(self, rel, text):
        p = os.path.join(self.root, rel)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w", encoding="utf-8") as f:
            f.write(text)

    def setup_repo(self, name, tests=""):
        os.makedirs(os.path.join(self.tmp.name, name), exist_ok=True)
        self.w("forge.toml", f'[[repos]]\nid = "frontend"\nname = "{name}"\ntracks = ["frontend"]\n{tests}')
        self.cfg = ambiente.cfg_of(self.root)

    def test_screens_need_a_link(self):
        self.assertIn("lista-do-dia", ambiente.check(self.root, self.cfg, "S01")[0])
        self.w("design/telas.md", "| Lista do dia | https://claude.ai/x | UC-01.01 |\n")
        self.assertEqual(ambiente.check(self.root, self.cfg, "S01"), [])

    def test_missing_tool_and_tool_outside_path(self):
        self.setup_repo("acme-frontend", '[tests.frontend]\nfast = "cargo test"\n')
        old, dirs = os.environ.get("PATH"), ambiente.TOOL_DIRS
        bind = os.path.join(self.tmp.name, "bin")
        try:
            os.environ["PATH"], ambiente.TOOL_DIRS = "/nada", [bind]
            self.assertEqual(ambiente.missing_tools(self.root, self.cfg, "S01"), [("frontend", "cargo")])
            os.makedirs(bind)
            os.symlink(self.fake, os.path.join(bind, "cargo"))
            self.assertEqual(ambiente.missing_tools(self.root, self.cfg, "S01"), [])
        finally:
            os.environ["PATH"], ambiente.TOOL_DIRS = old, dirs

    def test_probe_finds_denied_repo_and_remembers_success(self):
        calls = os.path.join(self.root, "calls")
        self.assertEqual(ambiente.probe(self.root, self.cfg, self.fake), [])
        self.assertEqual(ambiente.probe(self.root, self.cfg, self.fake), [])
        self.assertEqual(len(open(calls).readlines()), 1)
        self.assertEqual(os.listdir(os.path.join(self.tmp.name, "acme-frontend")), [])
        self.setup_repo("acme-negado")
        self.assertIn("acme-negado", ambiente.probe(self.root, self.cfg, self.fake)[0])

    def test_bypass_never_comes_from_the_config(self):
        args = ambiente.claude_args(self.root, {"run": {"loop_permission_mode": "bypassPermissions"}})
        self.assertEqual(args[:2], ["--permission-mode", "acceptEdits"])


if __name__ == "__main__":
    unittest.main()
