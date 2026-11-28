import importlib.util
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parent.parent


def module(name, path):
    spec = importlib.util.spec_from_file_location(name, ROOT / path)
    result = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result


upstream = module("upstream", "scripts/upstream.py")
promotion = module("promotion", "scripts/check-promotion.py")


class RegistryTests(unittest.TestCase):
    def test_waits_for_server_and_ui_at_same_source(self):
        with patch.object(upstream, "image_revision", side_effect=lambda name: "a" * 40 if name.endswith("sam") else "b" * 40):
            self.assertIsNone(upstream.published_revision())
        with patch.object(upstream, "image_revision", return_value="c" * 40):
            self.assertEqual(upstream.published_revision(), "c" * 40)

    def registry(self, revisions=None, architectures=("amd64", "arm64"), source="https://github.com/fhm84/sam"):
        revisions = revisions or {"amd64": "a" * 40, "arm64": "a" * 40}
        def get(url, headers=None):
            if "/token?" in url:
                return {"token": "test-token"}
            if url.endswith("/latest"):
                return {"manifests": [{"platform": {"os": "linux", "architecture": arch}, "digest": arch} for arch in architectures]}
            key = url.rsplit("/", 1)[-1]
            if "/manifests/" in url:
                return {"config": {"digest": key}}
            return {"config": {"Labels": {"org.opencontainers.image.source": source,
                                          "org.opencontainers.image.revision": revisions[key]}}}
        return get

    def test_checks_both_architectures_and_source(self):
        with patch.object(upstream, "get_json", side_effect=self.registry()):
            self.assertEqual(upstream.image_revision("fhm84/sam"), "a" * 40)
        for fake in [self.registry(architectures=("amd64",)),
                     self.registry(revisions={"amd64": "a" * 40, "arm64": "b" * 40}),
                     self.registry(revisions={"amd64": "short", "arm64": "short"}),
                     self.registry(source="https://github.com/other/repo")]:
            with patch.object(upstream, "get_json", side_effect=fake), self.assertRaises(RuntimeError):
                upstream.image_revision("fhm84/sam")


class GitTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.repo = self.root / "original"
        self.repo.mkdir()
        self.git("init", "-q")
        self.git("config", "user.name", "Test")
        self.git("config", "user.email", "test@example.invalid")
        (self.repo / "form.txt").write_text("heading\nmember=no\nfooter\n")
        self.old = self.commit("initial")
        self.project = self.root / "custom"
        (self.project / "patches").mkdir(parents=True)
        (self.repo / "form.txt").write_text("heading\nmember=yes\nfooter\n")
        self.patch = self.git("diff", "--binary", "--full-index") + "\n"
        self.git("reset", "--hard", self.old)
        (self.project / "UPSTREAM_COMMIT").write_text(self.old + "\n")
        (self.project / "patches/five-levels.patch").write_text(self.patch)

    def git(self, *args):
        return subprocess.check_output(["git", "-C", str(self.repo), *args], text=True, stderr=subprocess.PIPE).strip()

    def commit(self, message):
        self.git("add", ".")
        self.git("commit", "-qm", message)
        return self.git("rev-parse", "HEAD")

    def test_unchanged_pin_does_not_touch_patch(self):
        self.assertFalse(upstream.rebase_patch(self.project, self.old, str(self.repo)))
        self.assertEqual((self.project / "patches/five-levels.patch").read_text(), self.patch)

    def test_unrelated_update_preserves_both_changes(self):
        (self.repo / "new.txt").write_text("upstream addition\n")
        new = self.commit("new file")
        self.assertTrue(upstream.rebase_patch(self.project, new, str(self.repo)))
        self.git("apply", str(self.project / "patches/five-levels.patch"))
        self.assertIn("member=yes", (self.repo / "form.txt").read_text())
        self.assertTrue((self.repo / "new.txt").exists())

    def test_adjacent_changes_fail_closed(self):
        (self.repo / "form.txt").write_text("new heading\nmember=no\nfooter\n")
        new = self.commit("change adjacent context")
        # Adjacent lines deliberately conflict in git's line merge: fail closed.
        with self.assertRaises(RuntimeError):
            upstream.rebase_patch(self.project, new, str(self.repo))
        self.assertEqual((self.project / "UPSTREAM_COMMIT").read_text().strip(), self.old)
        self.assertEqual((self.project / "patches/five-levels.patch").read_text(), self.patch)

    def test_three_way_merge_preserves_separated_changes_in_same_file(self):
        original = "\n".join(f"line {n}" for n in range(15)) + "\n"
        (self.repo / "form.txt").write_text(original)
        old = self.commit("longer form")
        (self.repo / "form.txt").write_text(original.replace("line 7", "member=yes"))
        custom = self.git("diff", "--binary", "--full-index") + "\n"
        self.git("reset", "--hard", old)
        (self.project / "UPSTREAM_COMMIT").write_text(old + "\n")
        (self.project / "patches/five-levels.patch").write_text(custom)
        (self.repo / "form.txt").write_text(original.replace("line 4", "upstream heading"))
        new = self.commit("change patch context")
        check = subprocess.run(["git", "-C", str(self.repo), "apply", "--check", str(self.project / "patches/five-levels.patch")], capture_output=True)
        self.assertNotEqual(check.returncode, 0, "fixture must require a three-way merge")
        self.assertTrue(upstream.rebase_patch(self.project, new, str(self.repo)))
        self.git("apply", str(self.project / "patches/five-levels.patch"))
        result = (self.repo / "form.txt").read_text()
        self.assertIn("upstream heading", result)
        self.assertIn("member=yes", result)

    def test_conflict_leaves_pin_and_patch_unchanged(self):
        (self.repo / "form.txt").write_text("heading\nmember=admins-only\nfooter\n")
        new = self.commit("conflicting permission")
        with self.assertRaises(RuntimeError):
            upstream.rebase_patch(self.project, new, str(self.repo))
        self.assertEqual((self.project / "UPSTREAM_COMMIT").read_text().strip(), self.old)
        self.assertEqual((self.project / "patches/five-levels.patch").read_text(), self.patch)

    def test_upstream_already_contains_our_change(self):
        (self.repo / "form.txt").write_text("heading\nmember=yes\nfooter\n")
        new = self.commit("upstream implements feature")
        self.assertTrue(upstream.rebase_patch(self.project, new, str(self.repo)))
        self.assertEqual((self.project / "patches/five-levels.patch").read_text(), "")

    def test_invalid_revision_rejected_without_modifications(self):
        with self.assertRaises(ValueError):
            upstream.rebase_patch(self.project, "main", str(self.repo))
        self.assertEqual((self.project / "patches/five-levels.patch").read_text(), self.patch)

    def test_promotion_refuses_stale_or_extra_changes(self):
        with patch.object(promotion, "git", side_effect=["base", "UPSTREAM_COMMIT\npatches/five-levels.patch"]):
            promotion.validate("candidate", "base", True)
        with patch.object(promotion, "git", return_value="old-base"), self.assertRaises(RuntimeError):
            promotion.validate("candidate", "new-main", True)
        with patch.object(promotion, "git", side_effect=["base", ".github/workflows/docker.yml"]), self.assertRaises(RuntimeError):
            promotion.validate("candidate", "base", True)
        with self.assertRaises(RuntimeError):
            promotion.validate("old-main", "new-main", False)
        promotion.validate("main", "main", False)
        promotion.validate("main", "main", True)


if __name__ == "__main__":
    unittest.main()
