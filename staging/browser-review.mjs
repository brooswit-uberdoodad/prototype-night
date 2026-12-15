// Local preparation only. Source identities are reviewed patches, NOT commits on main.
import {createHash} from 'node:crypto'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {path} from './gameplay.mjs'
const c2='c2bf019146808fa5886132940037eead46145496'
const name='prototype-night-staging'
const priorWeb='7c26c4fd7d43d8a612b758ea72e9a91b683ac0b0c33d40303d7eb1c6803fb84b'
const sha=b=>createHash('sha256').update(b).digest('hex')
async function hash(file){
  const digest=createHash('sha256')
  for await(const chunk of fs.createReadStream(file))digest.update(chunk)
  return digest.digest('hex')
}
export async function review(root,previous){
  const lock=JSON.parse(fs.readFileSync(new URL('./static-void-package.lock.json',import.meta.url)))
  assert.equal(await hash(join(root,'static-void.patch')),lock.patchSha256)
  const patch=await hash(join(root,'prototype-night.patch'))
  const version='0.1.0-review.h'+patch.slice(0,12)
  const web=JSON.parse(fs.readFileSync(join(root,'review/web.json')))
  assert.equal(web.files.length,29)
  const game=join(root,'review/game')
  const names=fs.readdirSync(game,{recursive:true,withFileTypes:true}).filter(f=>!f.isDirectory()).map(f=>{
    assert(f.isFile())
    return join(f.parentPath??f.path,f.name).slice(game.length+1)
  }).sort()
  assert.deepEqual(web.files.map(f=>f.path),names)
  for(const f of web.files)assert.equal(await hash(join(game,f.path)),f.sha256)
  assert.equal(web.digest,sha(web.files.map(f=>f.sha256+'  '+f.path+'\n').join('')))
  const moduleSha256=await hash(join(root,'backend/dist/bundle.js'))
  assert.equal(moduleSha256,'3369fb3edb40ff37b1299ef29f0c6279eab0f460c9950d93a1612d13264899bf')
  const desktops=[]
  for(const [os,relative,filename,bytes,sha256] of [
    ['Windows','bundle','Prototype-Night-Windows-Preview-0.1.0-preview.1-win32-x64.zip',171017926,'5b7f00368a4b4884f178b088e2aff445fdeb1dac2f0a814be2c7c86e2c8e0473'],
    ['Linux','linux','Prototype-Night-Linux-Preview-0.1.0-preview.1-linux-x64.tar.gz',136430858,'0e55fd4e1ec4686bbdd064acff096ded52de2e9df13e37dbd6df0c2b515f0e56']
  ]){
    const file=join(previous,relative,filename)
    const stat=fs.lstatSync(file)
    assert(stat.isFile()&&stat.size===bytes)
    assert.equal(await hash(file),sha256)
    const url=(os==='Windows'?'/versions/'+c2+'/':'/desktop/'+c2+'/linux/')+filename
    desktops.push({os,sourceCommit:c2,version:'0.1.0-preview.1',webDigest:priorWeb,bytes,sha256,url})
  }
  return {kind:'browser-only-review',engine:{base:lock.base,tree:lock.tree,patchSha256:lock.patchSha256},
    browser:{base:c2,patchSha256:patch,version,webDigest:web.digest,webManifestSha256:await hash(join(root,'review/web.json'))},
    server:{name,moduleSha256,spacetimedb:'2.8.3',route:path,identityRoute:'/v1/identity/websocket-token'},desktops}
}
export function landing(record,online=false){
  assert.equal(record.kind,'browser-only-review')
  const game='./game/index.html'
  const links=online?'<a href="'+game+'?online=host">Host</a><a href="'+game+'?online=join">Join</a>':''
  const downloads=record.desktops.map(d=>{
    assert.equal(d.sourceCommit,c2)
    return '<p><a href="'+d.url+'">'+d.os+' x64 '+d.version+'</a> SHA-256: <code>'+d.sha256+'</code></p>'
  }).join('')
  return '<!doctype html><meta charset="utf-8"><title>Prototype Night preview</title><style>body{margin:0}nav a{display:inline-block;width:120px;line-height:56px;text-align:center}</style><main><nav>'+links+'<a href="'+game+'">Offline</a></nav><p>Browser preview '+record.browser.version+'</p><h2>Earlier desktop preview · c2bf019</h2><p>These downloads do not include browser multiplayer.</p>'+downloads+'</main>'
}
