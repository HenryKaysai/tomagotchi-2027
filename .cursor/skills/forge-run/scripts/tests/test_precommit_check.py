import json, os, subprocess, sys, tempfile, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPT = os.path.normpath(os.path.join(HERE, "..", "precommit_check.py"))
ENV = dict(os.environ, GIT_AUTHOR_NAME="t", GIT_AUTHOR_EMAIL="t@t", GIT_COMMITTER_NAME="t", GIT_COMMITTER_EMAIL="t@t")


class PrecommitCheck(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.repo = self.tmp.name
        subprocess.run(["git", "init", "-q", "-b", "main"], cwd=self.repo, check=True)

    def tearDown(self):
        self.tmp.cleanup()

    def stage(self, name, text):
        p = os.path.join(self.repo, name)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w", encoding="utf-8") as f:
            f.write(text)
        subprocess.run(["git", "add", "-A"], cwd=self.repo, check=True)

    def check(self, *extra):
        r = subprocess.run([sys.executable, SCRIPT, "--repo", self.repo, "--json", *extra], capture_output=True, text=True)
        return r.returncode, json.loads(r.stdout), r.stdout

    def test_clean_code_passes(self):
        self.stage("src/app.py", "def add(a, b):\n    return a + b\n")
        code, data, _ = self.check()
        self.assertEqual((code, data["resultado"]), (0, "OK"))

    def test_blocks_files_that_are_not_from_the_task(self):
        self.stage(".claude/settings.json", "{}\n")
        self.assertEqual(self.check()[0], 1)
        self.assertEqual(self.check("--permitir", ".claude/settings.json")[0], 0)
        self.stage("src/meu.py", "x = 1\n")
        root = tempfile.mkdtemp(dir=self.tmp.name)
        p = os.path.join(root, "_bmad-output", "forge", "S01")
        os.makedirs(p)
        with open(os.path.join(p, "antes-S01-BE-01.json"), "w") as f:
            json.dump({"repo": self.repo, "arquivos": ["src/meu.py"]}, f)
        args = ("--permitir", ".claude/settings.json", "--project-root", root, "--task")
        _, data, _ = self.check(*args, "S01-BE-01")
        self.assertEqual([x["arquivo"] for x in data["achados"]], ["src/meu.py"])
        self.assertEqual(self.check(*args, "S01-BE-02")[0], 0)

    def test_blocks_env_file_but_not_example(self):
        self.stage(".env.example", "DATABASE_URL=\n")
        self.assertEqual(self.check()[0], 0)
        self.stage(".env", "TOKEN=abc\n")
        code, data, _ = self.check()
        self.assertEqual(code, 1)
        self.assertTrue(any(x["arquivo"] == ".env" for x in data["achados"]))

    def test_blocks_private_key_and_aws_key_without_printing_values(self):
        aws = "AKIA" + "ABCDEFGHIJKLMNOP"
        self.stage("src/cfg.py", f'KEY = "{aws}"\n-----BEGIN RSA PRIVATE KEY-----\n')  # forge-allow-secret
        code, data, raw = self.check()
        self.assertEqual(code, 1)
        self.assertEqual(len(data["achados"]), 2)
        self.assertNotIn(aws, raw)

    def test_blocks_hardcoded_password_but_not_placeholder(self):
        self.stage("a.py", 'password = "s3cr3t-valor-real"\n')  # forge-allow-secret
        self.assertEqual(self.check()[0], 1)
        self.stage("a.py", 'password = "change-me-please"\napi_key = "<sua chave aqui>"\n')
        self.assertEqual(self.check()[0], 0)

    def test_value_containing_test_is_not_a_free_pass(self):
        self.stage("a.py", 'password = "Contest2024RealPass"\n')  # forge-allow-secret
        self.assertEqual(self.check()[0], 1)
        self.stage("a.py", 'password = "test-password-1"\n')
        self.assertEqual(self.check()[0], 0)

    def test_allow_marker_and_conflict_markers(self):
        self.stage("t.py", 'password = "valor-de-teste-123"  # forge-allow-secret\n')
        self.assertEqual(self.check()[0], 0)
        self.stage("c.py", "x = 1\n<<<<<<< HEAD\ny = 2\n")
        code, data, _ = self.check()
        self.assertEqual(code, 1)
        self.assertTrue(any("conflito" in x["tipo"] for x in data["achados"]))

    def test_credentials_in_url_and_large_file_warning(self):
        self.stage("a.py", 'URL = "postgres://admin:hunter22@db.internal/app"\n')  # forge-allow-secret
        self.assertEqual(self.check()[0], 1)
        self.stage("a.py", "x = 1\n")
        self.stage("big.bin", "x" * 3000)
        code, data, _ = self.check("--max-kb", "1")
        self.assertEqual(code, 0)
        self.assertTrue(any(x["nivel"] == "aviso" for x in data["achados"]))

    def test_not_a_repo_is_error(self):
        with tempfile.TemporaryDirectory() as d:
            r = subprocess.run([sys.executable, SCRIPT, "--repo", d], capture_output=True, text=True)
            self.assertEqual(r.returncode, 2)


if __name__ == "__main__":
    unittest.main()
