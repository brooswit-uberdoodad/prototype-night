"""Offline fixture: python3 -IB tools/test-private-desktop.py ENGINE APPROVED_WEB_JSON"""
import hashlib, json, plistlib, subprocess, sys, tempfile, zipfile
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

if not __debug__: raise SystemExit('assertions required')
engine, inventory = (Path(p).resolve() for p in sys.argv[1:])
sys.path.insert(0, str(engine/'desktop/solo'))
import package_solo as m
from stamp import package_metadata

game = Path(__file__).resolve().parents[1]
sha = lambda data: hashlib.sha256(data).hexdigest()
assert sha(inventory.read_bytes()) == 'f2ec70fc2531f8413f44b9917141ceb35e4c99e8237401d482445d8b9ab28be5'
names = [r['path'] for r in json.loads(inventory.read_bytes())['files']]
project = dict(project='prototype-night', product='Prototype Night', base='0.1.0')
first, second = 'a'*40, 'b'*40
main = dict(project=project['project'], kind='main', ref='refs/heads/main', sourceCommit=first, ordinal=7)
stable = dict(project=project['project'], kind='stable-candidate', ref='refs/tags/v0.1.0',
              sourceCommit=second, resolvedCommit=second)

def put(p, obj):
    p.write_text(json.dumps(obj))
    return sha(p.read_bytes())

def fixture(root, source, mac_build):
    web = root/'assembled'
    profile = root/'versioned-targets.json'
    put(root/'observation.json', source)
    text = subprocess.check_output(['node', game/'tools/private-version.mjs', engine,
                                    root/'observation.json', 'manifest'])
    (root/'identity.json').write_bytes(text)
    version = json.loads(text)['version']
    for n in names:
        p = web/'game'/n
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(f'productName: "Prototype Night", productVersion: "{version}"' if n=='index.html' else n)
    cfg = json.loads((game/'desktop/solo.json').read_bytes())
    cfg.update(version=version, moduleSha256=sha(b'fixture'))
    (root/'module').write_bytes(b'fixture')
    config = put(root/'solo.json',cfg)
    win = json.loads((game/'desktop/windows-solo.json').read_bytes())
    mac = json.loads((game/'desktop/mac-solo.json').read_bytes())
    spec = dict(channel='private-solo', publishable=False, config=config, build=dict(
        game=project, source=source, engine='c'*40, identitySha256=sha(text)))

    def seal():
        # Generate mock operator pins, never change the archived profiles.
        rows = [dict(path=n,sha256=sha((web/'game'/n).read_bytes())) for n in names]
        digest = sha(''.join(r['sha256']+'  '+r['path']+'\n' for r in rows).encode())
        manifest = put(web/'web.json',dict(digest=digest, files=rows))
        spec.update(webManifest=manifest)
        win.update(webManifest=manifest, webGame=source['sourceCommit'], webDigest=digest,
                   webEngine='c'*40, soloSha256=config)
        mac.update(webManifestSha256=manifest, unityGame=source['sourceCommit'], macBuild=mac_build,
                   unityEngine='c'*40, configSha256=config)
        spec.update(windowsProfile=put(root/'windows-solo.json',win),macProfile=put(root/'mac-solo.json',mac))
        put(profile,spec)
    seal()
    return web,profile,cfg,spec,seal

class ReachedVendorCheck(Exception): pass

def emitted(root,target,web,profile,cfg,spec,build):
    args = SimpleNamespace(target=target, web=web, profile=profile, module=root/'module',
                           notices=root, out=root/'unused', electron=root/'empty.zip')
    # Assert actual matrix preflight reaches, but does not execute, native checks.
    with patch.object(m.mac,'NOTICES',{}), patch.object(m,'native_inputs',side_effect=ReachedVendorCheck):
        try: m.preflight(args)
        except ReachedVendorCheck: pass
        else: raise AssertionError('skipped native checks')
    if target=='linux-x64':
        with zipfile.ZipFile(args.electron,'x'): pass
        with patch.object(m,'LINUX_ELECTRON',sha(args.electron.read_bytes())):
            name,data,mode = next(m.linux_files(args,cfg,{},spec))
            assert name=='resources/app/package.json' and mode==0o600
    elif target=='win32-x64':
        # Stop iteration as soon as the real app metadata is emitted; no PE input.
        entries=m.win.inputs(root/'windows-solo.json',web,None,None,None,None,None,None)
        data=next(b for n,b in entries if n=='resources/app/package.json')
    else:
        folder=root/target
        folder.mkdir()
        def inert_runtime(base,archive,platform,config):
            assert platform==target
            (base/'version').write_text('45.7.0')
            contents=base/'fixture/Contents'
            for suffix in ('',' Helper',' Helper (GPU)',' Helper (Renderer)',' Helper (Plugin)'):
                exe='Electron'+suffix
                dest=contents/'Frameworks'/(exe+'.app')/'Contents' if suffix else contents
                (dest/'MacOS').mkdir(parents=True)
                placeholder=dest/'MacOS'/exe
                placeholder.touch(mode=0o755)
                (dest/'Info.plist').write_bytes(plistlib.dumps({}))
            m.mac.app_metadata(contents,config)
            plists=list(contents.rglob('Info.plist'))
            assert len(plists)==5
            for file in plists:
                info=plistlib.loads(file.read_bytes())
                assert (info['CFBundleVersion'],info['CFBundleShortVersionString'])==(str(build),'0.1.0')
            return contents/'Resources/app'
        with patch.object(m.mac,'runtime',inert_runtime), patch.object(m.mac,'sidecars'), patch.object(m.mac,'NOTICES',{}):
            bundle,_=m.mac.populate(folder,target.split('-')[1],root/'mac-solo.json',web,
                                    args.module,None,None,None)
        data=(bundle/'Contents/Resources/app/package.json').read_bytes()
    return json.loads(data)

