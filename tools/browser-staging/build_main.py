"""Trusted, separate browser lane. Source tar.gz on stdin; only verified frame bytes on stdout."""
import hashlib
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile

from receiver import HEAD, MAX, PIN, Reject, digest, exact, inventory, provenance, require

HERE = Path(__file__).resolve().parent
CODE = Path("/home/brooswit/code/brooswit-uberdoodad")
DISK = Path("/srv/butchr-storage/brooswit-codex")
TOOLS = DISK / "staging/prototype-night/builder-v1"
SCRATCH = TOOLS.parent
UNITY = DISK / "toolchains/unity/6000.3.30f1"
DEPS = DISK / "toolchains/spacetimedb/2.8.3/npm-deps.iHDCALxC/node_modules"
ENV = {"PATH": "/usr/local/bin:/usr/bin:/bin", "LC_ALL": "C", "GIT_NO_LAZY_FETCH": "1"}
INTAKE = "6add54cb07aa7d429f6371179de17f272ffdef9118969fbb44e2aafc239d7d7a"
RECIPE = "c3235c01e3d9ce0060e8d3a5765b07aa37b8d7e4669850256e98a8011a9ef9b4"
LOCK = "b68353ce39c72cc533a1e6bcc8a2226622ec3d4f90cf81f7bc291af976c8d758"
MANIFEST = "b4afad3ffd2626b6c774c35eca01003203eada3f4e9d0a3bed2a14636a4b1847"


def git(repo, *args):
    return subprocess.check_output(["git", "--no-replace-objects", "-C", CODE / repo, *args],
                                   env=ENV, timeout=20)


def files(repo, commit, *paths):
    result = {}
    for entry in git(repo, "ls-tree", "-r", "-z", commit, "--", *paths).split(b"\0"):
        if entry:
            meta, name = entry.decode().split("\t", 1)
            mode, kind, oid = meta.split()
            require(mode in ("100644", "100755") and kind == "blob", "unsafe source entry")
            result[name] = oid
    return result


def source(src, engine, record):
    # prepare-source selects exactly these four roots. Nothing from the uploaded
    # tools/ directory is run. Compare every selected blob with the pinned commit.
    expected = files("prototype-night", HEAD, "Assets", "Packages", "ProjectSettings", "staging")
    names = {str(p.relative_to(src)) for p in src.rglob("*") if not p.is_dir()}
    require(names == expected.keys(), "source inventory")
    for name, oid in expected.items():
        data = (src / name).read_bytes()
        require(hashlib.sha1(b"blob %d\0" % len(data) + data).hexdigest() == oid, "source mismatch")
    manifest = exact(src / "Packages/manifest.json", MANIFEST)
    lock = exact(src / "staging/static-void-package.lock.json", LOCK)
    pkg = "Packages/com.brooswit.staticvoid"
    require("com.brooswit.staticvoid" not in manifest["dependencies"] and
            lock["commit"] == engine == PIN["engineCommit"] and
            lock["tree"] == PIN["engineTree"] == record["engine"]["tree"] and
            lock["patchSha256"] == record["engine"]["patchSha256"], "package pin")
    package = files("static-void", engine, pkg)
    locked = {f["path"]: f["sha256"] for f in lock["files"]}
    require(len(locked) == len(lock["files"]) == 25 and package.keys() == locked.keys() and
            all(expected.get(k) == v for k, v in package.items()), "embedded engine mismatch")
    inventory(src / pkg, {k[len(pkg)+1:]: v for k, v in locked.items()})
    require(digest(src / "staging/gameplay.mjs") == PIN["gatewaySha256"], "gateway pin")


def compile_unity(work):
    # Adapt the pinned networkless builder in memory. Never patch the installed recipe.
    script = TOOLS / "runtime/build.sh"
    require(digest(script) == RECIPE, "Unity recipe changed")
    text = script.read_text()
    anchor = "-prototypeNightOutput /work/out"
    require(text.count(anchor) == 1 and "-prototypeNightChannel" not in text, "Unity entry")
    text = text.replace(anchor, "-prototypeNightChannel staging " + anchor)
    run_unity(work, text)


def run_unity(work, text):
    with (work / "unity.log").open("xb") as log:
        subprocess.run(["bash", "-c", text, "browser-build", work, UNITY], env=ENV,
                       stdin=subprocess.DEVNULL, stdout=log, stderr=log, check=True, timeout=680)


def check_export(folder):
    # Match the path-sorted raw.sha256 from the accepted export, including the
    # original index before loader insertion. Do not ignore extra export files.
    hashes = {}
    for path in folder.rglob("*"):
        require(not path.is_symlink(), "linked export")
        if not path.is_dir():
            require(len(hashes) < 17, "extra export file")
            hashes[path.relative_to(folder).as_posix()] = digest(path)
    listing = "".join(f"{hashes[name]}  {name}\n" for name in sorted(hashes))
    require(len(hashes) == 17 and hashlib.sha256(listing.encode()).hexdigest() == PIN["rawListingSha256"],
            "unreviewed Unity export")


