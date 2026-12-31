#!/usr/bin/env python3
"""Compile static OpenType outline metrics into a FormulaX font manifest."""

import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import re
import sys
from tempfile import NamedTemporaryFile


ROLES = {
    "math-symbol", "function", "operator", "delimiter", "accent", "text-accent",
    "label", "text", "verbatim",
}
MATH_FAMILIES = {
    "mathrm", "mathit", "mathbf", "mathnormal", "mathbb", "mathcal", "mathfrak",
    "mathscr", "mathsf", "mathtt", "boldsymbol",
}
TEXT_FAMILIES = {"serif", "sans", "mono"}
FONT_SUFFIXES = {".ttf", ".otf", ".woff2"}


def require(condition, detail):
    if not condition:
        raise ValueError(detail)


def unique_object(entries):
    result = {}
    for key, value in entries:
        require(key not in result, f"duplicate manifest key {key!r}")
        result[key] = value
    return result


def unicode_scalar(point):
    return type(point) is int and 0 <= point <= 0x10FFFF and not 0xD800 <= point <= 0xDFFF


def private_use(point):
    return (0xE000 <= point <= 0xF8FF or 0xF0000 <= point <= 0xFFFFD
            or 0x100000 <= point <= 0x10FFFD)


def scalar_text(value):
    return isinstance(value, str) and bool(value) and all(unicode_scalar(ord(char)) for char in value)


def font_path(root, source):
    require(isinstance(source, str) and source and "\\" not in source and ":" not in source,
            "path must be relative to the manifest and use forward slashes")
    relative = Path(source)
    require(not relative.is_absolute() and ".." not in relative.parts, "font path escapes manifest directory")
    path = (root / relative).resolve()
    require(path.is_relative_to(root), "font path escapes manifest directory")
    require(path.suffix.lower() in FONT_SUFFIXES, "expected a static .ttf, .otf or .woff2 file")
    return path


def em(value, units):
    require(math.isfinite(value), "non-finite outline coordinate")
    result = round(value / units, 6)
    return result if result else 0


def read_face(root, face, mapped_points, tt_font, bounds_pen):
    identifier = face["id"]
    path = font_path(root, face.get("path"))
    family = face.get("family")
    style = face.get("style")
    weight = face.get("weight")
    license_name = face.get("license")
    require(isinstance(family, str) and family and family.strip() == family
            and all(ord(char) >= 32 and ord(char) != 127 for char in family), "invalid CSS family")
    require(style in ("normal", "italic"), "invalid CSS style")
    require(type(weight) is int and 1 <= weight <= 1000, "invalid CSS weight")
    require(isinstance(license_name, str) and license_name.strip(), "missing license reference")
    require(re.fullmatch(r"[A-Za-z0-9][\w.-]*\.(woff2|otf|ttf)", path.name, re.IGNORECASE | re.ASCII),
            "invalid published font filename")
    binary = path.read_bytes()
    require(not binary.startswith(b"ttcf"), "TrueType collections are not supported")
    with tt_font(path) as font:
        unsupported = {"fvar", "gvar", "CFF2", "COLR", "CBDT", "CBLC", "sbix", "SVG ", "EBDT", "EBLC", "EBSC", "bdat", "bloc"}
        require(not (set(font.keys()) & unsupported), "variable, color, SVG and bitmap fonts are not supported")
        require("glyf" in font or "CFF " in font, "missing OpenType outline table")
        cmap = font.getBestCmap() if "cmap" in font else None
        require(cmap, "missing Unicode cmap")
        points = face.get("codePoints", list(cmap))
        require(isinstance(points, list) and points and all(unicode_scalar(point) for point in points),
                "codePoints must be a non-empty array of Unicode scalar values")
        require(len(points) == len(set(points)), "duplicate codePoints")
        glyph_set = font.getGlyphSet()
        units = font["head"].unitsPerEm
        require(units > 0, "invalid unitsPerEm")
        ascent, descent = em(font["hhea"].ascent, units), em(-font["hhea"].descent, units)
        require(ascent >= 0 and descent >= 0 and ascent + descent > 0, "invalid hhea vertical metrics")
        glyphs = {}
        for point in sorted(points):
            require(not private_use(point) or point in mapped_points,
                    f"U+{point:04X} private-use glyph requires an explicit route alias")
            name = cmap.get(point)
            require(name not in (None, ".notdef") and name in glyph_set, f"U+{point:04X} has no Unicode outline")
            pen = bounds_pen(glyph_set)
            glyph_set[name].draw(pen)
            advance = em(font["hmtx"].metrics[name][0], units)
            require(advance >= 0, f"U+{point:04X} has negative advance")
            ink = None
            if pen.bounds is not None:
                left, bottom, right, top = pen.bounds
                ink = {"left": em(left, units), "right": em(right, units),
                       "top": em(-top, units), "bottom": em(-bottom, units)}
            glyphs[str(point)] = {"advance": advance, "ink": ink}
        return {
            "id": identifier,
            "fileName": path.name,
            "sha256": hashlib.sha256(binary).hexdigest(),
            "license": license_name,
            "family": family,
            "style": style,
            "weight": weight,
            "ascent": ascent,
            "descent": descent,
            "glyphs": glyphs,
        }


