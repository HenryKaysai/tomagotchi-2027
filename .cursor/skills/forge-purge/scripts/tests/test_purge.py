import sys
import json, os, subprocess, sys, tempfile, tomllib, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPT = os.path.normpath(os.path.join(HERE, "..", "purge.py"))

LAC = """# Lacunas

| ID | Tipo | O que falta | Onde aparece | Como fechar | Bloqueia | Pesquisa reservada | Situação |
|---|---|---|---|---|---|---|---|
| <a id="lac-001"></a>LAC-001 | Decisão | Nome | prd | x | — | — | Fechada em 14/10 |
| <a id="lac-002"></a>LAC-002 | Jurídico ⚖️ | Retenção do prontuário | prd | advogado | piloto | — | Aberta |
| <a id="lac-003"></a>LAC-003 | Resposta do cliente | Encaixe na agenda | EP-04 | Q7 | — | — | Em parte |
| <a id="lac-004"></a>LAC-004 | Decisão | Ordem da fila | UC-04.02 | tech lead | — | — | Aberta |
| <a id="lac-005"></a>LAC-005 | Teste | Ver o lembrete chegando | EP-05 | testar | — | — | Aberta |
"""

TOML = """[project]
name = "acme"
[[repos]]
id = "backend"
name = "acme-backend"
tracks = ["backend", "testes"]
[sprint]
tracks = ["docs", "backend", "testes"]   # ordem
[run]
provisional_max = 6
[tests]
nice = ""
"""


