// Run only through tools/test-encounter.sh; no profiles, stored tokens or real saves.
import assert from 'node:assert/strict'
import {networkInterfaces} from 'node:os'
import {spawn,execFileSync} from 'node:child_process'
import {generateKeyPairSync} from 'node:crypto'
import {mkdirSync,writeFileSync} from 'node:fs'
import {setTimeout as delay} from 'node:timers/promises'
import {once} from 'node:events'
import {DbConnection} from '/overlay/network/client/index.js'
import {createStaticVoidSpacetimeBridge} from '/overlay/network/client/unity-bridge-adapter.js'

assert(Object.values(networkInterfaces()).flat().every(n=>n.internal))
assert.equal(process.cwd(),'/tmp')
const host='127.0.0.1:3000', uri='ws://'+host, database='knight-fixture'
const keys=generateKeyPairSync('ec',{namedCurve:'prime256v1',
  privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}})
for(const key of ['public','private'])writeFileSync(key+'.pem',keys[key+'Key'],{mode:0o600,flag:'wx'})
mkdirSync('data')
const child=spawn('/spacetimedb-standalone',['start','--listen-addr',host,'--non-interactive',
  '--data-dir','/tmp/data','--jwt-priv-key-path','/tmp/private.pem','--jwt-pub-key-path','/tmp/public.pem'],{stdio:'ignore'})
const exited=once(child,'exit')
const bridge=createStaticVoidSpacetimeBridge(DbConnection)
globalThis.location=new URL('http://127.0.0.1/')
const clients=[]
let failure=false
async function until(check,label){
  for(let i=0;i<150;i++){
    if(failure || child.exitCode!==null)break
    if(await check())return
    await delay(30)
  }
  throw Error('Failed: '+label)
}
async function player(key,roomId,onlineAction){
  const p={key,roomId}
  clients.push(p)
  bridge.connect({gameObject:key,uri,database,onlineAction,
    onConnected({identity}){p.id=identity;bridge.joinRoom(key,roomId)},
    onSnapshot(snapshot){
      if(snapshot.entities.some(e=>e.roomId!==roomId)||snapshot.players.some(row=>row.roomId!==roomId))failure=true
      p.snapshot=snapshot
      p.unit=snapshot.entities[0]
    },onError(){failure=true}})
  await until(()=>p.unit && p.snapshot.players.some(row=>row.identity===p.id),key+' joined')
  return p
}
let guest
try {
  await until(async()=>{try{return (await fetch('http://'+host+'/v1/ping')).ok}catch{return false}},'loopback server')
  execFileSync('/cli',['--root-dir','/tmp/cli','publish','--no-config','--server','http://'+host,
    '--anonymous','--yes=skip-login','--delete-data=never','--js-path','/module.js',database],
    {stdio:'ignore',timeout:12000})
  const a=await player('A','alpha','host'), b=await player('B','alpha','join'), c=await player('C','beta','host')
  assert.equal(new Set(clients.map(p=>p.id)).size,3)
  const hp=()=>clients.map(p=>p.unit.health)
  assert.deepEqual(hp(),[3,3,3])
  assert.deepEqual(clients.map(p=>p.snapshot.players.length),[2,2,1])
  assert.deepEqual([a.unit.x,a.unit.y],[8,5])
  console.log('PASS three distinct SDK identities, two sender-scoped rooms, one entity each')

  guest=await new Promise((resolve,reject)=>DbConnection.builder().withUri(uri).withDatabaseName(database)
    .onConnect(conn=>resolve(conn)).onConnectError(()=>reject(Error('guest login'))).build())
  await new Promise((resolve,reject)=>guest.subscriptionBuilder().onApplied(()=>resolve()).onError(()=>reject(Error('guest view')))
    .subscribe(['SELECT * FROM entity_in_my_room']))
  assert.equal([...guest.db.entityInMyRoom.iter()].length,0)
  await assert.rejects(guest.reducers.actionIntent({revision:a.unit.revision}),/not an active player/)
  console.log('PASS unjoined view empty and unauthorized action rejected')
  const initial=a.unit.revision
  bridge.actionIntent('B',initial) // diagonal: not adjacent
  bridge.moveIntent('B',0,-1)
  await until(()=>a.snapshot.players.some(p=>p.identity===b.id && p.y===3),'out-of-range barrier')
  assert.deepEqual(hp(),[3,3,3])
  bridge.actionIntent('A',initial)
  bridge.actionIntent('A',initial)
  bridge.moveIntent('A',0,1)
  await until(()=>b.snapshot.players.some(p=>p.identity===a.id && p.y===6),'duplicate barrier')
  await until(()=>a.unit.health===2 && b.unit.health===2,'shared hit')
  assert.deepEqual(hp(),[2,2,3])
  assert.equal(a.unit.revision,initial+1)
  console.log('PASS out-of-range ignored, duplicate intent applied once, A/B see 2 HP, C sees 3')
  bridge.moveIntent('A',0,-1)
  await until(()=>a.snapshot.players.some(p=>p.identity===a.id && p.y===5),'return')
  bridge.moveIntent('B',1,1)
  await until(()=>a.snapshot.players.some(p=>p.identity===b.id && p.x===8 && p.y===4),'B adjacent')
  for(const [attacker,health] of [[b,1],[a,0]]){
    bridge.actionIntent(attacker.key,attacker.unit.revision)
    await until(()=>a.unit.health===health && b.unit.health===health,'shared health '+health)
  }
  bridge.actionIntent('A',a.unit.revision)
  bridge.moveIntent('A',1,0)
  await until(()=>b.snapshot.players.some(p=>p.identity===a.id && p.x===8),'defeated tile released')
  assert.deepEqual(hp(),[0,0,3])
  console.log('PASS B hit then A defeat, no negative health, tile released, second room unchanged')
} finally {
  guest?.disconnect()
  for(const p of clients)bridge.disconnect(p.key)
  if(child.exitCode===null)child.kill('SIGTERM')
  const timer=setTimeout(()=>child.kill('SIGKILL'),2500)
  await exited
  clearTimeout(timer)
  console.log('Stopped disposable database')
}
