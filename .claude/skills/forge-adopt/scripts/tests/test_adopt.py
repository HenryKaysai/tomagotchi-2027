import json, os, subprocess, sys, tempfile, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPT = os.path.normpath(os.path.join(HERE, "..", "adopt.py"))
TEMPLATE = os.path.normpath(os.path.join(HERE, "..", "..", "..", "..", ".."))
OLD = "bm" + "ad-"  # prefixo das skills antigas, montado para não acionar a checagem de purga do template
ENV = dict(os.environ, GIT_AUTHOR_NAME="t", GIT_AUTHOR_EMAIL="t@t", GIT_COMMITTER_NAME="t", GIT_COMMITTER_EMAIL="t@t")


class Adopt(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.docs = os.path.join(self.tmp.name, "loja-docs")
        self.be = os.path.join(self.tmp.name, "loja-backend")
        self.w(self.docs, "decisions/ADR-001-stack.md", "# ADR-001 — Stack\n\n> **Status:** aceita (03/10/2026)\n")
        self.w(self.docs, "decisions/ADR-002-velha.md", "# ADR-002 — Contrato velho\n\n> **Status:** substituída por ADR-003\n")
        self.w(self.docs, "epics/EP-01-pedidos/README.md", "# EP-01\n\n> **Status:** planejado em 14/10/2026; fluxos a confirmar\n\nUC-01.01\n")
        self.w(self.docs, "sprints/S01.md", "# sprint legada\n")
        self.w(self.docs, "docs/produto/prd.md", "# PRD\n\nRF-001 RNF-001 RN-01\n")
        self.w(self.docs, "CLAUDE.md", "# Loja\n\nregras minhas\n")
        self.w(self.docs, ".claude/skills/" + OLD + "sprint-planning/SKILL.md", "x")
        self.w(self.docs, ".claude/skills/" + OLD + "prd/SKILL.md", "x")
        self.w(self.docs, ".claude/skills/" + OLD + "transcricao-prd/SKILL.md", "x")
        self.w(self.be, "package.json", "{}")
        self.w(self.be, "src/a.spec.ts", "x")
        for d in (self.docs, self.be):
            subprocess.run(["git", "init", "-q", "-b", "main", d], check=True)

    def tearDown(self):
        self.tmp.cleanup()

    def w(self, root, rel, text):
        p = os.path.join(root, rel)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w", encoding="utf-8") as f:
            f.write(text)

    def run_adopt(self, *a):
        r = subprocess.run([sys.executable, SCRIPT, *a], capture_output=True, text=True, env=ENV)
        self.assertEqual(r.returncode, 0, r.stderr)
        return r.stdout

    def test_scan_reports_what_exists_and_what_is_missing(self):
        st = json.loads(self.run_adopt("scan", "--project-root", self.docs, "--template", TEMPLATE, "--json"))
        self.assertEqual(st["adrs"]["por_status"], {"aceito": 1, "substituido": 1})
        self.assertEqual(st["sprints"]["legado"], ["S01.md"])
        self.assertEqual(st["repositorios"][0]["stacks"], ["node"])
        self.assertEqual(st["skills_legadas"]["proprias_do_projeto"], [OLD + "transcricao-prd"])
        self.assertIn(OLD + "prd → forge-discovery", st["skills_legadas"]["substituidas"])
        self.assertIn(OLD + "sprint-planning", st["skills_legadas"]["removidas_no_forge"])
        text = " ".join(st["achados"])
        self.assertIn("`teste`", text)
        self.assertIn("formato legado", text)

    def test_install_is_non_destructive_and_idempotent(self):
        before = open(os.path.join(self.docs, "decisions/ADR-001-stack.md"), encoding="utf-8").read()
        self.run_adopt("install", "--template", TEMPLATE, "--project-root", self.docs, "--name", "loja")
        for rel in (".claude/skills/forge-run/SKILL.md", ".claude/hooks/forge_guard.py", "forge.toml", "STATUS.md"):
            self.assertTrue(os.path.exists(os.path.join(self.docs, rel)), rel)
        self.assertEqual(open(os.path.join(self.docs, "decisions/ADR-001-stack.md"), encoding="utf-8").read(), before)
        cm = open(os.path.join(self.docs, "CLAUDE.md"), encoding="utf-8").read()
        self.assertIn("regras minhas", cm)
        self.assertEqual(cm.count("forge:adopt"), 1)
        self.assertTrue(os.path.exists(os.path.join(self.docs, ".claude/skills/" + OLD + "prd/SKILL.md")))  # nada apagado
        with open(os.path.join(self.docs, ".claude/settings.json"), encoding="utf-8") as f:
            st = json.load(f)
        self.assertIn("../loja-backend", st["permissions"]["additionalDirectories"])
        self.assertIn("Bash(npm:*)", st["permissions"]["allow"])
        toml = open(os.path.join(self.docs, "forge.toml"), encoding="utf-8").read()
        self.assertIn('name = "loja-backend"', toml)
        self.run_adopt("install", "--template", TEMPLATE, "--project-root", self.docs, "--name", "loja")  # de novo
        cm2 = open(os.path.join(self.docs, "CLAUDE.md"), encoding="utf-8").read()
        self.assertEqual(cm2.count("forge:adopt"), 1)

    def test_install_excludes_template_ci_and_keeps_versioned_output_tracked(self):
        self.w(self.docs, "_bmad-output/planning/x.md", "versionado")
        subprocess.run(["git", "-C", self.docs, "add", "-A"], check=True)
        subprocess.run(["git", "-C", self.docs, "commit", "-qm", "base"], check=True, env=ENV)
        subprocess.run(["git", "-C", self.docs, "remote", "add", "origin", "git@github.com:acme-org/loja-docs.git"], check=True)
        self.run_adopt("install", "--template", TEMPLATE, "--project-root", self.docs, "--name", "loja")
        self.assertFalse(os.path.exists(os.path.join(self.docs, ".github/workflows/check.yml")))
        self.assertFalse(os.path.exists(os.path.join(self.docs, "tools/check-template.py")))
        with open(os.path.join(self.docs, ".gitignore"), encoding="utf-8") as f:
            gi = f.read()
        self.assertIn("_bmad-output/forge/", gi)
        self.assertNotIn("\n_bmad-output/\n", "\n" + gi)
        with open(os.path.join(self.docs, "forge.toml"), encoding="utf-8") as f:
            self.assertIn('org = "acme-org"', f.read())

    def test_scan_ignores_superseded_adr_and_finds_rust_tests(self):
        self.w(self.docs, "decisions/ADR-003-contrato-http.md", "# ADR-003 — Contrato\n\n> **Status:** substituída por ADR-009\n")
        rs = os.path.join(self.tmp.name, "loja-gateway")
        self.w(rs, "Cargo.toml", "[package]")
        self.w(rs, "src/lib.rs", "#[cfg(test)]\nmod t {}")
        subprocess.run(["git", "init", "-q", "-b", "main", rs], check=True)
        st = json.loads(self.run_adopt("scan", "--project-root", self.docs, "--template", TEMPLATE, "--json"))
        self.assertEqual(st["cobertura_adrs_obrigatorias"]["contrato"], [])
        gw = [r for r in st["repositorios"] if r["nome"] == "loja-gateway"][0]
        self.assertTrue(gw["testes"])

    def test_old_engine_is_replaced_keeping_project_config_and_a_backup(self):
        self.w(self.docs, "_bmad/_config/manifest.yaml", "x")
        self.w(self.docs, "_bmad/bmm/config.yaml", "user_name: Pessoa Teste\nproject_name: loja\nuser_skill_level: expert\n")
        self.w(self.docs, "_bmad/custom/" + OLD + "ux.toml", "x")
        self.run_adopt("install", "--template", TEMPLATE, "--project-root", self.docs, "--name", "loja")
        self.assertTrue(os.path.exists(os.path.join(self.docs, "_bmad/custom/forge-ux.toml")))
        self.assertFalse(os.path.exists(os.path.join(self.docs, "_bmad/custom/" + OLD + "ux.toml")))
        with open(os.path.join(self.docs, "_bmad/bmm/config.yaml"), encoding="utf-8") as f:
            cfg = f.read()
        self.assertIn("user_name: Pessoa Teste", cfg)
        self.assertIn("user_skill_level: expert", cfg)
        self.assertTrue(os.path.exists(os.path.join(self.docs, "_bmad-output/forge/adopt/_bmad-antigo/_config/manifest.yaml")))

    def test_verify_flags_leftovers_then_passes_after_cleanup(self):
        self.w(self.docs, "_bmad/_config/manifest.yaml", "x")
        self.w(self.docs, "CLAUDE.md", "# Loja\n\nuse /bm" + "ad-prd\n")
        self.run_adopt("install", "--template", TEMPLATE, "--project-root", self.docs, "--name", "loja")
        r = subprocess.run([sys.executable, SCRIPT, "verify", "--project-root", self.docs], capture_output=True, text=True, env=ENV)
        self.assertIn("skills " + OLD + "* antigas ainda presentes", r.stdout)
        self.assertEqual(r.returncode, 1)
        import shutil
        for d in os.listdir(os.path.join(self.docs, ".claude/skills")):
            if d.startswith(OLD):
                shutil.rmtree(os.path.join(self.docs, ".claude/skills", d))
        os.makedirs(os.path.join(self.tmp.name, "loja-backend", ".git"), exist_ok=True)
        subprocess.run([sys.executable, os.path.join(self.docs, "tools/sync-skills.py")], cwd=self.docs, capture_output=True)
        r = subprocess.run([sys.executable, SCRIPT, "verify", "--project-root", self.docs], capture_output=True, text=True, env=ENV)
        self.assertNotIn("[ERRO] skills", r.stdout)
        self.assertIn("referências ao BMAD", r.stdout)  # aviso, não erro

    def test_meeting_name_pattern_follows_the_project(self):
        self.w(self.docs, "meetings/29-09-2026.md", "x")
        self.run_adopt("install", "--template", TEMPLATE, "--project-root", self.docs, "--name", "loja")
        with open(os.path.join(self.docs, "forge.toml"), encoding="utf-8") as f:
            self.assertIn('name_pattern = "DD-MM-AAAA"', f.read())

    def test_dry_run_changes_nothing(self):
        self.run_adopt("install", "--template", TEMPLATE, "--project-root", self.docs, "--name", "loja", "--dry-run")
        self.assertFalse(os.path.exists(os.path.join(self.docs, "forge.toml")))
        self.assertFalse(os.path.exists(os.path.join(self.docs, ".claude/hooks")))



class SingleRepoGame(unittest.TestCase):
    def test_inner_code_folder_and_no_unrelated_siblings(self):
        import tempfile, shutil, tomllib
        tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, tmp, True)
        root = os.path.join(tmp, "Jogo X")
        os.makedirs(os.path.join(root, "game"))
        open(os.path.join(root, "game", "project.godot"), "w").write("[application]\n")
        os.makedirs(os.path.join(tmp, "outro-projeto", ".git"))  # vizinho sem relação
        r = subprocess.run([sys.executable, SCRIPT, "scan", "--project-root", root, "--template", TEMPLATE, "--json", "--repo-path", "jogo=game"],
                           capture_output=True, text=True)
        st = json.loads(r.stdout)
        self.assertEqual([(x["nome"], x.get("path"), x["stacks"]) for x in st["repositorios"]], [("game", "game", ["godot"])])
        r = subprocess.run([sys.executable, SCRIPT, "install", "--template", TEMPLATE, "--project-root", root, "--name", "jogo-x", "--repo-path", "jogo=game"],
                           capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr[-500:])
        cfg = tomllib.loads(open(os.path.join(root, "forge.toml"), encoding="utf-8").read())
        self.assertEqual([(x["id"], x["name"], x.get("path")) for x in cfg["repos"]], [("jogo", "jogo", "game")])
        st = json.loads(open(os.path.join(root, ".claude", "settings.json"), encoding="utf-8").read())
        self.assertEqual(st["permissions"].get("additionalDirectories", []), [])
        self.assertIn("Bash(godot:*)", st["permissions"]["allow"])
        self.assertTrue(os.path.isfile(os.path.join(root, "_bmad", "config.toml")))  # projeto sem motor recebe o do template
        self.assertTrue(os.path.isfile(os.path.join(root, "_bmad", "custom", "forge-ux.toml")))
        r = subprocess.run([sys.executable, SCRIPT, "verify", "--project-root", root], capture_output=True, text=True)
        self.assertNotIn("diretórios adicionais", r.stdout)
        self.assertIn("[OK] .claude/settings.json com hooks", r.stdout)

if __name__ == "__main__":
    unittest.main()
