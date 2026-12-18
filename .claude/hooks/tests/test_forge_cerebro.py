import json, os, shutil, subprocess, sys, tempfile, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPT = os.path.normpath(os.path.join(HERE, "..", "forge_cerebro.py"))
SKILL = os.path.normpath(os.path.join(HERE, "..", "..", "skills", "forge-run"))
GOOD = {"arquivo": "a.py", "serve": "Calcula o preço vigente de um procedimento."}


class ForgeCerebro(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root, self.be = os.path.join(self.tmp.name, "acme-docs"), os.path.join(self.tmp.name, "acme-backend")
        shutil.copytree(SKILL, os.path.join(self.root, ".claude/skills/forge-run"), ignore=shutil.ignore_patterns("tests", "__pycache__"))
        self.w(self.root, "forge.toml", '[sprint]\ntracks = ["backend"]\n[[repos]]\nid = "backend"\nname = "acme-backend"\ntracks = ["backend"]\n')
        self.w(self.root, "sprints/S01/backend.md", "## S01-BE-01 — Preço\n| Campo | Valor |\n|---|---|\n| Status | pendente |\n")
        self.w(self.be, "a.py", "x = 1\n")
        for c in (["init", "-q"], ["add", "-A"], ["-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qm", "feat"]):
            subprocess.run(["git", "-C", self.be, *c], check=True)
        self.sha = subprocess.run(["git", "-C", self.be, "rev-parse", "HEAD"], capture_output=True, text=True).stdout.strip()

    def tearDown(self):
        self.tmp.cleanup()

    def w(self, base, rel, text):
        p = os.path.join(base, rel)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w", encoding="utf-8") as f:
            f.write(text)

    def hook(self, notes, name="result-S01-BE-01-impl.json", active=False):
        self.w(self.root, "_bmad-output/forge/S01/result-S01-BE-01-impl.json", json.dumps({"commits": [self.sha], "cerebro": notes}))
        self.w(self.tmp.name, "t.jsonl", json.dumps({"message": {"content": [{"type": "tool_use", "name": "Write", "input": {"file_path": f"/x/{name}"}}]}}) + "\n")
        data = {"hook_event_name": "SubagentStop", "stop_hook_active": active, "agent_transcript_path": os.path.join(self.tmp.name, "t.jsonl")}
        r = subprocess.run([sys.executable, SCRIPT], input=json.dumps(data), capture_output=True, text=True, env=dict(os.environ, CLAUDE_PROJECT_DIR=self.root))
        self.assertEqual(r.returncode, 0, r.stderr)
        return json.loads(r.stdout) if r.stdout else None

    def test_missing_note_keeps_the_subagent_working(self):
        out = self.hook([])
        self.assertEqual(out["decision"], "block")
        self.assertIn("a.py: sem anotação", out["reason"])

    def test_good_note_second_stop_and_other_subagents_pass(self):
        self.assertIsNone(self.hook([GOOD]))
        self.assertIsNone(self.hook([], active=True))
        self.assertIsNone(self.hook([], name="result-final-backend.json"))


if __name__ == "__main__":
    unittest.main()
