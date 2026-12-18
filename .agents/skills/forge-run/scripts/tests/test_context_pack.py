import os, subprocess, sys, tempfile, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPT = os.path.normpath(os.path.join(HERE, "..", "context_pack.py"))

TASKS = """# Trilha Backend

## S01-BE-01 — API
| Campo | Valor |
|---|---|
| Épico / UC | EP-01 / UC-01.01 |
| Requisitos | RF-001 |
| ADRs | ADR-001 |
| Depende de | nenhuma |
| Status | feito |

**Objetivo.** listar.

## S01-BE-02 — Validação
| Campo | Valor |
|---|---|
| Épico / UC | EP-01 / UC-01.02 |
| Requisitos | RF-002, RN-01 |
| ADRs | ADR-001, ADR-003 |
| Contrato | POST /tasks |
| Depende de | S01-BE-01 |
| Revisão | completa |
| Status | pendente |

**Objetivo.** validar o título (UC-01.02).
"""
EPIC = """# EP-01 — Tarefas

## 4. Detalhe
### UC-01.01 — Listar
- fluxo A (SEM_RELACAO_COM_A_TASK)

### UC-01.02 — Criar
- fluxo B
- Critérios: Dado título vazio, quando POST, então 422.

### UC-01.03 — Outro
- fluxo C
"""
PRD = """# PRD
| ID | Requisito | Critério |
|---|---|---|
| RF-001 | listar | x |
| RF-002 | criar | y |
| RN-01 | título 1-80 | z |
| RF-099 | fora da task | w |
"""


