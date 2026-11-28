#!/usr/bin/env python3
"""Refuse stale builds and limit automated promotion to the upstream pin/patch."""
import argparse
import subprocess


def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()


def validate(candidate, main, automatic):
    if not automatic:
        if candidate != main:
            raise RuntimeError("Main changed during the build; refusing to release a stale image")
        return
    if candidate == main:
        return  # Safe retry after main was advanced but image promotion was interrupted.
    parents = git("show", "-s", "--format=%P", candidate).split()
    if parents != [main]:
        raise RuntimeError("Main changed during the upstream build; retry from the new main")
    changed = set(git("diff", "--name-only", main, candidate).splitlines())
    if not changed or not changed <= {"UPSTREAM_COMMIT", "patches/five-levels.patch"}:
        raise RuntimeError("An upstream candidate may change only the source pin and patch")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("candidate")
    parser.add_argument("main")
    parser.add_argument("--automatic", action="store_true")
    args = parser.parse_args()
    validate(args.candidate, args.main, args.automatic)
