#!/usr/bin/env python3
"""Build the one Feature Studio file that other teams get: Render Material and Render Check.

In the repo, the features are separate files that import each other, and Onshape needs a person to connect
those imports by hand. This script joins them into one file with nothing to connect, ready to paste.
Render Request stays out: it only works with the class render queue.

  python featurescript/tools/bundle_fs.py            write featurescript/release/cad2render-features.fs
  python featurescript/tools/bundle_fs.py --check    exit 1 if that file is out of date

Raise VERSION when the features change after a release. The Onshape version gets the same name, with a "v".
Standard library only.
"""

from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from lint_fs import FS_ROOT, IMPORT, MARKER, SRC, fs_std_version  # noqa: E402

VERSION = "1.0.0"
OUT = FS_ROOT / "release" / "cad2render-features.fs"
# In import order: each file uses only names from the ones before it.
PARTS = ("generated/RenderKitMaterials.fs", "RenderMaterial.fs", "RenderCheck.fs")

HEADER = """\
FeatureScript {std};
// cad2render features {version}: Render Material and Render Check, custom features for Onshape.
// Render Material sets what a part is made of. Render Check finds parts that have no render material.
//
// https://github.com/MrVanLoo/cad2render
// MIT License, Copyright (c) 2026 Mr. Van Loo. Full text: LICENSE in that repository.
//
// BUILT by featurescript/tools/bundle_fs.py. Don't edit this file: change the sources it names, then rebuild.
import(path : "onshape/std/common.fs", version : "{std}.0");
"""


def body(text: str, name: str, std: str) -> str:
    """A source without its header, its imports, and the comments about pasting and importing."""
    lines = text.split("\n")
    if lines[0].strip() != f"FeatureScript {std};":
        raise SystemExit(f"bundle_fs: {name} doesn't start with `FeatureScript {std};`")
    imports = [i for i, line in enumerate(lines) if IMPORT.match(line)]
    if not imports:
        raise SystemExit(f"bundle_fs: {name} has no imports")
    for i in imports:
        match = IMPORT.match(lines[i])
        marker = MARKER.match(lines[i - 1])
        assert match is not None
        if match.group(1).startswith("onshape/std/"):
            if match.group(1) != "onshape/std/common.fs":
                raise SystemExit(f"bundle_fs: {name} imports {match.group(1)}, which the built file doesn't")
        elif marker is None or marker.group(1) not in PARTS:
            raise SystemExit(f"bundle_fs: {name}:{i + 1} imports a file that isn't in the built file")
    # Everything up to the last import must be comments, blank lines or imports, so nothing real is dropped.
    for i, line in enumerate(lines[1 : imports[-1] + 1], 2):
        if line.strip() and not line.lstrip().startswith("//") and not IMPORT.match(line):
            raise SystemExit(f"bundle_fs: {name}:{i} has code above an import")
    return "\n".join(lines[imports[-1] + 1 :]).strip("\n")


def build(src: Path = SRC, version: str = VERSION) -> str:
    std = fs_std_version()
    out = [HEADER.format(std=std, version=version)]
    for name in PARTS:
        text = body((src / name).read_text(encoding="utf-8"), name, std)
        rule = "// " + "=" * 101
        out.append(f"{rule}\n// From featurescript/src/{name}\n{rule}\n\n{text}\n")
    built = "\n".join(out)
    if re.search(r"REPLACE_WITH_|rk-import", built):
        raise SystemExit("bundle_fs: an import placeholder is left in the built file")
    return built


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Build the one-file version of the cad2render features.")
    parser.add_argument("--check", action="store_true", help="fail if the built file is out of date")
    args = parser.parse_args(argv)
    built = build()
    name = OUT.relative_to(FS_ROOT.parent)
    if args.check:
        if not OUT.is_file() or OUT.read_text(encoding="utf-8") != built:
            print(f"{name} is out of date. Run: python featurescript/tools/bundle_fs.py", file=sys.stderr)
            return 1
        print(f"{name} is up to date")
        return 0
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(built, encoding="utf-8")
    print(f"wrote {name}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