class Purge(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = os.path.join(self.tmp.name, "acme-docs")
        self.w("docs/lacunas.md", LAC)
        self.w("forge.toml", TOML)
        self.w("CLAUDE.md", "# acme\n- Todo requisito com dado pessoal registra base legal, retenção e auditoria.\n")
        self.w("decisions/ADR-010-producao.md", "# ADR-010\n> **Status:** Aceito\n\nA função fica fail-closed em produção.\n")
        self.w("decisions/ADR-011-velha.md", "# ADR-011\n> **Status:** Substituído\n\nfail-closed.\n")
        self.w("sprints/S03/README.md", "# S03\n> **Status:** aprovada · x\n\n## Lacunas aceitas\n- LAC-004\n")
        self.w("sprints/S03/testes.md", "# T\n\n## S03-TS-01 — E2E\n| Campo | Valor |\n|---|---|\n| Status | pendente |\n\n"
                                        "## S03-TS-02 — X\n| Campo | Valor |\n|---|---|\n| Status | feito |\n")
        be = os.path.join(self.tmp.name, "acme-backend", "src")
        os.makedirs(be)
        with open(os.path.join(be, "Exam.cs"), "w") as f:
            f.write('if (env.IsProduction()) throw new Forbidden("LGPD");\nif (Flags.ENFORCE_COMPLIANCE && !consent) return Fail();\n')
        os.makedirs(os.path.join(be, "..", "node_modules"))
        with open(os.path.join(be, "..", "node_modules", "x.js"), "w") as f:
            f.write("if (NODE_ENV === 'production') throw 1\n")
        reg = os.path.join(self.root, ".claude", "skills", "forge-discovery", "scripts")
        os.makedirs(reg)
        os.symlink(os.path.normpath(os.path.join(HERE, "..", "..", "..", "forge-discovery", "scripts", "registros.py")), os.path.join(reg, "registros.py"))

    def tearDown(self):
        self.tmp.cleanup()

    def w(self, rel, text):
        p = os.path.join(self.root, rel)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w", encoding="utf-8") as f:
            f.write(text)

    def r(self, rel):
        with open(os.path.join(self.root, rel), encoding="utf-8") as f:
            return f.read()

    def run_(self, *args):
        return subprocess.run([sys.executable, SCRIPT, "--project-root", self.root, *args], capture_output=True, text=True)

    def test_scan_finds_everything(self):
        d = json.loads(self.run_("scan", "--json").stdout)
        self.assertEqual(d["lacunas_abertas"], 4)
        self.assertEqual(d["lacunas_por_destino"], {"pre-producao": 1, "cliente": 1, "decidir": 1, "sprint": 1})
        self.assertEqual(d["sprints"][0]["tasks_testes_pendentes"], ["S03-TS-01"])
        self.assertIn("Lacunas aceitas", d["sprints"][0]["secoes"])
        self.assertEqual([x["adr"] for x in d["adrs"]], ["ADR-010-producao"])
        self.assertTrue(any("base legal" in x for x in d["claude_md"]))
        self.assertEqual(len(d["forge_toml"]), 5)
        code = [h for h in d["codigo"] if not h.get("ausente")]
        self.assertEqual([(h["arquivo"], h["atras_da_flag"]) for h in code], [("src/Exam.cs", False), ("src/Exam.cs", True)])

    def test_toml_becomes_autonomous(self):
        self.assertEqual(self.run_("toml", "--aplicar").returncode, 0)
        cfg = tomllib.loads(self.r("forge.toml"))
        self.assertEqual(cfg["sprint"]["tracks"], ["docs", "backend"])
        self.assertEqual(cfg["repos"][0]["tracks"], ["backend"])
        self.assertEqual((cfg["run"]["provisional_max"], cfg["tests"]["at"], cfg["review"]["mode"]), (0, "sprint", "sprint"))
        self.assertEqual(json.loads(self.run_("scan", "--json", "--sem-codigo").stdout)["forge_toml"], [])

    def test_apply_then_archive(self):
        self.assertEqual(self.run_("arquivar").returncode, 3)
        dec = [{"lacuna": "LAC-002", "destino": "pre-producao", "funcionalidade": "Prontuário", "decisao": "parecer sobre retenção"},
               {"lacuna": "LAC-003", "destino": "cliente", "funcionalidade": "Agenda", "decisao": "pergunta: encaixe?; adotado: sim"},
               {"lacuna": "LAC-004", "destino": "decidida", "decisao": "ordem de chegada"}]
        self.w("dec.json", json.dumps(dec))
        out = self.run_("aplicar", "--arquivo", os.path.join(self.root, "dec.json")).stdout
        self.assertIn("3 lacuna(s) convertida(s); faltam 1 (LAC-005)", out)
        self.assertIn("| PP-001 | Prontuário | parecer sobre retenção |", self.r("docs/pendencias-pre-producao.md"))
        self.assertIn("| LAC-003 | cliente | PC-001 |", self.r("docs/arquivo/lacunas-convertidas.md"))
        self.w("dec2.json", json.dumps([{"lacuna": "LAC-005", "destino": "sprint", "decisao": "task na sprint de purge"}]))
        self.run_("aplicar", "--arquivo", os.path.join(self.root, "dec2.json"))
        self.assertEqual(self.run_("arquivar", "--aplicar").returncode, 0)
        self.assertFalse(os.path.exists(os.path.join(self.root, "docs", "lacunas.md")))
        self.assertTrue(os.path.exists(os.path.join(self.root, "docs", "arquivo", "lacunas.md")))


class Heavy(unittest.TestCase):
    def test_finds_heavy_tests_ci_and_old_screens(self):
        import tempfile
        with tempfile.TemporaryDirectory() as tmp:
            docs, be = os.path.join(tmp, "x-docs"), os.path.join(tmp, "x-backend")
            files = {os.path.join(docs, "forge.toml"): '[[repos]]\nid = "backend"\nname = "x-backend"\n',
                     os.path.join(docs, "design/telas/agenda.fig"): "x",
                     os.path.join(be, "tests/integration/test_api.py"): "x",
                     os.path.join(be, "tests/unit/test_rule.py"): "x",
                     os.path.join(be, ".github/workflows/tests.yml"): "on: push\njobs: {t: {steps: [run: pytest]}}",
                     os.path.join(be, ".github/workflows/deploy.yml"): "steps: [run: ssh vps deploy]",
                     # testa e baixa de uma URL com "releases": é de teste; publica imagem: é de deploy
                     os.path.join(be, ".github/workflows/ci.yml"): "# não publica nada\nsteps:\n - run: curl https://x/releases/download/a\n - run: dotnet test\n",
                     os.path.join(be, ".github/workflows/publicar.yml"): "permissions:\n  packages: write\nsteps:\n - uses: docker/build-push-action@v6\n"}
            for p, body in files.items():
                os.makedirs(os.path.dirname(p), exist_ok=True)
                open(p, "w").write(body)
            sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
            import purge
            h = purge.heavy_findings(docs)
            self.assertEqual([x["arquivo"] for x in h["testes_pesados"]], ["tests/integration/test_api.py"])
            self.assertEqual({x["arquivo"]: x["deploy"] for x in h["workflows"]},
                             {".github/workflows/tests.yml": False, ".github/workflows/deploy.yml": True,
                              ".github/workflows/ci.yml": False, ".github/workflows/publicar.yml": True})
            self.assertEqual(h["telas_antigas"], ["design/telas/agenda.fig"])
            t = purge.new_toml('[ux]\nmode = "auto"\n[design]\ntool = "open-pencil"\nversion = "1"\n[tests]\nat = "trilha"\n[tests.be]\nfast = "x"\ndb = "y"\n')
            self.assertNotIn("[ux]", t); self.assertNotIn("db =", t); self.assertNotIn("open-pencil", t)
            self.assertIn('tool = "claude-design"', t); self.assertIn("deploy_only = true", t)


class FalsePositives(unittest.TestCase):
    def test_links_architecture_audit_and_validation_are_not_blocks(self):
        with tempfile.TemporaryDirectory() as tmp:
            docs, be = os.path.join(tmp, "x-docs"), os.path.join(tmp, "x-backend")
            files = {
                os.path.join(docs, "forge.toml"): '[[repos]]\nid = "backend"\nname = "x-backend"\n',
                os.path.join(docs, "decisions/ADR-004-camadas.md"): "# ADR-004\nStatus: Aceito\n**Dependências proibidas:** o Domain não referencia a Api.\n"
                    "Ver [ADR-061](ADR-061-remocao-das-proibicoes.md).\nA regra passa a descrever o padrão, e não uma proibição.\n",
                os.path.join(docs, "decisions/ADR-009-dado.md"): "# ADR-009\nStatus: Aceito\nO cadastro é proibido em produção sem o termo.\n",
                os.path.join(be, "src/Photos.cs"): 'throw new BusinessException(ErrorCodes.Validation, "Envie a confirmação do consentimento.");\n',
                os.path.join(be, "src/Cookies.cs"): "options.Secure = env.IsProduction() ? Always : SameAsRequest;\n",
                os.path.join(be, "src/Migrations/001.cs"): "raise exception 'Registro de consentimento não é excluído';\n",
                os.path.join(be, "src/Gate.cs"): "if (env.IsProduction()) throw new ForbiddenException(\"LGPD\");\n",
            }
            for p, body in files.items():
                os.makedirs(os.path.dirname(p), exist_ok=True)
                open(p, "w").write(body)
            sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
            import purge
            self.assertEqual([x["adr"] for x in purge.adr_findings(docs)], ["ADR-009-dado"])
            self.assertEqual([x["arquivo"] for x in purge.code_hits(docs)], [os.path.join("src", "Gate.cs")])


if __name__ == "__main__":
    unittest.main()
