// Private packager only. The operator supplies this reviewed input directory;
// neither the Web tree nor an app package can select its own expected pins.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,realpathSync,readdirSync} from 'node:fs'
import {dirname,resolve} from 'node:path'
import {buildMetadata} from '../../tools/build-identity.mjs'

const [target,profile,assembled]=process.argv.slice(2)
const dir=dirname(profile)
const role=target==='win32-x64'?'windows-solo.json':'mac-solo.json'
assert(profile===resolve(dir,'versioned-targets.json') ||
       (target!=='linux-x64' && profile===resolve(dir,role)))
const read=path=>{
  assert.equal(realpathSync(path),path)
  return readFileSync(path)
}
const spec=JSON.parse(read(resolve(dir,'versioned-targets.json')))
assert.equal(spec.channel,'private-solo')
assert.equal(spec.publishable,false)
const {game,source,engine,identitySha256}=spec.build
const pinned=(path,pin)=>{
  const bytes=read(path)
  assert.equal(createHash('sha256').update(bytes).digest('hex'),pin)
  return bytes
}
const sibling=(name,pin)=>JSON.parse(pinned(resolve(dir,name),pin))
const cfg=sibling('solo.json',spec.config)
const win=sibling('windows-solo.json',spec.windowsProfile)
const mac=sibling('mac-solo.json',spec.macProfile)
const text=pinned(resolve(dir,'identity.json'),identitySha256).toString()
const web=JSON.parse(pinned(resolve(assembled,'web.json'),spec.webManifest))
assert.match(engine,/^[a-f0-9]{40}$/)
assert.equal(win.webEngine,engine)
assert.equal(mac.unityEngine,engine)
assert.equal(win.webGame,source.sourceCommit)
assert.equal(mac.unityGame,source.sourceCommit)
assert.equal(win.soloSha256,spec.config)
assert.equal(mac.configSha256,spec.config)
assert.equal(win.webManifest,spec.webManifest)
assert.equal(mac.webManifestSha256,spec.webManifest)
assert.equal(win.webDigest,web.digest)
assert.equal(win.webAssets,31)
assert.equal(web.files.length,31)
assert.equal(new Set(web.files.map(f=>f.path.toLowerCase())).size,31)
assert(Number.isSafeInteger(mac.macBuild) && mac.macBuild>0)
const payload=resolve(assembled,'game')
assert.equal(realpathSync(payload),payload)
function files(root,prefix='') {
  return readdirSync(root,{withFileTypes:true}).flatMap(e=>{
    assert(e.isDirectory() || e.isFile())
    return e.isDirectory()?files(resolve(root,e.name),prefix+e.name+'/'):[prefix+e.name]
  })
}
assert.deepEqual(files(payload).sort(),web.files.map(f=>f.path))
// Reuse canonical manifest, source/ref, complete payload digest and Unity index checks.
const pkg=JSON.parse(buildMetadata(game,source,text,assembled,target))
assert.equal(pkg.version,cfg.version)
assert.equal(pkg.staticVoid.identitySha256,identitySha256)
assert.equal(typeof cfg.name,'string')
assert.equal(typeof cfg.productName,'string')
assert.match(cfg.name,/^[a-z0-9-]+$/)
assert.match(cfg.productName,/^[A-Za-z0-9][A-Za-z0-9 -]{1,60}$/)
assert(![cfg.name,cfg.productName.toLowerCase()].includes('electron'))
// Retain the private launcher/profile identity, not the Web product name.
process.stdout.write(JSON.stringify({...pkg,name:cfg.name,productName:cfg.productName}))
