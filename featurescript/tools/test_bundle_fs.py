"""Tests for bundle_fs.py and the file it builds. Run: python -m pytest featurescript/tools"""

from __future__ import annotations

import re
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent))

import bundle_fs  # noqa: E402
import lint_fs  # noqa: E402

V = lint_fs.fs_std_version()
STD = f'import(path : "onshape/std/common.fs", version : "{V}.0");\n'


def test_the_built_file_is_up_to_date() -> None:
    built = bundle_fs.OUT.read_text(encoding="utf-8")
    assert built == bundle_fs.build(), "Run: python featurescript/tools/bundle_fs.py"


def test_check_fails_when_the_file_is_out_of_date(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    stale = tmp_path / "featurescript" / "release" / "cad2render-features.fs"
    monkeypatch.setattr(bundle_fs, "OUT", stale)
    monkeypatch.setattr(bundle_fs, "FS_ROOT", tmp_path / "featurescript")
    stale.parent.mkdir(parents=True)
    assert bundle_fs.main(["--check"]) == 1
    assert bundle_fs.main([]) == 0
    assert bundle_fs.main(["--check"]) == 0
    stale.write_text(stale.read_text(encoding="utf-8") + "// edited by hand\n", encoding="utf-8")
    assert bundle_fs.main(["--check"]) == 1


def test_the_built_file_stands_alone() -> None:
    # No other sources as context: every enum and constant must be in the file itself.
    assert lint_fs.lint([bundle_fs.OUT], context_files=[]) == []
    text = bundle_fs.OUT.read_text(encoding="utf-8")
    assert re.findall(r"^FeatureScript .*$", text, re.M) == [f"FeatureScript {V};"]
    assert re.findall(r"^\s*(?:export\s+)?import\s*\(.*$", text, re.M) == [STD.rstrip()]


def test_it_has_two_features_and_no_render_request() -> None:
    text = bundle_fs.OUT.read_text(encoding="utf-8")
    assert re.findall(r'"Feature Type Name" : "([^"]*)"', text) == ["Render Material", "Render Check"]
    # Onshape only publishes a custom feature that has a description.
    assert text.count('"Feature Type Description" : ') == 2


def test_nothing_is_declared_twice() -> None:
    code = lint_fs.strip_comments_and_strings(bundle_fs.OUT.read_text(encoding="utf-8"))
    names = re.findall(r"^(?:export\s+)?(?:const|enum|predicate|function)\s+(\w+)", code, re.M)
    assert "applyRenderMaterial" in names and "renderCheck" in names
    assert len(names) == len(set(names))


def test_all_the_code_is_there() -> None:
    built = {line for line in bundle_fs.OUT.read_text(encoding="utf-8").split("\n")}
    for name in bundle_fs.PARTS:
        source = lint_fs.Source(lint_fs.SRC / name, (lint_fs.SRC / name).read_text(encoding="utf-8"))
        for line, code in zip(source.text.split("\n"), source.code.split("\n"), strict=True):
            if code.strip() and not lint_fs.IMPORT.match(line):
                assert line in built, f"{name}: {line}"


@pytest.mark.parametrize(
    "text, message",
    [
        (f"FeatureScript 1;\n{STD}", "doesn't start with"),
        (f"FeatureScript {V};\nconst A = 1;\n", "no imports"),
        (f"FeatureScript {V};\nconst A = 1;\n{STD}", "code above an import"),
        (f"FeatureScript {V};\n{STD}" + 'import(path : "X", version : "Y");\n', "isn't in the built file"),
        (
            f"FeatureScript {V};\n{STD}" + '// rk-import: RenderRequest.fs\nimport(path : "X", version : "Y");\n',
            "isn't in the built file",
        ),
        (f"FeatureScript {V};\n" + STD.replace("common", "geometry"), "which the built file doesn't"),
    ],
)
def test_a_source_it_cant_join_stops_the_build(text: str, message: str) -> None:
    with pytest.raises(SystemExit, match=message):
        bundle_fs.body(text, "Probe.fs", V)
