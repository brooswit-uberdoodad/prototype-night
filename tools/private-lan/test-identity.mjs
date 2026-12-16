// node tools/private-lan/test-identity.mjs ENGINE PRIVATE_RUNTIME MODULE OVERLAY
// Real WebGL shim and read-only destination filter; no host boot or SDK socket.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {pathToFileURL} from 'node:url'
import {join} from 'node:path'
import {prototypeNightLan} from './session.mjs'

const [engine,desktop,moduleFile,overlay] = process.argv.slice(2)
const {bindLan} = await import(pathToFileURL(join(engine,'tools/bind-lan.mjs')))
const {fixture} = await import(pathToFileURL(join(engine,'network/lan-test-inputs.mjs')))
const night = await prototypeNightLan(engine,desktop,moduleFile,overlay)
assert.equal(createHash('sha256').update(night).digest('hex'),'0f56444fadc90611856eab94e8263fd4c12b0fec9b08112f947459a74549b18c')
const legacy = 'static-void-network-proof'
const ice = fixture('icewell',overlay)
const pin = 'c3e788c150ef507f9ebe97e027ede78c55ae8661395ecf6b665e8f5e113db837'
const bind = (raw,inputs)=>bindLan('icewell',pin,raw,inputs)
const survey = bind(ice.raw,ice.inputs)
const prior = readFileSync(new URL('./session.json',import.meta.url))
assert.throws(()=>bind(prior,ice.inputs))
assert.throws(()=>bindLan('prototype-night',pin,ice.raw,ice.inputs))
assert.throws(()=>bind(undefined,ice.inputs))
assert.throws(()=>bind(Buffer.from(ice.raw.toString().replace('icewell-fixture',legacy)),ice.inputs))
for(const field of ['moduleBytes','boot','probe','destination','bindings'])
  assert.throws(()=>bind(ice.raw,{...ice.inputs,[field]:undefined}))
assert.throws(()=>bind(ice.raw,{...ice.inputs,moduleBytes:readFileSync(moduleFile)}))
assert.throws(()=>bind(ice.raw,{...ice.inputs,bindings:{...ice.inputs.bindings,'network/client/index.js':Buffer.from('changed')}}))
assert(!survey.includes(legacy))
console.log('PASS explicit pins, missing/swapped descriptors, module and bindings mismatch rejected')

// Use the real approved Prototype Night path guard with a fake Electron request sink.
const host='10.0.0.158'
let intercept
const {default:limit}=await import(pathToFileURL(join(desktop,'desktop/private-destination.cjs')))
const guard=limit({id:7,once(){},session:{webRequest:{onBeforeRequest(_,fn){intercept=fn}}}})
const permits=url=>{
  let allowed
  intercept({url,webContentsId:7,method:'GET'},res=>{allowed=!res.cancel})
  return allowed
}
const path=db=>'ws://'+host+':3000/v1/database/'+db+'/subscribe'
assert.equal(permits(path(legacy)),false)
guard.select(host)
assert.equal(permits(path(legacy)),true)
for (const url of [path('icewell-fixture'),path(legacy).replace(':3000',':3001'),
  path(legacy).replace(host,'10.0.0.159'),path(legacy).replace('subscribe','sql')])
  assert.equal(permits(url),false)

const rooms=new Map([[legacy,[]],['icewell-fixture',[]]])
async function request(source,role,marker,approval={host,port:3000},page='staticvoid://app/index.html?privateMenu=1'){
  const library={}, replies=[]
  let calls=0, connects=0
  const approve=async address=>{assert.equal(address,host);calls++;return approval}
  runInNewContext(source,{
    LibraryManager:{library},mergeInto:Object.assign,UTF8ToString:x=>x,
    location:{href:page},StaticVoidNetworkReady:Promise.resolve(),
    staticVoidLocal:{hostLan:approve,joinLan:approve},
    SendMessage:(_,method,value)=>replies.push([method,value]),
    StaticVoidSpacetimeBridge:{connect(options){
      connects++
      assert.equal(options.uri,'ws://'+host+':3000')
      assert.equal(options.onlineAction,role)
      rooms.get(options.database).push(marker)
    }}
  })
  library.StaticVoid_LanMenu(role,host)
  await new Promise(r=>setImmediate(r))
  return {calls,connects,replies}
}
const blank=readFileSync(join(engine,'Packages/com.brooswit.staticvoid/Runtime/Plugins/WebGL/StaticVoidLan.jslib'),'utf8')
for(const role of ['host','join']){
  const disabled=await request(blank,role,'unbound')
  assert.deepEqual(disabled,{calls:0,connects:0,replies:[['LocalReply','error']]})
  assert.equal((await request(night,role,'night-'+role)).connects,1)
  // An extra reply field cannot select a different database.
  assert.equal((await request(survey,role,'ice-'+role,{host,port:3000,database:legacy})).connects,1)
  for(const denied of [{host,port:3001},{host:'10.0.0.159',port:3000}])
    assert.equal((await request(survey,role,'wrong',denied)).connects,0)
  assert.equal((await request(survey,role,'wrong',undefined,'staticvoid://app/index.html?solo=1')).calls,0)
}
assert.deepEqual(rooms.get(legacy),['night-host','night-join'])
assert.deepEqual(rooms.get('icewell-fixture'),['ice-host','ice-join'])
guard.select(null)
assert.equal(permits(path(legacy)),false)
console.log('PASS same test endpoint; two isolated marker sets, no default or override; exact approved filter rejects foreign paths')