versions=[]
for source,build in [(main,101),(dict(main,ordinal=8,sourceCommit=second),102),(stable,103)]:
    with tempfile.TemporaryDirectory() as tmp:
        root=Path(tmp).resolve()
        web,profile,cfg,spec,seal=fixture(root,source,build)
        for target in m.TARGETS:
            pkg=emitted(root,target,web,profile,cfg,spec,build)
            assert pkg==dict(name=cfg['name'],productName=cfg['productName'],version=cfg['version'],
                main='main.cjs',private=True,staticVoid=dict(sourceCommit=source['sourceCommit'],
                target=target,webDigest=json.loads((web/'web.json').read_bytes())['digest'],
                identitySha256=spec['build']['identitySha256'],publishable=False))
        print('PASS four writers, ten plists:',cfg['version'],'Mac build',build)
        versions.append(cfg['version'])
assert versions==['0.1.0-main.7.g'+first,'0.1.0-main.8.g'+second,'0.1.0']

def reject(label,fn):
    try: fn()
    except ValueError: return
    raise AssertionError('accepted '+label)

with tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp).resolve()
    web,profile,cfg,spec,seal=fixture(root,main,101)
    def check(): return package_metadata('linux-x64',profile,web,cfg)
    check()
    index=web/'game/index.html'
    original=index.read_text()
    for version in ['1.0','0.1.0','0.1.0-main.8.g'+first,'']:
        index.write_text(original.replace(cfg['version'],version))
        seal()  # even a hash-consistent inventory must agree with the approved stamp
        reject('wrong Web stamp '+version,check)
    index.write_text(original+'\n'+original)
    seal()
    reject('ambiguous version',check)
    index.write_text(original)
    seal()
    wasm=web/'game/Build/out.wasm'
    wasm.write_text('changed')
    reject('mutated Web member',check)
    wasm.write_text('Build/out.wasm')
    extra=web/'game/other'
    extra.touch()
    reject('extra Web member',check)
    extra.unlink()
    index.unlink()
    reject('missing Web index',check)
    index.write_text(original)
    check()
    for key,value in [('ordinal',8),('sourceCommit',second),('ref','refs/heads/dev')]:
        put(profile,dict(spec,build=dict(spec['build'],source=dict(main,**{key:value}))))
        reject('wrong '+key,check)
    put(profile,dict(spec,channel='private-lan'))
    reject('wrong channel',check)
    for invalid in [True,0,'101',1.5]:
        mac=json.loads((root/'mac-solo.json').read_bytes())
        mac_pin=put(root/'mac-solo.json',dict(mac,macBuild=invalid))
        put(profile,dict(spec,macProfile=mac_pin))
        reject('nonpositive or noninteger build',check)
    seal()
    check()
    identity=root/'identity.json'
    old=identity.read_bytes()
    identity.write_bytes(old+b' ')
    reject('changed manifest bytes',check)
    identity.write_text(json.dumps(dict(json.loads(old),publishable=True)))
    put(profile,dict(spec,build=dict(spec['build'],identitySha256=sha(identity.read_bytes()))))
    reject('forged manifest with matching digest',check)
    identity.unlink()
    reject('missing manifest',check)
    args=SimpleNamespace(profile=game/'desktop/solo-targets.json',target='linux-x64',out=root/'never')
    reject('historical write',lambda:m.preflight(args))
    assert not args.out.exists()
    print('PASS rejected unstamped, stale, ambiguous, incomplete/extra Web, wrong ref/source/ordinal, '
          'wrong mode, invalid Mac builds, forged/missing identity and legacy write')