class Pack(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = os.path.join(self.tmp.name, "acme-docs")
        os.makedirs(os.path.join(self.tmp.name, "acme-backend"))
        self.w("../acme-backend/CLAUDE.md", "# backend rules\nCODE_RULE_BACKEND\n")
        self.w("forge.toml", '[project]\nname = "acme"\n[[repos]]\nid = "backend"\nname = "acme-backend"\ntracks = ["backend", "testes"]\n')
        self.w("CLAUDE.md", "# docs rules\nDOCS_RULE\n")
        self.w("sprints/S01/backend.md", TASKS)
        self.w("sprints/S01/README.md", "# S01\n\n## Objetivo\nAPI de tarefas.\n\n## Escopo\nEP-01.\n\n## Outra\nIGNORAR\n")
        self.w("sprints/S01/contrato.md", "# Contrato\nPOST /tasks -> 201\n")
        self.w("sprints/S01/revisoes/S01-BE-01.md", "# Rev\n\n## Achados\n| 1 | MÉDIA | a | ACHADO_DEP | x | y |\n\n## Outra\nZ\n")
        self.w("epics/EP-01-tarefas/README.md", EPIC)
        self.w("docs/produto/prd.md", PRD)
        self.w("decisions/ADR-001-stack.md", "# ADR-001\nSTACK_TEXT\n")
        self.w("decisions/ADR-003-contrato.md", "# ADR-003\nCONTRATO_TEXT\n")
        self.w("decisions/ADR-002-repos.md", "# ADR-002\nNAO_CITADA\n")
        self.w("docs/lacunas.md", "| ID | L |\n|---|---|\n| LAC-001 | falta algo de RF-002 |\n| LAC-002 | tema solto |\n")

    def tearDown(self):
        self.tmp.cleanup()

    def w(self, rel, text):
        p = os.path.normpath(os.path.join(self.root, rel))
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w", encoding="utf-8") as f:
            f.write(text)

    def pack(self, task="S01-BE-02", *extra):
        r = subprocess.run([sys.executable, SCRIPT, "--project-root", self.root, "--sprint", "S01", "--task", task, *extra],
                           capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        with open(os.path.join(self.root, "_bmad-output", "forge", "S01", f"pack-{task}.md"), encoding="utf-8") as f:
            return f.read(), r.stdout

    def test_pack_has_only_what_the_task_needs(self):
        t, out = self.pack()
        for needle in ("Validação", "fluxo B", "RF-002", "RN-01", "STACK_TEXT", "CONTRATO_TEXT", "POST /tasks -> 201",
                       "CODE_RULE_BACKEND", "falta algo de RF-002", "ACHADO_DEP", "API de tarefas"):
            self.assertIn(needle, t, needle)
        for banned in ("SEM_RELACAO_COM_A_TASK", "fluxo C", "RF-099", "NAO_CITADA", "tema solto", "IGNORAR", "DOCS_RULE"):
            self.assertNotIn(banned, t, banned)
        self.assertIn("acme-backend", t)

    def test_traps_and_rules_on_demand(self):
        self.w("docs/armadilhas.md", "# Armadilhas\n\n## Todos os repositórios\n- TRAP_GERAL\n\n## acme-backend\n" +
               "".join(f"- TRAP_BE_{i}\n" for i in range(12)) + "\n## acme-frontend\n- TRAP_FE\n")
        self.w("../acme-backend/CLAUDE.md", "# backend\nCODE_RULE_BACKEND\n\n## Regras sob demanda\n| Arquivo | Palavras-chave |\n|---|---|\n"
               "| docs/regras/validacao.md | validar, título |\n| docs/regras/filas.md | fila, worker |\n| docs/regras/geral.md | sempre |\n")
        self.w("../acme-backend/docs/regras/validacao.md", "RULE_VALIDACAO\n")
        self.w("../acme-backend/docs/regras/filas.md", "RULE_FILAS\n")
        self.w("../acme-backend/docs/regras/geral.md", "RULE_SEMPRE\n")
        t, _ = self.pack()
        for needle in ("TRAP_GERAL", "TRAP_BE_0", "TRAP_BE_9", "RULE_VALIDACAO", "RULE_SEMPRE"):
            self.assertIn(needle, t, needle)
        for banned in ("TRAP_BE_10", "TRAP_FE", "RULE_FILAS"):
            self.assertNotIn(banned, t, banned)

    def test_adr_decision_only_and_sprint_lessons(self):
        self.w("decisions/ADR-001-stack.md", "# ADR-001 — Stack\n> **Status:** Aceito\n\n## Contexto\nCONTEXTO_LONGO\n\n## Decisão\nUSAR_FASTAPI\n\n## Consequências\nCONSEQ\n")
        self.w("sprints/S01/README.md", "# S01\n\n## Objetivo\nAPI de tarefas.\n\n## Lições da sprint\n- S01-BE-01: validar o corpo antes do banco (LICAO_1)\n\n## Outra\nIGNORAR\n")
        t, _ = self.pack()
        self.assertIn("USAR_FASTAPI", t)
        self.assertIn("Aceito", t)
        self.assertNotIn("CONTEXTO_LONGO", t)
        self.assertNotIn("CONSEQ", t)
        self.assertIn("LICAO_1", t)
        t, _ = self.pack("S01-BE-02", "--adr-full")
        self.assertIn("CONTEXTO_LONGO", t)

    def test_tests_section_only_when_configured_for_the_repo(self):
        t, _ = self.pack()
        self.assertNotIn("Testes nesta máquina", t)
        self.w("forge.toml", '[project]\nname = "acme"\n[[repos]]\nid = "backend"\nname = "acme-backend"\ntracks = ["backend", "testes"]\n'
               '[tests]\nnice = "nice -n 10"\n[tests.backend]\nfocused = "run {filter}"\ndb = "run-db"\n')
        t, _ = self.pack()
        self.assertIn("Testes nesta máquina", t)
        self.assertIn("suite.py --repo backend focused", t)
        self.assertIn("Não rode a suíte completa com banco", t)

    def test_docs_task_without_repository_field_gets_all_code_repo_rules(self):
        self.w("sprints/S01/docs.md", "# Docs\n\n## S01-DC-01 — Documentar o backend\n| Campo | Valor |\n|---|---|\n"
               "| Épico / UC | EP-01 / UC-01.01 |\n| Requisitos | RF-001 |\n| ADRs | ADR-001 |\n| Depende de | nenhuma |\n| Status | pendente |\n\n**Objetivo.** README do backend.\n")
        t, out = self.pack("S01-DC-01")
        self.assertIn("a task pode escrever aqui", t)
        self.assertIn("CODE_RULE_BACKEND", t)

    def test_task_with_telas_gets_claude_design_link(self):
        self.w("sprints/S01/frontend.md", "# FE\n\n## S01-FE-02 — Implementar agenda\n| Campo | Valor |\n|---|---|\n| Épico / UC | EP-01 / UC-01.01 |\n"
               "| Requisitos | RF-001 |\n| Telas | Agenda do dia |\n| Status | pendente |\n")
        self.w("design/telas.md", "| Superfície | Link | UCs |\n|---|---|---|\n| Agenda do dia | https://claude.ai/artifact/abc | UC-01.01 |\n")
        out, _ = self.pack("S01-FE-02")
        self.assertIn("Telas desta task (Claude Design)", out)
        self.assertIn("https://claude.ai/artifact/abc", out)
        self.assertNotIn(".fig", out)

    def test_missing_sources_are_reported_not_fatal(self):
        os.remove(os.path.join(self.root, "decisions", "ADR-003-contrato.md"))
        t, out = self.pack()
        self.assertIn("Ausente", t)
        self.assertIn("ADR-003", t)

    def test_size_limit_shortens_low_priority_sections(self):
        self.w("decisions/ADR-001-stack.md", "# ADR-001\n" + "x" * 20000)
        t, out = self.pack("S01-BE-02", "--max-kb", "8")
        self.assertIn("cortado", t)
        self.assertIn("Validação", t)  # a task nunca é cortada

    def test_unknown_task_fails(self):
        r = subprocess.run([sys.executable, SCRIPT, "--project-root", self.root, "--sprint", "S01", "--task", "S01-BE-99"],
                           capture_output=True, text=True)
        self.assertNotEqual(r.returncode, 0)


if __name__ == "__main__":
    unittest.main()
