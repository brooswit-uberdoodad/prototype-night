// Offline: compile the unchanged reducer callbacks against a small table/clock double.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
const ts=createRequire(process.cwd()+'/test.cjs')('typescript')
const column={primaryKey(){return this},unique(){return this},autoInc(){return this},name(){return this}}
const db={}, moduleId={isEqual:other=>other===moduleId}
let id=0n,scheduled
const sdk={
  t:new Proxy({},{get:()=>()=>column}), SenderError:Error, ScheduleAt:{interval:us=>us},
  table:({name})=>({name,rowType:column}),
  schema(tables){
    const last=(...args)=>args.at(-1)
    return {init:last,view:last,clientDisconnected:last,reducer(...args){
      if(args[0].onSchedule) {assert.equal(args[0].onSchedule,tables.entityClock); scheduled=last(...args)}
      return last(...args)
    }}
  }
}
for(const [name,key] of Object.entries({room:'id',entity:'roomId',entityClock:'roomId',reaction:'roomId',player:'identity',owner:'identity',lastTile:'identity'})){
  const rows=new Map()
  db[name]={iter:()=>rows.values(),delete:r=>rows.delete(r[key]),
    insert(r){assert(!rows.has(r[key]));if(name==='entityClock')r.scheduledId=++id;rows.set(r[key],r)},
    [key]:{find:k=>rows.get(k),delete:k=>rows.delete(k),update:r=>rows.set(r[key],r)}}
}
const modules={'spacetimedb/server':sdk}
for(const file of ['layout','grid','rules','index']){
  const js=ts.transpileModule(readFileSync('src/'+file+'.ts','utf8'),
    {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
  const out=modules['./'+file]={}
  new Function('require','exports',js)(key=>modules[key],out)
}
const {entityStep}=modules['./rules']
const {safe}=modules['./grid']
const point=(x,y)=>({x,y})
const start=point(8,5)
const left=point(7,6),right=point(10,5)
for(const players of [[left,right],[right,left]])
  assert.deepEqual(entityStep(start,players),point(9,5)) // east precedes south and west
assert.equal(entityStep(start,[point(7,5),right]),undefined)
assert.equal(entityStep(start,[]),undefined)
assert.equal(entityStep(start,[point(0,0)]),undefined)
assert(!safe(10,7))
assert.deepEqual(entityStep(point(9,7),[point(11,7)]),point(9,6))
assert.deepEqual(entityStep(point(9,7),[point(11,7),point(7,7)]),point(8,7))
console.log('PASS fixed tie order, shortest reachable path, around wall, occupied terminal, no reachable target')
const api=modules['./index']
assert.equal(scheduled,api.entityTurn)
const system={sender:moduleId,databaseIdentity:moduleId,connectionId:null,db,timestamp:{microsSinceUnixEpoch:0n}}
const player=name=>({...system,sender:{name,isEqual(other){return this===other}},connectionId:{isEqual(other){return this===other}}})
api.init(system)
const A=player('A'),B=player('B'),C=player('C')
const clock=()=>db.entityClock.roomId.find('alpha')
const slime=(key='alpha')=>db.entity.roomId.find(key)
const actor=(p=A)=>db.player.identity.find(p.sender)
const tick=(c=clock())=>scheduled(system,{clock:c})
api.joinRoom(A,{roomId:'alpha',intent:'host'})
api.joinRoom(B,{roomId:'alpha',intent:'join'})
api.joinRoom(C,{roomId:'beta',intent:'host'})
assert.equal([...db.entityClock.iter()].length,2)
const first=clock()
assert.equal(first.scheduledAt,1_000_000n)
assert.throws(()=>scheduled(A,{clock:first}),/server timer only/)
assert.throws(()=>scheduled({...system,sender:{isEqual:()=>false}},{clock:first}),/server timer only/)
const initial=slime(),beta=slime('beta')
tick()
assert.equal(slime(),initial) // next to A: do not move onto player
api.clientDisconnected(B)
assert.equal(clock(),first)
api.moveIntent(A,{dx:1,dy:0})
assert.equal(actor().x,7) // living entity still blocks players
api.moveIntent(A,{dx:0,dy:-1})
api.actionIntent(A,{sequence:1,choice:2})
assert.equal(actor().equipment,'Bow')
tick()
assert.deepEqual(slime(),{...initial,y:4,revision:2})
assert.equal(actor().equipment,'Knife')
assert.equal(actor().actionSeq,1)
assert.equal(slime('beta'),beta)
tick()
assert.equal(slime().revision,2)
console.log('PASS only server clock, one timer per room, collision both ways, room isolation, equipment refresh without attack')
api.clientDisconnected(A)
assert(!clock())
const paused=slime()
tick(first)
assert.equal(slime(),paused)
api.joinRoom(A,{roomId:'alpha',intent:'resume'})
assert.notEqual(first.scheduledId,clock().scheduledId)
const second=clock()
api.moveIntent(A,{dx:0,dy:-1})
tick(first)
assert.equal(slime(),paused)
tick()
assert.equal(slime().revision,3)
for (const sequence of [2,3,4]) api.actionIntent(A,{sequence,choice:0})
const dead=slime()
assert.equal(dead.health,0)
assert(!clock())
tick(second)
assert.equal(slime(),dead)
assert.equal(slime('beta'),beta)
assert.equal([...db.entityClock.iter()].length,1)
console.log('PASS empty room stops, resume replaces clock, stale tick ignored, dead slime stops, beta unchanged')

const pending=(room='alpha')=>db.reaction.roomId.find(room)
const act=(p,sequence,choice=0)=>api.actionIntent(p,{sequence,choice})
const enter=(p,intent)=>api.joinRoom(p,{roomId:'alpha',intent})
const restart=()=>{
  for(const p of [A,B])if(actor(p))api.clientDisconnected(p)
  enter(A,'host')
  enter(B,'join')
}
const advance=()=>{system.timestamp.microsSinceUnixEpoch+=1_000_000n;tick()}
const health=()=>[A,B,C].map(p=>actor(p).health)
restart()
act(A,1,1);act(B,1,2);act(C,1,3)
advance()
assert.deepEqual(health(),[3,3,3]) // idle adjacency is safe
act(C,2)
assert(pending('beta'))
act(B,2) // diagonal Bow hit, not a contact
assert.equal(slime().health,2)
assert(!pending())
act(A,2);act(A,2)
assert.equal(slime().health,1)
assert.equal(pending().target,A.sender)
tick() // same timestamp, not a later turn
assert.deepEqual(health(),[3,3,3])
system.timestamp.microsSinceUnixEpoch+=100_000n
tick(first) // old clock ID
assert(pending())
advance();tick();advance()
assert.deepEqual(health(),[2,3,3])
assert(!pending()&&pending('beta'))
assert.equal(actor().actionSeq,2)
api.clientDisconnected(A)
enter(A,'resume')
assert.equal(actor().health,2)
assert.equal(actor().equipment,'Sword')
console.log('PASS one contact counter, no idle/ranged/duplicate damage, clock and room isolation, HP resume')

restart()
api.moveIntent(B,{dx:0,dy:-1}) // make A uniquely nearest after the dodge
act(A,1,3);act(A,2)
api.moveIntent(A,{dx:0,dy:1})
advance()
assert(!pending())
assert.equal(slime().y,6)
assert.deepEqual(health(),[3,3,3]) // dodged, even if pursuit restores contact
act(A,3)
assert.equal(actor().actionSeq,3)
assert.equal(slime().health,2)
assert(!pending())
advance()
act(A,4)
assert.equal(slime().health,1)
assert(pending())
api.clientDisconnected(A)
assert(!pending())
enter(A,'resume')
advance()
assert.deepEqual(health(),[3,3,3])
assert.equal(actor().equipment,'Spark')
assert.equal(actor().actionSeq,4)
console.log('PASS dodge consumes opportunity, Spark cooldown intact, disconnect cancels queued counter')

restart()
api.moveIntent(B,{dx:1,dy:0})
act(A,1,1);act(B,1,2)
assert.equal(actor(B).equipment,'Knife')
act(B,2);act(A,2)
assert.equal(pending().target,B.sender) // input order, not player insertion order
advance()
assert.deepEqual(health(),[3,2,3])
assert(!pending())
restart()
act(A,1,1);act(A,2);advance()
act(A,3);advance()
assert.deepEqual(health(),[1,3,3])
const late=clock()
act(A,4)
assert.equal(slime().health,0)
assert(!clock()&&!pending())
tick(late)
assert.equal(actor().health,1)
restart()
const canceled=clock()
act(A,1,1);act(A,2);act(A,3);act(A,4)
assert(!pending()&&!clock())
system.timestamp.microsSinceUnixEpoch+=1_000_000n
tick(canceled)
assert.deepEqual(health(),[3,3,3])
console.log('PASS first qualifying attacker only, bounded HP loss, lethal strike cancels outstanding reaction')

// The two keys share one per-player sequence. A selection is not an attack.
restart()
const bow=4, knife=5
const weapon=()=>[actor(B).equipment,actor(B).manualEquipment,actor(B).actionSeq]
const walk=(x,y)=>{
  api.moveIntent(B,{dx:x-actor(B).x,dy:y-actor(B).y})
  assert.deepEqual([actor(B).x,actor(B).y],[x,y])
}
act(B,1,knife)
assert.equal(actor(B).loadout,0)
act(A,1,1); act(B,1,2)
assert.deepEqual(weapon(),['Bow',false,1])
walk(8,4)
assert.deepEqual(weapon(),['Knife',false,1])
walk(7,4)
assert.deepEqual(weapon(),['Bow',false,1])
const knight=actor(), otherRoom=actor(C), otherSlime=slime('beta'), fresh=slime()
const recovery=()=>db.owner.identity.find(B.sender).readyAt
const before=recovery()
act(A,2,bow); act(C,actor(C).actionSeq+1,knife)
act(B,2,1); act(B,2,99); act(B,3,knife)
assert.deepEqual(weapon(),['Bow',false,1])
assert.equal(actor(C),otherRoom)
assert.equal(actor(),knight)
assert.throws(()=>act({...B,connectionId:A.connectionId},2,knife),/not an active player/)
act(B,2,knife)
assert.deepEqual(weapon(),['Knife',true,2])
act(B,2,knife); act(B,2,bow); act(B,3,knife)
assert.deepEqual(weapon(),['Knife',true,2])
assert.equal(recovery(),before)
assert.equal(slime(),fresh)
assert(!pending())
act(B,3) // manual knife misses at two steps; no automatic fallback
assert.deepEqual(weapon(),['Knife',true,3])
assert.equal(slime(),fresh)
api.clientDisconnected(B)
const oldConnection=B.connectionId
B.connectionId=player('returning').connectionId
enter(B,'resume')
assert.deepEqual(weapon(),['Knife',true,3])
assert.throws(()=>act({...B,connectionId:oldConnection},4,bow),/not an active player/)
act(B,3,bow)
assert.deepEqual(weapon(),['Knife',true,3])
walk(8,4)
act(B,4,bow)
assert.deepEqual(weapon(),['Bow',true,4])
act(B,5) // manual bow misses at one step
assert.equal(slime(),fresh)
assert(!pending())
for(const [x,y] of [[9,4],[9,5],[10,5],[11,5],[11,6],[11,7]]) walk(x,y)
act(B,6) // five steps, occluded by (10,7)
assert.equal(slime(),fresh)
for(const [x,y] of [[11,6],[11,5],[12,5],[13,5],[14,5]]) walk(x,y)
act(B,7)
assert.equal(slime(),fresh)
walk(13,5)
act(B,8); act(B,8)
assert.equal(slime().health,2)
for(const x of [12,11,10,9]) walk(x,5)
assert.deepEqual(weapon(),['Bow',true,8])
act(B,9,knife)
assert.equal(recovery(),before)
assert.equal(slime().health,2)
act(B,10)
assert.equal(slime().health,1)
assert.equal(pending().target,B.sender)
assert.equal(actor(),knight)
assert.equal(actor(C),otherRoom)
assert.equal(slime('beta'),otherSlime)
console.log('PASS auto until choice, authorized switches, replay, resume, range/LOS, cooldown and peer isolation')

restart()
act(B,1,2)
assert.deepEqual(weapon(),['Bow',false,1]) // fresh host resets manual selection
act(B,2,knife)
act(B,3,bow)
api.clientDisconnected(A)
advance()
assert.equal(slime().y,4)
assert.deepEqual(weapon(),['Bow',true,3]) // slime moved into knife range
act(B,4)
assert.equal(slime().health,3)
assert(!pending())
console.log('PASS manual choice survives enemy movement; fresh encounter restores Auto')

// Wizard spells use the same sequence and recovery lease, including resume.
restart()
const spark=6, burst=7
act(A,1,2); act(B,1,burst)
assert.equal(actor(B).loadout,0)
act(B,1,3)
const archer=actor(), untouched=slime()
act(A,2,burst); act(B,2,knife)
assert.equal(actor(),archer)
assert.deepEqual(weapon(),['Spark',false,1])
act(B,2,burst); act(B,2,spark); act(B,3,burst)
assert.deepEqual(weapon(),['Burst',true,2])
assert.equal(recovery(),0n)
act(B,3) // diagonal is not adjacent
assert.deepEqual(weapon(),['Burst',true,3])
assert.equal(slime(),untouched)
assert.equal(recovery(),0n)
walk(8,4)
act(B,4); act(B,4)
assert.equal(slime().health,1)
assert.equal(slime().revision,untouched.revision+1)
assert.equal(pending().target,B.sender)
const deadline=system.timestamp.microsSinceUnixEpoch+3_000_000n
assert.equal(recovery(),deadline)
advance()
assert.deepEqual(health(),[3,2,3])
api.clientDisconnected(B)
B.connectionId=player('resumed wizard').connectionId
enter(B,'resume')
assert.deepEqual(weapon(),['Burst',true,4])
assert.equal(recovery(),deadline)
act(B,5,spark)
assert.deepEqual(weapon(),['Spark',true,5])
assert.equal(recovery(),deadline)
advance(); act(B,6)
assert.equal(slime().health,1) // past Spark's own delay, still recovering from Burst
assert.equal(actor(),archer)
advance(); act(B,7)
assert.equal(slime().health,0)
assert(!clock() && !pending())
assert.equal(slime('beta'),otherSlime)
assert.equal(actor(C),otherRoom)
console.log('PASS Wizard class guard, diagonal miss, adjacent Burst once, counter, resume, shared 3s cooldown and isolation')

restart()
act(A,1,3); act(B,1,3)
assert.deepEqual(weapon(),['Spark',false,1])
walk(8,4)
act(B,2); act(B,3,burst)
assert.equal(recovery(),system.timestamp.microsSinceUnixEpoch+2_000_000n)
act(B,4)
assert.equal(slime().health,2)
act(A,2) // peer's Spark is independent
assert.equal(slime().health,1)
advance(); advance()
act(B,5)
assert.equal(slime().health,0) // no unsigned underflow on overkill
assert(!clock() && !pending())
console.log('PASS Spark recovery survives switch to Burst, independent Wizards, lethal clamp')

restart()
act(A,1,1); act(A,2,burst)
assert.equal(actor().actionSeq,1)
assert.equal(actor().equipment,'Sword')
act(B,1,3); act(B,2,burst); act(B,3,spark)
for(const [x,y] of [[8,4],[9,4],[9,5],[10,5],[11,5],[11,6],[11,7]]) walk(x,y)
act(B,4) // wall at (10,7)
assert.equal(slime().health,3)
assert.equal(recovery(),0n)
for(const [x,y] of [[11,6],[11,5],[12,5],[13,5],[14,5]]) walk(x,y)
act(B,5)
assert.equal(slime().health,3)
assert.equal(recovery(),0n)
walk(13,5)
act(B,6)
assert.equal(slime().health,2)
assert.equal(recovery(),system.timestamp.microsSinceUnixEpoch+2_000_000n)
console.log('PASS Knight cannot equip Burst; reselected Spark still respects walls and five-step limit')
