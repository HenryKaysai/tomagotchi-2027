import json, os, subprocess, sys, tempfile, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPT = os.path.normpath(os.path.join(HERE, "..", "metrics.py"))
ENV = dict(os.environ, GIT_AUTHOR_NAME="t", GIT_AUTHOR_EMAIL="t@t", GIT_COMMITTER_NAME="t", GIT_COMMITTER_EMAIL="t@t")

TRACK = """# Trilha

## S01-BE-01 — API
| Campo | Valor |
|---|---|
| Revisão | leve |
| Status | feito |

## S01-BE-02 — Validação
| Campo | Valor |
|---|---|
| Revisão | completa (toca contrato) |
| Status | feito |

## S01-BE-03 — Métodos sem rota (correção da revisão S01-BE-01)
| Campo | Valor |
|---|---|
| Revisão | leve |
| Status | feito |

## S01-BE-04 — Outro achado (correção do fechamento, achado de S01-BE-01)
| Campo | Valor |
|---|---|
| Revisão | leve |
| Status | feito |

## S01-BE-05 — Reforço
| Campo | Valor |
|---|---|
| Origem | revisão S01-BE-02 |
| Revisão | leve |
| Status | feito |
"""
TEST_TRACK = """## S01-TS-01 — Testes
| Revisão | leve |
| Status | bloqueado |
"""
REVIEW = """# Revisão {id}

> **Nível:** {lvl} (motivo) · **Equipe:** x
> **Task:** [{id}](../backend.md) · **Veredito:** **{ver}**

## Achados
| # | Severidade | Onde | Problema | Alternativa | Destino |
|---|---|---|---|---|---|
{rows}
"""


