"""Clean Git archive -> actual guarded builder -> receiver stream. Substitute only Unity."""
import argparse
import fcntl
import hashlib
import io
import os
from pathlib import Path
import shutil
import subprocess
import tarfile
import tempfile
from unittest.mock import patch

import build_main as builder
from receiver import HEAD, PIN, MAX, digest


def check(ok, label):
    if not ok:
        raise AssertionError(label)


def changed(archive, suffix):
    output = io.BytesIO()
    found = False
    with tarfile.open(fileobj=io.BytesIO(archive), mode="r:gz") as src, \
            tarfile.open(fileobj=output, mode="w:gz") as dst:
        for entry in src:
            file = src.extractfile(entry) if entry.isfile() else None
            if entry.name.endswith("/" + suffix):
                found = True
                data = file.read() + b" "
                entry.size = len(data)
                file = io.BytesIO(data)
            dst.addfile(entry, file)
    check(found, "test input missing")
    return output.getvalue()


def test(args):
    archive = builder.git("prototype-night", "archive", "--format=tar.gz",
                          "--prefix=brooswit-uberdoodad-prototype-night-" + HEAD + "/", HEAD)
    calls = []
    drift = False

    def replay(work, text):
        check(text.count("-prototypeNightChannel staging -prototypeNightOutput /work/out") == 1,
              "missing staging define")
        check("--unshare-net" in text and "PrototypeNight.EditorBuild.BuildWeb" in text,
              "wrong Unity recipe")
        subprocess.run(["bash", "-n", "-c", text], check=True)
        calls.append(work)
        shutil.copytree(args.unity_output, work / "out", symlinks=True)
        if drift:
            changed_wasm = work / "out/Build/out.wasm"
            check(changed_wasm.resolve() == changed_wasm, "unsafe fixture")
            with changed_wasm.open("ab") as f:
                f.write(b"changed")

    def invoke(data=archive, success=False, expected=20, **change):
        request = dict(channel="staging", ref="refs/heads/main", game=HEAD, engine=PIN["engineCommit"],
                       checksum=hashlib.sha256(data).hexdigest())
        request.update(change)
        stream = io.BytesIO()
        with tempfile.TemporaryFile(dir=builder.SCRATCH) as src:
            src.write(data)
            src.seek(0)
            status = builder.main(list(request.values()), src, stream)
        check(not list(builder.SCRATCH.glob(".browser-build.*")), "attempt leaked")
        if not success:
            check(status == expected and stream.tell() == 0, "failed candidate emitted bytes")
        else:
            check(status == 0 and 0 < stream.tell() <= MAX, "expected browser frame")
        return stream.getvalue()

    with tempfile.TemporaryDirectory(dir=args.scratch) as temp, \
            patch.object(builder, "SCRATCH", Path(temp)), patch.object(builder, "run_unity", replay):
        with (builder.SCRATCH / ".stage-builder.lock").open("a+") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)
            invoke(expected=75)
        print("PASS busy paired builder lock returns retryable 75 and no frame")
        for fields in (dict(channel="production"), dict(channel="offline"), dict(ref="refs/tags/v1.0.0"),
                       dict(game="5e396c3387a3d38066819e0399d32f9fc319f47b"),
                       dict(engine="b609e3548e52e2fc98e06d06de1912b2bd1705fd"),
                       dict(game=PIN["base"]), dict(engine="0" * 40), dict(checksum="0" * 64)):
            invoke(**fields)
        for path in ["Packages/manifest.json", "staging/static-void-package.lock.json",
                     "Packages/com.brooswit.staticvoid/Runtime/StaticVoidRoomSession.cs",
                     "Assets/Editor/PrototypeNightBuild.cs"]:
            invoke(changed(archive, path))
        with patch.dict(PIN, publicationSha256="1fc69908d0d0083e843d08c72a8b82a36c52ac25a79d03e46b1a33ee0348121c"):
            invoke()
        check(not calls, "unauthorized Unity call")
        print("PASS wrong channel/ref/commits/archive/manifest/lock/package/build source rejected before Unity")
        for key, stale in [
            ("webDigest", "a0f66da49542007b3e3609a1a41814f65629b17b8763b6e6082ce0a28443318f"),
            ("offlineLandingSha256", "eb3544c38662ba91c24ddcdfcee9c523c6d938f6ad89eeb38b41af8f7ffefe40"),
            ("onlineLandingSha256", PIN["offlineLandingSha256"]),
        ]:
            with patch.dict(PIN, {key: stale}):
                invoke()
        check(len(calls) == 3, "stale pins did not reach assembly")
        print("PASS previous game, engine, publication, Web and landing pins rejected")
        drift = True
        invoke()
        drift = False
        print("PASS changed Wasm from same SHA rejected without output")
        frame = invoke(success=True)
        check(len(calls) == 5, "output reused across attempts")
        with args.frame.open("xb") as out:
            out.write(frame)
        print("PASS clean archive, recipe, isolated overlay, no failed output, verified frame:",
              len(frame), digest(args.frame))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    for name in ("unity-output", "scratch", "frame"):
        parser.add_argument("--" + name, required=True, type=Path)
    os.umask(0o077)
    test(parser.parse_args())
