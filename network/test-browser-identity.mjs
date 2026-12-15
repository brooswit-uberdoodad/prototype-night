// Node 20: node --experimental-default-type=module network/test-browser-identity.mjs ABS_OVERLAY
// No listeners, real profiles or credentials. Execute the same emitted adapter as Unity.
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {join} from 'node:path'
const mod=file=>import(pathToFileURL(join(process.argv[2],'network/client',file)))
const {createStaticVoidSpacetimeBridge:make}=await mod('unity-bridge-adapter.js')
const {DbConnection}=await mod('index.js')
let now=1_000_000
Date.now=()=>now
const data=new Map(), timers=new Set(), pages=new Set(), notices=[]
const pageTemplate='/builds/{revision}/play/index.html'
const path=letter=>pageTemplate.replace('{revision}',letter.repeat(40))
const storageKey='sv.session.1:fixture:'+path('a')
const stored=()=>data.get(storageKey)
const until=()=>JSON.parse(stored()).until
globalThis.location={protocol:'https:',host:'fixture.invalid',pathname:path('a')}
globalThis.localStorage={
  get length(){return data.size},key:i=>[...data.keys()][i],
  getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)
}
globalThis.document={createElement:()=>({append(){},showModal(){}}),body:{append:d=>notices.push(d.textContent)}}
globalThis.addEventListener=(event,fn)=>{if(event==='pagehide')pages.add(fn)}
globalThis.removeEventListener=(event,fn)=>{if(event==='pagehide')pages.delete(fn)}
globalThis.setInterval=(f,ms)=>{assert.equal(ms,30000);timers.add(f);return f}
globalThis.clearInterval=f=>timers.delete(f)
const opts={pageTemplate,gameObject:'player',database:'fixture',uri:'wss://fixture.invalid',onlineAction:'host',onDisconnected(){}}
async function tab(mode){
  const result={prior:false}
  let connected,failed,rejectLate
  const conn={disconnect(){},subscriptionBuilder(){return {onApplied(){return this},subscribe(){return {unsubscribe(){}}}}},
    reducers:{joinRoom:({roomId,intent})=>{
      assert.equal(roomId,'alpha')
      result.intent=intent
      if(mode==='late')return new Promise((_,reject)=>{rejectLate=reject})
      if(mode)return Promise.reject(Object.assign(new Error(mode),{name:'SenderError'}))
      return Promise.resolve()
    }}}
  const builder={withUri(){return this},withDatabaseName(){return this},onConnect(f){connected=f;return this},
    onConnectError(f){failed=f;return this},onDisconnect(){return this},withToken(){result.prior=true;return this},build(){return conn}}
  const bridge=make({builder:()=>builder})
  bridge.connect({...opts,onConnected(){bridge.joinRoom('player','alpha')},onError(){result.error=true}})
  if(mode==='offline')failed(conn,new Error('temporary failure'))
  else connected(conn,'fixture-user','fixture-only')
  await Promise.resolve()
  return {...result,stop:()=>bridge.disconnect('player'),rejectLate}
}
const old='sv.session.1:fixture:'+path('b')
const other=['sv.session.1:fixture:'+path('b').replace('/play/', '/other/'),'another-app','sv.session.1:other:'+path('b'),'sv.session.1:fixture:/unrelated']
for(const name of [old,...other])data.set(name,JSON.stringify({owner:'old',token:'dummy',until:1}))
const a=await tab()
assert.equal(a.intent,'host')
assert(!data.has(old)&&other.every(name=>data.has(name)))
const before=stored()
for(const failure of ['identity already active','no free spawn in room','offline']){
  const b=await tab(failure)
  assert(b.prior&&b.error&&before===stored())
  b.stop()
}
assert(notices.some(t=>t.includes('another tab')))
const late=await tab('late')
late.stop()
late.rejectLate(Object.assign(new Error('session unavailable'),{name:'SenderError'}))
await Promise.resolve()
assert(stored()===before)
console.log('PASS conflicting tab, capacity, transient error, stale callback and scoped sweep')
for(let i=0;i<22;i++){now+=30000;for(const f of timers)f()}
assert(until()>now)
for(const f of pages)f()
assert.equal(until(),now+600000)
a.stop()
assert.equal(timers.size+pages.size,0)
now+=599999
const resumed=await tab()
assert(resumed.prior&&resumed.intent==='resume')
resumed.stop()
assert.equal(until(),now+600000)
now+=600001
const fresh=await tab()
assert(!fresh.prior&&fresh.intent==='host')
fresh.stop()
console.log('PASS 11-minute play then reload, pagehide, stop, expiry and timer cleanup')
const replaced=await tab('late')
data.set(storageKey,JSON.stringify({owner:'other',token:'dummy',until:now+5000}))
const newer=stored()
replaced.rejectLate(Object.assign(new Error('session unavailable'),{name:'SenderError'}))
await Promise.resolve()
assert(stored()===newer)
replaced.stop()
assert((await tab('session unavailable')).error&&!stored())
const seeded=await tab()
seeded.stop()
// Pinned SDK uses response.statusText. Stub transport, not its error conversion.
let attempts=0
globalThis.WebSocket=class {constructor(){assert.fail('unexpected socket')}}
async function denied(status,statusText){
  globalThis.fetch=async (url,init)=>{
    assert(url.href==='https://fixture.invalid/v1/identity/websocket-token'&&init.method==='POST')
    attempts++
    return new Response(null,{status,statusText})
  }
  const bridge=make(DbConnection)
  await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('SDK deadline')),2000)
    bridge.connect({...opts,onConnected:()=>reject(Error('unexpected login')),onError:()=>{clearTimeout(timer);resolve()}})
  })
}
for(const status of [403,429,503]){
  await denied(status,'Unavailable')
  assert(stored())
}
await denied(401,'Invalid Room Identity')
assert(!stored()&&attempts===4&&notices.at(-1).includes('Local resume data cleared'))
assert(other.every(name=>data.has(name)))
assert.equal(timers.size+pages.size,0)
console.log('PASS stale write guard, actual SDK rejection versus transient failures, invalid-only reset, no automatic replacement')
