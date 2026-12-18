#!/usr/bin/env python3
# /// script
# requires-python = ">=3.10"
# dependencies = []
# ///
"""Testes do pen_cache.py com pacotes sintéticos (não precisam do MCP, de app nem de navegador).

Rodar: uv run .claude/skills/forge-genjutsu/_jutsu/pen-static-base/tests/test_pen_cache.py
Os pacotes de teste usam o atributo antigo `data-pencil-id`; o OpenPencil grava `data-open-pencil-node-id` (testado em StaticBase).
"""
from __future__ import annotations

import hashlib
import json
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
CACHE = HERE.parent / "scripts" / "pen_cache.py"

HTML = """<!doctype html><html lang="pt"><head><meta charset="utf-8"><style>*{box-sizing:border-box}</style></head>
<body><div data-pencil-id="root" data-pencil-name="Tela" style="display: flex; flex-direction: column; width: 390px">
<div data-pencil-id="hero" data-pencil-name="Hero" style="position: relative; height: 400px">
<div data-pencil-id="h1" data-pencil-name="Headline" style="font-size: 48px">Sob medida.</div>
<div data-pencil-id="deco" data-pencil-name="Arco" style="position: absolute; background-image: url(./img/a.png)"></div>
</div>
<div data-pencil-id="cards" data-pencil-name="Cards" style="display: flex">
<div data-pencil-id="c1" data-pencil-name="Card"><p data-pencil-id="c1t">A</p></div>
<div data-pencil-id="c2" data-pencil-name="Card"><p data-pencil-id="c2t">B</p></div>
<div data-pencil-id="c3" data-pencil-name="Card"><p data-pencil-id="c3t">C</p></div>
</div></div></body></html>"""
PNG = bytes.fromhex("89504e470d0a1a0a0000000d4948445200000001000000010806000000"
                    "1f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082")
FP = {"frame_id": "root", "fingerprint": "aaaa0000bbbb1111-10", "nodes": 9, "images": ["./img/a.png"]}


def run(script: Path, *args: str) -> subprocess.CompletedProcess:
    return subprocess.run([sys.executable, str(script), *args], capture_output=True, text=True)


def cache(*args: str) -> subprocess.CompletedProcess:
    return run(CACHE, *args)


def status(out: Path, *args: str) -> dict:
    r = cache("status", "--out", str(out), *args)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


