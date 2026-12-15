"""Offline-by-default staging review library. No SSH dispatcher or live root."""
from contextlib import contextmanager
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import tempfile

PIN = json.loads(Path(__file__).with_name("candidate.json").read_bytes())
BASE = PIN["base"]
HEAD = PIN["commit"]
MAX = 64 * 1024**2


class Reject(Exception):
    pass


def require(ok, why):
    if not ok:
        raise Reject(why)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def regular(path, limit):
    require(path.resolve() == path and path.is_file(), "not a plain file")
    info = path.stat()
    require(info.st_nlink == 1 and 0 < info.st_size <= limit, "invalid size or link")


def digest(path, limit=MAX):
    regular(path, limit)
    h = hashlib.sha256()
    with path.open("rb") as f:
        while chunk := f.read(131072):
            h.update(chunk)
    return h.hexdigest()


def exact(path, expected):
    regular(path, 1048576)
    data = path.read_bytes()
    require(sha(data) == expected, "metadata mismatch")
    return json.loads(data)


def provenance(resolve, commit):
    # Only the operator can supply this independent, fresh main observation.
    require(resolve() == (PIN["project"], "refs/heads/main", HEAD), "wrong or stale main")
    require(isinstance(commit, bytes) and 0 < len(commit) <= 65536, "invalid commit")
    header = b"commit %d\0" % len(commit)
    require(hashlib.sha1(header + commit).hexdigest() == HEAD, "unreviewed commit")
    require(commit.startswith(f"tree {PIN['tree']}\nparent {BASE}\nauthor ".encode()),
            "wrong tree or parent")


def inventory(folder, expected):
    require(folder.resolve() == folder and folder.is_dir(), "unsafe version")
    dirs = {str(d) for p in expected for d in Path(p).parents if str(d) != "."}

    def visit(base, prefix=""):
        for path in base.iterdir():
            name = prefix + path.name
            require(not path.is_symlink(), "symlink")
            if path.is_dir():
                require(name in dirs, "extra directory")
                visit(path, name + "/")
            else:
                require(name in expected, "extra asset")

    visit(folder)
    for name, expected_hash in expected.items():
        require(digest(folder / name) == expected_hash, "asset mismatch")


def redirect(head, generation=0):
    # Generation zero is byte-for-byte the paired staging receiver's redirect.
    page = ('<!doctype html>\n<meta charset="utf-8">'
            f'<meta http-equiv="refresh" content="0;url=/versions/{head}/">'
            '<title>Prototype Night staging</title>'
            f'<p><a href="/versions/{head}/">Open Prototype Night staging preview</a></p>\n')
    if generation:
        page += f"<!-- browser revision {generation} -->\n"
    return page.encode()


def replace(path, data, private, mode):
    with tempfile.TemporaryDirectory(dir=private) as tmp:
        f = Path(tmp) / "next"
        f.write_bytes(data)
        f.chmod(mode)
        os.replace(f, path)


