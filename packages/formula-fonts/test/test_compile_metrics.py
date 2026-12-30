import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

CLI = Path(__file__).resolve().parents[1] / "tools" / "compile-metrics.py"


def fixture_font(path):
    glyph_names = [".notdef", "space", "A", "compound", "supplementary", "private"]
    glyphs = {}
    for name in glyph_names:
        pen = TTGlyphPen(glyphs)
        if name == "compound":
            pen.addComponent("A", (1, 0, 0, 1, 30, -60))
        elif name not in (".notdef", "space"):
            pen.moveTo((-20, -40))
            pen.lineTo((480, -40))
            pen.lineTo((200, 700))
            pen.closePath()
        glyphs[name] = pen.glyph()
    builder = FontBuilder(1000, isTTF=True)
    builder.setupGlyphOrder(glyph_names)
    builder.setupCharacterMap({32: "space", 65: "A", 66: "compound",
                               0x1D400: "supplementary", 0xE001: "private"})
    builder.setupGlyf(glyphs)
    builder.setupHorizontalMetrics({name: (600, -20) for name in glyph_names})
    builder.setupHorizontalHeader(ascent=800, descent=-240)
    builder.setupNameTable({"familyName": "Example", "styleName": "Regular"})
    builder.setupOS2()
    builder.setupPost()
    builder.save(path)


class CompileMetricsTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.manifest = self.root / "source.json"
        self.out = self.root / "compiled.json"
        fixture_font(self.root / "test.ttf")
        self.source = {
            "schema": 1, "version": "fixture",
            "faces": [{"id": "Test", "path": "test.ttf", "family": "Test",
                       "style": "normal", "weight": 400, "roles": ["math-symbol"],
                       "license": "Fixture", "codePoints": [32, 65, 66, 0x1D400, 0xE001]}],
            "routes": [{"role": "math-symbol", "faces": ["Test"], "aliases": {"X": "\ue001"}}],
        }

    def run_cli(self, *args):
        self.manifest.write_text(json.dumps(self.source), encoding="utf-8")
        return subprocess.run([sys.executable, str(CLI), "--manifest", str(self.manifest),
                               "--out", str(self.out), *args], capture_output=True, text=True, check=False)

    def assert_rejected(self, message):
        self.out.write_bytes(b"previous")
        result = self.run_cli()
        self.assertNotEqual(result.returncode, 0)
        self.assertIn(message, result.stderr, result.stderr)
        self.assertEqual(self.out.read_bytes(), b"previous")

    def test_compound_non_bmp_whitespace_and_deterministic_check(self):
        result = self.run_cli()
        self.assertEqual(result.returncode, 0, result.stderr)
        original = self.out.read_bytes()
        [face] = json.loads(original)["faces"]
        self.assertEqual((face["ascent"], face["descent"]), (0.8, 0.24))
        self.assertEqual(face["glyphs"]["32"], {"advance": 0.6, "ink": None})
        self.assertEqual(face["glyphs"]["66"]["ink"],
                         {"left": 0.01, "right": 0.51, "top": -0.64, "bottom": 0.1})
        self.assertIn(str(0x1D400), face["glyphs"])
        self.assertEqual(self.run_cli().returncode, 0)
        self.assertEqual(self.out.read_bytes(), original)
        self.assertEqual(self.run_cli("--check").returncode, 0)
        self.out.write_bytes(b"stale")
        self.assertIn("stale", self.run_cli("--check").stderr)
        self.assertEqual(self.out.read_bytes(), b"stale")

    def test_requires_an_explicit_private_use_alias(self):
        self.source["routes"].clear()
        self.assert_rejected("private-use glyph requires an explicit route alias")

    def test_rejects_missing_unicode_outline(self):
        self.source["faces"][0]["codePoints"].append(67)
        self.assert_rejected("U+0043 has no Unicode outline")

    def test_rejects_a_font_without_a_unicode_cmap(self):
        with TTFont(self.root / "test.ttf") as font:
            del font["cmap"]
            font.save(self.root / "missing.ttf")
        self.source["faces"][0]["path"] = "missing.ttf"
        self.assert_rejected("missing Unicode cmap")

    def test_rejects_duplicate_face_and_duplicate_descriptor(self):
        second = self.source["faces"][0].copy()
        self.source["faces"].append(second)
        self.assert_rejected("duplicate face id")
        second.update(id="Test2", codePoints=[65])
        self.assert_rejected("duplicate CSS family/style/weight")

    def test_rejects_out_of_tree_inputs(self):
        self.source["faces"][0]["path"] = "../test.ttf"
        self.assert_rejected("font path escapes manifest directory")

    def test_rejects_alias_without_renderable_outline(self):
        self.source["routes"][0]["aliases"] = {"Y": "Z"}
        self.source["faces"][0]["codePoints"].remove(0xE001)
        self.assert_rejected("no face covers alias")