class Metrics(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = self.tmp.name
        s = os.path.join(self.root, "sprints", "S01")
        os.makedirs(os.path.join(s, "revisoes"))
        self.w(s + "/backend.md", TRACK)
        self.w(s + "/testes.md", TEST_TRACK)
        self.w(s + "/README.md", "# S01\n")
        self.w(s + "/revisoes/S01-BE-01.md", REVIEW.format(id="S01-BE-01", lvl="leve", ver="AJUSTES",
               rows="| 1 | MÉDIA | `a.py` | Métodos sem rota respondem HTML | usar JSON | task |\n| 2 | BAIXA | `b.py` | detalhe | x | backlog |"))
        self.w(s + "/revisoes/S01-BE-02.md", REVIEW.format(id="S01-BE-02", lvl="completa", ver="OK", rows=""))
        self.w(s + "/revisoes/sprint.md", "# Revisão sprint S01\n\n> **Nível:** sprint · **Veredito:** **OK**\n")
        self.w(self.root + "/_bmad-output/forge/S01/execucao.md",
               "| Data | Task | Evento | Detalhe |\n|---|---|---|---|\n| 2026-11-02 | S01-BE-01 | feito | ok |\n"
               "| 2026-11-02 | S01-TS-01 | parada | testes falharam 2 ciclos |\n"
               "| 2026-11-02 | S01-BE-02 | commit | `abc123`; 0 ciclos de correção; precommit OK |\n"
               "| 2026-11-02 | S01-BE-02 | ciclo-correção | 1ª tentativa |\n")

    def tearDown(self):
        self.tmp.cleanup()

    def w(self, p, t):
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w", encoding="utf-8") as f:
            f.write(t)

    def run_script(self, *extra):
        r = subprocess.run([sys.executable, SCRIPT, "--project-root", self.root, "--sprint", "S01", *extra], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        return r.stdout

    def test_counts(self):
        d = json.loads(self.run_script("--json", "--no-write"))
        self.assertEqual((d["tasks"], d["correcoes"], d["revisoes"]), (6, 3, 2))
        self.assertEqual(d["por_trilha"]["backend"]["total"], 5)
        self.assertEqual(d["por_trilha"]["testes"]["bloqueado"], 1)
        self.assertEqual(d["achados"], {"MEDIA": 1, "BAIXA": 1})
        self.assertEqual(d["niveis"], {"leve": 1, "completa": 1})
        self.assertEqual(d["diario"]["parada"], 1)
        self.assertEqual(d["diario"].get("ciclo-correcao"), 1)  # só o evento real, não o "0 ciclos" do detalhe
        self.assertNotIn("ciclo", d["diario"])
        self.assertNotIn("correcao", d["diario"])
        self.assertEqual(len(d["armadilhas"]), 1)

    # 0.27: a etapa de UX foi para legado/; metrics.py só a resume em sprint antiga que tenha sprints/Snn/ux/
    def test_writes_markdown(self):
        self.run_script()
        with open(os.path.join(self.root, "sprints", "S01", "metricas.md"), encoding="utf-8") as f:
            t = f.read()
        self.assertIn("## Candidatos a armadilha", t)
        self.assertIn("Métodos sem rota respondem HTML", t)
        self.assertIn("| backend | 5 | 5 | 0 | 0 | 3 |", t)

    def test_commits_per_task(self):
        repo = os.path.join(self.tmp.name, "code")
        os.makedirs(repo)
        run = lambda *a: subprocess.run(["git", "-C", repo, *a], capture_output=True, env=ENV, check=True)
        run("init", "-q", "-b", "main")
        for i, msg in enumerate(["feat(S01-BE-01): a", "fix(S01-BE-01): b", "test(S01-TS-01): c"]):
            with open(os.path.join(repo, f"f{i}"), "w") as f:
                f.write("x")
            run("add", "-A")
            run("commit", "-q", "-m", msg)
        d = json.loads(self.run_script("--json", "--no-write", "--repo", repo))
        self.assertEqual(d["commits_por_task"], {"S01-BE-01": 2, "S01-TS-01": 1})

    def test_warns_without_repos_and_on_unknown_events_and_measures_minutes(self):
        self.w(self.root + "/_bmad-output/forge/S01/execucao.md",
               "| Data | Task | Evento | Detalhe |\n|---|---|---|---|\n"
               "| 2026-11-02 08:00 | S01-BE-01 | início | x |\n| 2026-11-02 08:25 | S01-BE-01 | feito | ok |\n"
               "| 2026-11-02 08:30 | S01-BE-01 | improviso | y |\n")
        d = json.loads(self.run_script("--json", "--no-write"))
        self.assertEqual(d["minutos_por_task"], {"S01-BE-01": 30})
        self.assertEqual(d["diario"]["outros"], {"improviso": 1})
        self.assertTrue(any("nenhum repositório" in w for w in d["avisos"]))
        self.assertTrue(any("improviso" in w for w in d["avisos"]))

    def test_counts_isolated_vs_inline_context(self):
        self.w(self.root + "/_bmad-output/forge/S01/execucao.md",
               "| Data | Task | Evento | Detalhe |\n|---|---|---|---|\n"
               "| 2026-11-02 | S01-BE-01 | contexto | subagente; pacote gerado |\n| 2026-11-02 | S01-BE-02 | contexto | inline: task pequena |\n"
               "| 2026-11-02 | S01-BE-03 | contexto | subagente |\n")
        d = json.loads(self.run_script("--json", "--no-write"))
        self.assertEqual((d["diario"]["contexto-subagente"], d["diario"]["contexto-inline"]), (2, 1))

    def test_batch_reviews_inline_fixes_and_provisional_decisions(self):
        s = os.path.join(self.root, "sprints", "S01")
        self.w(s + "/revisoes/S01-BE-lote.md", "# Revisão lote S01 backend\n\n> **Nível:** completa · **Veredito:** **AJUSTES**\n\n## Achados\n"
               "| # | Severidade | Onde | Problema | Alternativa | Destino |\n|---|---|---|---|---|---|\n"
               "| 1 | MÉDIA | `c.py` | auditoria esquecida | registrar | task S01-BE-06 |\n")
        self.w(s + "/revisoes/S01-BE-02.md", REVIEW.format(id="S01-BE-02", lvl="leve", ver="AJUSTES",
               rows="| 1 | MÉDIA | `d.py:3` | falta teste do erro | escrever | na task |"))
        self.w(self.root + "/_bmad-output/forge/S01/execucao.md",
               "| Data | Task | Evento | Detalhe |\n|---|---|---|---|\n"
               "| 2026-11-02 | S01-BE-01 | decisão | provisória: LAC-007 teto 12 por nível |\n"
               "| 2026-11-02 | S01 | decisão | tech lead: segue |\n")
        d = json.loads(self.run_script("--json", "--no-write"))
        self.assertEqual((d["revisoes_lote"], d["corrigidos_na_task"], d["decisoes_provisorias"]), (1, 1, 1))
        self.assertEqual(d["diario"]["decisao"], 2)
        self.assertEqual(d["achados_por_trilha"]["backend"]["MEDIA"], 3)

    def test_reads_repos_from_forge_toml(self):
        proj = os.path.join(self.tmp.name, "acme-docs")
        os.makedirs(proj)
        repo = os.path.join(self.tmp.name, "acme-backend")
        os.makedirs(repo)
        run = lambda *a: subprocess.run(["git", "-C", repo, *a], capture_output=True, env=ENV, check=True)
        run("init", "-q", "-b", "main")
        with open(os.path.join(repo, "f"), "w") as f:
            f.write("x")
        run("add", "-A")
        run("commit", "-q", "-m", "feat(S01-BE-01): a")
        self.w(proj + "/forge.toml", '[[repos]]\nid = "backend"\nname = "acme-backend"\n')
        self.w(proj + "/sprints/S01/backend.md", TRACK)
        r = subprocess.run([sys.executable, SCRIPT, "--project-root", proj, "--sprint", "S01", "--json", "--no-write"], capture_output=True, text=True)
        self.assertEqual(json.loads(r.stdout)["commits_por_task"], {"S01-BE-01": 1})

    def test_final_review_custom_tracks_repeated_fixes_and_repo_id(self):
        proj = os.path.join(self.tmp.name, "acme-docs")
        self.w(proj + "/forge.toml", '[sprint]\ntracks = ["docs", "exames-agent"]\n[[repos]]\nid = "exames-agent"\nname = "acme-agent"\ntracks = ["exames-agent"]\n')
        fix = "## S01-EA-0{n} — Parser quebra (correção da suíte completa)\n| Campo | Valor |\n|---|---|\n| Origem | suíte completa |\n| Status | feito |\n\n"
        self.w(proj + "/sprints/S01/exames-agent.md", fix.format(n=1) + fix.format(n=2))
        self.w(proj + "/sprints/S01/revisoes/S01-final.md", "| Campo | Valor |\n|---|---|\n| Veredito | **AJUSTES** |\n| Nível | final (x) |\n\n"
               "| Severidade | Onde | Achado | Destino |\n|---|---|---|---|\n| MÉDIA | exames-agent src/a.rs:3 | rota removida | S01-EA-03 |\n")
        repo = os.path.join(self.tmp.name, "acme-agent")
        subprocess.run(["git", "init", "-q", repo], check=True)
        subprocess.run(["git", "-C", repo, "commit", "-q", "--allow-empty", "-m", "fix(S01-EA-01): a"], env=ENV, check=True)
        r = subprocess.run([sys.executable, SCRIPT, "--project-root", proj, "--sprint", "S01", "--json", "--no-write", "--repo", "exames-agent"], capture_output=True, text=True)
        d = json.loads(r.stdout)
        self.assertEqual((d["niveis"], d["vereditos"]), ({"final": 1}, {"AJUSTES": 1}))
        self.assertEqual(d["achados_por_trilha"], {"exames-agent": {"MEDIA": 1}})
        self.assertEqual(len(d["armadilhas"]), 1)
        self.assertEqual((d["correcoes_por_origem"], d["correcoes_repetidas"]), ({"suite": 2}, {"S01-EA-02": "S01-EA-01"}))
        self.assertEqual(d["commits_por_task"], {"S01-EA-01": 1})

    def test_unknown_sprint_fails(self):
        r = subprocess.run([sys.executable, SCRIPT, "--project-root", self.root, "--sprint", "S09"], capture_output=True, text=True)
        self.assertNotEqual(r.returncode, 0)


if __name__ == "__main__":
    unittest.main()