def compile_routes(manifest, definitions):
    supplied = manifest.get("routes", [])
    require(isinstance(supplied, list), "routes must be an array")
    routes, declared = [], {identifier: set() for identifier in definitions}
    for number, route in enumerate(supplied, 1):
        prefix = f"route {number}"
        require(isinstance(route, dict) and route.get("role") in ROLES, f"{prefix}: invalid role")
        ids = route.get("faces")
        require(isinstance(ids, list) and ids and all(isinstance(i, str) and i in definitions for i in ids),
                f"{prefix}: invalid face reference")
        require(len(ids) == len(set(ids)), f"{prefix}: duplicate face")
        compiled = {"faces": ids, "role": route["role"]}
        for key, values in (("mathFamily", MATH_FAMILIES), ("textFamily", TEXT_FAMILIES)):
            if key in route:
                require(route[key] in values, f"{prefix}: invalid {key}")
                compiled[key] = route[key]
        if "displayMode" in route:
            require(type(route["displayMode"]) is bool, f"{prefix}: invalid displayMode")
            compiled["displayMode"] = route["displayMode"]
        if "sizeLevel" in route:
            require(type(route["sizeLevel"]) is int and 1 <= route["sizeLevel"] <= 4,
                    f"{prefix}: invalid sizeLevel")
            compiled["sizeLevel"] = route["sizeLevel"]
        if "aliases" in route:
            aliases = route["aliases"]
            require(isinstance(aliases, dict) and
                    all(scalar_text(source) and scalar_text(target) for source, target in aliases.items()),
                    f"{prefix}: aliases require non-empty Unicode text")
            compiled["aliases"] = dict(sorted(aliases.items()))
            for target in aliases.values():
                for identifier in ids:
                    declared[identifier].update(ord(char) for char in target if private_use(ord(char)))
        routes.append(compiled)
    for role in sorted(ROLES):
        ids = [identifier for identifier, face in definitions.items() if role in face["roles"]]
        if ids:
            routes.append({"faces": ids, "role": role})
    return routes, declared


def compile_manifest(path, tt_font, bounds_pen):
    with path.open(encoding="utf-8") as source:
        manifest = json.load(source, object_pairs_hook=unique_object)
    require(isinstance(manifest, dict) and type(manifest.get("schema")) is int and manifest["schema"] == 1,
            "expected schema 1")
    version = manifest.get("version")
    require(isinstance(version, str) and version.strip(), "missing manifest version")
    faces = manifest.get("faces")
    require(isinstance(faces, list) and faces, "faces must be a non-empty array")
    definitions = {}
    for face in faces:
        require(isinstance(face, dict), "face must be an object")
        identifier, roles = face.get("id"), face.get("roles")
        require(isinstance(identifier, str) and re.fullmatch(r"[A-Za-z][A-Za-z0-9_-]*", identifier),
                "invalid face id")
        require(identifier not in definitions, f"duplicate face id {identifier}")
        require(isinstance(roles, list) and roles and all(isinstance(role, str) and role in ROLES for role in roles)
                and len(roles) == len(set(roles)), f"{identifier}: invalid roles")
        definitions[identifier] = face
    routes, declared = compile_routes(manifest, definitions)
    compiled_faces, descriptors = {}, set()
    for identifier, face in sorted(definitions.items()):
        try:
            compiled = read_face(path.parent, face, declared[identifier], tt_font, bounds_pen)
            descriptor = (compiled["family"].casefold(), compiled["style"], compiled["weight"])
            require(descriptor not in descriptors, "duplicate CSS family/style/weight")
            descriptors.add(descriptor)
            compiled_faces[identifier] = compiled
        except Exception as error:
            raise ValueError(f"{identifier} ({face.get('path')}): {error}") from error
    for route in routes:
        for source, target in route.get("aliases", {}).items():
            for identifier in route["faces"]:
                glyphs = compiled_faces[identifier]["glyphs"]
                if all((glyph := glyphs.get(str(ord(char)))) is not None and
                       (glyph["ink"] is not None or char.isspace()) for char in target):
                    break
            else:
                raise ValueError(f"route {route['role']}: no face covers alias {source!r} -> {target!r}")
    return {"schema": 1, "version": version, "faces": list(compiled_faces.values()), "routes": routes}


def write_atomically(output, data):
    temp_path = None
    try:
        with NamedTemporaryFile(dir=output.parent, prefix=f".{output.name}.", delete=False) as temp:
            temp_path = Path(temp.name)
            temp.write(data)
        os.replace(temp_path, output)
    finally:
        if temp_path is not None and temp_path.exists():
            temp_path.unlink()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    try:
        from fontTools.pens.boundsPen import BoundsPen
        from fontTools.ttLib import TTFont
    except ImportError:
        parser.exit(1, "Install fonttools==4.63.0 and Brotli==1.2.1 to compile font metrics.\n")
    try:
        manifest = compile_manifest(args.manifest.resolve(), TTFont, BoundsPen)
        data = (json.dumps(manifest, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n").encode()
        if args.check:
            require(args.out.exists() and args.out.read_bytes() == data, f"{args.out}: generated metrics are stale")
        else:
            require(args.manifest.resolve() != args.out.resolve(), "output cannot overwrite input manifest")
            write_atomically(args.out, data)
    except (OSError, ValueError, TypeError, KeyError, ImportError) as error:
        parser.exit(1, f"{args.manifest}: {error}\n")


if __name__ == "__main__":
    main()
