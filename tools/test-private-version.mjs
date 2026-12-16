// node tools/test-private-version.mjs ENGINE APPROVED_WEB_JSON
// Only take the path set from the old export. No real game data or client.
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join,dirname,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {tmpdir} from 'node:os'
import {spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'

const engine = resolve(process.argv[2])
const entry = fileURLToPath(new URL('./private-version.mjs',import.meta.url))
const root = mkdtempSync(join(tmpdir(),'version-fixture-'))
const input = join(root,'source.json'), stamp = join(root,'build.json')
const put = (file,value) => writeFileSync(file,JSON.stringify(value))
function cli(args,ok=true) {
  const r = spawnSync(process.execPath,[entry,engine,input,...args],{encoding:'utf8'})
  assert.equal(r.status,ok?0:1,r.stderr)
  if(!ok) assert.equal(r.stdout,'')
  return r.stdout
}
const inventory = readFileSync(process.argv[3])
assert.equal(createHash('sha256').update(inventory).digest('hex'),
  'f2ec70fc2531f8413f44b9917141ceb35e4c99e8237401d482445d8b9ab28be5')
const prefix = 'TemplateData/StaticVoidNetwork/'
for (const {path} of JSON.parse(inventory).files) {
  const f=path.startsWith(prefix)?join(root,'overlay',path.slice(prefix.length)):join(root,'raw',path)
  mkdirSync(dirname(f),{recursive:true})
  writeFileSync(f,'fixture')
}
function assemble(name,version) {
  writeFileSync(join(root,'raw/index.html'),'<script>var config = {productName: "Prototype Night", productVersion: "' +
    version + '"}; var script = document.createElement("script");</script>')
  const dir=join(root,name)
  const r=spawnSync(process.execPath,[join(engine,'tools/assemble-browser.mjs'),join(root,'raw'),join(root,'overlay'),dir])
  assert.equal(r.status,0,r.stderr.toString())
  return dir
}
const sourceCommit='a'.repeat(40), other='a'.repeat(39)+'b'
const main={project:'prototype-night',kind:'main',ref:'refs/heads/main',sourceCommit,ordinal:7}
const stable={project:main.project,kind:'stable-candidate',ref:'refs/tags/v0.1.0',sourceCommit,resolvedCommit:sourceCommit}
function generate(record,ok=true) {
  put(input,record)
  return cli(['manifest'],ok)
}
const first=generate(main)
assert.equal(first,generate(main))
assert.notEqual(first,generate({...main,ordinal:8}))
assert.notEqual(first,generate({...main,sourceCommit:other}))
for(const patch of [{ordinal:0},{ordinal:'1'},{ref:'refs/heads/dev'},{sourceCommit:'abc'},{project:'elsewhere'}])
  generate({...main,...patch},false)
for(const patch of [{resolvedCommit:other},{ref:'refs/tags/v0.01.0'},{ref:'refs/tags/v0.1.1'},
                    {ref:'refs/tags/v0.1.0-beta'},{draft:true},{prerelease:true},{kind:'published'}])
  generate({...stable,...patch},false)
console.log('PASS full SHA and ordinal uniqueness, retry, wrong source/project/ref and malformed or mismatched stable candidate rejected')
for(const observation of [main,stable]) {
  const identity=generate(observation)
  writeFileSync(stamp,identity)
  const version=cli(['unity',stamp])
  assert.equal(version,observation===main?'0.1.0-main.7.g'+sourceCommit:'0.1.0')
  const web=assemble(observation.kind,version)
  const webDigest=JSON.parse(readFileSync(join(web,'web.json'))).digest
  const identitySha256=createHash('sha256').update(identity).digest('hex')
  const page=cli(['browser',stamp,web])
  for(const item of [identitySha256,webDigest,version,sourceCommit]) assert(page.includes(item))
  assert.deepEqual(page.match(/href="[^"]+"/g),['href="./game/index.html"'])
  for(const target of ['win32-x64','linux-x64','darwin-arm64','darwin-x64']) {
    const pkg=JSON.parse(cli([target,stamp,web]))
    assert.equal(pkg.version,version)
    assert.equal(pkg.private,true)
    assert.deepEqual(pkg.staticVoid,{target,webDigest,identitySha256,sourceCommit,publishable:false})
  }
  cli(['darwin-any',stamp,web],false)
  cli(['browser',stamp,assemble(observation.kind+'-old','1.0')],false)
  writeFileSync(join(web,'game/Build/out.wasm'),'changed')
  cli(['linux-x64',stamp,web],false)
  put(stamp,{...JSON.parse(identity),publishable:true})
  cli(['unity',stamp],false)
  console.log('PASS',observation.kind,'Unity projection, browser and four package metadata targets agree; wrong index, changed Web bytes, unknown target and tampering rejected')
}
console.log('Only synthetic metadata, no downloads or release claims:',root)
