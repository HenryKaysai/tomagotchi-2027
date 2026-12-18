import json, os, subprocess, sys, tempfile, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.normpath(os.path.join(HERE, "..")))
import forge_grep

SCRIPT = os.path.normpath(os.path.join(HERE, "..", "forge_grep.py"))
LONG = "\n".join(f"src/file{i % 5}.cs:{i}:    public decimal Price{i} {{ get; set; }}" for i in range(400))


class ForgeGrep(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.toml("")

    def tearDown(self):
        self.tmp.cleanup()

    def toml(self, line):
        with open(os.path.join(self.tmp.name, "forge.toml"), "w", encoding="utf-8") as f:
            f.write("[run]\n" + line + "\n")

    def hook(self, command="grep -rn Price src", stdout=LONG, agent="a1", raw=None):
        data = {"tool_name": "Bash", "tool_input": {"command": command}, "cwd": self.tmp.name,
                "tool_response": {"stdout": stdout, "stderr": "", "interrupted": False, "isImage": False}}
        if agent:
            data["agent_id"] = agent
        env = {k: v for k, v in os.environ.items() if k != "CLAUDE_PROJECT_DIR"}
        r = subprocess.run([sys.executable, SCRIPT], input=raw or json.dumps(data), capture_output=True, text=True, env=env)
        self.assertEqual(r.returncode, 0, r.stderr)
        return json.loads(r.stdout)["hookSpecificOutput"]["updatedToolOutput"] if r.stdout else None

    def test_long_search_brings_what_the_brain_knows(self):
        root = os.path.join(self.tmp.name, "acme-docs")
        code = os.path.join(self.tmp.name, "acme-backend")
        os.makedirs(os.path.join(code, "src"))
        for i in range(5):
            with open(os.path.join(code, "src", f"file{i}.cs"), "w", encoding="utf-8") as f:
                f.write(f"/// <summary>Preços da tabela {i} vigentes por convênio.</summary>\npublic class File{i} {{}}\n")
        subprocess.run(["git", "-C", code, "init", "-q"], check=True)
        subprocess.run(["git", "-C", code, "add", "-A"], check=True)
        subprocess.run(["git", "-C", code, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "x"], check=True)
        scripts = os.path.join(root, ".claude", "skills", "forge-run")
        os.makedirs(scripts)
        src = os.path.normpath(os.path.join(HERE, "..", "..", "skills", "forge-run", "scripts"))
        os.symlink(src, os.path.join(scripts, "scripts"))
        with open(os.path.join(root, "forge.toml"), "w", encoding="utf-8") as f:
            f.write('[[repos]]\nid = "backend"\nname = "acme-backend"\n')
        data = {"tool_name": "Bash", "agent_id": "a1", "cwd": root, "tool_input": {"command": f"cd {code} && grep -rn Price src"},
                "tool_response": {"stdout": LONG, "stderr": "", "interrupted": False, "isImage": False}}
        env = dict(os.environ, CLAUDE_PROJECT_DIR=root)
        r = subprocess.run([sys.executable, SCRIPT], input=json.dumps(data), capture_output=True, text=True, env=env)
        out = json.loads(r.stdout)["hookSpecificOutput"]["updatedToolOutput"]["stdout"]
        self.assertIn("O cérebro do projeto sobre", out)
        self.assertIn("`src/file1.cs` — Preços da tabela 1", out)
        with open(os.path.join(root, "forge.toml"), "a", encoding="utf-8") as f:
            f.write("[run]\nbrain = false\n")
        r = subprocess.run([sys.executable, SCRIPT], input=json.dumps(data), capture_output=True, text=True, env=env)
        self.assertNotIn("cérebro", json.loads(r.stdout)["hookSpecificOutput"]["updatedToolOutput"]["stdout"])

    def test_long_search_is_cut_and_says_where_the_rest_is(self):
        out = self.hook()
        self.assertLess(len(out["stdout"]), 4600)
        self.assertTrue(out["stdout"].startswith("src/file0.cs:0:"))
        self.assertIn("de 400 linhas", out["stdout"])
        self.assertIn("src/file3.cs (", out["stdout"])
        self.assertEqual((out["stderr"], out["interrupted"], out["isImage"]), ("", False, False))

    def test_short_search_and_main_conversation_are_untouched(self):
        self.assertIsNone(self.hook(stdout="a.cs:1:x"))
        self.assertIsNone(self.hook(agent=None))

    def test_limit_comes_from_forge_toml_and_zero_disables(self):
        self.toml("subagent_grep_max_chars = 1000")
        self.assertLess(len(self.hook()["stdout"]), 1600)
        self.toml("subagent_grep_max_chars = 0")
        self.assertIsNone(self.hook())

    def test_only_search_commands(self):
        for c in ("grep -rnE 'a|b;c' src 2>/dev/null", "cd src && rg foo | sort | head -50", "git -C ../api grep -n foo",
                  "grep -rl foo src | xargs grep -n bar", "grep a x; grep b y"):
            self.assertTrue(forge_grep.only_search(c), c)
        for c in ("git diff main", "cat a.cs", "grep foo a.cs; cat a.cs", "git log --grep foo", "npm test | grep FAIL", "sed -n 1,9p a", "ls"):
            self.assertFalse(forge_grep.only_search(c), c)

    def test_very_long_line_is_shortened(self):
        self.assertLess(len(self.hook(stdout="a.min.js:1:" + "x" * 20000)["stdout"]), 500)

    def test_bad_input_keeps_the_output(self):
        self.assertIsNone(self.hook(raw="não é json"))
        self.assertIsNone(self.hook(command="grep 'aspas abertas"))


if __name__ == "__main__":
    unittest.main()
