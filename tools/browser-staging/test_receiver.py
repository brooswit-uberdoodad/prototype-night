"""Offline rehearsal with the real local Git objects and existing artifact directories."""
import argparse
import fcntl
import io
import json
import os
import re
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

from receiver import BASE, HEAD, MAX, PIN, Receiver, Reject, digest, inventory, redirect

PROJECT = Path(__file__).resolve().parents[2]


def git(root, *args):
    return subprocess.check_output(["git", "-C", root, *args])


def snapshot(*roots):
    return {p: (p.stat().st_ino, p.stat().st_mtime_ns, digest(p, 250_000_000))
            for root in roots for p in root.rglob("*") if p.is_file()}


def frame(folder, files):
    inventory(folder, files)
    out = io.BytesIO()
    for name in sorted(files):
        data = (folder / name).read_bytes()
        out.write(len(data).to_bytes(8, "big"))
        out.write(data)
    return out.getvalue()


class Trial(unittest.TestCase):
    def seed(self, site, record):
        version = site / "versions" / BASE
        linux = site / "desktop" / BASE / "linux"
        version.mkdir(parents=True)
        linux.mkdir(parents=True)
        # Only the landing wrappers are fixtures; use real c2 Web and archive bytes.
        bundle = args.previous / "bundle"
        shutil.copytree(bundle / "web", version / "game", symlinks=True)
        shutil.copyfile(bundle / "staging-manifest.json", version / "staging-manifest.json")
        for item, folder, src in zip(record["desktops"], [version, linux], [bundle, args.previous / "linux"]):
            name = Path(item["url"]).name
            shutil.copyfile(src / name, folder / name)
            (folder / (name + ".sha256")).write_text(item["sha256"] + "  " + name + "\n")
            (folder / "index.html").write_text(f'<a href="./{name}">Download</a>')
        (site / "index.html").write_bytes(redirect(BASE))
        return version, linux

    def test_candidate(self):
        operator = args.handoff / "operator"
        commit = git(PROJECT, "cat-file", "commit", HEAD)
        self.assertEqual(git(PROJECT, "rev-parse", HEAD + "^{tree}").decode().strip(), PIN["tree"])
        self.assertEqual(git(args.engine, "rev-parse", PIN["engineCommit"] + "^{tree}").decode().strip(),
                         PIN["engineTree"])
        self.assertEqual(digest(operator / "publication.json"), PIN["publicationSha256"])
        record = json.loads((operator / "publication.json").read_bytes())
        lock = json.loads(git(PROJECT, "show", HEAD + ":staging/static-void-package.lock.json"))
        self.assertEqual(lock["commit"], PIN["engineCommit"])
        self.assertEqual(lock["tree"], record["engine"]["tree"])
        self.assertEqual(lock["patchSha256"], record["engine"]["patchSha256"])
        self.assertEqual(digest(operator / "gameplay.mjs"), PIN["gatewaySha256"])
        self.assertEqual(digest(operator / "prototype-night-staging.js"), record["server"]["moduleSha256"])
        self.assertEqual((operator / "online.route").read_text(), record["server"]["route"])
        for entry in lock["files"]:
            self.assertEqual(git(PROJECT, "show", HEAD + ":" + entry["path"]),
                             git(args.engine, "show", PIN["engineCommit"] + ":" + entry["path"]))
        print("PASS local source objects, embedded engine, gateway and named module; main observation simulated")
        fresh = (PIN["project"], "refs/heads/main", HEAD)
        old = (*fresh[:2], BASE)

        def main():
            return fresh

        with tempfile.TemporaryDirectory(dir=args.scratch, prefix="browser-trial.") as tmp:
            work = Path(tmp).resolve()
            site = work / "public"
            state = work / "public-state"
            state.mkdir(mode=0o700)
            legacy = self.seed(site, record)
            pristine = snapshot(*legacy)
            local = work / "operator"
            shutil.copytree(operator, local, symlinks=True)
            r = Receiver(site, local)
            before = r.observe()
            data = frame(args.handoff / "static/versions" / HEAD, r.files)

            if args.browser_frame:
                with args.browser_frame.open("rb") as stream:
                    built = stream.read(MAX + 1)
                self.assertTrue(built == data, "builder output differs from the reviewed browser frame")
                data = built
                print("PASS received exact browser builder frame")

            def reject(label, action, *params):
                with self.assertRaises((Reject, FileNotFoundError)):
                    action(*params)
                self.assertEqual(r.observe(), before)
                print("REJECT", label, "root unchanged")

            def prep(resolve=main, raw=commit, body=data):
                return r.prepare(resolve, raw, io.BytesIO(body))

            with r.lock(), (site / ".publish.lock").open("a+") as other:
                with self.assertRaises(BlockingIOError):
                    fcntl.flock(other, fcntl.LOCK_EX | fcntl.LOCK_NB)
            print("PASS paired publisher lock contention")
            reject("cached c2 main", prep, lambda: old, git(PROJECT, "cat-file", "commit", BASE))
            prefix = record["browser"]["patchSha256"][:40]
            reject("patch prefix", prep, lambda: (*fresh[:2], prefix))
            reject("previous review commit", prep, lambda: (*fresh[:2], "5e396c3387a3d38066819e0399d32f9fc319f47b"))
            reject("wrong repo", prep, lambda: ("other", *fresh[1:]))
            reject("non-main", prep, lambda: (fresh[0], "refs/heads/test", HEAD))
            reject("same tree, different commit", prep, main, commit + b"x")
            reject("oversize", prep, main, commit, (MAX + 1).to_bytes(8, "big"))
            reject("extra bytes", prep, main, commit, data + b"x")
            reject("truncated", prep, main, commit, data[:-1])
            reject("corrupt", prep, main, commit, data[:10] + bytes([data[10] ^ 1]) + data[11:])
            values = iter([fresh, old])
            reject("main moved during upload", prep, lambda: next(values))
            target = site / "versions" / HEAD
            ticket = prep()
            self.assertEqual(ticket, prep())
            self.assertEqual(r.observe(), before)
            self.assertFalse(target.exists())
            self.assertEqual(r.receipt.stat().st_mode & 0o777, 0o600)
            reject("wrong ticket", r.activate, main, commit, ("0" * 40, *ticket[1:]))
            reject("superseded main", r.activate, lambda: old, commit, ticket)
            reject("previous publication ticket", r.activate, main, commit,
                   (*ticket[:3], "1fc69908d0d0083e843d08c72a8b82a36c52ac25a79d03e46b1a33ee0348121c"))
            online = local / "online-index.html"
            reviewed = online.read_bytes()
            online.write_bytes((state / HEAD / "index.html").read_bytes())
            reject("substituted online landing", r.activate, main, commit, ticket)
            online.write_bytes(reviewed)
            pending = state / ".pn-pending-v1"
            pending.write_bytes(b"changed by paired sender")
            reject("paired prepare intervened", r.activate, main, commit, ticket)
            pending.unlink()
            original = state / HEAD / "index.html"
            original.rename(state / "backup")
            original.symlink_to(state / "backup")
            reject("symlink on disk", r.activate, main, commit, ticket)
            original.unlink()
            (state / "backup").rename(original)
            desktop = next(legacy[1].glob("*.tar.gz"))
            desktop.rename(state / "held")
            reject("missing previous Linux archive", r.activate, main, commit, ticket)
            (state / "held").rename(desktop)
            target.mkdir()
            (target / "index.html").write_text("immutable mismatch")
            reject("immutable collision", r.activate, main, commit, ticket)
            self.assertEqual((target / "index.html").read_text(), "immutable mismatch")
            target.rename(state / "collision")
            values = iter([fresh, old])
            reject("late main change", r.activate, lambda: next(values), commit, ticket)
            self.assertFalse(target.exists())
            self.assertEqual(snapshot(*legacy), pristine)
            self.assertEqual(r.activate(main, commit, ticket), "activated")
            before = r.observe()
            self.assertEqual(before, redirect(HEAD, 1))
            self.assertEqual(r.activate(main, commit, ticket), "already active")
            inventory(target, r.files)
            self.assertEqual(snapshot(*legacy), pristine)
            for page, enabled in [((target / "index.html").read_text(), False),
                                  (online.read_text(), True)]:
                play = "./game/index.html"
                links = [play + "?online=host", play + "?online=join"] if enabled else []
                self.assertEqual(re.findall(r'href="([^"]+)"', page),
                                 links + [play] + [d["url"] for d in r.desktop])
                self.assertTrue((target / play).is_file())
                self.assertIn(record["browser"]["version"], page)
                for item in r.desktop:
                    self.assertIn(item["sha256"], page)
                    self.assertIn(item["version"], page)
                    self.assertTrue((site / item["url"].lstrip("/")).is_file())
            print("PASS offline and operator-only Host/Join pages, version and c2 download targets")
            reject("wrong rollback head", r.rollback, BASE)
            r.rollback(HEAD)
            before = r.observe()
            self.assertEqual(before, redirect(BASE, 2))
            reject("replayed activation", r.activate, main, commit, ticket)
            reject("repeated rollback", r.rollback, HEAD)
            self.assertEqual(snapshot(*legacy), pristine)
            inventory(target, r.files)
            print("PASS offline browser activation, retry and rollback; c2 Web/Windows/Linux unchanged")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    for name in ("engine", "handoff", "previous", "scratch"):
        parser.add_argument("--" + name, required=True, type=Path)
    parser.add_argument("--browser-frame", type=Path)
    args = parser.parse_args()
    os.umask(0o077)
    unittest.main(argv=["test_receiver.py"])
