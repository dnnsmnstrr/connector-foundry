"""Which CI jobs a pull request's changes need.

    git diff --name-only --no-renames -z HEAD^1 HEAD | python tools/ci_scope.py

Reads the changed paths from stdin, NUL-separated, and prints `test=...` and
`web=...` (`true` or `false`) in the form `$GITHUB_OUTPUT` takes; why, on
stderr. ci.yml's `changes` job runs this for a pull request and skips the
jobs that come back `false`: the render suite takes 18 minutes and reads
nothing under web/, so a change to the web app need not wait for it. A push
to main, and a run started by hand, do not ask: they run everything.

The lists below say what a job cannot see, not what it needs. A job is
skipped only when every changed path is on its list, so a path nobody
thought of (a new top-level folder, a renamed one) runs everything. When a
job starts reading something it did not before, take that off its list.
"""

from __future__ import annotations

import sys

# Rules: "name/" is everything under that folder, "*.ext" a file of that
# kind at the repository's root (docs/*.md are the website's guides, and
# not this), anything else one file.

# Read by no job: prose, and GitHub's own configuration.
NO_JOB = ("*.md", "LICENSE", ".claude/", ".github/", ".imgbotconfig")

BLIND = {
    # `test`: ruff over cli/, tools/ and tests/, then pytest and verify.py
    # rendering lib/, parts/, assemblies/ and vendor/ from catalogue.yaml
    # and references.yaml. No test opens a file under web/ or docs/ (the
    # mirrored formulas are checked against rendered geometry, not against
    # the JavaScript; the gallery images are written by the CLI and read
    # by the web build).
    "test": ("web/", "docs/"),
    # `web` and `web-windows`: the web build bundles lib/, parts/,
    # assemblies/, vendor/ and catalogue.yaml and renders docs/ into the
    # guides. It reads none of the Python side.
    "web": ("cli/", "tools/", "tests/", "references.yaml", "pyproject.toml", "Makefile"),
}

# Changes to how CI decides: every job, whatever the lists say. These come
# before NO_JOB's ".github/" and BLIND's "tools/" and "tests/".
ALWAYS = (".github/workflows/ci.yml", "tools/ci_scope.py", "tests/test_ci_scope.py")

JOBS = tuple(BLIND)


def matches(path: str, rule: str) -> bool:
    if rule.endswith("/"):
        return path.startswith(rule)
    if rule.startswith("*"):
        return "/" not in path and path.endswith(rule[1:])
    return path == rule


def needed_by(job: str, path: str) -> bool:
    """Whether a change to `path` could change what `job` reports."""
    if any(matches(path, rule) for rule in ALWAYS):
        return True
    return not any(matches(path, rule) for rule in (*NO_JOB, *BLIND[job]))


def scope(paths: list[str]) -> dict[str, list[str]]:
    """For each job, the changed paths it has to run for; none means skip.

    No paths at all runs everything: a pull request changes something, so
    an empty list is a diff that went wrong, not a reason to skip."""
    if not paths:
        return {job: ["(no changed paths were given)"] for job in JOBS}
    return {job: [path for path in paths if needed_by(job, path)] for job in JOBS}


def main() -> int:
    paths = [path for path in sys.stdin.buffer.read().decode("utf-8", "surrogateescape").split("\0") if path]
    for job, reasons in scope(paths).items():
        print(f"{job}={'true' if reasons else 'false'}")
        if reasons:
            more = f" and {len(reasons) - 3} more" if len(reasons) > 3 else ""
            print(f"{job}: runs for {', '.join(reasons[:3])}{more}", file=sys.stderr)
        else:
            print(f"{job}: skipped, none of the {len(paths)} changed paths reach it", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
