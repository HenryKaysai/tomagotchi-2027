import os, shutil, subprocess, sys, tempfile, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPT = os.path.normpath(os.path.join(HERE, "..", "sync-skills.py"))


class Sync(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = self.tmp.name
        os.makedirs(os.path.join(self.root, "tools"))
        shutil.copy(SCRIPT, os.path.join(self.root, "tools", "sync-skills.py"))
        self.script = os.path.join(self.root, "tools", "sync-skills.py")
        self.w(".claude/skills/forge-x/SKILL.md", "a")
        self.w(".claude/skills/forge-x/scripts/run.py", "print(1)")

    def tearDown(self):
        self.tmp.cleanup()

    def w(self, rel, text):
        p = os.path.join(self.root, rel)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w", encoding="utf-8") as f:
            f.write(text)

    def run_script(self, *a):
        r = subprocess.run([sys.executable, self.script, *a], capture_output=True, text=True)
        return r.returncode, r.stdout + r.stderr

    def test_check_detects_then_sync_fixes(self):
        code, out = self.run_script("--check")
        self.assertEqual(code, 1)
        self.assertIn("falta", out)
        self.assertEqual(self.run_script()[0], 0)
        self.assertEqual(self.run_script("--check")[0], 0)
        for m in (".agents", ".cursor"):
            self.assertTrue(os.path.exists(os.path.join(self.root, m, "skills", "forge-x", "scripts", "run.py")))

    def test_detects_changed_and_extra_files_and_removes_them(self):
        self.run_script()
        self.w(".claude/skills/forge-x/SKILL.md", "b")  # mesmo tamanho: pega pelo conteúdo
        self.w(".agents/skills/forge-x/extra.md", "sobra")
        code, out = self.run_script("--check")
        self.assertEqual(code, 1)
        self.assertIn("difere", out)
        self.assertIn("sobra", out)
        self.run_script()
        self.assertFalse(os.path.exists(os.path.join(self.root, ".agents", "skills", "forge-x", "extra.md")))
        self.assertEqual(self.run_script("--check")[0], 0)

    def test_ignores_pycache_and_dry_run_changes_nothing(self):
        self.run_script()
        self.w(".claude/skills/forge-x/scripts/__pycache__/x.pyc", "z")
        self.assertEqual(self.run_script("--check")[0], 0)
        self.w(".claude/skills/forge-x/new.md", "n")
        self.run_script("--dry-run")
        self.assertFalse(os.path.exists(os.path.join(self.root, ".cursor", "skills", "forge-x", "new.md")))


if __name__ == "__main__":
    unittest.main()
