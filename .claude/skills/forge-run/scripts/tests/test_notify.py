import os, sys, tempfile, unittest
from unittest import mock

sys.path.insert(0, os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")))
import notify  # noqa: E402


class Notify(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = self.tmp.name
        self.out = os.path.join(self.root, "aviso.txt")

    def tearDown(self):
        self.tmp.cleanup()

    def cfg(self, body):
        with open(os.path.join(self.root, "forge.toml"), "w") as f:
            f.write(body)

    def test_custom_command_gets_title_and_message(self):
        self.cfg(f'[notify]\ncommand = "printf \'%s|%s\' {{titulo}} {{mensagem}} > {self.out}"\n')
        with mock.patch.dict(os.environ, {"FORGE_NOTIFY": ""}):
            self.assertEqual(notify.send(self.root, "forge · acme S01", "parou: teto de provisórias"), ["comando"])
        self.assertEqual(open(self.out).read(), "forge · acme S01|parou: teto de provisórias")

    def test_off_and_broken_channels_never_raise(self):
        self.cfg(f'[notify]\ncommand = "touch {self.out}"\n')
        with mock.patch.dict(os.environ, {"FORGE_NOTIFY": "off"}):
            self.assertEqual(notify.send(self.root, "t", "m"), [])
        self.assertFalse(os.path.exists(self.out))
        self.cfg('[notify]\ndesktop = false\nntfy_topic = "x"\nntfy_server = "http://127.0.0.1:9"\n')
        with mock.patch.dict(os.environ, {"FORGE_NOTIFY": ""}):
            self.assertEqual(notify.send(self.root, "t", "m"), [])  # porta fechada: aviso no stderr, sem exceção


if __name__ == "__main__":
    unittest.main()