class Base(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.pen_dir = self.tmp / "design"
        (self.pen_dir / "img").mkdir(parents=True)
        (self.pen_dir / "img" / "a.png").write_bytes(PNG)
        self.pen = self.pen_dir / "FORGE.pen"
        self.pen.write_bytes(b"encrypted")
        self.out = self.tmp / "design-exports" / "home"
        self.out.mkdir(parents=True)
        self.fp = self.tmp / "pen-fp.json"
        self.fp.write_text("PEN_FP " + json.dumps(FP))

    def fake_package(self, status_="complete"):
        """Pacote no formato do handoff.py, sem depender dele."""
        (self.out / "reference.html").write_text(HTML)
        (self.out / "reference.png").write_bytes(PNG)
        res = [{"file": f, "kind": k, "sha256": hashlib.sha256((self.out / f).read_bytes()).hexdigest()}
               for f, k in (("reference.html", "html-css"), ("reference.png", "png@1x"))]
        (self.out / "design-metadata.json").write_text(json.dumps({
            "status": status_, "frame": {"id": "root"}, "source": {"pen_file": str(self.pen)},
            "resources": res, "exported_at": "2026-10-29T00:00:00+00:00"}))


class CacheDecisions(Base):
    def test_empty_dir_exports(self):
        self.assertEqual(status(self.out, "--fingerprint", str(self.fp))["decision"], "export")

    def test_second_run_same_frame_reuses(self):  # Cenário F
        self.fake_package()
        r = cache("record", "--out", str(self.out), "--fingerprint", str(self.fp), "--pen-file", str(self.pen))
        self.assertEqual(r.returncode, 0, r.stderr)
        rec = json.loads((self.out / "pen-cache.json").read_text())
        self.assertEqual(rec["fingerprint"], FP["fingerprint"])
        self.assertIsNotNone(rec["image_sources"]["./img/a.png"])
        self.assertEqual(status(self.out, "--fingerprint", str(self.fp))["decision"], "reuse")

    def test_changed_frame_exports(self):
        self.fake_package()
        cache("record", "--out", str(self.out), "--fingerprint", str(self.fp), "--pen-file", str(self.pen))
        changed = dict(FP, fingerprint="cccc0000dddd1111-11")
        d = status(self.out, "--fingerprint", json.dumps(changed))
        self.assertEqual(d["decision"], "export")
        self.assertIn("mudou", d["reason"])

    def test_changed_image_on_disk_exports(self):
        self.fake_package()
        cache("record", "--out", str(self.out), "--fingerprint", str(self.fp), "--pen-file", str(self.pen))
        (self.pen_dir / "img" / "a.png").write_bytes(PNG + b"x")
        d = status(self.out, "--fingerprint", str(self.fp))
        self.assertEqual(d["decision"], "export")
        self.assertIn("imagem", d["reason"])

    def test_tampered_package_exports(self):
        self.fake_package()
        cache("record", "--out", str(self.out), "--fingerprint", str(self.fp), "--pen-file", str(self.pen))
        (self.out / "reference.html").write_text(HTML.replace("Sob medida", "Editado"))
        self.assertEqual(status(self.out, "--fingerprint", str(self.fp))["decision"], "export")

    def test_force_exports(self):
        self.fake_package()
        cache("record", "--out", str(self.out), "--fingerprint", str(self.fp), "--pen-file", str(self.pen))
        self.assertEqual(status(self.out, "--force", "--fingerprint", str(self.fp))["decision"], "export")

    def test_no_record_is_not_trusted(self):
        self.fake_package()
        d = status(self.out, "--fingerprint", str(self.fp))
        self.assertEqual(d["decision"], "export")
        self.assertIn("validade", d["reason"])

    def test_mcp_unavailable_is_unverified_not_reuse(self):  # Cenário C
        self.fake_package()
        cache("record", "--out", str(self.out), "--fingerprint", str(self.fp), "--pen-file", str(self.pen))
        self.assertEqual(status(self.out)["decision"], "reuse-unverified")

    def test_manual_import_reused_without_export(self):  # Cenário B
        self.fake_package("manual")
        self.assertEqual(status(self.out)["decision"], "reuse")

    def test_blocked_and_partial_retry(self):
        for st in ("blocked", "partial"):
            self.fake_package(st)
            self.assertEqual(status(self.out, "--fingerprint", str(self.fp))["decision"], "export")

    def test_wrong_frame(self):
        self.fake_package()
        d = status(self.out, "--fingerprint", json.dumps(dict(FP, frame_id="outro")))
        self.assertEqual(d["decision"], "wrong-frame")

    def test_record_refuses_incomplete(self):
        self.fake_package("partial")
        r = cache("record", "--out", str(self.out), "--fingerprint", str(self.fp))
        self.assertEqual(r.returncode, 2)
        self.assertFalse((self.out / "pen-cache.json").exists())


class MergePaths(Base):
    D = "M0 0l10 0m0 0l10 0m5 5l0 10m0 0l0 10m-30 -5l7 7"   # 2 polilinhas (uma em 3 segmentos soltos) + 1 segmento solto

    def page(self):
        f = self.tmp / "index.html"
        f.write_text(f'<body><svg data-pencil-id="c" viewBox="0 0 50 50"><path d="{self.D}" fill="none" stroke="#000"/></svg></body>')
        return f

    def test_merges_touching_segments_and_keeps_geometry(self):
        f = self.page()
        r = cache("merge-paths", "--file", str(f), "--id", "c")
        self.assertEqual(r.returncode, 0, r.stderr)
        rep = json.loads(r.stdout)[0]
        self.assertEqual((rep["segmentos"], rep["polilinhas_depois"]), (5, 3))
        html = f.read_text()
        self.assertIn("M0 0L10 0L20 0", html)
        self.assertIn('stroke-linecap="round"', html)
        self.assertIn('stroke-linejoin="round"', html)

    def test_no_round_leaves_attributes_alone(self):
        f = self.page()
        cache("merge-paths", "--file", str(f), "--id", "c", "--no-round")
        self.assertNotIn("stroke-linecap", f.read_text())

    def test_refuses_curves_and_unknown_ids(self):
        f = self.tmp / "curva.html"
        f.write_text('<svg data-pencil-id="c"><path d="M0 0c1 1 2 2 3 3"/></svg>')
        self.assertEqual(cache("merge-paths", "--file", str(f), "--id", "c").returncode, 2)
        self.assertEqual(cache("merge-paths", "--file", str(self.page()), "--id", "zz").returncode, 2)


class StaticBase(Base):
    def test_outline_is_compact_and_finds_candidates(self):
        self.fake_package()
        r = cache("outline", "--out", str(self.out))
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("grupo repetido (3×) em cards 'Cards'", r.stdout)
        self.assertIn("h1 'Headline': título", r.stdout)
        self.assertIn("deco 'Arco': imagem/vetor, sobreposta", r.stdout)
        self.assertTrue((self.out / "static-outline.md").is_file())

    def test_outline_reads_open_pencil_ids(self):
        self.fake_package()
        ref = self.out / "reference.html"
        ref.write_text(ref.read_text(encoding="utf-8").replace("data-pencil-id", "data-open-pencil-node-id").replace("data-pencil-name", "data-name"), encoding="utf-8")
        r = cache("outline", "--out", str(self.out), "--section", "cards", "--max-depth", "1")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("c1 'Card'", r.stdout)

    def test_outline_section_and_depth(self):
        self.fake_package()
        r = cache("outline", "--out", str(self.out), "--section", "cards", "--max-depth", "1")
        self.assertIn("c1 'Card'", r.stdout)
        self.assertNotIn("c1t", r.stdout.split("## Candidatos")[0])
        self.assertNotIn("Headline", r.stdout)
        self.assertEqual(cache("outline", "--out", str(self.out), "--section", "nope").returncode, 2)

    def test_scaffold_separates_layers_and_never_overwrites(self):
        self.fake_package()
        dest = self.tmp / "site"
        r = cache("scaffold", "--out", str(self.out), "--dest", str(dest))
        self.assertEqual(r.returncode, 0, r.stderr)
        index = (dest / "index.html").read_text()
        self.assertNotIn('<html lang="pt" data-motion', index)  # só o script do <head> define o atributo
        self.assertIn('d.setAttribute("data-motion"', index)
        self.assertIn("data-m-ready", index)
        self.assertIn('href="motion.css"', index)
        self.assertIn('src="motion.js"', index)
        self.assertIn("prefers-reduced-motion", index)
        self.assertIn('data-pencil-id="c3"', index)  # base intacta
        (dest / "motion.js").write_text("// minha tese\n")
        r = cache("scaffold", "--out", str(self.out), "--dest", str(dest))
        self.assertIn("motion.js", json.loads(r.stdout)["kept_existing"])
        self.assertEqual((dest / "motion.js").read_text(), "// minha tese\n")

    def test_scaffold_sections_in_order(self):
        self.fake_package()
        dest = self.tmp / "site"
        r = cache("scaffold", "--out", str(self.out), "--dest", str(dest), "--section", "cards", "--section", "hero")
        self.assertEqual(r.returncode, 0, r.stderr)
        index = (dest / "index.html").read_text()
        for pid in ("cards", "c1", "c3t", "hero", "h1"):
            self.assertIn(f'data-pencil-id="{pid}"', index)
        self.assertLess(index.index('data-pencil-id="cards"'), index.index('data-pencil-id="hero"'))
        self.assertNotIn('data-pencil-id="root"', index)
        self.assertEqual(index.count("<div"), index.count("</div>"))
        self.assertEqual(cache("scaffold", "--out", str(self.out), "--dest", str(self.tmp / "x"),
                               "--section", "cards", "--section", "nope").returncode, 2)

    def test_toggle_separates_reduced_motion_from_static_view(self):
        self.fake_package()
        dest = self.tmp / "site"
        cache("scaffold", "--out", str(self.out), "--dest", str(dest))
        index = (dest / "index.html").read_text()
        self.assertIn('q==="off"?"off":"on"', index)   # só ?motion=off desliga tudo
        self.assertIn('setAttribute("data-reduce"', index)  # movimento reduzido é outro atributo

    def test_scaffold_refuses_exported_scripts(self):
        self.fake_package()
        (self.out / "reference.html").write_text(HTML.replace("</body>", "<script>alert(1)</script></body>"))
        r = cache("scaffold", "--out", str(self.out), "--dest", str(self.tmp / "site"))
        self.assertEqual(r.returncode, 2)
        self.assertFalse((self.tmp / "site" / "index.html").exists())

    def test_motion_scan_finds_existing_motion(self):  # Cenário E
        app = self.tmp / "app" / "src"
        app.mkdir(parents=True)
        (app / "Hero.tsx").write_text('import { motion } from "motion/react"\nexport const H = () => <motion.h1 />\n')
        (app / "hero.css").write_text("@keyframes rise { from { opacity: 0 } }\n.h { transition: opacity .2s }\n")
        (app / "intro.js").write_text("gsap.timeline().from('.h', {y: 20})\n")
        nm = self.tmp / "app" / "node_modules" / "x"
        nm.mkdir(parents=True)
        (nm / "x.css").write_text("@keyframes ignore {}\n")
        r = cache("motion-scan", str(self.tmp / "app"))
        rep = json.loads(r.stdout)
        # motion: o import e o <motion.h1> (duas linhas)
        self.assertEqual(rep["by_kind"], {"motion": 2, "css-keyframes": 1, "css-transition": 1, "gsap": 1})
        self.assertFalse(any("node_modules" in h["file"] for h in rep["hits"]))


if __name__ == "__main__":
    unittest.main(verbosity=2)
