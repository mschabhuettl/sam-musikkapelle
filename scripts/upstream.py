#!/usr/bin/env python3
"""Follow matching published upstream images, then rebase our small patch."""
import argparse
import concurrent.futures
import json
import re
import subprocess
import tempfile
import urllib.request
from pathlib import Path

SHA = re.compile(r"[0-9a-f]{40}\Z")
ACCEPT = ", ".join([
    "application/vnd.oci.image.index.v1+json",
    "application/vnd.docker.distribution.manifest.list.v2+json",
    "application/vnd.oci.image.manifest.v1+json",
    "application/vnd.docker.distribution.manifest.v2+json",
])


def get_json(url, headers=None):
    request = urllib.request.Request(url, headers=headers or {})
    with urllib.request.urlopen(request, timeout=45) as response:
        return json.load(response)


def image_revision(repository):
    token = get_json("https://ghcr.io/token?service=ghcr.io&scope=repository:"
                     + repository + ":pull")["token"]
    headers = {"Authorization": "Bearer " + token, "Accept": ACCEPT}
    base = "https://ghcr.io/v2/" + repository + "/"
    index = get_json(base + "manifests/latest", headers)
    platforms = {}
    for item in index.get("manifests", []):
        platform = item.get("platform", {})
        if platform.get("os") == "linux" and platform.get("architecture") in ("amd64", "arm64"):
            platforms[platform["architecture"]] = item["digest"]
    if set(platforms) != {"amd64", "arm64"}:
        raise RuntimeError(repository + ": both amd64 and arm64 must be published")

    def revision(digest):
        manifest = get_json(base + "manifests/" + digest, headers)
        config = get_json(base + "blobs/" + manifest["config"]["digest"], headers)
        labels = config.get("config", {}).get("Labels", {})
        value = labels.get("org.opencontainers.image.revision", "")
        if not SHA.fullmatch(value):
            raise RuntimeError(repository + ": missing full source revision")
        source = labels.get("org.opencontainers.image.source", "").rstrip("/")
        if source != "https://github.com/fhm84/sam":
            raise RuntimeError(repository + ": unexpected source repository")
        return value

    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        revisions = set(pool.map(revision, platforms.values()))
    if len(revisions) != 1:
        raise RuntimeError(repository + ": architectures have different source revisions")
    return revisions.pop()


def published_revision():
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        revisions = list(pool.map(image_revision, ("fhm84/sam", "fhm84/sam-ui")))
    # A publisher may still be updating the second image. Wait for the next check.
    return revisions[0] if revisions[0] == revisions[1] else None


def git(directory, *args, check=True):
    return subprocess.run(["git", "-C", str(directory), *args], check=check,
                          text=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)


def rebase_patch(project, target, remote="https://github.com/fhm84/sam.git"):
    project = Path(project).resolve()
    pin = project / "UPSTREAM_COMMIT"
    patch = project / "patches/five-levels.patch"
    previous = pin.read_text().strip()
    if not SHA.fullmatch(previous) or not SHA.fullmatch(target):
        raise ValueError("Expected full 40-character source commits")
    if previous == target:
        return False
    with tempfile.TemporaryDirectory(prefix="sam-rebase-") as temporary:
        source = Path(temporary)
        git(source, "init", "-q")
        git(source, "remote", "add", "origin", remote)
        # Old blobs are required for a genuine three-way merge.
        git(source, "fetch", "--depth=1", "origin", previous)
        git(source, "fetch", "--depth=1", "origin", target)
        git(source, "checkout", "--detach", "-q", target)
        if patch.stat().st_size:
            direct = git(source, "apply", "--check", str(patch), check=False)
            if direct.returncode == 0:
                git(source, "apply", "--index", str(patch))
            else:
                merge = git(source, "apply", "--3way", "--index", str(patch), check=False)
                if merge.returncode or git(source, "ls-files", "-u").stdout:
                    raise RuntimeError("Upstream conflicts with our changes; pin and patch unchanged.\n"
                                       + merge.stderr)
        updated = git(source, "diff", "--cached", "--binary", "--full-index", target).stdout
        # Verify that the regenerated patch can reconstruct exactly this source.
        candidate = source / "candidate.patch"
        candidate.write_text(updated)
        git(source, "reset", "--hard", target)
        if updated:
            git(source, "apply", "--check", str(candidate))
        patch.write_text(updated)
        pin.write_text(target + "\n")
    return True


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--project", default=str(Path(__file__).resolve().parent.parent))
    args = parser.parse_args()
    target = published_revision()
    if target is None:
        print(json.dumps({"status": "publishing", "message": "Upstream images are not at the same revision yet"}))
        return
    updated = rebase_patch(args.project, target)
    print(json.dumps({"status": "updated" if updated else "current", "revision": target}))


if __name__ == "__main__":
    main()
