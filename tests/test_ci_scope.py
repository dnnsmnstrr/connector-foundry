"""tools/ci_scope.py: which CI jobs a pull request's changed paths need.
The rule that matters is the direction it fails in: a job is skipped only
when every path is one it is known not to read, so anything unexpected
runs everything."""

import io
import sys
from pathlib import Path

import ci_scope
import pytest


def jobs(*paths):
    return {job: bool(reasons) for job, reasons in ci_scope.scope(list(paths)).items()}


def test_a_web_change_skips_the_render_suite():
    assert jobs("web/src/Library.jsx", "web/tests/browser/app.spec.js") == {"test": False, "web": True}
    # The guides and the gallery images are the website's.
    assert jobs("docs/BENCH.md", "docs/img/basics_plate.png") == {"test": False, "web": True}


def test_a_python_change_skips_the_web_jobs():
    assert jobs("tests/test_slots.py", "tools/verify.py", "cli/foundry.py") == {"test": True, "web": False}
    assert jobs("references.yaml", "pyproject.toml", "Makefile") == {"test": True, "web": False}


@pytest.mark.parametrize(
    "path",
    [
        "catalogue.yaml",
        "lib/slots.scad",
        "parts/gopro/double.scad",
        "assemblies/_hero.scad",
        # A submodule moved on is one path, the submodule's.
        "vendor/BOSL2",
        ".gitmodules",
    ],
)
def test_what_both_sides_read_runs_both(path):
    assert jobs(path) == {"test": True, "web": True}
    # And one such path among many that would be skipped.
    assert jobs("web/src/styles.css", path, "README.md") == {"test": True, "web": True}


def test_prose_and_github_settings_run_nothing():
    assert jobs("README.md", "CHANGELOG.md", "AGENTS.md", "LICENSE") == {"test": False, "web": False}
    assert jobs(".github/dependabot.yml", ".github/workflows/desktop.yml") == {"test": False, "web": False}
    # Beside a real change they change nothing.
    assert jobs("CHANGELOG.md", "web/src/styles.css") == {"test": False, "web": True}


def test_a_markdown_file_is_prose_only_at_the_root():
    # *.md is the root's; a guide under docs/ is a page the web build renders.
    assert jobs("docs/README.md")["web"] is True
    assert jobs("parts/NOTES.md") == {"test": True, "web": True}


@pytest.mark.parametrize("path", ["newfolder/thing.txt", ".editorconfig", ".gitignore", "Dockerfile"])
def test_a_path_nobody_listed_runs_everything(path):
    assert jobs(path) == {"test": True, "web": True}


@pytest.mark.parametrize("path", ci_scope.ALWAYS)
def test_a_change_to_how_ci_decides_runs_everything(path):
    # Each of these sits under a folder one job or both are blind to.
    assert jobs(path) == {"test": True, "web": True}


def test_no_paths_is_a_broken_diff_not_a_reason_to_skip():
    assert jobs() == {"test": True, "web": True}


def test_a_file_moved_between_the_two_sides_is_both_paths():
    # ci.yml diffs with --no-renames, so the old path is listed too.
    assert jobs("tools/helper.py", "web/scripts/helper.py") == {"test": True, "web": True}


def test_the_lists_name_things_that_exist():
    # A folder that was renamed would leave a rule matching nothing: safe
    # (its paths run everything) but no longer slimming anything.
    root = Path(ci_scope.__file__).resolve().parent.parent
    for rule in (*ci_scope.ALWAYS, *(rule for rules in ci_scope.BLIND.values() for rule in rules)):
        assert (root / rule).exists(), rule


def test_main_prints_github_outputs_and_says_why(monkeypatch, capsys):
    stdin = io.TextIOWrapper(io.BytesIO(b"web/src/Library.jsx\0CHANGELOG.md\0"))
    monkeypatch.setattr(sys, "stdin", stdin)
    assert ci_scope.main() == 0
    out, err = capsys.readouterr()
    assert out == "test=false\nweb=true\n"
    assert "test: skipped" in err
    assert "web: runs for web/src/Library.jsx" in err
