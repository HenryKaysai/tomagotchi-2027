import json, os, subprocess, sys, tempfile, unittest

PRECHECK = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "forge-review", "scripts", "precheck.py"))

SCRIPT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "task.py"))
ENV = dict(os.environ, FORGE_KANBAN="off", FORGE_NOTIFY="off")

BACKEND = """# Backend

## S01-BE-01 — API
| Campo | Valor |
|---|---|
| Épico / UC | EP-01 / UC-01.01 |
| Depende de | nenhuma |
| Teste focado | TasksApiTests |
| Status | pendente |

**Objetivo.** listar.

## S01-BE-02 — Validação
| Campo | Valor |
|---|---|
| Depende de | S01-BE-01 |
| Status | pendente |

## S01-BE-03 — Ajuste (correção da revisão S01-BE-01)
| Campo | Valor |
|---|---|
| Origem | revisão S01-BE-01 |
| Status | pendente |
"""


class Base(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = os.path.join(self.tmp.name, "acme-docs")
        be = os.path.join(self.tmp.name, "acme-backend")
        os.makedirs(be)
        subprocess.run(["git", "init", "-q", be], check=True)
        subprocess.run(["git", "-C", be, "-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "--allow-empty", "-m", "init"], check=True)
        self.w("forge.toml", '[project]\nname = "acme"\n[sprint]\ntracks = ["docs", "backend"]\nbranch_pattern = "feat/{sprint}-{track}"\n'
               '[run]\nbrain = false\nmodel_fix = "sonnet"\n[[repos]]\nid = "backend"\nname = "acme-backend"\ntracks = ["backend"]\n')
        self.w("sprints/S01/backend.md", BACKEND)
        self.w("sprints/S01/README.md", "# S01\n\n## Objetivo\nAPI.\n\n## Prontidão\nPASS\n")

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

    def run_task(self, *args, env=None):
        p = subprocess.run([sys.executable, SCRIPT, *args, "--project-root", self.root], capture_output=True, text=True, env=env or ENV)
        self.assertEqual(p.returncode, 0, p.stderr + p.stdout)
        return p.stdout

    def result(self, tid, tipo, d):
        self.w(f"_bmad-output/forge/S01/result-{tid}-{tipo}.json", json.dumps(d, ensure_ascii=False))

    def status(self, tid):
        t = self.r("sprints/S01/backend.md")
        blk = t.split(f"## {tid}")[1].split("\n## ")[0]
        return blk.split("| Status |")[1].split("|")[0].strip()


class Task(Base):
    def test_start_logs_base_and_builds_pack(self):
        out = self.run_task("start", "--sprint", "S01", "--task", "S01-BE-01")
        self.assertIn("pack-S01-BE-01.md", out)
        self.assertIn("branch: feat/S01-backend", out)
        self.assertIn("teste focado: TasksApiTests", out)
        self.assertIn("correção = sonnet", out)
        self.assertTrue(out.strip().splitlines()[-1].startswith("PRÓXIMO:"))
        self.assertIn('"Leia _bmad-output/forge/S01/prompt-impl-S01-BE-01.md e siga as instruções dele."', out)
        prompt = self.r("_bmad-output/forge/S01/prompt-impl-S01-BE-01.md")
        self.assertIn("Implemente a task S01-BE-01 da sprint S01", prompt)
        self.assertIn("na branch feat/S01-backend", prompt)
        self.assertNotIn("<ID>", prompt)
        po = self.run_task("prompt", "--tipo", "cerebro", "--sprint", "S01", "--task", "S01-BE-01", "--extra", "faltam: src/A.cs")
        self.assertIn("prompt-cerebro-S01-BE-01.md", po)
        self.assertTrue(self.r("_bmad-output/forge/S01/prompt-cerebro-S01-BE-01.md").rstrip().endswith("faltam: src/A.cs"))
        d = self.r("_bmad-output/forge/S01/execucao.md")
        self.assertIn("| S01-BE-01 | início |", d)
        self.assertRegex(d, r"\| S01-BE-01 \| base \| [0-9a-f]{40} \|")
        self.assertEqual(self.status("S01-BE-01"), "em andamento")
        self.assertIn("AVISO: backend sem [tests.backend]", out)
        self.assertNotIn("AVISO", self.run_task("start", "--sprint", "S01", "--task", "S01-BE-02"))  # uma vez por sprint

    def test_ingest_impl_then_review_ok(self):
        self.w("forge.toml", self.r("forge.toml") + '[review]\nmode = "task"\n')
        self.result("S01-BE-01", "impl", {"commits": ["abc123 feat(S01-BE-01): api"], "testes": "12 OK", "precommit": "ok",
                                          "provisorias": [{"lacuna": "LAC-003", "opcao": "teto 12", "alternativa": "sem teto"}]})
        out = self.run_task("ingest", "--sprint", "S01", "--task", "S01-BE-01", "--tipo", "impl")
        self.assertIn("PRÓXIMO: subagente de revisão", out)
        d = self.r("_bmad-output/forge/S01/execucao.md")
        for ev in ("contexto", "commit", "teste", "precommit"):
            self.assertIn(f"| S01-BE-01 | {ev} |", d)
        self.assertIn("provisória: LAC-003", d)
        self.result("S01-BE-01", "revisao", {"veredito": "OK", "nivel": "leve", "completa_no_lote": True, "achados": [],
                                             "licao": "validar antes do banco"})
        out = self.run_task("ingest", "--sprint", "S01", "--task", "S01-BE-01", "--tipo", "revisao")
        self.assertIn("task feita", out)
        self.assertIn("completa no lote", self.r("_bmad-output/forge/S01/execucao.md"))
        self.assertIn("validar antes do banco", self.r("sprints/S01/README.md"))
        self.assertEqual(self.status("S01-BE-01"), "feito")

    def test_pack_has_self_review_and_unproven_items_are_logged(self):
        self.run_task("start", "--sprint", "S01", "--task", "S01-BE-01")
        self.assertIn("Autorrevisão antes do commit", self.r("_bmad-output/forge/S01/pack-S01-BE-01.md"))
        self.result("S01-BE-01", "impl", {"commits": ["a feat(S01-BE-01)"], "testes": "OK", "nao_provado": ["ensaio com Docker"]})
        out = self.run_task("ingest", "--sprint", "S01", "--task", "S01-BE-01", "--tipo", "impl")
        self.assertIn("NÃO PROVADO: ensaio com Docker", out)
        self.assertIn("DONE WHEN não provado: ensaio com Docker", self.r("_bmad-output/forge/S01/execucao.md"))

    def test_provisional_aliases_and_suite_noise(self):
        self.result("S01-BE-01", "impl", {"commits": ["a feat(S01-BE-01)"], "testes": "OK",
                                          "provisorias": [{"lacuna": "pageSize", "decisao": "ajusta a 20", "alternativa": "erro"}],
                                          "nao_provado": ["Suíte completa (fica para o fim da trilha).", "suite.py db não rodado", "teste de banco novo"]})
        self.run_task("ingest", "--sprint", "S01", "--task", "S01-BE-01", "--tipo", "impl")
        d = self.r("_bmad-output/forge/S01/execucao.md")
        self.assertIn("adotado: ajusta a 20", d)
        self.assertEqual(d.count("DONE WHEN não provado"), 1)
        self.assertIn("não provado: teste de banco novo", d)

    def test_review_adjustments_in_task_and_grave(self):
        self.result("S01-BE-01", "revisao", {"veredito": "AJUSTES", "nivel": "leve", "achados": [{"severidade": "MÉDIA", "destino": "na task", "texto": "x"}]})
        out = self.run_task("ingest", "--sprint", "S01", "--task", "S01-BE-01", "--tipo", "revisao")
        self.assertIn("correção na task", out)
        self.assertNotEqual(self.status("S01-BE-01"), "feito")
        self.result("S01-BE-01", "correcao", {"commits": ["def456 fix(S01-BE-01): x"], "testes": "OK"})
        self.run_task("ingest", "--sprint", "S01", "--task", "S01-BE-01", "--tipo", "correcao")
        self.assertEqual(self.status("S01-BE-01"), "feito")
        self.result("S01-BE-02", "revisao", {"veredito": "GRAVE", "grave_tipo": "(a)", "pergunta": "mudar o contrato?"})
        out = self.run_task("ingest", "--sprint", "S01", "--task", "S01-BE-02", "--tipo", "revisao")
        self.assertIn("parada da task", out)
        self.assertEqual(self.status("S01-BE-02"), "bloqueado")

    def test_partial_subagent_hands_off_and_stops_after_cap(self):
        self.w("forge.toml", self.r("forge.toml").replace('[run]\n', '[run]\nsubagent_max_continuations = 1\n'))
        self.run_task("start", "--sprint", "S01", "--task", "S01-BE-01")
        self.result("S01-BE-01", "impl", {"commits": ["a1 feat(S01-BE-01): parte 1"], "testes": "5 OK", "parcial": True, "restante": "rota DELETE"})
        out = self.run_task("ingest", "--sprint", "S01", "--task", "S01-BE-01", "--tipo", "impl")
        self.assertIn("subagente de continuação", out)
        self.assertIn("rota DELETE", self.r("_bmad-output/forge/S01/handoff-S01-BE-01.md"))
        self.assertIn("Passagem do subagente anterior", self.r("_bmad-output/forge/S01/pack-S01-BE-01.md"))
        out = self.run_task("ingest", "--sprint", "S01", "--task", "S01-BE-01", "--tipo", "impl")
        self.assertIn("parada da task", out)

    def test_pack_lists_files_from_dependency_commits(self):
        be = os.path.join(self.tmp.name, "acme-backend")
        os.makedirs(os.path.join(be, "src"))
        with open(os.path.join(be, "src", "Agenda.cs"), "w") as f:
            f.write("x")
        subprocess.run(["git", "-C", be, "add", "."], check=True)
        subprocess.run(["git", "-C", be, "-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "-m", "feat(S01-BE-01): agenda"], check=True)
        self.run_task("start", "--sprint", "S01", "--task", "S01-BE-02")
        pack = self.r("_bmad-output/forge/S01/pack-S01-BE-02.md")
        self.assertIn("Arquivos prováveis", pack)
        self.assertIn("`src/Agenda.cs`", pack)

    def test_fix_batch_shares_one_review(self):
        self.w("forge.toml", self.r("forge.toml") + '[review]\nmode = "task"\n')
        out = self.run_task("start", "--sprint", "S01", "--task", "S01-BE-02", "--task", "S01-BE-03")
        self.assertIn("correção em lote", out)
        for t in ("S01-BE-02", "S01-BE-03"):
            self.result(t, "impl", {"commits": [f"x fix({t})"], "testes": "OK"})
        out = self.run_task("ingest", "--sprint", "S01", "--task", "S01-BE-02", "--task", "S01-BE-03", "--tipo", "impl")
        self.assertIn("lote de correções", out)
        self.result("S01-BE-02", "revisao", {"veredito": "OK", "nivel": "leve"})
        self.run_task("ingest", "--sprint", "S01", "--task", "S01-BE-02", "--task", "S01-BE-03", "--tipo", "revisao")
        self.assertEqual((self.status("S01-BE-02"), self.status("S01-BE-03")), ("feito", "feito"))


INDEP = """# Backend

## S01-BE-01 — A
| Campo | Valor |
|---|---|
| Status | pendente |

## S01-BE-02 — B
| Campo | Valor |
|---|---|
| Status | pendente |

## S01-BE-03 — C
| Campo | Valor |
|---|---|
| Status | pendente |
"""


class GroupAndSession(Base):
    def setUp(self):
        super().setUp()
        self.w("sprints/S01/backend.md", INDEP)
        dst = os.path.join(self.root, ".claude", "skills", "forge-review", "scripts")
        os.makedirs(dst)
        os.symlink(PRECHECK, os.path.join(dst, "precheck.py"))
        self.be = os.path.join(self.tmp.name, "acme-backend")

    def commit(self, tid, name):
        for rel in (f"src/{name}.py", f"tests/test_{name}.py"):
            os.makedirs(os.path.join(self.be, os.path.dirname(rel)), exist_ok=True)
            with open(os.path.join(self.be, rel), "w") as f:
                f.write("def f():\n    return 1\n")
        subprocess.run(["git", "-C", self.be, "add", "."], check=True)
        subprocess.run(["git", "-C", self.be, "-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "-m", f"feat({tid}): {name}"], check=True)

    def implement(self, tid, name):
        self.run_task("start", "--sprint", "S01", "--task", tid)
        self.commit(tid, name)
        self.result(tid, "impl", {"commits": [f"x feat({tid})"], "testes": "OK"})
        return self.run_task("ingest", "--sprint", "S01", "--task", tid, "--tipo", "impl")

    def test_light_tasks_share_one_review(self):
        self.w("forge.toml", self.r("forge.toml") + "[review]\nmode = \"task\"\ngroup_light = 2\n")
        out = self.implement("S01-BE-01", "a")
        self.assertIn("PRÓXIMO: revisão no grupo (1 de 2); próxima task da trilha: S01-BE-02", out)
        nt = subprocess.run([sys.executable, os.path.join(os.path.dirname(SCRIPT), "next_tasks.py"), "--sprint", "S01", "--project-root", self.root],
                            capture_output=True, text=True).stdout
        self.assertIn("na fila da revisão em grupo: S01-BE-01", nt)
        self.assertNotIn("próximas: S01-BE-01", nt)
        out = self.implement("S01-BE-02", "b")
        self.assertIn("forge-review grupo S01 backend S01-BE-01,S01-BE-02", out)
        self.assertIn("--task S01-BE-01 --task S01-BE-02", out)
        self.result("S01-BE-01", "revisao", {"veredito": "AJUSTES", "nivel": "automatica",
                                             "achados": [{"severidade": "MÉDIA", "destino": "na task", "task": "S01-BE-02", "texto": "x"}]})
        out = self.run_task("ingest", "--sprint", "S01", "--task", "S01-BE-01", "--task", "S01-BE-02", "--tipo", "revisao")
        self.assertIn("correção na task S01-BE-02", out)
        self.assertEqual((self.status("S01-BE-01"), self.status("S01-BE-02")), ("feito", "em andamento"))
        self.assertFalse(os.path.exists(os.path.join(self.root, "_bmad-output/forge/S01/grupo-revisao-backend.json")))

    def test_sensitive_task_is_reviewed_alone(self):
        self.w("forge.toml", self.r("forge.toml") + "[review]\nmode = \"task\"\ngroup_light = 2\n")
        out = self.implement("S01-BE-01", "auth_token")
        self.assertIn("PRÓXIMO: subagente de revisão", out)
        self.assertNotIn("grupo", out)

    def test_orchestrator_session_is_cut_after_n_tasks(self):
        self.w("forge.toml", self.r("forge.toml").replace("[run]\n", "[run]\norchestrator_max_tasks = 2\n") + "[review]\nmode = \"task\"\ngroup_light = 1\n")
        for tid, n in (("S01-BE-01", "a"), ("S01-BE-02", "b")):
            self.implement(tid, n)
            self.result(tid, "revisao", {"veredito": "OK", "nivel": "leve"})
            out = self.run_task("ingest", "--sprint", "S01", "--task", tid, "--tipo", "revisao")
        self.assertIn("fim do lote da sessão (2 tasks", out)
        self.assertIn("--retomar", out)
        self.assertTrue(os.path.exists(os.path.join(self.root, "_bmad-output/forge/S01/passagem.md")))

    def review_ok(self, tid, extra=None):
        self.result(tid, "revisao", dict({"veredito": "OK", "nivel": "leve"}, **(extra or {})))
        return self.run_task("ingest", "--sprint", "S01", "--task", tid, "--tipo", "revisao")

    def test_track_end_asks_for_lote_suite_and_stop(self):
        self.w("forge.toml", self.r("forge.toml") + "[review]\nmode = \"task\"\ngroup_light = 1\n")
        for tid, n in (("S01-BE-01", "a"), ("S01-BE-02", "b")):
            self.implement(tid, n)
            out = self.review_ok(tid, {"completa_no_lote": True} if tid == "S01-BE-01" else None)
            self.assertNotIn("fim da trilha", out)
        self.implement("S01-BE-03", "c")
        out = self.review_ok("S01-BE-03")
        self.assertIn("fim da trilha backend", out)
        self.assertIn("forge-review lote S01 backend", out)
        self.assertIn("task.py fim --sprint S01 --trilha backend", out)
        self.w("sprints/S01/revisoes/S01-BE-lote.md", "# lote\n")
        self.assertNotIn("forge-review lote", self.review_ok("S01-BE-03"))

    def test_track_end_result_creates_fixes_or_closes_the_track(self):
        self.w("_bmad-output/forge/S01/result-fim-backend.json", json.dumps({
            "suites": [{"repo": "backend", "tipo": "db", "resultado": "FALHOU", "resumo": "21 falhas de login 403"}],
            "ambiente": ["postgres-testes iniciado"],
            "correcoes": [{"titulo": "Fábricas sem o segundo fator", "objetivo": "voltar a passar", "done_when": ["21 falhas passam"],
                           "teste_focado": "FullyQualifiedName~Audit", "repositorio": "acme-backend"}]}))
        out = self.run_task("fim", "--sprint", "S01", "--trilha", "backend")
        self.assertIn("correções criadas: S01-BE-04", out)
        blk = self.r("sprints/S01/backend.md").split("## S01-BE-04")[1]
        for x in ("Fábricas sem o segundo fator (correção da suíte completa)", "| Depende de | S01-BE-03 |", "| Status | pendente |",
                  "| Origem | suíte completa do fim da trilha backend", "- 21 falhas passam"):
            self.assertIn(x, blk)
        self.assertIn("suíte db de backend no fim da trilha backend: FALHOU", self.r("_bmad-output/forge/S01/execucao.md"))
        self.w("_bmad-output/forge/S01/result-fim-backend.json", json.dumps({"suites": [{"repo": "backend", "tipo": "db", "resultado": "OK"}],
                                                                             "pendente_usuario": ["smoke test com Docker no host"]}))
        self.assertIn("parada da trilha backend", self.run_task("fim", "--sprint", "S01", "--trilha", "backend"))
        self.w("_bmad-output/forge/S01/result-fim-backend.json", json.dumps({"suites": [{"repo": "backend", "tipo": "db", "resultado": "OK"}]}))
        out = self.run_task("fim", "--sprint", "S01", "--trilha", "backend")
        self.assertIn("trilha backend fechada", out)
        self.assertIn("ENCERRE", out)
        self.assertTrue(os.path.exists(os.path.join(self.root, "_bmad-output/forge/S01/passagem.md")))

    def test_db_suite_only_at_the_last_code_track(self):
        base = self.r("forge.toml").replace('tracks = ["docs", "backend"]', 'tracks = ["docs", "backend", "testes"]')
        base += '[review]\nmode = \"task\"\ngroup_light = 1\n[tests]\nat = \"trilha\"\n[tests.backend]\nfast = "f"\ndb = "d"\n'
        self.w("forge.toml", base)
        self.w("sprints/S01/testes.md", "# Testes\n\n## S01-TS-01 — E2E\n| Campo | Valor |\n|---|---|\n| Repositório | acme-backend |\n| Status | pendente |\n")
        for tid, n in (("S01-BE-01", "a"), ("S01-BE-02", "b"), ("S01-BE-03", "c")):
            self.implement(tid, n)
            out = self.review_ok(tid)
        self.assertIn("fim da trilha backend", out)
        self.assertIn("nada a rodar", out)  # backend tem db: a suíte com banco do fim da sprint cobre a rápida
        self.assertIn("task.py fim --sprint S01 --trilha backend --vazio", out)
        self.assertNotIn("db --final", out)
        self.assertIn("trilha backend fechada", self.run_task("fim", "--sprint", "S01", "--trilha", "backend", "--vazio"))
        self.w("forge.toml", base.replace("[tests]\n", "[tests]\nfast_with_db = true\n"))
        self.assertIn("suíte rápida: suite.py --repo backend fast", self.review_ok("S01-BE-03"))
        self.w("forge.toml", base)
        self.implement("S01-TS-01", "e2e")
        out = self.review_ok("S01-TS-01")
        self.assertIn("fim da trilha testes", out)
        self.assertIn("suíte com banco da sprint, uma vez: suite.py --repo backend db --final", out)
        self.w("forge.toml", base.replace("[tests]\n", '[tests]\ndb_at = "trilha"\n'))
        self.assertIn("db --final", self.review_ok("S01-BE-03"))  # modo antigo: no fim de cada trilha

    def fake_session(self, ctx):
        tdir = os.path.join(self.tmp.name, "transcripts")
        os.makedirs(tdir, exist_ok=True)
        with open(os.path.join(tdir, "s1.jsonl"), "w") as f:
            f.write(json.dumps({"type": "assistant", "message": {"usage": {"input_tokens": 10, "cache_read_input_tokens": ctx - 10}}}) + "\n")
        return dict(ENV, FORGE_TRANSCRIPTS=tdir)

    def test_big_conversation_refuses_start_and_cuts_after_a_task(self):
        env = self.fake_session(220_000)
        out = self.run_task("start", "--sprint", "S01", "--task", "S01-BE-01", env=env)
        self.assertIn("conversa com 220 mil de contexto", out)
        self.assertEqual(self.status("S01-BE-01"), "pendente")  # nada iniciado
        self.assertIn("pack-S01-BE-01.md", self.run_task("start", "--sprint", "S01", "--task", "S01-BE-01", "--forcar", env=env))
        self.w("forge.toml", self.r("forge.toml") + "[review]\nmode = \"task\"\ngroup_light = 1\n")
        self.commit("S01-BE-01", "a")
        self.result("S01-BE-01", "impl", {"commits": ["x feat(S01-BE-01)"], "testes": "OK"})
        self.run_task("ingest", "--sprint", "S01", "--task", "S01-BE-01", "--tipo", "impl", env=env)
        self.result("S01-BE-01", "revisao", {"veredito": "OK", "nivel": "leve"})
        out = self.run_task("ingest", "--sprint", "S01", "--task", "S01-BE-01", "--tipo", "revisao", env=env)
        self.assertIn("fim do lote da sessão (contexto do orquestrador em 220 mil", out)
        small = self.fake_session(90_000)
        self.assertIn("pack-S01-BE-02.md", self.run_task("start", "--sprint", "S01", "--task", "S01-BE-02", env=small))

    def test_flaky_goes_to_backlog_and_rerun_only_failed(self):
        sp = os.path.join(self.root, ".claude", "skills", "forge-sprint", "scripts")
        os.makedirs(sp)
        os.symlink(os.path.join(os.path.dirname(PRECHECK), "..", "..", "forge-sprint", "scripts", "backlog.py"), os.path.join(sp, "backlog.py"))
        self.w("forge.toml", self.r("forge.toml") + "[review]\nmode = \"task\"\ngroup_light = 1\n[tests]\nat = \"trilha\"\n[tests.backend]\nfast = \"f\"\ndb = \"d\"\n")
        self.w("_bmad-output/forge/S01/result-fim-backend.json", json.dumps({
            "suites": [{"repo": "backend", "tipo": "fast", "resultado": "INSTÁVEL", "resumo": "1 falha que passa isolada"},
                       {"repo": "backend", "tipo": "db", "resultado": "FALHOU", "resumo": "2 falhas"}],
            "instaveis": [{"teste": "MyProfileTests.Exporta", "repo": "acme-backend", "sintoma": "falha na suíte, passa isolado"}],
            "correcoes": [{"titulo": "Duas falhas com banco", "objetivo": "passar"}]}))
        out = self.run_task("fim", "--sprint", "S01", "--trilha", "backend")
        self.assertIn("teste instável: MyProfileTests.Exporta", out)
        self.assertIn("MyProfileTests.Exporta", self.r("sprints/backlog.md"))
        self.assertEqual(out.count("correções criadas: S01-BE-04"), 1)
        for tid, n in (("S01-BE-01", "a"), ("S01-BE-02", "b"), ("S01-BE-03", "c")):
            self.implement(tid, n)
            self.review_ok(tid)
        self.implement("S01-BE-04", "fix")
        out = self.review_ok("S01-BE-04")
        self.assertIn("de novo SÓ o que falhou na rodada anterior (o resto já passou): suite.py --repo backend db --final", out)
        self.assertNotIn("backend fast", out)

    def test_signal_for_the_loop(self):
        self.w("forge.toml", self.r("forge.toml").replace("[run]\n", "[run]\nprovisional_max = 1\n") + '[review]\nmode = "task"\n')
        self.run_task("start", "--sprint", "S01", "--task", "S01-BE-01")
        prov = [{"lacuna": "a", "opcao": "b"}, {"lacuna": "c", "opcao": "d"}]
        self.result("S01-BE-01", "impl", {"commits": ["x"], "testes": "OK", "provisorias": prov})
        self.run_task("ingest", "--sprint", "S01", "--task", "S01-BE-01", "--tipo", "impl")
        sig = json.loads(self.r("_bmad-output/forge/S01/proximo.json"))
        self.assertEqual(sig["acao"], "parar")
        self.assertIn("teto de provisórias", sig["motivo"])
        self.w("_bmad-output/forge/S01/result-fim-backend.json", json.dumps({"suites": [{"repo": "backend", "tipo": "fast", "resultado": "OK"}]}))
        self.run_task("fim", "--sprint", "S01", "--trilha", "backend")
        self.assertEqual(json.loads(self.r("_bmad-output/forge/S01/proximo.json"))["acao"], "retomar")

    def test_task_with_origin_joins_the_group(self):
        self.w("forge.toml", self.r("forge.toml") + "[review]\nmode = \"task\"\ngroup_light = 3\n")
        self.w("sprints/S01/backend.md", INDEP.replace("## S01-BE-01 — A\n| Campo | Valor |\n|---|---|\n",
                                                       "## S01-BE-01 — A\n| Campo | Valor |\n|---|---|\n| Origem | suíte com banco: 3 falhas |\n"))
        self.assertIn("revisão no grupo (1 de 3)", self.implement("S01-BE-01", "a"))

    def test_provisional_cap_stops_once_then_resets(self):
        self.w("forge.toml", self.r("forge.toml").replace("[run]\n", "[run]\nprovisional_max = 1\n") + "[review]\nmode = \"task\"\ngroup_light = 1\n")
        self.run_task("start", "--sprint", "S01", "--task", "S01-BE-01")
        prov = [{"lacuna": "LAC-1", "opcao": "a", "alternativa": "b"}, {"lacuna": "LAC-2", "opcao": "c", "alternativa": "d"}]
        self.result("S01-BE-01", "impl", {"commits": ["x feat(S01-BE-01)"], "testes": "OK", "provisorias": prov})
        out = self.run_task("ingest", "--sprint", "S01", "--task", "S01-BE-01", "--tipo", "impl")
        self.assertIn("parada GERAL (teto de provisórias: 2", out)
        self.run_task("start", "--sprint", "S01", "--task", "S01-BE-02")
        self.result("S01-BE-02", "impl", {"commits": ["y feat(S01-BE-02)"], "testes": "OK", "provisorias": prov[:1]})
        self.assertIn("PRÓXIMO: subagente de revisão", self.run_task("ingest", "--sprint", "S01", "--task", "S01-BE-02", "--tipo", "impl"))

class AutonomousDefaults(GroupAndSession):
    """Padrões da 0.26: revisão no lote da trilha, testes uma vez no fim da sprint, registros em docs/."""

    def setUp(self):
        super().setUp()
        reg = os.path.join(self.root, ".claude", "skills", "forge-discovery", "scripts")
        os.makedirs(reg)
        os.symlink(os.path.normpath(os.path.join(os.path.dirname(PRECHECK), "..", "..", "forge-discovery", "scripts", "registros.py")),
                   os.path.join(reg, "registros.py"))

    def test_tasks_are_done_and_reviewed_once_per_track(self):
        self.w("forge.toml", self.r("forge.toml") + '[review]\nmode = "trilha"\n')
        out = self.implement("S01-BE-01", "a")
        self.assertIn("revisão no lote da trilha backend", out)
        self.assertEqual(self.status("S01-BE-01"), "feito")
        self.implement("S01-BE-02", "b")
        out = self.implement("S01-BE-03", "c")
        self.assertIn("forge-review grupo S01 backend S01-BE-01,S01-BE-02,S01-BE-03", out)
        self.result("S01-BE-01", "revisao", {"veredito": "OK", "nivel": "leve"})
        out = self.run_task("ingest", "--sprint", "S01", "--task", "S01-BE-01", "--task", "S01-BE-02", "--task", "S01-BE-03", "--tipo", "revisao")
        self.assertIn("fim da trilha backend", out)

    def test_no_suite_until_the_last_code_track(self):
        base = self.r("forge.toml").replace('tracks = ["docs", "backend"]', 'tracks = ["docs", "backend", "frontend"]')
        base += '[tests]\n[tests.backend]\nfast = "f"\n'
        self.w("forge.toml", base)
        self.w("sprints/S01/frontend.md", "# Front\n\n## S01-FE-01 — Tela\n| Campo | Valor |\n|---|---|\n| Repositório | acme-backend |\n| Status | pendente |\n")
        for tid, n in (("S01-BE-01", "a"), ("S01-BE-02", "b"), ("S01-BE-03", "c")):
            out = self.implement(tid, n)
        self.result("S01-BE-01", "revisao", {"veredito": "OK", "nivel": "leve"})
        out = self.run_task("ingest", "--sprint", "S01", "--task", "S01-BE-01", "--task", "S01-BE-02", "--task", "S01-BE-03", "--tipo", "revisao")
        self.assertIn("nada a rodar (os testes rodam uma vez", out)
        self.w("sprints/S01/revisoes/S01-final.md", "# final\n")
        self.assertNotIn("suite.py --repo backend fast", out)
        out = self.implement("S01-FE-01", "d")
        self.result("S01-FE-01", "revisao", {"veredito": "OK", "nivel": "leve"})
        out = self.run_task("ingest", "--sprint", "S01", "--task", "S01-FE-01", "--tipo", "revisao")
        self.assertIn("suite.py --repo backend fast", out)

    def test_sensitive_decisions_are_registered_not_stopped(self):
        self.run_task("start", "--sprint", "S01", "--task", "S01-BE-01")
        self.commit("S01-BE-01", "a")
        self.result("S01-BE-01", "impl", {"commits": ["x feat(S01-BE-01)"], "testes": "escritos, rodam no fim da sprint",
                                          "sensiveis": [{"funcionalidade": "Prontuário › anexo", "decisao": "criptografa em repouso",
                                                         "porque": "dado de saúde", "fonte": "LGPD art. 11"}],
                                          "cliente": [{"funcionalidade": "Agenda", "decisao": "pergunta: encaixe?; adotado: sim"}]})
        out = self.run_task("ingest", "--sprint", "S01", "--task", "S01-BE-01", "--tipo", "impl")
        self.assertIn("registro sensivel: DS-001", out)
        self.assertIn("registro cliente: PC-001", out)
        self.assertNotIn("parada", out)
        self.assertIn("| DS-001 | Prontuário › anexo | criptografa em repouso | dado de saúde | LGPD art. 11 |", self.r("docs/decisoes-sensiveis.md"))

    def test_sprint_mode_reviews_once_at_the_end_then_unit_tests(self):
        base = self.r("forge.toml").replace("[run]\n", '[run]\nmodel_review_full = "opus"\n') + '[tests]\n[tests.backend]\nfast = "f"\ndb = "d"\n'
        self.w("forge.toml", base)
        out = self.implement("S01-BE-01", "a")
        self.assertIn("revisão final no fim da sprint", out)
        self.assertEqual(self.status("S01-BE-01"), "feito")
        self.implement("S01-BE-02", "b")
        out = self.implement("S01-BE-03", "c")
        self.assertIn("forge-review final S01", out)
        self.assertIn("model_review_full = opus", out)
        self.assertNotIn("suite.py", out)
        self.assertIn("revisao/backend.md", out)
        self.w("_bmad-output/forge/S01/result-final-backend.json", json.dumps({"veredito": "OK", "achados": [], "correcoes": [], "conferidos": json.loads(self.r("_bmad-output/forge/S01/revisao/backend.json"))["obrigatorios"]}))
        out = self.run_task("ingest", "--sprint", "S01", "--task", "S01-BE-03", "--tipo", "final")
        self.assertIn("suite.py --repo backend fast", out)
        self.assertNotIn("db --final", out)  # só testes unitários

    # ---------- 0.28 ----------

    def repo(self):
        return os.path.join(self.tmp.name, "acme-backend")

    def code(self, tid, name):
        p = os.path.join(self.repo(), name)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w") as f:
            f.write("a\nb\n")
        g = ["git", "-C", self.repo(), "-c", "user.email=t@t", "-c", "user.name=t"]
        subprocess.run([*g, "add", "-A"], check=True)
        subprocess.run([*g, "commit", "-q", "-m", f"feat({tid}): x"], check=True)

    def all_done(self):
        for tid, n in (("S01-BE-01", "src/Auth.cs"), ("S01-BE-02", "src/Tela.cs"), ("S01-BE-03", "src/Outro.cs")):
            self.run_task("start", "--sprint", "S01", "--task", tid)
            self.code(tid, n)
            self.result(tid, "impl", {"commits": [f"x feat({tid})"], "testes": "escritos"})
            out = self.run_task("ingest", "--sprint", "S01", "--task", tid, "--tipo", "impl")
        return out

    def final(self, **d):
        self.w("_bmad-output/forge/S01/result-final-backend.json", json.dumps(dict({"veredito": "OK"}, **d)))
        return self.run_task("ingest", "--sprint", "S01", "--task", "S01-BE-03", "--tipo", "final")

    def close(self, *args, env=ENV):
        return subprocess.run([sys.executable, SCRIPT, "fechar", "--sprint", "S01", "--project-root", self.root, *args], capture_output=True, text=True, env=env)

    def test_final_review_must_open_the_files(self):
        self.assertIn("3 arquivo(s) a abrir", self.all_done())
        self.assertIn("não abriu 2 de 3", self.final(conferidos=["src/Auth.cs:10"]))
        self.assertFalse(os.path.exists(os.path.join(self.root, "sprints/S01/revisoes/S01-final.md")))
        self.final(conferidos=["src/Auth.cs", "./src/Tela.cs"], achados=[{"severidade": "media", "onde": "src/Auth.cs:1", "texto": "x"}], veredito="AJUSTES")
        rel = self.r("sprints/S01/revisoes/S01-final.md")  # na segunda passada aceita e escreve o que faltou
        self.assertIn("2 de 3", rel)
        self.assertIn("**Não conferidos em backend:** `src/Outro.cs`", rel)
        self.assertIn("| 1 | MÉDIA | backend: src/Auth.cs:1 |", rel)

    def test_declared_files_are_checked_against_the_transcript(self):
        self.all_done()
        tdir = os.path.join(self.tmp.name, "conversas")
        os.makedirs(os.path.join(tdir, "s1", "subagents"))
        evs = [{"message": {"content": "Rode a skill forge-review em modo `final S01 backend`"}},
               {"message": {"content": [{"type": "tool_use", "id": "1", "name": "Read", "input": {"file_path": os.path.join(self.repo(), "src/Auth.cs")}}]}},
               {"message": {"content": [{"type": "tool_result", "tool_use_id": "1", "content": "a"}]}}]
        with open(os.path.join(tdir, "s1", "subagents", "agent-1.jsonl"), "w") as f:
            f.write("\n".join(json.dumps(e) for e in evs))
        self.w("_bmad-output/forge/S01/result-final-backend.json", json.dumps({"veredito": "OK", "conferidos": ["src/Auth.cs", "src/Tela.cs", "src/Outro.cs"]}))
        ing = lambda: self.run_task("ingest", "--sprint", "S01", "--task", "S01-BE-03", "--tipo", "final", env=dict(ENV, FORGE_TRANSCRIPTS=tdir))
        self.assertIn("não abriu 2 de 3 arquivo(s) obrigatórios (2 declarado(s)", ing())
        ing()
        self.assertIn("| 1 de 3 | registro da conversa |", self.r("sprints/S01/revisoes/S01-final.md"))

    def test_close_asks_for_the_test_guide(self):
        self.all_done()
        self.final(conferidos=["src/Auth.cs", "src/Tela.cs", "src/Outro.cs"])
        with open(os.path.join(self.root, "_bmad-output/forge/S01/execucao.md"), "a") as f:
            f.write("| 2026-12-13 10:00 | S01-BE-01 | nota | DONE WHEN não provado: migração X não rodou com banco |\n")
        r = self.close("--aceitar", "backend=ok")
        self.assertEqual(r.returncode, 1)
        self.assertIn("falta o roteiro de teste: 1 item", r.stdout)
        self.w("sprints/S01/roteiro-de-teste.md", "# Roteiro\n")
        self.w("sprints/S00/README.md", "# S00\n\n> **Status:** fechada (01/12/2026)\n")
        for f in ("execucao.md", "passagem.md", "fechamento.json", "pack-S00-BE-01.md", "result-S00-BE-01-impl.json"):
            self.w(f"_bmad-output/forge/S00/{f}", "x")
        self.w("_bmad-output/forge/tmp/S00-BE-01.diff", "x")
        self.w("_bmad-output/forge/tmp/S01-BE-01.diff", "x")
        r = self.close()
        self.assertEqual(r.returncode, 0, r.stdout)
        self.assertIn("temporário das sprints já fechadas apagado: 3 item(ns)", r.stdout)
        self.assertEqual(sorted(os.listdir(os.path.join(self.root, "_bmad-output/forge/S00"))), ["execucao.md", "fechamento.json", "passagem.md"])
        self.assertTrue(os.path.exists(os.path.join(self.root, "_bmad-output/forge/tmp/S01-BE-01.diff")))
        self.assertTrue(os.path.exists(os.path.join(self.root, "_bmad-output/forge/S01/pack-S01-BE-01.md")))
        self.assertIn("[roteiro de teste](roteiro-de-teste.md)", self.r("sprints/S01/README.md"))

    def test_same_suite_result_is_not_registered_twice(self):
        d = {"suites": [{"repo": "backend", "tipo": "fast", "resultado": "FALHOU"}], "correcoes": [{"titulo": "X", "objetivo": "y"}]}
        self.w("_bmad-output/forge/S01/result-fim-backend.json", json.dumps(d))
        self.run_task("fim", "--sprint", "S01", "--trilha", "backend")
        p = subprocess.run([sys.executable, SCRIPT, "fim", "--sprint", "S01", "--trilha", "backend", "--project-root", self.root], capture_output=True, text=True, env=ENV)
        self.assertNotEqual(p.returncode, 0)
        self.assertEqual(self.r("sprints/S01/backend.md").count("correção da suíte completa"), 1)

    def test_close_needs_green_suite_or_the_user(self):
        self.w("sprints/S01/README.md", "# S01\n\n> **Status:** em execução · **Contrato:** x\n")
        self.all_done()
        self.final(conferidos=["src/Auth.cs", "src/Tela.cs", "src/Outro.cs"])
        r = self.close()
        self.assertEqual(r.returncode, 1)
        self.assertIn("backend: a suíte não rodou", r.stdout)
        self.assertNotEqual(self.close("--aceitar", "backend=ok", env=dict(ENV, FORGE_LOOP_CHILD="1")).returncode, 0)
        self.assertIn("em execução", self.r("sprints/S01/README.md"))
        self.w("_bmad-output/forge/S01/result-fim-backend.json", json.dumps({"suites": [{"repo": "backend", "tipo": "fast", "resultado": "OK", "resumo": "12 passaram"}]}))
        self.run_task("fim", "--sprint", "S01", "--trilha", "backend")
        self.code("S01-BE-03", "src/Novo.cs")
        self.assertIn("há commit depois da última rodada", self.close().stdout)
        r = self.close("--aceitar", "backend=pode fechar")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        t = self.r("sprints/S01/README.md")
        self.assertIn("**Status:** fechada (", t)
        self.assertIn("aceito pelo usuário: pode fechar", t)

    def test_denied_command_counts_per_task_and_only_when_it_blocked(self):
        ing = lambda tid: self.run_task("ingest", "--sprint", "S01", "--task", tid, "--tipo", "impl")
        self.run_task("start", "--sprint", "S01", "--task", "S01-BE-01")
        self.code("S01-BE-01", "src/a.cs")
        self.result("S01-BE-01", "impl", {"commits": ["x feat(S01-BE-01)"], "negado": "Write negado"})
        self.assertNotIn("comando negado (", ing("S01-BE-01"))
        self.assertEqual(self.status("S01-BE-01"), "feito")
        for n in (1, 2):
            self.run_task("start", "--sprint", "S01", "--task", "S01-BE-02")
            self.result("S01-BE-02", "impl", {"negado": "Write negado"})
            out = ing("S01-BE-02")
            self.assertEqual("parada GERAL" in out, n == 2, out)
        self.assertEqual(self.status("S01-BE-02"), "bloqueado")

    def test_repo_by_id_and_custom_track_branch(self):
        agent = os.path.join(self.tmp.name, "acme-agent")
        subprocess.run(["git", "init", "-q", agent], check=True)
        subprocess.run(["git", "-C", agent, "-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "--allow-empty", "-m", "i"], check=True)
        self.w("forge.toml", self.r("forge.toml").replace('"backend"]\nbranch', '"backend", "exames-agent"]\nbranch')
               + '[[repos]]\nid = "exames-agent"\nname = "acme-agent"\ntracks = ["exames-agent"]\n')
        self.w("sprints/S01/exames-agent.md", "# EA\n\n## S01-EA-01 — X\n| Campo | Valor |\n|---|---|\n| Repositório | `exames-agent` |\n| Status | pendente |\n")
        out = self.run_task("start", "--sprint", "S01", "--task", "S01-EA-01")
        self.assertIn("feat/S01-exames-agent", out)
        self.assertIn("acme-agent", out)
        self.assertNotIn("sem git", out)


if __name__ == "__main__":
    unittest.main()
