import json, os, subprocess, sys, tempfile, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPTS = os.path.normpath(os.path.join(HERE, ".."))
REPO = os.path.normpath(os.path.join(HERE, "..", "..", "..", "..", ".."))
sys.path.insert(0, SCRIPTS)
import cerebro  # noqa: E402

ENV = dict(os.environ, FORGE_KANBAN="off", FORGE_NOTIFY="off")
PATIENTS = """namespace Acme;

/// <summary>Cadastro e busca de pacientes. Mais detalhe.</summary>
[ApiController]
[Route("api/patients")]
public class Patients(ISearch search) : ControllerBase
{
    [HttpPost("{id:guid}/deactivate")]
    public async Task<IActionResult> Deactivate(Guid id)
    {
        return Ok(await search.Execute(id));
    }
}
"""
NOTE = {"arquivo": "src/Patients.cs", "serve": "Rotas HTTP de cadastro, busca e inativação de pacientes.", "cuidado": "A política Staff vale para todas."}


class Brain(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root, self.be = os.path.join(self.tmp.name, "acme-docs"), os.path.join(self.tmp.name, "acme-backend")
        self.w("forge.toml", '[project]\nname = "acme"\n[sprint]\ntracks = ["backend"]\n[[repos]]\nid = "backend"\nname = "acme-backend"\ntracks = ["backend"]\n')
        self.w("sprints/S01/README.md", "# S01\n\n> **Status:** em execução\n")
        self.w("sprints/S01/backend.md", "# Backend\n\n## S01-BE-01 — Inativar pacientes\n| Campo | Valor |\n|---|---|\n| Status | pendente |\n\n**Objetivo.** inativar pacientes.\n")
        os.makedirs(self.be)
        self.git("init", "-q", "-b", "main")
        self.code("README.md", "x")
        self.commit("init")
        self.task("start", "--sprint", "S01", "--task", "S01-BE-01")
        self.code("src/Patients.cs", PATIENTS)
        self.code("tests/PatientsTests.cs", "public class PatientsTests {}")
        self.code("src/Migrations/001_Init.cs", "public class Init {}")
        self.sha = self.commit("feat(S01-BE-01): inativar")

    def tearDown(self):
        self.tmp.cleanup()

    def put(self, base, rel, text):
        p = os.path.join(base, rel)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w", encoding="utf-8") as f:
            f.write(text)

    def w(self, rel, text):
        self.put(self.root, rel, text)

    def code(self, rel, text):
        self.put(self.be, rel, text)

    def git(self, *args):
        return subprocess.run(["git", "-C", self.be, "-c", "user.email=t@t", "-c", "user.name=t", *args], check=True, capture_output=True, text=True).stdout.strip()

    def commit(self, msg):
        self.git("add", "-A")
        self.git("commit", "-qm", msg)
        return self.git("rev-parse", "HEAD")

    def run_py(self, script, *args, ok=True):
        r = subprocess.run([sys.executable, os.path.join(SCRIPTS, script), *args, "--project-root", self.root], capture_output=True, text=True, env=ENV)
        if ok:
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        return r.stdout

    def task(self, *args, ok=True):
        return self.run_py("task.py", *args, ok=ok)

    def ingest(self, notes, **extra):
        self.w("_bmad-output/forge/S01/result-S01-BE-01-impl.json", json.dumps(dict({"commits": [f"{self.sha[:8]} feat"], "cerebro": notes}, **extra)))
        return self.task("ingest", "--sprint", "S01", "--task", "S01-BE-01", "--tipo", "impl")

    def current(self):
        return cerebro.current(cerebro.load_notes(self.root, "backend"), cerebro.tree(self.be))

    def diary(self):
        with open(os.path.join(self.root, "_bmad-output/forge/S01/execucao.md"), encoding="utf-8") as f:
            return f.read()

    def test_task_is_not_recorded_until_every_code_file_has_a_note(self):
        out = self.ingest([])
        self.assertIn("src/Patients.cs: sem anotação", out)
        self.assertNotIn("PatientsTests", out)
        self.assertNotIn("001_Init", out)
        self.assertNotIn("| S01-BE-01 | commit |", self.diary())
        self.assertIn("serve` só repete", self.ingest([dict(NOTE, serve="Patients Patients Patients Patients")]))
        self.assertIn("conta o que mudou", self.ingest([dict(NOTE, cuidado="O campo Search virou Term.")]))
        self.assertIn("curto demais", self.ingest([dict(NOTE, serve="pacientes")]))
        self.assertIn("feita(s)", self.ingest([NOTE]))
        self.assertEqual(self.current()["src/Patients.cs"]["cuidado"], NOTE["cuidado"])

    def test_commit_left_out_of_the_result_is_still_charged(self):
        self.code("src/Extra.cs", "public class Extra {}")
        self.commit("feat(S01-BE-01): mais um")
        self.assertIn("src/Extra.cs: sem anotação", self.ingest([NOTE]))

    def test_note_is_dropped_when_the_file_changes_and_follows_a_move(self):
        self.ingest([NOTE])
        self.git("mv", "src/Patients.cs", "src/PatientsController.cs")
        self.commit("move")
        self.assertIn("src/PatientsController.cs", self.current())
        self.code("src/PatientsController.cs", PATIENTS + "// mudou\n")
        self.assertEqual(self.current(), {})  # ainda sem commit já não vale
        self.commit("feat(S01-BE-01): muda")
        self.assertIn("src/PatientsController.cs: sem anotação", self.ingest([]))

    def test_keep_renews_the_note_for_the_new_content(self):
        self.ingest([NOTE])
        self.code("src/Patients.cs", PATIENTS + "// mudou\n")
        self.commit("feat(S01-BE-01): muda")
        self.assertEqual(self.current(), {})
        self.assertIn("feita(s)", self.ingest([{"arquivo": "src/Patients.cs", "manter": True}]))
        self.assertEqual(self.current()["src/Patients.cs"]["serve"], NOTE["serve"])

    def test_keep_needs_an_old_note(self):
        self.assertIn("`manter` sem anotação anterior", self.ingest([{"arquivo": "src/Patients.cs", "manter": True}]))

    def test_sprint_gaps_catch_changes_made_outside_a_task(self):
        self.ingest([NOTE])
        self.assertIn("em dia", self.run_py("cerebro.py", "pendentes", "--sprint", "S01"))
        self.code("src/Patients.cs", PATIENTS + "// ajuste à mão\n")
        self.commit("ajuste do usuário")
        self.assertIn("src/Patients.cs", self.run_py("cerebro.py", "pendentes", "--sprint", "S01", ok=False))
        self.w("notas.json", json.dumps({"cerebro": [NOTE]}))
        self.run_py("cerebro.py", "registrar", "--repo", "backend", "--arquivo", os.path.join(self.root, "notas.json"))
        self.assertIn("em dia", self.run_py("cerebro.py", "pendentes", "--sprint", "S01"))

    def test_search_and_pack_show_purpose_route_line_and_users(self):
        self.code("src/Services.cs", "public class Services { void A() { services.AddScoped<Patients>(); } }")
        self.commit("registro")
        out = self.run_py("cerebro.py", "buscar", "--repo", "backend", "Patients")
        self.assertIn("`Patients` é citado em: src/Services.cs", out)
        self.assertIn("Cadastro e busca de pacientes.", out)
        self.assertIn("rota POST api/patients/{id:guid}/deactivate:8", out)
        self.ingest([NOTE])
        self.assertIn(NOTE["serve"], self.run_py("cerebro.py", "buscar", "--repo", "backend", "inativação"))
        self.run_py("context_pack.py", "--sprint", "S01", "--task", "S01-BE-01")
        with open(os.path.join(self.root, "_bmad-output/forge/S01/pack-S01-BE-01.md"), encoding="utf-8") as f:
            pack = f.read()
        self.assertIn("Cérebro do projeto: onde mexer", pack)
        self.assertIn(NOTE["cuidado"], pack)

    def test_pack_lists_files_that_change_together(self):
        self.code("src/Patients.cs", PATIENTS + "// v2\n")
        self.code("src/Wiring/ServicesConfiguration.cs", "public static class ServicesConfiguration { }\n")
        self.commit("feat: inativar com registro")
        out = cerebro.pack_section(self.root, "backend", self.be, "inativar pacientes", [])
        self.assertIn("Costumam mudar junto", out)
        self.assertIn("`src/Wiring/ServicesConfiguration.cs`", out.split("Costumam mudar junto")[1])

    def test_describe_gives_one_line_per_file_for_the_grep_hook(self):
        lines = cerebro.describe(self.root, [os.path.join(self.be, "src/Patients.cs"), os.path.join(self.be, "tests/PatientsTests.cs"), "/fora/x.cs"])
        self.assertEqual(lines, ["- `src/Patients.cs` — Cadastro e busca de pacientes."])

    def test_map_reads_typescript_and_python(self):
        self.code("a.ts", "/** Cliente da API de exames. */\n@Injectable()\nexport class ExamsApi {\n  search(term: string) {\n    if (x) {\n    }\n  }\n}\nexport const PAGE = 1;\n")
        self.code("b.py", '"""Lê o arquivo de exames e grava no banco."""\nclass A:\n    async def run(self):\n        pass\n')
        ts, py = (cerebro.scan(os.path.join(self.be, f), f) for f in ("a.ts", "b.py"))
        self.assertEqual(ts, {"doc": "Cliente da API de exames.", "simbolos": [(3, "class", "ExamsApi"), (4, "", "search"), (9, "", "PAGE")]})
        self.assertEqual(py["doc"], "Lê o arquivo de exames e grava no banco.")
        self.assertIn((3, "", "run"), py["simbolos"])

    def test_turned_off_in_forge_toml(self):
        with open(os.path.join(self.root, "forge.toml"), "a", encoding="utf-8") as f:
            f.write("[run]\nbrain = false\n")
        self.assertIn("feita(s)", self.ingest([]))


if __name__ == "__main__":
    unittest.main()
