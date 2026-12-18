import json, os, subprocess, sys, tempfile, unittest

SCRIPT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "upgrade.py"))


class Upgrade(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.tpl = os.path.join(self.tmp.name, "tpl")
        self.prj = os.path.join(self.tmp.name, "prj")
        self.w(self.tpl, ".claude/skills/forge-x/SKILL.md", "v1")
        self.w(self.tpl, "tools/a.py", "a1")
        self.w(self.prj, ".claude/skills/forge-x/SKILL.md", "v1")
        self.w(self.prj, "forge.toml", "meu")
        self.w(self.tpl, "forge.toml", "do-template")

    def tearDown(self):
        self.tmp.cleanup()

    def w(self, root, rel, text):
        p = os.path.join(root, rel)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w") as f:
            f.write(text)

    def r(self, *extra):
        out = subprocess.run([sys.executable, SCRIPT, "--template", self.tpl, "--project-root", self.prj, "--json", *extra], capture_output=True, text=True)
        self.assertEqual(out.returncode, 0, out.stderr)
        return json.loads(out.stdout)

    def read(self, root, rel):
        with open(os.path.join(root, rel)) as f:
            return f.read()

    def test_dry_run_changes_nothing(self):
        d = self.r()
        self.assertEqual(d["novos"], ["tools/a.py"])
        self.assertFalse(os.path.exists(os.path.join(self.prj, "tools/a.py")))

    def test_apply_copies_owned_and_never_touches_project_files(self):
        self.w(self.tpl, ".claude/skills/forge-x/SKILL.md", "v2")
        self.r("--apply")
        self.assertEqual(self.read(self.prj, ".claude/skills/forge-x/SKILL.md"), "v2")
        self.assertEqual(self.read(self.prj, "tools/a.py"), "a1")
        self.assertEqual(self.read(self.prj, "forge.toml"), "meu")

    def test_locally_modified_file_is_skipped_until_force(self):
        self.r("--apply")  # grava o manifesto
        self.w(self.prj, ".claude/skills/forge-x/SKILL.md", "meu-ajuste")
        self.w(self.tpl, ".claude/skills/forge-x/SKILL.md", "v2")
        d = self.r("--apply")
        self.assertEqual(d["alterados_localmente"], [".claude/skills/forge-x/SKILL.md"])
        self.assertEqual(self.read(self.prj, ".claude/skills/forge-x/SKILL.md"), "meu-ajuste")
        self.r("--apply", "--force")
        self.assertEqual(self.read(self.prj, ".claude/skills/forge-x/SKILL.md"), "v2")

    def test_prune_removes_only_files_the_template_dropped(self):
        self.r("--apply")
        self.w(self.prj, "tools/minha.py", "meu")  # nunca esteve no manifesto
        os.remove(os.path.join(self.tpl, "tools/a.py"))
        d = self.r("--apply", "--prune")
        self.assertEqual(d["removidos_no_template"], ["tools/a.py"])
        self.assertFalse(os.path.exists(os.path.join(self.prj, "tools/a.py")))
        self.assertTrue(os.path.exists(os.path.join(self.prj, "tools/minha.py")))

    def test_prune_removes_folders_left_empty(self):
        self.w(self.tpl, ".claude/skills/forge-old/SKILL.md", "x")
        self.w(self.tpl, ".claude/skills/forge-old/assets/a.md", "y")
        self.r("--apply")
        os.remove(os.path.join(self.tpl, ".claude/skills/forge-old/SKILL.md"))
        os.remove(os.path.join(self.tpl, ".claude/skills/forge-old/assets/a.md"))
        os.rmdir(os.path.join(self.tpl, ".claude/skills/forge-old/assets"))
        os.rmdir(os.path.join(self.tpl, ".claude/skills/forge-old"))
        self.r("--apply", "--prune")
        self.assertFalse(os.path.exists(os.path.join(self.prj, ".claude/skills/forge-old")))
        self.assertTrue(os.path.isdir(os.path.join(self.prj, ".claude/skills")))

    def test_excluded_paths_are_remembered(self):
        self.r("--apply", "--exclude", "tools/")
        self.assertFalse(os.path.exists(os.path.join(self.prj, "tools/a.py")))
        self.w(self.tpl, "tools/b.py", "b")
        d = self.r("--apply")  # sem --exclude: vem do manifesto
        self.assertNotIn("tools/b.py", d["novos"])
        self.assertEqual(d["excluidos"], ["tools/"])

    def test_project_files_in_shared_folders_are_never_reported_as_removed(self):
        self.w(self.prj, "docs/processo/meu-guia.md", "do projeto")
        self.r("--apply")
        d = self.r()
        self.assertEqual(d["removidos_no_template"], [])
        self.r("--apply", "--prune")
        self.assertTrue(os.path.exists(os.path.join(self.prj, "docs/processo/meu-guia.md")))

    def test_reports_versions(self):
        self.w(self.tpl, ".claude/forge-version", "0.2.0\n")
        self.w(self.prj, ".claude/forge-version", "0.1.0\n")
        d = self.r()
        self.assertEqual((d["versao_projeto"], d["versao_template"]), ("0.1.0", "0.2.0"))
        d = self.r("--apply")
        self.assertEqual(d["versao_projeto"], "0.1.0")
        self.assertEqual(self.read(self.prj, ".claude/forge-version").strip(), "0.2.0")

    def test_rejects_non_template(self):
        out = subprocess.run([sys.executable, SCRIPT, "--template", self.tmp.name, "--project-root", self.prj], capture_output=True, text=True)
        self.assertNotEqual(out.returncode, 0)



class ForgeTomlSections(Upgrade):
    TPL = ('[project]\nname = "x"\n\n[[repos]]\nid = "backend"\n\n[sprint]\ntracks = ["docs"]\n\n'
           '[design]\ntool = "open-pencil"   # ferramenta\nversion = "0.16.0"\n\n[ux]\nmode = "auto"\n')

    def test_reports_then_appends_only_missing_sections(self):
        self.w(self.tpl, ".claude/skills/forge-discovery/assets/forge.toml", self.TPL)
        mine = '[project]\nname = "meu"\n\n[sprint]\ntracks = ["docs", "backend"]\n\n[ux]\nmode = "nunca"\n'
        self.w(self.prj, "forge.toml", mine)
        r = subprocess.run([sys.executable, SCRIPT, "--template", self.tpl, "--project-root", self.prj, "--json"], capture_output=True, text=True)
        self.assertEqual(json.loads(r.stdout)["secoes_faltando"], ["design"])
        self.assertEqual(open(os.path.join(self.prj, "forge.toml")).read(), mine)  # sem --forge-toml nada muda
        r = subprocess.run([sys.executable, SCRIPT, "--template", self.tpl, "--project-root", self.prj, "--forge-toml", "--json"], capture_output=True, text=True)
        out = json.loads(r.stdout)
        self.assertEqual((out["secoes_acrescentadas"], out["secoes_faltando"]), (["design"], []))
        import tomllib
        cfg = tomllib.loads(open(os.path.join(self.prj, "forge.toml")).read())
        self.assertEqual((cfg["design"]["tool"], cfg["ux"]["mode"], cfg["project"]["name"], cfg["sprint"]["tracks"]), ("open-pencil", "nunca", "meu", ["docs", "backend"]))
        self.assertNotIn("repos", cfg)


class TomlKeys(Upgrade):
    TPL2 = ('[project]\nname = "x"\n\n[run]\nauto_push = false\nisolate_tasks = "sempre" # novo padrão\nslice = "trilha"   # fatias\n\n'
            '[review]\nauto_max_lines = 120\nfull_review = "lote"\n\n[tests]\nnice = ""\n')

    def test_missing_keys_and_old_defaults(self):
        self.w(self.tpl, ".claude/skills/forge-discovery/assets/forge.toml", self.TPL2)
        mine = ('[project]\nname = "meu"\n\n[run]\nauto_push = true\nisolate_tasks = "auto"\n\n[review]\nauto_max_lines = 40   # meu comentário\n\n'
                '[tests]\nnice = "nice -n 10"\n[tests.backend]\nfocused = "pytest {filter}"\n')
        self.w(self.prj, "forge.toml", mine)
        out = self.r()
        self.assertEqual(out["chaves_faltando"], ["run.slice", "review.full_review"])
        self.assertEqual({d["chave"] for d in out["padroes_antigos"]}, {"run.isolate_tasks", "review.auto_max_lines"})
        self.assertEqual(self.read(self.prj, "forge.toml"), mine)
        out = self.r("--forge-toml")
        self.assertEqual((out["chaves_acrescentadas"], out["chaves_faltando"]), (["run.slice", "review.full_review"], []))
        import tomllib
        cfg = tomllib.loads(self.read(self.prj, "forge.toml"))
        self.assertEqual((cfg["run"]["slice"], cfg["run"]["auto_push"], cfg["review"]["full_review"], cfg["tests"]["backend"]["focused"]),
                         ("trilha", True, "lote", "pytest {filter}"))
        self.assertEqual(cfg["run"]["isolate_tasks"], "auto")  # sem --novos-padroes, valor existente não muda
        out = self.r("--novos-padroes")
        cfg = tomllib.loads(self.read(self.prj, "forge.toml"))
        self.assertEqual((cfg["run"]["isolate_tasks"], cfg["review"]["auto_max_lines"]), ("sempre", 120))
        self.assertIn("# meu comentário", self.read(self.prj, "forge.toml"))
        self.assertEqual(out["padroes_antigos"], [])


    def test_kanban_pin_is_an_old_default(self):
        install = "CARGO_NET_GIT_FETCH_WITH_CLI=true cargo install --git ssh://git@github.com/forgewind/forge-kanban --tag v{} --locked"
        self.w(self.tpl, ".claude/skills/forge-discovery/assets/forge.toml",
               f'[project]\nname = "x"\n\n[kanban]\nversion = "0.12.0"\ninstall = "{install.format("0.12.0")}"\nboards_repo = ""\n')
        self.w(self.prj, "forge.toml",
               f'[project]\nname = "meu"\n\n[kanban]\nversion = "0.11.0"          # fixado\ninstall = "{install.format("0.11.0")}"   # chave SSH\nboards_repo = "../k"\n')
        out = self.r()
        self.assertEqual({d["chave"] for d in out["padroes_antigos"]}, {"kanban.version", "kanban.install"})
        self.r("--novos-padroes")
        import tomllib
        text = self.read(self.prj, "forge.toml")
        cfg = tomllib.loads(text)
        self.assertEqual((cfg["kanban"]["version"], cfg["kanban"]["install"], cfg["kanban"]["boards_repo"]),
                         ("0.12.0", install.format("0.12.0"), "../k"))
        self.assertIn("# fixado", text)
        self.assertIn("# chave SSH", text)

class KanbanConnect(Upgrade):
    def test_agents_block_is_added_once_and_register_hint_without_binary(self):
        self.w(self.tpl, "AGENTS.md", "# Agentes\n\nLeia o CLAUDE.md.\n\n## Tasks (forge-kanban)\n- forge-kanban next\n")
        self.w(self.prj, "AGENTS.md", "# Regras do projeto\n")
        env = dict(os.environ, PATH="/usr/bin:/bin")
        r = lambda *x: json.loads(subprocess.run([sys.executable, SCRIPT, "--template", self.tpl, "--project-root", self.prj, "--json", *x],
                                                  capture_output=True, text=True, env=env).stdout)
        out = r("--apply")
        text = self.read(self.prj, "AGENTS.md")
        self.assertIn("# Regras do projeto", text)
        self.assertIn("<!-- forge:kanban -->\n## Tasks (forge-kanban)", text)
        self.assertTrue(any("não instalado" in m for m in out["kanban"]))
        r("--apply")
        self.assertEqual(self.read(self.prj, "AGENTS.md").count("## Tasks (forge-kanban)"), 1)
        os.remove(os.path.join(self.prj, "AGENTS.md"))
        r("--apply")
        self.assertIn("Leia o CLAUDE.md", self.read(self.prj, "AGENTS.md"))
        self.assertEqual(r("--sem-kanban")["kanban"], [])


    def test_installed_binary_registers_the_project_and_writes_the_board(self):
        import stat
        bindir = os.path.join(self.tmp.name, "bin")
        os.makedirs(bindir)
        log = os.path.join(self.tmp.name, "calls.log")
        fake = os.path.join(bindir, "forge-kanban")
        with open(fake, "w") as f:
            f.write(f"#!/bin/sh\necho \"$@\" >> {log}\necho \"acme registrado em /x/projects.toml\"\n")
        os.chmod(fake, os.stat(fake).st_mode | stat.S_IEXEC)
        self.w(self.tpl, "AGENTS.md", "## Tasks (forge-kanban)\n")
        os.makedirs(os.path.join(self.prj, "sprints", "S01"))
        env = dict(os.environ, PATH=bindir + os.pathsep + "/usr/bin:/bin")
        out = json.loads(subprocess.run([sys.executable, SCRIPT, "--template", self.tpl, "--project-root", self.prj, "--json", "--apply"],
                                        capture_output=True, text=True, env=env).stdout)
        self.assertIn("painel: acme registrado em /x/projects.toml", out["kanban"])
        self.assertEqual(open(log).read().splitlines(), ["register --commit", "board --write"])

    def test_missing_hooks_are_listed_and_added_only_with_the_flag(self):
        src = os.path.join(os.path.dirname(SCRIPT), "..", "..", "forge-bootstrap", "scripts", "personalize.py")
        self.w(self.tpl, ".claude/skills/forge-bootstrap/scripts/personalize.py", self.read("", os.path.normpath(src)))
        self.w(self.tpl, ".claude/hooks/forge_grep.py", "")
        mine = {"type": "command", "command": "echo meu"}
        self.w(self.prj, ".claude/settings.json", json.dumps({"permissions": {"allow": ["Bash(git:*)"]}, "hooks": {"PreToolUse": [{"matcher": "Bash", "hooks": [mine]}]}}))
        before = self.read(self.prj, ".claude/settings.json")
        self.assertTrue(any("forge_grep.py" in h for h in self.r("--hooks")["hooks_faltando"]))  # arquivo do hook ainda não copiado
        self.r("--apply")
        self.assertEqual(self.read(self.prj, ".claude/settings.json"), before)
        self.assertEqual(self.r("--apply", "--hooks")["hooks_faltando"], [])
        st = json.loads(self.read(self.prj, ".claude/settings.json"))
        self.assertIn("forge_grep.py", json.dumps(st["hooks"]["PostToolUse"]))
        self.assertIn(mine, st["hooks"]["PreToolUse"][0]["hooks"])
        self.assertEqual(st["permissions"]["allow"], ["Bash(git:*)"])
        self.assertEqual(self.r("--hooks")["hooks_acrescentados"], [])

    def test_gitignore_gets_the_state_block_and_loses_old_lines(self):
        with open(os.path.join(self.tpl, ".gitignore"), "w", encoding="utf-8") as f:
            f.write("x/\n# forge:estado — y\n_bmad-output/*\n!_bmad-output/forge/S[0-9]*/execucao.md\n# forge:estado-fim\n")
        with open(os.path.join(self.prj, ".gitignore"), "w", encoding="utf-8") as f:
            f.write("node_modules/\n_bmad-output/forge/\n")
        self.assertTrue(self.r()["gitignore"])
        self.r("--apply")
        text = open(os.path.join(self.prj, ".gitignore"), encoding="utf-8").read()
        self.assertNotIn("_bmad-output/forge/\n", text)
        self.assertIn("node_modules/", text)
        self.assertEqual(text.count("# forge:estado-fim"), 1)
        self.assertFalse(self.r("--apply")["gitignore"])

    def test_fetches_the_template_from_git_and_refuses_an_older_one(self):
        self.w(self.tpl, ".claude/forge-version", "0.31.0\n")
        self.w(self.prj, ".claude/forge-version", "0.29.0\n")
        g = lambda *x: subprocess.run(["git", "-C", self.tpl, "-c", "user.name=t", "-c", "user.email=t@t", *x], check=True, capture_output=True)
        g("init", "-q", "-b", "main")
        g("add", "-A")
        g("commit", "-qm", "x")
        self.w(self.prj, "forge.toml", f'[template]\nrepo = "{self.tpl}"\nbranch = "main"\n')
        env = dict(os.environ, XDG_CACHE_HOME=os.path.join(self.tmp.name, "cache"))
        out = subprocess.run([sys.executable, SCRIPT, "--project-root", self.prj, "--json", "--sem-kanban"], capture_output=True, text=True, env=env)
        self.assertEqual(out.returncode, 0, out.stderr)
        d = json.loads(out.stdout)
        self.assertTrue(d["template"]["commit"])
        self.assertIn("tools/a.py", d["novos"])
        self.w(self.prj, ".claude/forge-version", "0.40.0\n")
        out = subprocess.run([sys.executable, SCRIPT, "--project-root", self.prj, "--sem-kanban"], capture_output=True, text=True, env=env)
        self.assertNotEqual(out.returncode, 0)
        self.assertIn("mais velho que o projeto", out.stderr)

    def test_everything_at_once_and_what_is_left_for_the_agent(self):
        self.w(self.tpl, "CLAUDE.md", "# x\n## Autonomia\nnada trava; atrás de ENFORCE_COMPLIANCE\n")
        self.w(self.prj, "CLAUDE.md", "# meu\n## Outra\nregras do projeto\n")
        self.w(self.prj, "legado/x.md", "velho")
        self.w(self.prj, "docs/lacunas.md", "| LAC-001 | x | aberta |\n")
        self.w(self.prj, ".claude/skills/forge-x/SKILL.md", "mexido")  # sem manifesto: tratado como do template
        d = self.r("--tudo", "--sem-kanban")
        self.assertEqual(self.read(self.prj, "tools/a.py"), "a1")
        todo = " | ".join(d["agente_deve"])
        self.assertIn("ENFORCE_COMPLIANCE", todo)
        self.assertIn("git rm -r legado", todo)
        self.assertIn("/forge-purge", todo)
        self.assertIn("chore/forge-upgrade", todo)
        self.w(self.prj, "design/exports/tela.png", "x")  # telas exportadas não são resto do OpenPencil
        self.assertNotIn("OpenPencil", " | ".join(self.r()["agente_deve"]))
        self.w(self.prj, "design/telas/agenda.pen", "x")
        self.assertIn("OpenPencil", " | ".join(self.r()["agente_deve"]))
        self.w(self.prj, "docs/regras/autonomia.md", "ENFORCE_COMPLIANCE\n")  # regra movida para docs/regras também conta
        self.assertNotIn("ENFORCE_COMPLIANCE", " | ".join(self.r()["agente_deve"]))

    def test_old_call_limit_is_an_old_default(self):
        self.w(self.tpl, ".claude/skills/forge-discovery/assets/forge.toml", "[run]\nsubagent_max_calls = 40\n")
        self.w(self.prj, "forge.toml", "[run]\nsubagent_max_calls = 60  # teto\n")
        self.assertEqual(self.r()["padroes_antigos"][0]["novo"], 40)
        self.r("--novos-padroes")
        self.assertIn("subagent_max_calls = 40  # teto", self.read(self.prj, "forge.toml"))


if __name__ == "__main__":
    unittest.main()
