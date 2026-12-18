import os, sys, tempfile, unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import roteiro  # noqa: E402


class Roteiro(unittest.TestCase):
    def items(self, *notes):
        with tempfile.TemporaryDirectory() as root:
            os.makedirs(os.path.join(root, "_bmad-output", "forge", "S01"))
            os.makedirs(os.path.join(root, "sprints", "S01"))
            with open(os.path.join(root, "_bmad-output", "forge", "S01", "execucao.md"), "w", encoding="utf-8") as f:
                f.write("| Data | Task | Evento | Detalhe |\n|---|---|---|---|\n")
                f.writelines(f"| 2026-12-12 10:00 | {t} | nota | DONE WHEN não provado: {x} |\n" for t, x in notes)
            its = roteiro.write_list(root, "S01")
            self.assertEqual(os.path.exists(roteiro.list_path(root, "S01")), bool(its))
            return its

    def test_drops_what_the_final_run_solves(self):
        self.assertEqual(self.items(("S01-BE-01", "Testes unitários não rodados (regra da sprint)."),
                                    ("S01-BE-02", "Os testes unitários não foram rodados (regra da sprint); rodam no fim."),
                                    ("S01-FE-01", "Testes unitários escritos mas não executados.")), [])

    def test_keeps_the_useful_half_of_a_note(self):
        self.assertEqual(self.items(("S01-BE-01", "Testes unitários não rodados; dotnet format não verificado.")), [("S01-BE-01", "dotnet format não verificado.")])

    def test_repeated_notes_keep_the_fullest_per_task(self):
        long = "Migração AmendmentCipher (escrita à mão, sem Designer) não rodou com banco: confira com dotnet ef"
        its = self.items(("S01-BE-01", "Migração AmendmentCipher (escrita à mão) não rodou com banco"), ("S01-BE-01", long),
                         ("S01-BE-01", "Rota restore sem teste de controlador"), ("S01-BE-02", long))
        self.assertEqual(its, [("S01-BE-01", long), ("S01-BE-01", "Rota restore sem teste de controlador"), ("S01-BE-02", long)])


if __name__ == "__main__":
    unittest.main()
