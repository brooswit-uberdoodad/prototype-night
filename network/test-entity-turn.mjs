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
for(const [name,key] of Object.entries({room:'id',entity:'roomId',entityClock:'roomId',player:'identity',owner:'identity',lastTile:'identity'})){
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
const player=name=>({...system,sender:name,connectionId:{isEqual(other){return this===other}}})
api.init(system)
const A=player('A'),B=player('B'),C=player('C')
const clock=()=>db.entityClock.roomId.find('alpha')
const slime=(key='alpha')=>db.entity.roomId.find(key)
const actor=()=>db.player.identity.find('A')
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
