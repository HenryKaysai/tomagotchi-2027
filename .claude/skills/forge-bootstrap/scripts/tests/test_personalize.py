import json, os, shutil, subprocess, sys, tempfile, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPT = os.path.normpath(os.path.join(HERE, "..", "personalize.py"))
TEMPLATE = os.path.normpath(os.path.join(HERE, "..", "..", "..", "..", ".."))  # raiz do template


class Personalize(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = os.path.join(self.tmp.name, "acme-docs")
        os.makedirs(self.root)
        for f in ("forge.toml", "CLAUDE.md", "README.md"):
            shutil.copy(os.path.join(TEMPLATE, f), self.root)
        shutil.copytree(os.path.join(TEMPLATE, "_bmad"), os.path.join(self.root, "_bmad"),
                        ignore=shutil.ignore_patterns("render", "scripts"))

    def tearDown(self):
        self.tmp.cleanup()

    def run_script(self, *extra):
        return subprocess.run([sys.executable, SCRIPT, "--project-root", self.root, "--name", "acme", "--org", "acme-org",
                               "--user", "Fulano", *extra], capture_output=True, text=True)

    def read(self, rel):
        with open(os.path.join(self.root, rel), encoding="utf-8") as f:
            return f.read()

    def test_personalizes_docs_repo(self):
        r = self.run_script("--repo", "backend=API", "--repo", "frontend=Painel", "--repo", "agent=Agente local")
        self.assertEqual(r.returncode, 0, r.stderr)
        import tomllib
        cfg = tomllib.loads(self.read("forge.toml"))
        self.assertEqual(cfg["project"]["name"], "acme")
        self.assertEqual(cfg["project"]["org"], "acme-org")
        self.assertEqual([x["name"] for x in cfg["repos"]], ["acme-backend", "acme-frontend", "acme-agent"])
        self.assertIn("sprint", cfg)
        self.assertIn("run", cfg)
        claude = self.read("CLAUDE.md")
        self.assertNotIn("{projeto}", claude)
        self.assertNotIn("Modelo do template forge", claude)
        readme = self.read("README.md")
        self.assertIn("acme-agent", readme)
        self.assertNotIn("{X}", readme)
        self.assertNotIn("{descrição}", readme)
        dirs = json.loads(self.read(".claude/settings.json"))["permissions"]["additionalDirectories"]
        self.assertEqual(dirs, ["../acme-backend", "../acme-frontend", "../acme-agent"])
        self.assertIn('project_name = "acme"', self.read("_bmad/config.toml"))
        self.assertIn("project_name: acme", self.read("_bmad/bmm/config.yaml"))
        self.assertIn("user_name: Fulano", self.read("_bmad/core/config.yaml"))

    def test_removes_legacy_and_unused_mirrors(self):
        for d in ("legado/tools", ".agents/skills/x", ".cursor/skills/x"):
            os.makedirs(os.path.join(self.root, d))
        r = self.run_script("--espelhos", "cursor")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertFalse(os.path.exists(os.path.join(self.root, "legado")))
        self.assertFalse(os.path.exists(os.path.join(self.root, ".agents")))
        self.assertTrue(os.path.isdir(os.path.join(self.root, ".cursor", "skills")))
        import tomllib
        self.assertEqual(tomllib.loads(self.read("forge.toml"))["project"]["mirrors"], ["cursor"])
        self.assertEqual(self.run_script().returncode, 0)  # idempotente: o padrão regrava os dois sem recriar pasta
        self.assertEqual(tomllib.loads(self.read("forge.toml"))["project"]["mirrors"], ["codex", "cursor"])

    def test_sprint_tracks_follow_repos(self):
        import tomllib
        self.run_script("--repo", "backend=API")
        cfg = tomllib.loads(self.read("forge.toml"))
        self.assertEqual(cfg["sprint"]["tracks"], ["docs", "backend", "testes"])
        self.assertEqual([r["id"] for r in cfg["repos"]], ["backend"])
        self.run_script("--repo", "backend=API", "--repo", "frontend=Painel", "--repo", "agent=Agente")
        cfg = tomllib.loads(self.read("forge.toml"))
        self.assertEqual(cfg["sprint"]["tracks"], ["docs", "backend", "frontend", "agent", "testes"])
        self.assertEqual(cfg["sprint"]["contract_format"], "openapi")
        self.assertIs(cfg["sprint"]["parallel"], False)  # sequencial por padrão
        self.assertIn("qualidade", cfg["gates"]["required_adrs"])

    def test_stack_presets_add_toolchain_permissions(self):
        self.run_script("--stack", "node", "--stack", "python")
        with open(os.path.join(self.root, ".claude", "settings.json"), encoding="utf-8") as f:
            allow = json.load(f)["permissions"]["allow"]
        self.assertIn("Bash(npm:*)", allow)
        self.assertIn("Bash(pytest:*)", allow)

    def test_permissions_allow_and_deny(self):
        self.run_script("--allow", "Bash(npm:*)")
        self.run_script("--allow", "Bash(npm:*)")  # idempotente, sem duplicar
        perms = json.loads(self.read(".claude/settings.json"))["permissions"]
        self.assertIn("Bash(git:*)", perms["allow"])
        self.assertEqual(perms["allow"].count("Bash(npm:*)"), 1)
        self.assertIn("Bash(git push:*)", perms["deny"])
        self.run_script("--no-permissions")  # não remove o que já existe
        self.assertIn("Bash(git push:*)", json.loads(self.read(".claude/settings.json"))["permissions"]["deny"])

    def test_no_permissions_flag_on_fresh_project(self):
        os.remove(os.path.join(self.root, ".claude", "settings.json")) if os.path.exists(os.path.join(self.root, ".claude", "settings.json")) else None
        self.run_script("--no-permissions")
        perms = json.loads(self.read(".claude/settings.json"))["permissions"]
        self.assertNotIn("allow", perms)

    def test_hooks_are_written_once_and_quoted(self):
        self.run_script()
        self.run_script()
        hooks = json.loads(self.read(".claude/settings.json"))["hooks"]
        pre = hooks["PreToolUse"]
        self.assertEqual([g["matcher"] for g in pre], ["Edit|Write|MultiEdit|NotebookEdit", "Bash"])
        cmd = pre[0]["hooks"][0]
        self.assertEqual(cmd["type"], "command")
        self.assertIn('"$CLAUDE_PROJECT_DIR/.claude/hooks/forge_guard.py"', cmd["command"])
        self.assertEqual(len(hooks["SessionStart"]), 1)
        self.assertIn("--brief", hooks["SessionStart"][0]["hooks"][0]["command"])

    def test_no_hooks_flag_and_existing_hooks_are_kept(self):
        os.makedirs(os.path.join(self.root, ".claude"), exist_ok=True)
        with open(os.path.join(self.root, ".claude", "settings.json"), "w") as f:
            json.dump({"hooks": {"PreToolUse": [{"matcher": "Bash", "hooks": [{"type": "command", "command": "echo meu"}]}]}}, f)
        self.run_script("--no-hooks")
        self.assertEqual(len(json.loads(self.read(".claude/settings.json"))["hooks"]["PreToolUse"]), 1)
        self.run_script()
        pre = json.loads(self.read(".claude/settings.json"))["hooks"]["PreToolUse"]
        self.assertEqual(len(pre), 3)  # o do usuário + os dois do forge
        self.assertEqual(pre[0]["hooks"][0]["command"], "echo meu")

    def test_idempotent(self):
        self.run_script()
        first = {f: self.read(f) for f in ("forge.toml", "CLAUDE.md", "README.md", ".claude/settings.json")}
        self.run_script()
        self.assertEqual(first, {f: self.read(f) for f in first})

    def test_create_repos_never_overwrites(self):
        pre = os.path.join(self.tmp.name, "acme-backend")
        os.makedirs(pre)
        open(os.path.join(pre, "keep.txt"), "w").close()
        r = self.run_script("--create-repos")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertTrue(os.path.exists(os.path.join(pre, "keep.txt")))
        self.assertFalse(os.path.exists(os.path.join(pre, "CLAUDE.md")))
        fe = os.path.join(self.tmp.name, "acme-frontend")
        for f in ("CLAUDE.md", "README.md", ".gitignore", ".env.example", ".git"):
            self.assertTrue(os.path.exists(os.path.join(fe, f)), f)
        with open(os.path.join(fe, "CLAUDE.md"), encoding="utf-8") as f:
            content = f.read()
        self.assertNotIn("{X}", content)
        with open(os.path.join(fe, ".gitignore"), encoding="utf-8") as f:
            self.assertIn("__pycache__/", f.read())
        self.assertIn("../acme-docs", content)

    def test_rejects_bad_name(self):
        r = subprocess.run([sys.executable, SCRIPT, "--project-root", self.root, "--name", "Meu Projeto"], capture_output=True, text=True)
        self.assertNotEqual(r.returncode, 0)

    def test_dry_run_changes_nothing(self):
        before = self.read("forge.toml")
        self.run_script("--dry-run", "--create-repos")
        self.assertEqual(before, self.read("forge.toml"))
        self.assertFalse(os.path.exists(os.path.join(self.tmp.name, "acme-frontend")))


if __name__ == "__main__":
    unittest.main()
