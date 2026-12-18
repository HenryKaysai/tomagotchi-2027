import json, os, subprocess, sys, tempfile, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPT = os.path.normpath(os.path.join(HERE, "..", "forge_guard.py"))
ENV = dict(os.environ, GIT_AUTHOR_NAME="t", GIT_AUTHOR_EMAIL="t@t", GIT_COMMITTER_NAME="t", GIT_COMMITTER_EMAIL="t@t")
for k in ("FORGE_GUARD", "CLAUDE_PROJECT_DIR"):
    ENV.pop(k, None)


class Guard(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = os.path.join(self.tmp.name, "acme-docs")
        self.w("forge.toml", '[project]\nname = "acme"\n')
        self.w("decisions/ADR-001-stack.md", "# ADR-001\n\n> **Tipo:** x · **Status:** Aceito (01/11/2026)\n")
        self.w("decisions/ADR-002-x.md", "# ADR-002\n\n> **Tipo:** x · **Status:** Proposto\n")
        self.w("sprints/S01/README.md", "# S01\n\n> **Status:** aprovada · **Contrato:** [contrato.md](contrato.md) (fechado)\n")
        self.w("sprints/S01/contrato.md", "# contrato\n")
        self.w("sprints/S02/README.md", "# S02\n\n> **Status:** planejada · **Contrato:** [c.md](c.md) (rascunho)\n")
        self.w("sprints/S02/contrato.md", "# rascunho\n")
        self.w("tools/sync-skills.py", "")
        subprocess.run(["git", "init", "-q", "-b", "main"], cwd=self.root, check=True)

    def tearDown(self):
        self.tmp.cleanup()

    def w(self, rel, text):
        p = os.path.join(self.root, rel)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w", encoding="utf-8") as f:
            f.write(text)

    def hook(self, tool, tool_input, env=None, cwd=None):
        data = {"tool_name": tool, "tool_input": tool_input, "cwd": cwd or self.root, "hook_event_name": "PreToolUse"}
        r = subprocess.run([sys.executable, SCRIPT], input=json.dumps(data), capture_output=True, text=True, env=dict(ENV, **(env or {})), cwd=self.root)
        return r.returncode, r.stderr

    def edit(self, rel, **kw):
        return self.hook("Edit", dict({"file_path": os.path.join(self.root, rel)}, **kw))

    def test_accepted_adr_cannot_be_edited_but_can_be_superseded(self):
        code, err = self.edit("decisions/ADR-001-stack.md", old_string="x", new_string="y")
        self.assertEqual(code, 2)
        self.assertIn("ADR aceita não se edita", err)
        self.assertEqual(self.edit("decisions/ADR-001-stack.md", old_string="Aceito", new_string="Substituído por ADR-003")[0], 0)
        self.assertEqual(self.hook("Write", {"file_path": os.path.join(self.root, "decisions/ADR-001-stack.md"), "content": "novo"})[0], 2)
        self.assertEqual(self.edit("decisions/ADR-002-x.md", old_string="a", new_string="b")[0], 0)  # proposta pode
        self.assertEqual(self.hook("Write", {"file_path": os.path.join(self.root, "decisions/ADR-009-novo.md"), "content": "x"})[0], 0)  # nova pode

    def test_closed_contract_is_protected_until_user_authorizes(self):
        self.assertEqual(self.edit("sprints/S01/contrato.md", old_string="a", new_string="b")[0], 2)
        self.assertEqual(self.edit("sprints/S02/contrato.md", old_string="a", new_string="b")[0], 0)  # rascunho pode
        self.w("_bmad-output/forge/allow-contract-edit", "")  # criado pelo usuário
        self.assertEqual(self.edit("sprints/S01/contrato.md", old_string="a", new_string="b")[0], 0)

    def test_closed_contract_accepts_only_an_addendum(self):
        c = "sprints/S01/contrato.md"
        old = "# contrato\n\n## Rotas\nGET /a\n"
        self.w(c, old)
        write = lambda t: self.hook("Write", {"file_path": os.path.join(self.root, c), "content": t})[0]
        self.assertEqual(write(old + "\n## Adendos\n- S01-BE-01: GET /b\n"), 0)
        self.assertEqual(self.edit(c, old_string="GET /a\n", new_string="GET /a\n\n## Adendo (S01-BE-01)\nGET /b\n")[0], 0)
        self.assertEqual(write(old + "GET /b\n"), 2)  # fora da seção
        self.assertEqual(write(old + "\n## Adendos\nx\n\n## Rotas novas\ny\n"), 2)
        self.assertEqual(write(old.replace("/a", "/z") + "\n## Adendos\nx\n"), 2)  # mudou o que estava escrito
        self.w(c, old + "\n## Adendos\n- um\n")
        self.assertEqual(write(old + "\n## Adendos\n- um\n- dois\n"), 0)
        self.assertEqual(write(old + "\n## Adendos\n- outro\n"), 2)

    def test_agent_cannot_create_authorization_files(self):
        code, err = self.hook("Write", {"file_path": os.path.join(self.root, "_bmad-output/forge/allow-contract-edit"), "content": ""})
        self.assertEqual(code, 2)
        self.assertIn("do usuário", err)

    def test_env_files_and_mirrors(self):
        self.assertEqual(self.hook("Write", {"file_path": os.path.join(self.root, "../acme-backend/.env"), "content": "X=1"})[0], 2)
        self.assertEqual(self.hook("Write", {"file_path": os.path.join(self.root, ".env.example"), "content": "X="})[0], 0)
        code, err = self.edit(".agents/skills/forge-x/SKILL.md", old_string="a", new_string="b")
        self.assertEqual(code, 2)
        self.assertIn("sync-skills", err)
        self.assertEqual(self.edit(".claude/skills/forge-x/SKILL.md", old_string="a", new_string="b")[0], 0)

    def test_bash_no_verify_and_force_push(self):
        for cmd in ('git commit --no-verify -m "x"', 'git commit -m "x" -n', "git push --force origin feat/x", "git push -f"):
            self.assertEqual(self.hook("Bash", {"command": cmd})[0], 2, cmd)
        self.assertEqual(self.hook("Bash", {"command": 'git commit -m "feat: x"'})[0], 0)  # sem sprint em execução

    def test_commit_on_main_blocked_only_while_sprint_runs(self):
        self.assertEqual(self.hook("Bash", {"command": 'git commit -m "x"'})[0], 0)
        self.w("sprints/S01/README.md", "# S01\n\n> **Status:** em execução · **Contrato:** [c](c.md) (fechado)\n")
        code, err = self.hook("Bash", {"command": 'git commit -m "x"'})
        self.assertEqual(code, 2)
        self.assertIn("branch protegida `main`", err)
        subprocess.run(["git", "checkout", "-q", "-b", "feat/S01-docs"], cwd=self.root, check=True)
        self.assertEqual(self.hook("Bash", {"command": 'git commit -m "x"'})[0], 0)  # branch da trilha pode

    def test_commit_in_sibling_repo_uses_that_repos_branch(self):
        self.w("sprints/S01/README.md", "# S01\n\n> **Status:** em execução\n")
        sib = os.path.join(self.tmp.name, "acme-backend")
        os.makedirs(sib)
        subprocess.run(["git", "init", "-q", "-b", "main"], cwd=sib, check=True)
        self.assertEqual(self.hook("Bash", {"command": f'git -C "{sib}" commit -m "x"'})[0], 2)
        subprocess.run(["git", "checkout", "-q", "-b", "feat/S01-backend"], cwd=sib, check=True)
        self.assertEqual(self.hook("Bash", {"command": f'git -C "{sib}" commit -m "x"'})[0], 0)

    def test_direct_test_runner_blocked_only_when_tests_cover_it_and_sprint_runs(self):
        self.w("forge.toml", '[project]\nname = "acme"\n[tests.backend]\nfocused = "dotnet test --filter {filter}"\nfast = "dotnet test"\n')
        cmd = {"command": "dotnet test ../acme-backend --filter Agenda"}
        self.assertEqual(self.hook("Bash", cmd)[0], 0)  # sem sprint em execução
        self.w("sprints/S01/README.md", "# S01\n\n> **Status:** em execução\n")
        code, err = self.hook("Bash", cmd)
        self.assertEqual(code, 2)
        self.assertIn("suite.py --repo <id> focused", err)
        for ok in ("python3 .claude/skills/forge-run/scripts/suite.py --repo backend focused --filter Agenda", "npm test", "dotnet build"):
            self.assertEqual(self.hook("Bash", {"command": ok})[0], 0, ok)  # suite.py, ou executor que o [tests] não cobre
        self.w("_bmad-output/forge/allow-direct-tests", "")
        self.assertEqual(self.hook("Bash", cmd)[0], 0)

    def test_off_switch_and_fail_open(self):
        self.assertEqual(self.edit("decisions/ADR-001-stack.md", old_string="x", new_string="y")[0], 2)
        self.assertEqual(self.hook("Edit", {"file_path": os.path.join(self.root, "decisions/ADR-001-stack.md"), "old_string": "x", "new_string": "y"},
                                   env={"FORGE_GUARD": "off"})[0], 0)
        r = subprocess.run([sys.executable, SCRIPT], input="isto não é json", capture_output=True, text=True, env=ENV)
        self.assertEqual(r.returncode, 0)  # falha aberta

    def test_other_tools_and_outside_project_are_ignored(self):
        self.assertEqual(self.hook("Read", {"file_path": os.path.join(self.root, "decisions/ADR-001-stack.md")})[0], 0)
        with tempfile.TemporaryDirectory() as other:
            data = {"tool_name": "Edit", "tool_input": {"file_path": os.path.join(other, "decisions", "ADR-001-x.md")}, "cwd": other}
            r = subprocess.run([sys.executable, SCRIPT], input=json.dumps(data), capture_output=True, text=True, env=ENV, cwd=other)
            self.assertEqual(r.returncode, 0)


if __name__ == "__main__":
    unittest.main()
