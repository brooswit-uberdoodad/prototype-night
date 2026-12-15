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

  let resumeToken
  function login(){
    return new Promise((resolve,reject)=>{
      const builder=DbConnection.builder().withUri(uri).withDatabaseName(database)
      if(resumeToken)builder.withToken(resumeToken)
      builder.onConnect((conn,_,issued)=>{resumeToken=issued;resolve(conn)})
        .onConnectError(()=>reject(Error('guest login'))).build()
    })
  }
  guest=await login()
  await new Promise((resolve,reject)=>guest.subscriptionBuilder().onApplied(()=>resolve()).onError(()=>reject(Error('guest view')))
    .subscribe(['SELECT * FROM entity_in_my_room']))
  assert.equal([...guest.db.entityInMyRoom.iter()].length,0)
  await assert.rejects(guest.reducers.actionIntent({sequence:1,choice:2}),/not an active player/)
  console.log('PASS unjoined view empty and unauthorized action rejected')
  const row=(p,viewer=p)=>viewer.snapshot.players.find(r=>r.identity===p.id)
  const observers=[a,b]
  const both=(p,check)=>observers.every(v=>check(row(p,v)))
  async function move(p,x,y) {
    const {x:oldX,y:oldY}=row(p)
    assert.equal(Math.abs(x-oldX)+Math.abs(y-oldY),1)
    bridge.moveIntent(p.key,x-oldX,y-oldY)
    await until(()=>both(p,r=>r.x===x&&r.y===y),p.key+' at '+x+','+y)
  }
  const seq=(p,n)=>both(p,r=>r.actionSeq===n)
  const act=(p,n,choice=0)=>bridge.actionIntent(p.key,n,choice)

  act(a,1,99) // unknown class
  act(a,1)    // no class yet
  act(a,2,2)  // skipped sequence
  act(a,1,1)
  act(b,1,2)
  await until(()=>seq(a,1)&&seq(b,1),'class choices')
  assert(both(a,r=>r.loadout===1&&r.equipment==='Sword'))
  assert(both(b,r=>r.loadout===2&&r.equipment==='Bow'))
  assert.equal(row(c).loadout,0)
  assert.deepEqual(hp(),[3,3,3])
  console.log('PASS valid selection only, both clients see both server loadouts; no class in beta')

  act(a,2,2) // locked selection
  await move(a,7,6)
  assert(both(a,r=>r.loadout===1&&r.equipment==='Sword'&&r.actionSeq===1))
  act(a,2); act(a,3) // diagonal, no melee
  await until(()=>seq(a,3),'melee misses')
  await move(a,7,5)
  act(a,3) // cannot replay a miss in a new position
  for(const [x,y] of [[8,4],[9,4],[9,5],[10,5],[11,5],[11,6],[11,7]])await move(b,x,y)
  assert(both(b,r=>r.equipment==='Bow'))
  act(b,2) // distance 5 but segment crosses wall (10,7)
  await until(()=>seq(b,2),'blocked shot')
  assert.deepEqual(hp(),[3,3,3])
  for(const [x,y] of [[11,6],[11,5],[12,5],[13,5],[14,5]])await move(b,x,y)
  act(b,3) // clear but six tiles away
  await until(()=>seq(b,3),'out of range')
  await move(b,13,5)
  act(b,3)
  act(b,5) // cannot jump ahead
  await move(b,14,5) // wait for prior inputs to commit before checking a miss
  assert(seq(b,3))
  assert.deepEqual(hp(),[3,3,3])
  await move(b,13,5)
  console.log('PASS diagonal sword, occluded range 5 and clear range 6 all miss')

  // Independent identities may use the same sequence. Neither transport retry
  // gets another hit; the second actor cannot lose its turn to the first.
  act(b,4); act(b,4); act(a,4); act(a,4)
  await until(()=>seq(a,4)&&seq(b,4)&&a.unit.health===1&&b.unit.health===1,'independent attacks')
  assert.deepEqual(hp(),[1,1,3])
  assert.equal(a.unit.revision,3)
  console.log('PASS clear bow at five and adjacent sword, sequence 4 twice per player = exactly two hits')

  for(const x of [12,11,10,9])await move(b,x,5)
  assert(both(b,r=>r.loadout===2&&r.equipment==='Knife'))
  act(b,4) // same actor cannot reuse the bow input as a knife
  await move(b,10,5)
  assert(both(b,r=>r.equipment==='Bow'))
  await move(b,9,5)
  assert(both(b,r=>r.equipment==='Knife'))
  assert.deepEqual(hp(),[1,1,3])
  act(b,5); act(b,5)
  await until(()=>a.unit.health===0&&b.unit.health===0,'knife finish')
  await move(a,8,5)
  assert.deepEqual(hp(),[0,0,3])
  assert.equal(a.unit.revision,4)
  assert.equal(c.unit.revision,1)
  console.log('PASS automatic knife/bow/knife; one final hit; released tile and untouched beta')

  await guest.reducers.joinRoom({roomId:'beta',intent:'join'})
  await guest.reducers.actionIntent({sequence:1,choice:2})
  const other=()=>c.snapshot.players.find(r=>r.identity!==c.id)
  await until(()=>other()?.loadout===2,'beta selection')
  const saved=other()
  guest.disconnect()
  await until(()=>!other(),'beta disconnect')
  guest=await login()
  await guest.reducers.joinRoom({roomId:'beta',intent:'resume'})
  await until(()=>other()?.identity===saved.identity,'same identity resumed')
  assert.deepEqual(other(),saved)
  await guest.reducers.actionIntent({sequence:1,choice:0})
  await guest.reducers.actionIntent({sequence:2,choice:1})
  await guest.reducers.moveIntent({dx:1,dy:0})
  await until(()=>other()?.x===8,'resume barrier')
  assert.equal(other().loadout,2)
  assert.equal(other().equipment,'Knife')
  assert.equal(other().actionSeq,1)
  assert.equal(c.unit.health,3)
  console.log('PASS resume retains class, sequence and equipment; replay and reselection rejected')

  // Use a new identity; the prior Archer cannot switch classes.
  guest.disconnect()
  await until(()=>!other(),'Archer left')
  resumeToken=undefined
  guest=await login()
  await guest.reducers.joinRoom({roomId:'beta',intent:'join'})
  const cast=(sequence,choice=0)=>guest.reducers.actionIntent({sequence,choice})
  await cast(1,3)
  await until(()=>other()?.loadout===3,'Wizard joined')
  assert.notEqual(other().identity,saved.identity)
  assert.equal(other().equipment,'Spark')
  const walk=async(x,y)=>{
    const dx=x-other().x, dy=y-other().y
    assert.equal(Math.abs(dx)+Math.abs(dy),1)
    await guest.reducers.moveIntent({dx,dy})
    await until(()=>other()?.x===x && other()?.y===y,'Wizard step')
  }
  for(const [x,y] of [[8,4],[9,4],[9,5],[10,5],[11,5],[11,6],[11,7]])await walk(x,y)
  await cast(2) // wall at (10,7)
  await until(()=>other().actionSeq===2,'blocked Spark')
  for(const [x,y] of [[11,6],[11,5],[12,5],[13,5],[14,5]])await walk(x,y)
  await cast(3) // six steps
  await until(()=>other().actionSeq===3,'out-of-range Spark')
  assert.deepEqual(hp(),[0,0,3])
  assert.equal(c.unit.revision,1)
  console.log('PASS Spark blocked by wall and beyond five steps')

  await walk(13,5)
  await cast(4); await cast(4)
  await until(()=>other().actionSeq===4 && c.unit.health===2,'five-step Spark')
  const wizard=other()
  guest.disconnect()
  await until(()=>!other(),'Wizard offline')
  guest=await login()
  await guest.reducers.joinRoom({roomId:'beta',intent:'resume'})
  await until(()=>other()?.identity===wizard.identity,'Wizard resumed')
  assert.deepEqual(other(),wizard)
  await cast(5,1) // cannot reselect to evade the cooldown
  await cast(5)
  await until(()=>other().actionSeq===5,'consumed early Spark')
  assert.equal(other().loadout,3)
  assert.equal(c.unit.health,2)
  act(c,1,3); act(c,2) // second Wizard can still hit from an adjacent tile
  await until(()=>row(c).actionSeq===2 && c.unit.health===1,'independent adjacent Spark')
  assert.equal(row(c).equipment,'Spark')
  console.log('PASS same Wizard, tile and recovery on resume; independent adjacent cast')

  await delay(2100)
  await cast(5) // replay the early request after recovery
  await walk(12,5) // ordered barrier
  assert.equal(c.unit.health,1)
  await cast(6)
  await until(()=>c.unit.health===0,'recovered Spark')
  assert.deepEqual(hp(),[0,0,0])
  assert.deepEqual(clients.map(p=>p.unit.revision),[4,4,4])
  console.log('PASS stale input stayed consumed after recovery; fresh cast hit; alpha unchanged')
} finally {
  guest?.disconnect()
  for(const p of clients)bridge.disconnect(p.key)
  if(child.exitCode===null)child.kill('SIGTERM')
  const timer=setTimeout(()=>child.kill('SIGKILL'),2500)
  await exited
  clearTimeout(timer)
  console.log('Stopped disposable database')
}