class Receiver:
    def __init__(self, root, operator):
        # Both directories are fixed by the trusted caller, never by an upload.
        self.root = root
        self.state = root.with_name(root.name + "-state")
        for p in (root, self.state, root / "versions"):
            require(p.resolve() == p and p.is_dir(), "unsafe root")
        info = self.state.stat()
        require(info.st_uid == os.geteuid() and info.st_mode & 0o777 == 0o700
                and info.st_dev == root.stat().st_dev == (root / "versions").stat().st_dev,
                "private sibling must be owner-only and on same filesystem")
        self.index = root / "index.html"
        self.receipt = self.state / ".pn-browser-prepared"
        self.original = [root / "versions" / BASE / "index.html",
                         root / "desktop" / BASE / "linux" / "index.html"]
        self.landings = [digest(p) for p in self.original]
        record = exact(operator / "publication.json", PIN["publicationSha256"])
        require(record["engine"]["tree"] == PIN["engineTree"] and record["browser"]["base"] == BASE
                and record["browser"]["webDigest"] == PIN["webDigest"], "wrong review")
        web = exact(operator / "web.json", record["browser"]["webManifestSha256"])
        self.files = {"game/" + f["path"]: f["sha256"] for f in web["files"]}
        require(len(self.files) == len(web["files"]) == 29 and all(
            re.fullmatch(r"game/(?:[A-Za-z0-9_.-]+/)*[A-Za-z0-9_.-]+", n) and ".." not in n
            for n in self.files), "invalid path set")
        self.files["index.html"] = PIN["offlineLandingSha256"]
        self.desktop = record["desktops"]
        # The opt-in page and the gateway are private operator inputs, never frame members.
        self.operator = operator
        self.server = record["server"]
        self.check_online()

    def check_online(self):
        op = self.operator
        require(digest(op / "online-index.html", 65536) == PIN["onlineLandingSha256"] and
                digest(op / "gameplay.mjs") == PIN["gatewaySha256"] and
                digest(op / "prototype-night-staging.js") == self.server["moduleSha256"] and
                digest(op / "online.route", 256) == sha(self.server["route"].encode()),
                "online handoff mismatch")

    @contextmanager
    def lock(self):
        # Same inode as paired Web/Windows/Linux publication. Never replace this file.
        fd = os.open(self.root / ".publish.lock", os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW, 0o600)
        with os.fdopen(fd, "r+b") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)
            yield

    def pending(self):
        path = self.state / ".pn-pending-v1"
        return digest(path, 65536) if path.exists() or path.is_symlink() else sha(b"")

    def old(self):
        require([digest(p) for p in self.original] == self.landings, "previous landing changed")
        version = self.root / "versions" / BASE
        old = exact(version / "staging-manifest.json", PIN["baselineManifestSha256"])
        require(old["sourceCommit"] == BASE, "bad baseline")
        inventory(version / "game", {f["path"]: f["sha256"] for f in old["web"]["files"]})
        for item in self.desktop:
            f = self.root / item["url"].lstrip("/")
            require(item["sourceCommit"] == BASE and item["webDigest"] == old["web"]["digest"]
                    and digest(f, item["bytes"]) == item["sha256"] and f.stat().st_size == item["bytes"],
                    "previous desktop unavailable")
            sidecar = f.with_name(f.name + ".sha256")
            regular(sidecar, 1024)
            require(sidecar.read_bytes() == (item["sha256"] + "  " + f.name + "\n").encode(),
                    "checksum mismatch")

    def observe(self):
        regular(self.index, 65536)
        return self.index.read_bytes()

    def prepare(self, resolve, commit, body):
        provenance(resolve, commit)
        with self.lock():
            previous = self.observe()
            pending = self.pending()
            require(previous == redirect(BASE), "not the enrolled baseline")
        # Fixed frame order. No paths or executable operator files accepted.
        with tempfile.TemporaryDirectory(dir=self.state) as tmp:
            target = Path(tmp) / "version"
            target.mkdir()
            total = 0
            for name, expected in sorted(self.files.items()):
                size = body.read(8)
                n = int.from_bytes(size, "big")
                total += n
                require(len(size) == 8 and 0 < n <= MAX and total <= MAX, "frame limit")
                f = target / name
                f.parent.mkdir(parents=True, exist_ok=True)
                with f.open("xb") as out:
                    while n:
                        chunk = body.read(min(131072, n))
                        require(chunk, "truncated payload")
                        out.write(chunk)
                        n -= len(chunk)
                require(digest(f) == expected, "bad payload")
            require(not body.read(1), "trailing payload")
            for f in [target, *target.rglob("*")]:
                f.chmod(0o755 if f.is_dir() else 0o644)
            with self.lock():
                require(self.observe() == previous and self.pending() == pending, "intervening publication")
                self.old()
                provenance(resolve, commit)
                prepared = self.state / HEAD
                if prepared.exists() or prepared.is_symlink():
                    inventory(prepared, self.files)
                else:
                    target.rename(prepared)
                ticket = (HEAD, sha(previous), pending, PIN["publicationSha256"])
                replace(self.receipt, json.dumps(ticket).encode(), self.state, 0o600)
                return ticket

    def activate(self, resolve, commit, ticket):
        with self.lock():
            provenance(resolve, commit)
            require(ticket == (HEAD, sha(redirect(BASE)), self.pending(), PIN["publicationSha256"]),
                    "stale or unknown preparation")
            regular(self.receipt, 4096)
            require(self.receipt.read_bytes() == json.dumps(ticket).encode(), "missing preparation")
            destination = self.root / "versions" / HEAD
            active = redirect(HEAD, 1)
            current = self.observe()
            require(current in (redirect(BASE), active), "stale operation")
            self.old()
            prepared = self.state / HEAD
            installed = destination.exists() or destination.is_symlink()
            require(installed or current != active, "missing current release")
            inventory(destination if installed else prepared, self.files)
            self.check_online()
            if current == active:
                return "already active"
            provenance(resolve, commit)
            require(self.observe() == current and self.pending() == ticket[2], "changed before switch")
            if not installed:
                prepared.rename(destination)
            replace(self.index, active, self.state, 0o644)
            return "activated"

    def rollback(self, approved_head):
        # Separate manual action only. Retain the immutable directories.
        with self.lock():
            require(approved_head == HEAD and self.observe() == redirect(HEAD, 1), "stale rollback")
            self.old()
            replace(self.index, redirect(BASE, 2), self.state, 0o644)
