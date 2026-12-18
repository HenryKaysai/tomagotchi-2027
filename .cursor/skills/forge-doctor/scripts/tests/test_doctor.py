import json, os, subprocess, sys, tempfile, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPT = os.path.normpath(os.path.join(HERE, "..", "doctor.py"))


class Doctor(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = os.path.join(self.tmp.name, "acme-docs")
        os.makedirs(self.root)

    def tearDown(self):
        self.tmp.cleanup()

    def w(self, rel, text):
        p = os.path.join(self.root, rel)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w", encoding="utf-8") as f:
            f.write(text)

    def run_doctor(self):
        r = subprocess.run([sys.executable, SCRIPT, "--project-root", self.root, "--json"], capture_output=True, text=True)
        return r.returncode, json.loads(r.stdout)

    def levels(self, res, word):
        return [x["nivel"] for x in res if word in x["item"]]

    def test_empty_project_has_errors(self):
        code, res = self.run_doctor()
        self.assertEqual(code, 1)
        self.assertIn("erro", self.levels(res, "forge.toml"))

    def test_missing_sibling_repo_is_error_and_present_one_is_ok(self):
        self.w("forge.toml", '[[repos]]\nid = "backend"\nname = "acme-backend"\n[[repos]]\nid = "frontend"\nname = "acme-frontend"\n')
        be = os.path.join(self.tmp.name, "acme-backend")
        os.makedirs(os.path.join(be, ".git"))
        with open(os.path.join(be, "CLAUDE.md"), "w") as f:
            f.write("x")
        code, res = self.run_doctor()
        self.assertEqual(self.levels(res, "repositório acme-backend"), ["ok"])
        self.assertEqual(self.levels(res, "acme-frontend não existe"), ["erro"])

    def test_settings_checks(self):
        self.w("forge.toml", '[[repos]]\nid = "backend"\nname = "acme-backend"\n')
        self.w(".claude/settings.json", json.dumps({"permissions": {"additionalDirectories": [], "allow": ["Bash(git:*)"], "deny": []}, "hooks": {}}))
        _, res = self.run_doctor()
        self.assertEqual(self.levels(res, "additionalDirectories sem"), ["erro"])
        self.assertEqual(self.levels(res, "sem deny"), ["aviso"])
        self.assertEqual(self.levels(res, "hook de guard rail não ligado"), ["aviso"])



class Sections(Doctor):
    def test_missing_template_sections_are_a_warning(self):
        import shutil
        skills = os.path.normpath(os.path.join(HERE, "..", "..", ".."))
        dst = os.path.join(self.root, ".claude", "skills", "forge-upgrade", "scripts")
        os.makedirs(dst)
        shutil.copy(os.path.join(skills, "forge-upgrade", "scripts", "upgrade.py"), dst)
        self.w(".claude/skills/forge-discovery/assets/forge.toml", '[project]\nname = "x"\n\n[design]\ntool = "open-pencil"\n')
        self.w("forge.toml", '[project]\nname = "acme"\n')
        _, res = self.run_doctor()
        self.assertEqual(self.levels(res, "seções novas"), ["aviso"])
        self.w("forge.toml", '[project]\nname = "acme"\n[design]\ntool = "open-pencil"\n')
        _, res = self.run_doctor()
        self.assertEqual(self.levels(res, "seções do template"), ["ok"])


class InsideRepo(Doctor):
    def test_repo_with_path_inside_docs_needs_no_own_git_nor_additional_directory(self):
        self.w("forge.toml", '[project]\nname = "jogo"\n[[repos]]\nid = "jogo"\nname = "jogo"\npath = "game"\ntracks = ["jogo"]\n')
        _, res = self.run_doctor()
        self.assertEqual(self.levels(res, "repositório jogo não existe em game"), ["erro"])
        self.w("game/CLAUDE.md", "# jogo\n")
        self.w(".claude/settings.json", '{"permissions": {"additionalDirectories": [], "allow": ["Bash(git:*)", "Bash(python3:*)"], "deny": ["Bash(git push:*)"]}}')
        _, res = self.run_doctor()
        self.assertEqual(self.levels(res, "repositório jogo"), ["ok"])
        self.assertEqual(self.levels(res, "additionalDirectories"), ["ok"])


class Kanban(Doctor):
    def test_kanban_binary_missing_wrong_and_right_version(self):
        import stat
        self.w("forge.toml", '[project]\nname = "acme"\n[kanban]\nversion = "0.1.0"\ninstall = "cargo install forge-kanban"\n')
        bindir = os.path.join(self.tmp.name, "bin")
        os.makedirs(bindir)
        env = dict(os.environ, PATH=bindir + os.pathsep + "/usr/bin:/bin", HOME=self.tmp.name)  # sem o ~/.config real
        env.pop("FORGE_KANBAN_BOARDS", None)
        run = lambda: json.loads(subprocess.run([sys.executable, SCRIPT, "--project-root", self.root, "--json"], capture_output=True, text=True, env=env).stdout)
        self.assertEqual(self.levels(run(), "forge-kanban não instalado"), ["aviso"])
        fake = os.path.join(bindir, "forge-kanban")
        for ver, word in (("0.0.9", "fixado 0.1.0"), ("0.1.0", "forge-kanban 0.1.0")):
            with open(fake, "w") as f:
                f.write(f"#!/bin/sh\necho forge-kanban {ver}\n")
            os.chmod(fake, os.stat(fake).st_mode | stat.S_IEXEC)
            self.assertEqual(self.levels(run(), word), ["aviso" if ver != "0.1.0" else "ok"])
        res = run()
        self.assertEqual(self.levels(res, "AGENTS.md sem o bloco"), ["aviso"])
        self.assertEqual(self.levels(res, "repositório central do painel não configurado"), ["aviso"])
        central = os.path.join(self.tmp.name, "central")
        os.makedirs(central)
        subprocess.run(["git", "-C", self.root, "init", "-q"], check=True)
        subprocess.run(["git", "-C", self.root, "remote", "add", "origin", "git@github.com:acme/acme-docs.git"], check=True)
        self.w("AGENTS.md", "## Tasks (forge-kanban)\n")
        env["FORGE_KANBAN_BOARDS"] = central
        self.assertEqual(self.levels(run(), "não inscrito no painel"), ["aviso"])
        with open(os.path.join(central, "projects.toml"), "w") as f:
            f.write('[[project]]\nname = "acme"\nrepo = "git@github.com:acme/acme-docs.git"\nbranch = "auto"\n')
        res = run()
        self.assertEqual(self.levels(res, "inscrito no painel"), ["ok"])
        self.assertEqual(self.levels(res, "AGENTS.md ensina"), ["ok"])

    def test_tests_section_checks_priority_workers_and_db_container(self):
        base = '[project]\nname = "acme"\n[[repos]]\nid = "backend"\nname = "acme-backend"\n'
        self.w("forge.toml", base)
        self.assertEqual(self.levels(self.run_doctor()[1], "[tests]"), [])  # sem a seção: nada a dizer
        self.w("forge.toml", base + '[tests]\nnice = ""\nmax_workers = 0\n')
        self.assertEqual(self.levels(self.run_doctor()[1], "[tests]"), ["ok"])  # sem suíte com banco: comportamento de antes
        self.w("forge.toml", base + '[tests]\nnice = ""\nmax_workers = 2\n[tests.backend]\ndb = "run-db"\ndb_compose = "compose.test.yml:db"\n')
        os.makedirs(os.path.join(self.tmp.name, "acme-backend"))
        with open(os.path.join(self.tmp.name, "acme-backend", "compose.test.yml"), "w") as f:
            f.write("services:\n  db:\n    image: x\n    mem_limit: 1g\n  api:\n    cpus: 2\n")
        res = self.run_doctor()[1]
        self.assertEqual(self.levels(res, "nice vazio"), ["aviso"])
        self.assertEqual(self.levels(res, "nenhum comando usa"), ["aviso"])
        self.assertEqual(self.levels(res, "sem limite de CPU"), ["aviso"])
        self.w("forge.toml", base + '[tests]\nnice = "nice -n 10"\nmax_workers = 2\n[tests.backend]\ndb = "run-db -j {workers}"\ndb_compose = "compose.test.yml:db"\n')
        with open(os.path.join(self.tmp.name, "acme-backend", "compose.test.yml"), "w") as f:
            f.write("services:\n  db:\n    image: x\n    deploy:\n      resources:\n        limits:\n          cpus: '2'\n          memory: 1g\n")
        res = self.run_doctor()[1]
        self.assertEqual(self.levels(res, "prioridade baixa"), ["ok"])
        self.assertEqual(self.levels(res, "paralelismo dos testes limitado"), ["ok"])
        self.assertEqual(self.levels(res, "com limite de CPU e memória"), ["ok"])

    def test_warns_when_tests_run_outside_suite(self):
        base = '[project]\nname = "acme"\n[[repos]]\nid = "backend"\nname = "acme-backend"\n[[repos]]\nid = "frontend"\nname = "acme-frontend"\n'
        self.w("forge.toml", base)
        res = self.run_doctor()[1]
        self.assertEqual(self.levels(res, "fora do suite.py em: backend, frontend"), ["aviso"])
        self.w("forge.toml", base + '[tests]\n[tests.backend]\nfocused = "pytest {filter}"\n[tests.frontend]\nfast = "npm test"\n')
        res = self.run_doctor()[1]
        self.assertEqual(self.levels(res, "pelo suite.py"), ["ok"])

class Sizes(Doctor):
    def test_warns_on_big_context_files(self):
        self.w("forge.toml", '[project]\nname = "acme"\n[[repos]]\nid = "backend"\nname = "acme-backend"\n')
        self.w("CLAUDE.md", "x" * 7000)
        self.w("docs/lacunas.md", "| LAC-001 | a |\n")
        os.makedirs(os.path.join(self.tmp.name, "acme-backend"))
        with open(os.path.join(self.tmp.name, "acme-backend", "CLAUDE.md"), "w") as f:
            f.write("y" * 8000)
        res = self.run_doctor()[1]
        self.assertEqual(self.levels(res, "CLAUDE.md tem 6.8 KB"), ["aviso"])
        self.assertEqual(self.levels(res, "acme-backend/CLAUDE.md tem 7.8 KB"), ["aviso"])
        self.assertEqual(self.levels(res, "lacunas.md tem"), [])
        self.w("CLAUDE.md", "curto")
        with open(os.path.join(self.tmp.name, "acme-backend", "CLAUDE.md"), "w") as f:
            f.write("curto")
        self.assertEqual(self.levels(self.run_doctor()[1], "dentro do tamanho"), ["ok"])


if __name__ == "__main__":
    unittest.main()
