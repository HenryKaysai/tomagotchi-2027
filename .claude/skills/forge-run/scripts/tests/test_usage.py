import datetime, json, os, subprocess, sys, tempfile, unittest

SCRIPT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "usage.py"))
sys.path.insert(0, os.path.dirname(SCRIPT))
import usage  # noqa: E402


def utc(local):
    """Horário local 'AAAA-MM-DD HH:MM' → ISO em UTC com Z, como o Claude Code grava."""
    dt = datetime.datetime.strptime(local, "%Y-%m-%d %H:%M").astimezone()
    return dt.astimezone(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")


def msg(mid, local, ctx, out, side=False, session="s1", agent=None):
    return json.dumps({"type": "assistant", "timestamp": utc(local), "isSidechain": side, "sessionId": session, "agentId": agent,
                       "message": {"id": mid, "usage": {"input_tokens": 10, "cache_creation_input_tokens": ctx - 10 - 1000,
                                                        "cache_read_input_tokens": 1000, "output_tokens": out}}})


class Usage(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = os.path.join(self.tmp.name, "acme-docs")
        self.tdir = os.path.join(self.tmp.name, "transcripts")
        os.makedirs(os.path.join(self.tdir, "s1", "subagents"))
        self.w(os.path.join(self.root, "_bmad-output/forge/S01/execucao.md"),
               "| Data | Task | Evento | Detalhe |\n|---|---|---|---|\n| 2026-11-02 10:00 | S01-BE-01 | início | x |\n"
               "| 2026-11-02 10:20 | S01-BE-01 | feito | ok |\n| 2026-11-02 10:30 | S01-BE-02 | início | y |\n| 2026-11-02 11:00 | S01-BE-02 | feito | z |\n")
        self.w(os.path.join(self.tdir, "s1.jsonl"), "\n".join([
            msg("m1", "2026-11-02 10:01", 50_000, 100),
            msg("m1", "2026-11-02 10:01", 50_000, 100),  # repetida: conta uma vez
            msg("m2", "2026-11-02 10:40", 160_000, 200),
            msg("m0", "2026-11-01 09:00", 999_000, 1),   # fora da janela da sprint
            '{"type": "user", "message": {"content": "python3 log.py evento --sprint S01 --task S01-BE-01"}}']) + "\n")
        self.w(os.path.join(self.tdir, "s2.jsonl"), msg("u1", "2026-11-02 10:10", 80_000, 50, session="s2") + "\n")  # conversa sem relação
        sub = json.loads(msg("x1", "2026-11-02 10:05", 30_000, 500, side=True, agent="a1"))
        sub["message"]["content"] = [{"type": "tool_use", "name": "Bash", "input": {"command": "grep -n Agenda src"}},
                                     {"type": "tool_use", "name": "Edit", "input": {}}]
        self.w(os.path.join(self.tdir, "s1", "subagents", "agent-a1.jsonl"), json.dumps(sub) + "\n")

    def tearDown(self):
        self.tmp.cleanup()

    def w(self, p, t):
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w", encoding="utf-8") as f:
            f.write(t)

    def test_slug_matches_claude_code_folders(self):
        self.assertEqual(usage.slug("/var/home/x/Área de trabalho/p-docs"), "-var-home-x--rea-de-trabalho-p-docs")

    def test_measures_orchestrator_subagents_and_tasks(self):
        r = subprocess.run([sys.executable, SCRIPT, "--sprint", "S01", "--project-root", self.root, "--transcripts", self.tdir, "--json"],
                           capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        d = json.loads(r.stdout.split("\ngerado")[0])
        self.assertEqual(d["orquestrador"], {"chamadas": 2, "entrada": 210_000, "saida": 300})
        self.assertEqual((d["subagentes"]["chamadas"], d["subagentes_distintos"]), (1, 1))
        self.assertEqual(d["sessoes"][0]["contexto_max"], 160_000)
        self.assertEqual((d["sessoes"][0]["acima_100k"], d["sessoes"][0]["acima_150k"]), (1, 1))
        self.assertEqual(d["tasks"]["S01-BE-01"]["subagente_contexto_max"], 30_000)
        self.assertEqual(d["tasks"]["S01-BE-02"]["entrada"], 160_000)
        self.assertEqual(d["tasks"]["S01-BE-01"]["chamadas_orquestrador"], 1)
        top = d["subagentes_top"][0]
        self.assertEqual((top["task"], top["chamadas"], top["leituras"], top["contexto_max"]), ("S01-BE-01", 1, 1, 30_000))
        self.assertEqual(d["cerebro"], {"buscas": 1, "consultas": 0, "releituras": 0, "editados": 0, "no_pacote": 0})
        with open(os.path.join(self.root, "sprints", "S01", "uso.md"), encoding="utf-8") as f:
            self.assertIn("## Contexto do orquestrador por sessão", f.read())

    def test_brain_section_counts_searches_rereads_and_pack_hits(self):
        self.w(os.path.join(self.root, "_bmad-output/forge/S01/pack-S01-BE-01.md"), "## Cérebro\n- `src/Price.cs` — preço\n- `src/Other.cs`\n")
        sub = json.loads(msg("x3", "2026-11-02 10:07", 20_000, 5, side=True, agent="a3"))
        sub["message"]["content"] = [{"type": "tool_use", "name": "Read", "input": {"file_path": "/r/src/Price.cs"}},
                                     {"type": "tool_use", "name": "Read", "input": {"file_path": "/r/src/Price.cs"}},
                                     {"type": "tool_use", "name": "Bash", "input": {"command": "python3 x/cerebro.py buscar --repo backend preço"}},
                                     {"type": "tool_use", "name": "Edit", "input": {"file_path": "/r/src/Price.cs"}},
                                     {"type": "tool_use", "name": "Write", "input": {"file_path": "/r/src/New.cs"}},
                                     {"type": "tool_use", "name": "Write", "input": {"file_path": "/r/tests/PriceTests.cs"}}]
        lines = [json.dumps({"type": "user", "message": {"content": "Implemente a task S01-BE-01 da sprint S01"}}), json.dumps(sub)]
        self.w(os.path.join(self.tdir, "s1", "subagents", "agent-a3.jsonl"), "\n".join(lines) + "\n")
        r = subprocess.run([sys.executable, SCRIPT, "--sprint", "S01", "--project-root", self.root, "--transcripts", self.tdir, "--json"],
                           capture_output=True, text=True)
        d = json.loads(r.stdout.split("\ngerado")[0])
        self.assertEqual(d["cerebro"], {"buscas": 1, "consultas": 1, "releituras": 1, "editados": 2, "no_pacote": 1})
        with open(os.path.join(self.root, "sprints", "S01", "uso.md"), encoding="utf-8") as f:
            self.assertIn("| 1 | 1 | 1 | 2 | 1 (50%) |", f.read())

    def test_attribution_uses_subagent_prompt_and_last_start(self):
        diary = os.path.join(self.root, "_bmad-output/forge/S01/execucao.md")
        with open(diary, "a", encoding="utf-8") as f:
            f.write("| 2026-11-02 11:30 | S01-BE-01 | revisão | lote da trilha backend |\n")  # evento tardio na BE-01
        sub = json.loads(msg("x2", "2026-11-02 10:06", 90_000, 10, side=True, agent="a2"))
        lines = [json.dumps({"type": "user", "message": {"content": "Execute as tasks de correção S01-BE-02, S01-BE-03 da sprint S01"}}), json.dumps(sub)]
        self.w(os.path.join(self.tdir, "s1", "subagents", "agent-a2.jsonl"), "\n".join(lines) + "\n")
        with open(os.path.join(self.tdir, "s1.jsonl"), "a", encoding="utf-8") as f:
            f.write(msg("m3", "2026-11-02 11:20", 40_000, 5) + "\n")
        r = subprocess.run([sys.executable, SCRIPT, "--sprint", "S01", "--project-root", self.root, "--transcripts", self.tdir, "--json", "--no-write"],
                           capture_output=True, text=True)
        d = json.loads(r.stdout)
        self.assertEqual(d["tasks"]["S01-BE-02 +1"]["subagente_contexto_max"], 90_000)
        self.assertEqual(d["tasks"]["S01-BE-01"]["subagente_contexto_max"], 30_000)
        self.assertEqual(d["tasks"]["S01-BE-02"]["chamadas_orquestrador"], 2)  # 10:40 e 11:20: a BE-01 não se estende pelo evento tardio
        self.assertEqual(d["subagentes_top"][0]["task"], "S01-BE-02 +1")

    def test_compare_sprints_per_task(self):
        self.w(os.path.join(self.root, "sprints/S01/backend.md"), "## S01-BE-01 — A\n| Status | feito |\n\n## S01-BE-02 — B\n| Origem | revisão S01-BE-01 |\n")
        r = subprocess.run([sys.executable, SCRIPT, "--comparar", "S01", "--project-root", self.root, "--transcripts", self.tdir],
                           capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("| Tasks (de correção) | 2 (1, 50%) |", r.stdout)
        self.assertIn("| Entrada do orquestrador por task | 105 mil |", r.stdout)

    def test_closing_writes_json_and_compare_falls_back_when_sessions_vanish(self):
        self.w(os.path.join(self.root, "sprints/S01/backend.md"), "## S01-BE-01 — A\n| Status | feito |\n")
        r = subprocess.run([sys.executable, SCRIPT, "--sprint", "S01", "--project-root", self.root, "--transcripts", self.tdir],
                           capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertTrue(os.path.exists(os.path.join(self.root, "sprints/S01/uso.json")))
        os.remove(os.path.join(self.tdir, "s1.jsonl"))  # o Claude Code apagou a sessão
        r = subprocess.run([sys.executable, SCRIPT, "--comparar", "S01", "--project-root", self.root, "--transcripts", self.tdir],
                           capture_output=True, text=True)
        self.assertIn("| Por task | S01 * |", r.stdout)
        self.assertIn("| Entrada do orquestrador por task | 210 mil |", r.stdout)
        os.remove(os.path.join(self.root, "sprints/S01/uso.json"))  # sprint antiga: só o uso.md
        r = subprocess.run([sys.executable, SCRIPT, "--comparar", "S01", "--project-root", self.root, "--transcripts", self.tdir],
                           capture_output=True, text=True)
        self.assertIn("| Entrada do orquestrador por task | 210 mil |", r.stdout)

    def test_all_sessions_and_date_window(self):
        r = subprocess.run([sys.executable, SCRIPT, "--sprint", "S01", "--project-root", self.root, "--transcripts", self.tdir, "--json",
                            "--no-write", "--todas-sessoes"], capture_output=True, text=True)
        self.assertEqual(json.loads(r.stdout)["orquestrador"]["chamadas"], 3)
        r = subprocess.run([sys.executable, SCRIPT, "--desde", "2026-11-02 10:05", "--ate", "2026-11-02 10:30", "--project-root", self.root,
                            "--transcripts", self.tdir, "--json"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        d = json.loads(r.stdout)
        self.assertEqual((d["orquestrador"]["chamadas"], d["subagentes"]["chamadas"]), (1, 1))  # u1 de s2 e x1; m2 fora
        self.assertFalse(os.path.exists(os.path.join(self.root, "sprints", "S01", "uso.md")))


if __name__ == "__main__":
    unittest.main()