def assemble(work, engine, record):
    # Separate writable output from all inputs, including the Unity workspace.
    clean = work / "engine"
    for name, oid in files("static-void", engine, "network/client", "tools").items():
        path = clean / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(git("static-void", "cat-file", "blob", oid))
    out = work / "result"
    out.mkdir()
    binds = []
    for path in ("/usr", "/bin", "/lib", "/lib64"):
        if Path(path).exists():
            binds.extend(["--ro-bind", path, path])
    # Use the original reviewed landing generator, not any post-import Unity files.
    for name in ("browser-review.mjs", "gameplay.mjs"):
        (clean / name).write_bytes(git("prototype-night", "show", HEAD + ":staging/" + name))
    (clean / "publication.json").write_bytes((HERE / "publication.json").read_bytes())
    subprocess.run([
        "bwrap", "--unshare-net", "--unshare-pid", "--die-with-parent", "--clearenv",
        "--dev", "/dev", "--proc", "/proc", "--tmpfs", "/tmp", *binds,
        "--ro-bind", clean, "/engine", "--ro-bind", DEPS, "/deps",
        "--ro-bind", work / "unity/out", "/unity", "--bind", out, "/result",
        "--setenv", "PATH", ENV["PATH"], "--setenv", "STATIC_VOID_SDK_ROOT", "/deps",
        "--chdir", "/engine", "bash", "-ec", """
        node tools/build-network-overlay.mjs /result/overlay
        node tools/assemble-browser.mjs /unity /result/overlay /result/site
        node --input-type=module -e '
          import fs from "node:fs"
          import {landing} from "./browser-review.mjs"
          const record = JSON.parse(fs.readFileSync("publication.json"))
          fs.writeFileSync("/result/site/index.html",landing(record,false),{flag:"wx"})
          fs.writeFileSync("/result/online-index.html",landing(record,true),{flag:"wx"})
        '
        """], env=ENV, check=True, timeout=90, stdin=subprocess.DEVNULL, stdout=sys.stderr)
    require(digest(out / "online-index.html", 65536) == PIN["onlineLandingSha256"], "online page pin")
    site = out / "site"
    web = exact(site / "web.json", record["browser"]["webManifestSha256"])
    require(web["digest"] == PIN["webDigest"] == record["browser"]["webDigest"], "Web pin")
    assets = {"game/" + f["path"]: f["sha256"] for f in web["files"]}
    require(len(assets) == len(web["files"]) == 29, "Web inventory")
    assets["index.html"] = PIN["offlineLandingSha256"]
    inventory(site, {**assets, "web.json": record["browser"]["webManifestSha256"]})
    # Fully validate and buffer before emitting even the first length.
    frame = bytearray()
    for name in sorted(assets):
        path = site / name
        size = path.stat().st_size
        require(len(frame) + 8 + size <= MAX, "browser frame too large")
        frame.extend(size.to_bytes(8, "big"))
        frame.extend(path.read_bytes())
    return frame


def build(args, archive, output):
    require(len(args) == 5, "expected channel, ref, game, engine, archive SHA-256")
    channel, ref, game, engine, checksum = args
    require(channel == "staging" and ref == "refs/heads/main" and game == HEAD and
            engine == PIN["engineCommit"] and re.fullmatch("[0-9a-f]{64}", checksum), "not reviewed main")
    # This checks local object identity, NOT remote freshness or permission to activate.
    provenance(lambda: (PIN["project"], ref, game), git("prototype-night", "cat-file", "commit", game))
    require(git("static-void", "rev-parse", engine + "^{tree}").decode().strip() == PIN["engineTree"],
            "wrong engine tree")
    record = exact(HERE / "publication.json", PIN["publicationSha256"])
    require(digest(TOOLS / "prepare-source") == INTAKE, "source guard changed")
    with tempfile.TemporaryDirectory(dir=SCRATCH, prefix=".browser-build.") as temp:
        work = Path(temp)
        unity = work / "unity"
        (unity / "src").mkdir(parents=True)
        (unity / "home").mkdir()
        subprocess.run(["python3", "-I", TOOLS / "prepare-source", game, checksum, unity],
                       env=ENV, stdin=archive, stdout=sys.stderr, check=True, timeout=60)
        source(unity / "src", engine, record)
        compile_unity(unity)
        require((unity / "out").resolve() == unity / "out" and (unity / "out").is_dir(),
                "unsafe Unity output")
        check_export(unity / "out")
        frame = assemble(work, engine, record)
    output.write(frame)


def main(args, archive, output):
    try:
        # Same bounded lock as build-one. No nested invocation of the paired packager.
        with (SCRATCH / ".stage-builder.lock").open("a+") as lock:
            acquired = subprocess.run(["flock", "-w", "3", "-E", "75", str(lock.fileno())],
                                      pass_fds=(lock.fileno(),))
            if acquired.returncode == 75:
                return 75
            acquired.check_returncode()
            build(args, archive, output)
        return 0
    except (Reject, OSError, subprocess.SubprocessError) as error:
        print("Browser build rejected:", type(error).__name__, file=sys.stderr)
        return 20


if __name__ == "__main__":
    os.umask(0o077)
    sys.exit(main(sys.argv[1:], sys.stdin.buffer, sys.stdout.buffer))
