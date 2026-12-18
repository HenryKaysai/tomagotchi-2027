import json, os, subprocess, sys, tempfile, unittest

SCRIPT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "readiness.py"))

TASK = """## {id} — {t}
| Campo | Valor |
|---|---|
| Requisitos | RF-001 |
| ADRs | {adr} |
| Depende de | {dep} |
| Status | pendente |

**DONE WHEN**
- ok
"""


class Readiness(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = os.path.join(self.tmp.name, "acme-docs")
        self.w("forge.toml", '[sprint]\ntracks = ["docs", "backend", "exames-agent", "frontend", "testes"]\nparallel = false\n')
        self.w("decisions/ADR-001-x.md", "# ADR-001\n> **Status:** Aceito\n")
        self.w("decisions/ADR-002-y.md", "# ADR-002\n> **Status:** Proposto\n")
        self.w("sprints/S01/README.md", "# S01\n> **Status:** planejada · **Contrato:** [c](contrato.md) (fechado)\n")
        self.w("sprints/S01/contrato.md", "x\n\n## Decisões de borda\nInterrogado em 2026-11-01: 3 perguntas, 3 decididas.\n")

    def tearDown(self):
        self.tmp.cleanup()

    def w(self, rel, text):
        p = os.path.join(self.root, rel)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w", encoding="utf-8") as f:
            f.write(text)

    def run_ready(self):
        r = subprocess.run([sys.executable, SCRIPT, "--sprint", "S01", "--project-root", self.root, "--json"], capture_output=True, text=True)
        return r.returncode, json.loads(r.stdout)

    def levels(self, d, word):
        return [i["nivel"] for i in d["itens"] if word in i["texto"]]

    def test_pass_when_clean(self):
        self.w("sprints/S01/backend.md", TASK.format(id="S01-BE-01", t="a", adr="ADR-001", dep="nenhuma"))
        self.w("sprints/S01/frontend.md", TASK.format(id="S01-FE-01", t="b", adr="ADR-001", dep="S01-BE-01"))
        code, d = self.run_ready()
        self.assertEqual((code, d["veredito"]), (0, "PASS"))
        self.assertEqual(self.levels(d, "sem ciclo"), ["PASS"])

    def test_cycle_order_and_unaccepted_adr_fail(self):
        self.w("sprints/S01/backend.md", TASK.format(id="S01-BE-01", t="a", adr="ADR-002", dep="S01-BE-02") + "\n" + TASK.format(id="S01-BE-02", t="b", adr="ADR-001", dep="S01-BE-01"))
        self.w("sprints/S01/docs.md", TASK.format(id="S01-DC-01", t="docs", adr="ADR-001", dep="S01-BE-01"))
        code, d = self.run_ready()
        self.assertEqual(code, 1)
        self.assertEqual(self.levels(d, "ciclo"), ["FAIL"])
        self.assertEqual(self.levels(d, "ordem das trilhas violada"), ["FAIL"])
        self.assertEqual(self.levels(d, "não estão `Aceito`"), ["FAIL"])

    def test_closing_task_may_depend_on_everything_and_extra_track_code(self):
        self.w("sprints/S01/backend.md", TASK.format(id="S01-BE-01", t="a", adr="ADR-001", dep="nenhuma"))
        self.w("sprints/S01/exames-agent.md", TASK.format(id="S01-EA-01", t="agente", adr="ADR-001", dep="S01-BE-01"))
        self.w("sprints/S01/docs.md", TASK.format(id="S01-DC-01", t="Fechar (roda por último)", adr="ADR-001", dep="S01-BE-01, S01-EA-01"))
        _, d = self.run_ready()
        self.assertEqual(self.levels(d, "ordem das trilhas"), ["PASS"])

    def test_contract_negation_external_deps_and_not_applicable_requirements(self):
        self.w("sprints/S01/README.md", "# S01\n> **Status:** planejada · **Contrato:** referência, ainda não fechado\n")
        ext = TASK.format(id="S01-DC-01", t="reunião", adr="ADR-001", dep="S01-BE-01").replace("| Status | pendente |", "| Status | externo |").replace("| Requisitos | RF-001 |", "| Requisitos | n/a (reunião) |")
        self.w("sprints/S01/docs.md", ext)
        self.w("sprints/S01/backend.md", TASK.format(id="S01-BE-01", t="a", adr="ADR-001", dep="nenhuma"))
        _, d = self.run_ready()
        self.assertEqual(self.levels(d, "contrato ainda não está"), ["CONCERNS"])
        self.w("sprints/S01/README.md", "# S01\n> **Status:** planejada · **Contrato:** [c](contrato.md) (fechado)\n")
        self.w("sprints/S01/contrato.md", "x")
        self.assertEqual(self.levels(self.run_ready()[1], "contrato não interrogado"), [])  # 0.27: sem interrogatório de borda
        self.assertEqual(self.levels(d, "ordem das trilhas"), ["PASS"])  # tarefa externa não conta na ordem
        self.assertEqual(self.levels(d, "sem requisito"), [])  # n/a vale

    def test_sprint_size_cap(self):
        self.w("forge.toml", '[sprint]\ntracks = ["docs", "backend", "frontend", "testes"]\nmax_tasks = 2\n')
        blocks = [TASK.format(id=f"S01-BE-0{i}", t="a", adr="ADR-001", dep="nenhuma") for i in (1, 2, 3)]
        blocks.append(TASK.format(id="S01-BE-04", t="x (correção da revisão S01-BE-01)", adr="ADR-001", dep="nenhuma"))
        self.w("sprints/S01/backend.md", "\n".join(blocks))
        self.w("sprints/S01/docs.md", TASK.format(id="S01-DC-01", t="Fechar (roda por último)", adr="ADR-001", dep="nenhuma"))
        _, d = self.run_ready()
        self.assertEqual(self.levels(d, "acima do teto de 2"), ["CONCERNS"])
        self.assertIn("3 tasks planejadas", " ".join(i["texto"] for i in d["itens"]))
        self.w("forge.toml", '[sprint]\ntracks = ["docs", "backend", "frontend", "testes"]\nmax_tasks = 0\n')
        _, d = self.run_ready()
        self.assertEqual(self.levels(d, "tasks planejadas"), [])

    def test_task_block_size(self):
        small = TASK.format(id="S01-BE-01", t="a", adr="ADR-001", dep="nenhuma")
        big = TASK.format(id="S01-BE-02", t="b", adr="ADR-001", dep="nenhuma") + "\n" + ("texto copiado do UC. " * 200)
        self.w("sprints/S01/backend.md", small + "\n" + big)
        _, d = self.run_ready()
        self.assertEqual(self.levels(d, "max_task_kb"), ["CONCERNS"])
        txt = " ".join(i["texto"] for i in d["itens"] if "max_task_kb" in i["texto"])
        self.assertIn("S01-BE-02", txt)
        self.assertNotIn("S01-BE-01", txt)
        self.w("forge.toml", '[sprint]\ntracks = ["docs", "backend", "frontend", "testes"]\nmax_task_kb = 0\n')
        _, d = self.run_ready()
        self.assertEqual(self.levels(d, "max_task_kb"), [])

    def test_open_gaps_never_block_the_sprint(self):
        blk = TASK.format(id="S01-BE-01", t="a", adr="ADR-001", dep="nenhuma").replace("| Requisitos | RF-001 |", "| Épico / UC | UC-01.02 |\n| Requisitos | RF-001 |")
        self.w("sprints/S01/backend.md", blk)
        self.w("docs/lacunas.md", "\n".join([
            "| ID | Lacuna | Onde aparece | Quem pode responder | Impacto | Status |", "|---|---|---|---|---|---|",
            "| LAC-001 | limite do lote | UC-01.02 | autor | bloqueia UC-01.02 | aberta |",
            "| LAC-002 | texto do aviso | UC-01.02 | autor | afeta tela | em parte |",
            "| LAC-003 | taxa | RF-001 | autor | afeta cálculo | aberta |",
            "| LAC-004 | outra | UC-01.12 | autor | bloqueia UC-01.12 | aberta |",
            "| LAC-005 | já decidida | UC-01.02 | autor | bloqueia UC-01.02 | resolvida — ADR-001 |",
            '| <a id="lac-006"></a>LAC-006 | Decisão | ordem | UC-01.02 | sócios | bloqueia o UC | Decidida em 02/11 |']))
        code, d = self.run_ready()  # 0.26: lacunas não bloqueiam nem entram na prontidão
        self.assertEqual(code, 0)
        self.assertNotIn("LAC-", " ".join(i["texto"] for i in d["itens"]))



class Screens(Readiness):
    FE = """## S01-FE-0{n} — {t}
| Campo | Valor |
|---|---|
| Requisitos | RF-001 |
| Telas | {telas} |
| Depende de | {dep} |
| Status | pendente |

**DONE WHEN**
- ok
"""

    def cfg(self, extra=""):
        self.w("forge.toml", '[[repos]]\nid = "frontend"\nname = "acme-frontend"\ntracks = ["frontend"]\n[sprint]\ntracks = ["docs", "backend", "frontend", "testes"]\n'
               '[design]\ntool = "open-pencil"\n' + extra)
        os.makedirs(os.path.join(self.tmp.name, "acme-frontend"), exist_ok=True)

    def test_screens_without_drawing_task_and_uncovered_surface(self):
        self.cfg()
        self.w("sprints/S01/frontend.md", self.FE.format(n=1, t="Agenda", telas="Agenda", dep="nenhuma"))
        _, res = self.run_ready()
        self.assertIn("nenhuma task **Desenhar telas**", json.dumps(res, ensure_ascii=False))
        self.w("sprints/S01/frontend.md", self.FE.format(n=1, t="Desenhar telas", telas="Agenda", dep="nenhuma")
               + self.FE.format(n=2, t="Agenda e ficha", telas="Agenda, Ficha", dep="nenhuma"))
        out = json.dumps(self.run_ready()[1], ensure_ascii=False)
        self.assertIn("não dependem da task de desenho: S01-FE-02", out)
        self.assertIn("nenhuma task de desenho cobre: Ficha", out)

    def test_good_sprint_passes_and_ux_without_playwright_is_concern(self):
        self.cfg('[ux]\nmode = "auto"\n')
        self.w("../acme-frontend/package.json", '{"devDependencies": {"vite": "1"}}')
        self.w("sprints/S01/frontend.md", self.FE.format(n=1, t="Desenhar telas", telas="Agenda", dep="nenhuma")
               + self.FE.format(n=2, t="Agenda", telas="Agenda", dep="S01-FE-01"))
        out = json.dumps(self.run_ready()[1], ensure_ascii=False)
        self.assertIn("cobrem as 1 superfície(s)", out)
        self.assertIn("não tem Playwright", out)
        self.w("../acme-frontend/package.json", '{"devDependencies": {"@playwright/test": "1.64.1"}}')
        out = json.dumps(self.run_ready()[1], ensure_ascii=False)
        self.assertIn("com Playwright no frontend", out)
        self.assertIn("sem `[ux] start` nem `app_url`", out)
        self.assertIn("sem `[ux] test_accounts`", out)

    def test_ux_start_and_test_accounts(self):
        self.cfg('[ux]\nmode = "auto"\napp_url = "http://localhost:5173/"\ntest_accounts = "../acme-backend/seed/contas.md"\n')
        self.w("sprints/S01/frontend.md", self.FE.format(n=1, t="Desenhar telas", telas="Agenda", dep="nenhuma"))
        out = json.dumps(self.run_ready()[1], ensure_ascii=False)
        self.assertNotIn("sem `[ux] start`", out)
        self.assertIn("aponta para arquivo que não existe", out)
        self.w("../acme-backend/seed/contas.md", "recepcao@clinica.test / senha-ficticia")
        self.assertNotIn("test_accounts", json.dumps(self.run_ready()[1], ensure_ascii=False))

    def test_project_without_design_section_is_untouched(self):
        self.w("sprints/S01/frontend.md", self.FE.format(n=1, t="Agenda", telas="Agenda", dep="nenhuma"))
        self.assertNotIn("Desenhar telas", json.dumps(self.run_ready()[1], ensure_ascii=False))


class GameRepo(Readiness):
    def test_inside_repo_and_no_contract(self):
        self.w("forge.toml", '[[repos]]\nid = "jogo"\nname = "jogo"\npath = "game"\ntracks = ["jogo"]\n[sprint]\ntracks = ["docs", "jogo", "testes"]\ncontract_format = "nenhum"\n')
        os.remove(os.path.join(self.root, "sprints", "S01", "contrato.md"))
        self.w("sprints/S01/jogo.md", TASK.format(id="S01-JO-01", t="Ciclo", adr="ADR-001", dep="nenhuma"))
        out = json.dumps(self.run_ready()[1], ensure_ascii=False)
        self.assertIn("repositórios ausentes: jogo", out)
        self.assertIn("sem contrato entre trilhas", out)
        self.w("game/project.godot", "x")
        out = json.dumps(self.run_ready()[1], ensure_ascii=False)
        self.assertIn("repositórios das trilhas existem", out)
        self.assertNotIn("contrato ausente", out)


class GameUx(Readiness):
    def test_game_driver_checks_run_when_readme_says_ux(self):
        self.w("forge.toml", '[[repos]]\nid = "jogo"\nname = "jogo"\npath = "game"\ntracks = ["jogo"]\n[sprint]\ntracks = ["docs", "jogo", "testes"]\n'
               'contract_format = "nenhum"\n[ux]\nmode = "auto"\ndriver = "jogo"\ngame_driver = ""\n')
        self.w("game/project.godot", "x")
        self.w("sprints/S01/jogo.md", TASK.format(id="S01-JO-01", t="Ciclo", adr="ADR-001", dep="nenhuma"))
        self.assertNotIn("etapa UX", json.dumps(self.run_ready()[1], ensure_ascii=False))  # auto e sem UX: sim
        self.w("sprints/S01/README.md", "# S01\n> **Status:** planejada · UX: sim\n")
        out = json.dumps(self.run_ready()[1], ensure_ascii=False)
        self.assertIn("sem `[ux] game_driver`", out)
        self.assertIn("sem `[ux] start` nem `ready_cmd`", out)
        self.assertNotIn("Playwright", out)

if __name__ == "__main__":
    unittest.main()
