import json, os, sys, tempfile, unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import leitura  # noqa: E402

FILES = ["src/a.cs", "src/b.cs", "src/c.cs"]


class Leitura(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.n = 0

    def tearDown(self):
        self.tmp.cleanup()

    def talk(self, first, *calls):
        """calls: (ferramenta, entrada, saída[, erro])"""
        self.n += 1
        d = os.path.join(self.tmp.name, "s1", "subagents")
        os.makedirs(d, exist_ok=True)
        evs = [{"message": {"content": first}}]
        for i, (name, inp, out, *err) in enumerate(calls):
            evs.append({"message": {"content": [{"type": "tool_use", "id": str(i), "name": name, "input": inp}]}})
            evs.append({"message": {"content": [{"type": "tool_result", "tool_use_id": str(i), "content": out, "is_error": bool(err)}]}})
        with open(os.path.join(d, f"agent-{self.n}.jsonl"), "w") as f:
            f.write("\n".join(json.dumps(e) for e in evs))

    def opened(self):
        return leitura.opened("/x/acme-docs", "S01", "backend", "/x/acme-backend", FILES, self.tmp.name)

    def test_no_record_is_not_a_failure(self):
        self.assertIsNone(self.opened())
        self.talk("modo `final S01 backend-novo`", ("Read", {"file_path": "/x/acme-backend/src/a.cs"}, "x"))
        self.assertIsNone(self.opened())  # outro repositório

    def test_what_counts_as_opened(self):
        self.talk("modo `final S01 backend` (projeto em /x)",
                  ("Read", {"file_path": "/x/acme-backend/src/a.cs"}, "1 x"),
                  ("Bash", {"command": "git -C /x/acme-backend diff a b -- src/b.cs"}, "@@"),
                  ("Bash", {"command": "git -C /x/acme-backend diff a b"}, "diff\n+++ b/src/c.cs\n"))
        self.assertEqual(self.opened(), set(FILES))

    def test_search_stat_and_errors_do_not_count(self):
        self.talk("modo `final S01 backend`",
                  ("Bash", {"command": "grep -n class /x/acme-backend/src/a.cs"}, "1: class"),
                  ("Bash", {"command": "git diff --stat a b -- src/b.cs"}, "src/b.cs | 2"),
                  ("Read", {"file_path": "/x/acme-backend/src/c.cs"}, "negado", True))
        self.assertEqual(self.opened(), set())


if __name__ == "__main__":
    unittest.main()
