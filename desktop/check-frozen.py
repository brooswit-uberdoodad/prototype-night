"""Read-only audit of prior private candidates. Never bless a rebuilt file as an old one."""
from pathlib import Path
import hashlib
import json
import sys
import tarfile
import zipfile

HERE = Path(__file__).resolve().parent


def require(ok, message):
    if not ok:
        raise ValueError(message)


def digest(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def check(directory, row, target, cfg, profile):
    archive = directory/row['name']
    require(archive.is_file() and not archive.is_symlink() and archive.parent == directory
            and archive.stat().st_size == row['bytes'] and digest(archive) == row['sha256'],
            'frozen archive mismatch')
    require(digest(directory/'RECEIPT.md') == row['receipt'], 'receipt mismatch')
    base = ('resources/app/' if not target.startswith('darwin-') else
            cfg['productName']+'.app/Contents/Resources/app/')
    entries = {}

    def consume(name, stream):
        if name.startswith(base):
            name = name[len(base):]
            require(name not in entries, 'duplicate resource')
            if name == 'web.json':
                manifest = stream.read()
                require(hashlib.sha256(manifest).hexdigest() == profile['webManifest'], 'Web pin')
                entries[name] = json.loads(manifest)['files']
            else:
                hasher = hashlib.sha256()
                for block in iter(lambda: stream.read(1048576), b''):
                    hasher.update(block)
                entries[name] = hasher.hexdigest()

    if target == 'linux-x64':
        with tarfile.open(archive, 'r|gz') as tar:
            for member in tar:
                if member.isfile():
                    consume(member.name.removeprefix(cfg['productName']+'/'), tar.extractfile(member))
    else:
        with zipfile.ZipFile(archive) as z:
            for member in z.infolist():
                if not member.is_dir() and member.filename.startswith(base):
                    with z.open(member) as f:
                        consume(member.filename, f)

    expected = {'web/'+r['path']: r['sha256'] for r in entries['web.json']}
    require(len(expected) == 31 and expected == {k: v for k, v in entries.items() if k.startswith('web/')},
            'embedded Web mismatch')
    require(entries['solo.json'] == profile['config'] and entries['sidecar/module.js'] == cfg['moduleSha256'],
            'embedded Solo mismatch')
    print('PASS frozen', target, row['sha256'], '31 assets + module + receipt')


if __name__ == '__main__':
    if len(sys.argv) != 4:
        sys.exit('check-frozen.py LINUX_DIR WINDOWS_DIR MAC_DIR')
    profile = json.loads((HERE/'solo-targets.json').read_bytes())
    cfg = json.loads((HERE/'solo.json').read_bytes())
    linux, windows, mac = map(Path, sys.argv[1:])
    targets = {'linux-x64':linux, 'win32-x64':windows, 'darwin-arm64':mac, 'darwin-x64':mac}
    require(set(profile['frozen']) == set(targets) and profile['publishable'] is False, 'unknown profile')
    for target, directory in targets.items():
        check(directory, profile['frozen'][target], target, cfg, profile)
