import json, os, subprocess, sys, tempfile, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPT = os.path.normpath(os.path.join(HERE, "..", "forge_status.py"))

FORGE = '[project]\nname = "{name}"\n[[repos]]\nid = "backend"\nname = "{name}-backend"\n'
PRD = "# PRD\n\n> **Status:** {st} · **Versão:** 0.1\n\n| ID | Requisito |\n|---|---|\n| RF-001 | a |\n| RNF-001 | b |\n| RN-01 | c |\n"
ADR = "# ADR-{n} — {t}\n\n> **Tipo:** x · **Status:** {st}\n"
EPIC = ("# EP-01 — x\n\n> **Prioridade:** 1 · **Status:** {st}\n\n## 3. Casos de uso\n\n### UC-01.01 — a\n"
        "RF-001 RNF-001 RN-01 ADR-001\n- **Critérios de aceite:**\n  - Dado x quando y então z\n")
SPRINT = "# Sprint S01\n\n> **Status:** {st} · **Épicos:** EP-01\n"


def w(root, rel, text):
    p = os.path.join(root, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    open(p, "w", encoding="utf-8").write(text)


def run(root, *args):
    r = subprocess.run([sys.executable, SCRIPT, "--project-root", root, *args], capture_output=True, text=True)
    return r.returncode, r.stdout


class Base(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.base = self.tmp.name
        self.root = os.path.join(self.base, "acme-docs")
        os.makedirs(self.root)

    def tearDown(self):
        self.tmp.cleanup()

    def state(self):
        return json.loads(run(self.root, "--json")[1])

    def full(self, prd="aprovado", adr="Aceito (01/11/2026)", epic="pronto para sprint", sprint=None, repo=True):
        w(self.root, "forge.toml", FORGE.format(name="acme"))
        w(self.root, "docs/produto/brief.md", "# brief\n")
        w(self.root, "docs/produto/prd.md", PRD.format(st=prd))
        for n, t in [("001", "stack"), ("002", "organização dos repositórios"), ("003", "contrato OpenAPI"), ("004", "estratégia de testes"), ("005", "qualidade e ferramentas")]:
            w(self.root, f"decisions/ADR-{n}-{t.split()[0]}.md", ADR.format(n=n, t=t, st=adr))
        w(self.root, "epics/EP-01-x/README.md", EPIC.format(st=epic))
        if sprint:
            w(self.root, "sprints/S01/README.md", SPRINT.format(st=sprint))
        if repo:
            os.makedirs(os.path.join(self.base, "acme-backend"), exist_ok=True)


class PhaseTests(Base):
    def test_template_is_bootstrap(self):
        w(self.root, "forge.toml", FORGE.format(name="meu-projeto"))
        s = self.state()
        self.assertEqual(s["fase"], "BOOTSTRAP")

    def test_discovery_until_prd_approved(self):
        self.full(prd="rascunho")
        s = self.state()
        self.assertEqual(s["fase"], "DISCOVERY")
        self.assertTrue(any("PRD" in x for x in s["proximos_passos"]))

    def test_adr_gate_needs_tests_adr_accepted(self):
        self.full()
        os.remove(os.path.join(self.root, "decisions", "ADR-004-estratégia.md"))
        s = self.state()
        self.assertEqual(s["fase"], "ADR")
        self.assertTrue(any("teste" in x for x in s["proximos_passos"]))

    def test_quality_adr_is_required(self):
        self.full()
        os.remove(os.path.join(self.root, "decisions", "ADR-005-qualidade.md"))
        s = self.state()
        self.assertEqual(s["fase"], "ADR")
        self.assertTrue(any("qualidade" in x for x in s["proximos_passos"]))

    def test_gates_can_be_overridden_in_forge_toml(self):
        self.full()
        os.remove(os.path.join(self.root, "decisions", "ADR-005-qualidade.md"))
        w(self.root, "forge.toml", FORGE.format(name="acme") + '[gates]\nrequired_adrs = ["stack"]\n')
        self.assertNotEqual(self.state()["fase"], "ADR")

    def test_proposed_adr_does_not_count(self):
        self.full(adr="Proposto")
        self.assertEqual(self.state()["fase"], "ADR")

    def test_epics_pending_when_em_definicao(self):
        self.full(epic="em definição")
        self.assertEqual(self.state()["fase"], "EPICS")

    def test_sprint_phase_with_only_draft(self):
        self.full(sprint="planejada")
        s = self.state()
        self.assertEqual(s["fase"], "SPRINT")
        self.assertTrue(any("rascunho" in x for x in s["proximos_passos"]))

    def test_run_with_approved_sprint(self):
        self.full(sprint="aprovada")
        s = self.state()
        self.assertEqual(s["fase"], "RUN")
        self.assertIn("forge-run S01", " ".join(s["proximos_passos"]))

    def test_run_flags_missing_repos(self):
        self.full(sprint="em execução", repo=False)
        s = self.state()
        self.assertEqual(s["fase"], "RUN")
        self.assertTrue(any("ausentes" in x for x in s["proximos_passos"]))

    def test_next_sprint_when_closed_and_epics_remain(self):
        self.full(sprint="fechada", epic="em andamento")
        self.assertEqual(self.state()["fase"], "SPRINT")

    def test_done_when_everything_delivered(self):
        self.full(sprint="fechada", epic="entregue")
        self.assertEqual(self.state()["fase"], "CONCLUÍDO")


class RobustnessTests(Base):
    def test_status_is_case_and_accent_insensitive(self):
        self.full(prd="Aprovada", adr="ACEITO", epic="Pronto para Sprint", sprint="Em Execucao")
        s = self.state()
        self.assertEqual(s["fase"], "RUN")
        self.assertEqual(s["comando"], "/forge-run S01")

    def test_command_names_the_sprint(self):
        self.full(sprint="aprovada")
        self.assertEqual(self.state()["comando"], "/forge-run S01")


class IntegrationTests(Base):
    def test_yaml_frontmatter_prd_with_status_final_counts_as_approved(self):
        self.full(sprint="aprovada")
        table = "\n| ID | Requisito |\n|---|---|\n| RF-001 | a |\n| RNF-001 | b |\n| RN-01 | c |\n"
        w(self.root, "docs/produto/prd.md", "---\ntitle: x\nstatus: final\nupdated: 2026-11-01\n---\n# PRD\n" + table)
        self.assertEqual(self.state()["fase"], "RUN")
        w(self.root, "docs/produto/prd.md", "---\ntitle: x\nstatus: draft\n---\n# PRD\n" + table)
        self.assertEqual(self.state()["fase"], "DISCOVERY")

    def test_prd_without_forge_requirement_ids_blocks_epics(self):
        # PRD no formato herdado (FR-1, sem RF-nnn): a cobertura não enxerga requisitos e o portão de épicos não abre
        self.full(sprint="aprovada")
        w(self.root, "docs/produto/prd.md", "---\ntitle: x\nstatus: final\n---\n# PRD\n#### FR-1: listar\n")
        s = self.state()
        self.assertEqual(s["fase"], "EPICS")
        self.assertTrue(any("FAIL" in x for x in s["proximos_passos"]))

    def test_blocked_tasks_are_listed_with_resume_command(self):
        self.full(sprint="em execução")
        w(self.root, "sprints/S01/backend.md", "# T\n\n## S01-BE-02 — x\n| Campo | Valor |\n|---|---|\n| Status | bloqueado |\n")
        s = self.state()
        self.assertEqual(s["fase"], "RUN")
        self.assertEqual(s["resumo"]["tasks_bloqueadas"], ["S01-BE-02"])
        self.assertTrue(any("S01-BE-02" in x and "--retomar" in x for x in s["proximos_passos"]))

    def test_blocked_with_decision_in_diary_says_so(self):
        self.full(sprint="em execução")
        w(self.root, "sprints/S01/backend.md", "# T\n\n## S01-BE-02 — x\n| Campo | Valor |\n|---|---|\n| Status | bloqueado |\n")
        w(self.root, "_bmad-output/forge/S01/execucao.md", "| Data | Task | Evento | Detalhe |\n|---|---|---|---|\n"
          "| 2026-11-02 | S01-BE-02 | parada | grave |\n| 2026-11-02 | S01-BE-02 | decisão | opção 1 |\n")
        s = self.state()
        self.assertTrue(any("decisão já registrada" in x for x in s["proximos_passos"]))
        self.assertFalse(any("aguardando decisão" in x for x in s["proximos_passos"]))

    def test_queue_lists_what_waits_for_the_user(self):
        self.full(sprint="em execução")
        w(self.root, "sprints/S01/backend.md", "# T\n\n## S01-BE-02 — x\n| Campo | Valor |\n|---|---|\n| Status | bloqueado |\n")
        w(self.root, "meetings/2026-11-02-x.md", "| # | Destino | Decisão |\n|---|---|---|\n| 1 | PRD | proposto |\n")
        r = subprocess.run([sys.executable, SCRIPT, "--project-root", self.root, "--fila", "--json"], capture_output=True, text=True)
        tipos = {x["tipo"] for x in json.loads(r.stdout)}
        self.assertIn("Parada", tipos)
        self.assertIn("Reunião", tipos)

    def test_provisional_decisions_never_wait_for_the_user(self):
        self.full(sprint="em execução")
        w(self.root, "sprints/S09/README.md", "# S09\n> **Status:** fechada\n\n## Decisões provisórias\n"
          "| Task | Lacuna | Decisão adotada | Alternativa | Como reverter | Confirmação |\n|---|---|---|---|---|---|\n"
          "| S09-BE-02 | LAC-012 | teto 12 por nível | sem teto | trocar a constante | pendente |\n"
          "| S09-BE-03 | LAC-013 | ordem RN-04 | ordem do UC | reordenar tick | confirmada |\n\n## Prontidão\n")
        r = subprocess.run([sys.executable, SCRIPT, "--project-root", self.root, "--fila", "--json"], capture_output=True, text=True)
        prov = [x for x in json.loads(r.stdout) if x["tipo"] == "Decisão provisória"]
        self.assertEqual(prov, [])  # 0.26: decisão dos agentes não espera confirmação

    def test_adopted_project_formats_are_tolerated(self):
        self.full(sprint="aprovada")
        os.remove(os.path.join(self.root, "docs/produto/brief.md"))
        w(self.root, "docs/produto/briefing.md", "# B\n")
        w(self.root, "epics/EP-09-x/README.md", "# EP\n> **Status:** planejado em 14/10/2026; fluxos a confirmar\n")
        w(self.root, "decisions/ADR-050-contrato-velho.md", "# ADR-050 — Contrato velho\n> **Status:** substituído por ADR-051\n")
        s = self.state()
        pend = " ".join(sum(s["pendencias"].values(), []))
        self.assertNotIn("brief", pend)
        self.assertIn("EP-09-x", pend)
        self.assertEqual([e for e in s["resumo"]["epicos"]["por_status"] if e.startswith("planejado")], ["planejado"])
        self.assertNotIn("ADR-050", pend)  # substituída não conta como ADR do tema

    def test_roadmap_epics_stay_out_of_gate_and_legacy_sprints_are_reported(self):
        self.full(sprint="aprovada")
        w(self.root, "epics/EP-08-longe/README.md", "# EP\n> **Status:** roadmap (depois do piloto)\n")
        w(self.root, "epics/EP-09-prosa/README.md", "# EP\n> **Status:** etapas 1 e 2 na dev desde 11/10\n")
        s = self.state()
        pend = " ".join(sum(s["pendencias"].values(), []))
        self.assertNotIn("EP-08-longe", pend)
        self.assertIn("EP-09-prosa", pend)
        self.assertEqual(s["resumo"]["epicos"]["por_status"].get("fora do vocabulario"), 1)

    def test_legacy_sprint_files_give_next_free_number(self):
        self.full(sprint="aprovada")
        import shutil
        shutil.rmtree(os.path.join(self.root, "sprints", "S01"))
        w(self.root, "sprints/S03.md", "x")
        w(self.root, "sprints/S04-DONE.md", "x")
        s = self.state()
        self.assertEqual(s["resumo"]["sprints_legadas"]["proximo"], "S05")
        self.assertTrue(any("S05" in x for x in sum(s["pendencias"].values(), [])))

    def test_active_sprint_with_open_gates_warns_and_external_tasks_are_listed(self):
        self.full(sprint="em execução")
        os.remove(os.path.join(self.root, "docs/produto/prd.md"))
        w(self.root, "sprints/S01/docs.md", "# T\n\n## S01-DC-01 — reunião\n| Campo | Valor |\n|---|---|\n| Status | externo |\n")
        s = self.state()
        txt = " ".join(sum(s["pendencias"].values(), []))
        self.assertIn("portões DISCOVERY", txt)
        self.assertEqual(s["resumo"]["tasks_externas"], ["S01-DC-01"])
        self.assertEqual(s["resumo"]["tasks_bloqueadas"], [])

    def test_active_sprint_with_failing_readiness_is_flagged(self):
        self.full(sprint="em execução")
        w(self.root, "sprints/S01/backend.md", "# T\n\n## S01-BE-01 — a\n| Campo | Valor |\n|---|---|\n| ADRs | ADR-099 |\n| Depende de | nenhuma |\n| Status | pendente |\n\n**DONE WHEN**\n- x\n")
        s = self.state()
        self.assertTrue(any("prontidão da S01 em FAIL" in x for x in sum(s["pendencias"].values(), [])))


class LacunasSummaryTests(Base):
    def test_summary_counts_open_and_blocking_gaps(self):
        self.full(sprint="aprovada")
        w(self.root, "docs/lacunas.md", "| ID | Lacuna | Onde | Quem | Impacto | Status |\n|---|---|---|---|---|---|\n"
          "| LAC-001 | a | x | y | bloqueia ADR de stack | aberta |\n| LAC-002 | b | x | y | informativo | em parte |\n"
          "| LAC-003 | c | x | y | bloqueia EP-01 | resolvida — ADR-004 |\n")
        lc = self.state()["resumo"]["lacunas"]
        self.assertEqual((lc["abertas"], lc["em_parte"], lc["resolvidas"], lc["bloqueantes"]), (1, 1, 1, ["LAC-001"]))
        run(self.root, "--write")
        with open(os.path.join(self.root, "STATUS.md"), encoding="utf-8") as f:
            text = f.read()
        self.assertNotIn("bloqueantes", text)
        self.assertIn("Lacunas no formato antigo: 2 não resolvida(s)", text)
        w(self.root, "docs/decisoes-sensiveis.md", "| ID | Funcionalidade | Decisão | Por que importa | Fonte | Como reverter | Origem | Data | Situação |\n"
          "|---|---|---|---|---|---|---|---|---|\n| DS-001 | a | b | c | d | e | S01 | 2026-12-11 | aberta |\n")
        self.assertEqual(self.state()["resumo"]["registros"]["sensivel"], 1)


class BriefTests(Base):
    def test_brief_is_short_and_names_phase_and_next_command(self):
        self.full(sprint="aprovada")
        code, out = run(self.root, "--brief")
        self.assertEqual(code, 0)
        self.assertIn("fase RUN", out)
        self.assertIn("/forge-run S01", out)
        self.assertLessEqual(len(out.strip().splitlines()), 4)


class GateAndWriteTests(Base):
    def test_gate_closed_and_open(self):
        self.full(prd="rascunho")
        code, out = run(self.root, "--gate", "SPRINT")
        self.assertEqual(code, 1)
        self.assertIn("PRD", out)
        self.full()
        self.assertEqual(run(self.root, "--gate", "SPRINT")[0], 0)

    def test_write_preserves_notes(self):
        self.full(sprint="aprovada")
        w(self.root, "STATUS.md", "# velho\n\n## Notas\nminha anotação\n")
        run(self.root, "--write")
        txt = open(os.path.join(self.root, "STATUS.md"), encoding="utf-8").read()
        self.assertIn("**Fase atual:** RUN", txt)
        self.assertIn("minha anotação", txt)
        run(self.root, "--write")  # idempotente
        self.assertEqual(txt, open(os.path.join(self.root, "STATUS.md"), encoding="utf-8").read())


if __name__ == "__main__":
    unittest.main()
