'use strict'
const assert = require('node:assert/strict')
const test = require('node:test')
const {join} = require('node:path')
const {compileFunction} = require('node:vm')
const {readFileSync} = require('node:fs')
const {createRequire} = require('node:module')

// Load the actual game rules, grid, public movement/action/turn callbacks and
// private row adapter. Only SpacetimeDB registration and storage are fakes.
const column = () => ({primaryKey:column,autoInc:column,name:column,unique:column})
const platform = {
  t:Object.fromEntries(['u32','u64','i32','bool','string','identity','connectionId','scheduleAt','row','array','object','option']
    .map(name=>[name,column])),
  table:()=>({}), SenderError:Error,
  ScheduleAt:{interval:micros=>({tag:'Interval',value:{micros}})},
  schema:()=>({reducer: (...args)=>args.at(-1),view:(opts,t,f)=>f,init:f=>f,clientConnected:f=>f,clientDisconnected:f=>f})
}
function load(name,redirect={},dir=process.argv[2]) {
  const file=join(dir,name+'.js')
  const req=createRequire(file), output={}
  compileFunction(readFileSync(file,'utf8'),['exports','require'],{filename:file})(
    output, key=>key==='spacetimedb/server'?platform:redirect[key]??req(key))
  return output
}
const gameplay=load('hosted/src/index')
const adapter=load('private-solo/gameplay-checkpoint')
const {stageSolo}=load('hosted/src/solo-gameplay',{'../../private-solo/gameplay-checkpoint':adapter})
const id=(digit,n=64)=>({toHexString:()=>digit.repeat(n),isEqual(other){return this===other}})
const supervisor=id('1'), player=id('2'), database=id('3'), foreign=id('4')
const session=id('5',32), restarted=id('6',32), game=id('7',32), rejoined=id('8',32)
const roomId='alpha'
function fixture(module=gameplay) {
  let serial=0n
  const tables={}
  function table(name,key) {
    const rows=tables[name]=new Map()
    return {
      iter:()=>rows.values(),
      insert(value) {
        if(name==='entityClock') value={...value,scheduledId:++serial}
        assert(!rows.has(value[key]), 'duplicate '+name)
        rows.set(value[key],value)
        return value
      },
      delete:value=>rows.delete(value[key]),
      [key]:{find:k=>rows.get(k),update:value=>{
        assert(rows.has(value[key]))
        rows.set(value[key],value)
        return value
      },delete:k=>rows.delete(k)}
    }
  }
  const db={room:table('room','id'),player:table('player','identity'),owner:table('owner','identity'),
    entity:table('entity','roomId'),entityClock:table('entityClock','roomId'),
    reaction:table('reaction','roomId'),lastTile:table('lastTile','identity'),checkpoint:table('checkpoint','id')}
  module.init({db,sender:supervisor,databaseIdentity:database})
  const scope={moduleSha256:'a'.repeat(64),boundOwner:supervisor.toHexString(),roomId,seed:db.room.id.find(roomId).seed}
  const f={
    binding:{scope,database,supervisor:session,player,fresh:true}, now:100n,
    role:{identity:player,connection:game}, tables,
    state(){return Object.fromEntries(Object.entries(tables).map(([k,v])=>[k,[...v.values()]]))},
    ctx(sender,connectionId){return {db,sender,connectionId,databaseIdentity:database,
      senderAuth:{hasJWT:true},timestamp:{microsSinceUnixEpoch:this.now}}},
    stage(kind,expected,caller={}) {
      const before=Object.entries(tables).map(([k,v])=>[k,new Map(v)]), binding=this.binding, priorSerial=serial
      const store={
        read:()=>this.binding, authenticatedPlayer:()=>this.role,
        replace:(prior,slot)=>{
          if(this.refuse || prior!==this.binding) return false
          this.binding={...prior,fresh:false,slot}
          return true
        }
      }
      try {
        return stageSolo({...this.ctx(supervisor,this.binding.supervisor),...caller},store,{kind,expected})
      } catch(e) {
        this.binding=binding
        serial=priorSerial
        for(const [k,rows] of before) {
          tables[k].clear()
          for(const [key,row] of rows)tables[k].set(key,row)
        }
        throw e
      }
    },
    move(dx,dy,conn=this.role.connection){gameplay.moveIntent(this.ctx(player,conn),{dx,dy})},
    action(sequence,choice){gameplay.actionIntent(this.ctx(player,this.role.connection),{sequence,choice})},
    tick(clock){gameplay.entityTurn(this.ctx(database,null),{clock})},
    reopen(){
      this.binding={...this.binding,supervisor:restarted}
      this.role={identity:player,connection:rejoined}
    }
  }
  return f
}

test('real move and Hammer hit survive suspend and fresh sessions, one new timer delivers one counter',()=>{
  const f=fixture()
  assert.equal(f.stage('create',0n).generation,1n)
  const old=f.tables.entityClock.get(roomId)
  f.action(1,1)
  f.action(2,9)
  f.action(3,0)
  f.move(0,1)
  const moved=f.tables.player.get(player)
  assert.deepEqual([moved.x,moved.y,moved.equipment,moved.manualEquipment,moved.actionSeq],[1,3,'Hammer',true,3])
  assert.equal(f.tables.entity.get(roomId).health,1)
  assert.equal(f.tables.reaction.size,1)
  f.now+=10n
  assert.equal(f.stage('suspend',1n).generation,2n)
  const checkpoint=f.binding.slot
  assert.equal(checkpoint.recovery,1999990n)
  assert.equal(checkpoint.saved.counterPending,true)
  assert.equal(checkpoint.saved.player.identity,undefined)
  for(const table of ['owner','player','entity','entityClock','reaction','lastTile'])
    assert.equal(f.tables[table].size,0,table)
  assert.throws(()=>f.move(0,-1))
  f.now=9000000n
  f.reopen()
  assert.throws(()=>f.stage('resume',2n,{connectionId:session}))
  assert.equal(f.stage('resume',2n).generation,3n)
  assert.deepEqual(f.tables.player.get(player),moved)
  assert.equal(f.tables.owner.get(player).connection,rejoined)
  assert.equal(f.tables.owner.get(player).readyAt,f.now+1999990n)
  assert.deepEqual(f.tables.entity.get(roomId),{roomId,x:2,y:2,health:1,revision:2})
  assert.equal(f.tables.reaction.get(roomId).armedAt,f.now)
  assert.throws(()=>f.move(0,-1,game))
  assert.throws(()=>f.stage('resume',2n))
  assert.equal(f.tables.entityClock.size,1)
  const clock=f.tables.entityClock.get(roomId)
  assert.notEqual(clock.scheduledId,old.scheduledId)
  f.move(0,-1)
  f.now+=1000000n
  f.tick(old)
  assert.equal(f.tables.player.get(player).health,3)
  f.tick(clock)
  assert.equal(f.tables.player.get(player).health,2)
  f.tick(clock)
  assert.equal(f.tables.player.get(player).health,2)
  assert.equal(f.tables.reaction.size,0)
})

test('separate authenticated roles, exact leases and generation; refused save rolls back rows',()=>{
  const f=fixture()
  for(const actor of [{sender:player},{sender:foreign},{senderAuth:{hasJWT:false}},
    {databaseIdentity:foreign},{connectionId:game}]) assert.throws(()=>f.stage('create',0n,actor))
  f.role={identity:foreign,connection:game}
  assert.throws(()=>f.stage('create',0n))
  f.role={identity:player,connection:game}
  f.stage('create',0n)
  f.move(0,1)
  const before=f.state()
  f.role.connection=rejoined
  assert.throws(()=>f.stage('suspend',1n))
  f.role.connection=game
  assert.throws(()=>f.stage('suspend',0n))
  f.refuse=true
  assert.throws(()=>f.stage('suspend',1n),/checkpoint refused/)
  assert.deepEqual(f.state(),before)
  assert.equal(f.binding.slot.generation,1n)
  f.refuse=false
  f.stage('suspend',1n)
  const saved=f.binding.slot
  f.reopen()
  f.refuse=true
  assert.throws(()=>f.stage('resume',2n),/checkpoint refused/)
  assert.equal(f.binding.slot,saved)
  assert.equal(f.tables.entityClock.size,0)
  assert.equal(f.tables.player.size,0)
})

test('no timer or respawn for a defeated slime; inconsistent game state cannot be restored',()=>{
  const f=fixture()
  f.stage('create',0n)
  f.action(1,1)
  for (let i=2;i<=4;i++) f.action(i,0)
  assert.equal(f.tables.entity.get(roomId).health,0)
  f.stage('suspend',1n)
  f.reopen()
  const saved=f.binding.slot.saved.player
  saved.equipment='Hammer'
  assert.throws(()=>f.stage('resume',2n))
  saved.equipment='Sword'
  f.stage('resume',2n)
  assert.equal(f.tables.entity.get(roomId).health,0)
  assert.equal(f.tables.entityClock.size,0)
  assert.equal(f.tables.reaction.size,0)
})

test('foreign occupants, mismatched counter and missing schedule cannot be checkpointed',()=>{
  const f=fixture()
  f.stage('create',0n)
  const {player:actors,entityClock:clocks,reaction}=f.tables
  const actor=actors.get(player)
  const clock=clocks.get(roomId)
  actors.set(foreign,{...actor,identity:foreign})
  assert.throws(()=>f.stage('suspend',1n))
  actors.set(foreign,{...actor,identity:foreign,roomId:'beta'})
  reaction.set(roomId,{roomId,target:foreign,armedAt:f.now})
  assert.throws(()=>f.stage('suspend',1n))
  reaction.clear()
  clocks.delete(roomId)
  assert.throws(()=>f.stage('suspend',1n))
  clocks.set(roomId,clock)
  f.stage('suspend',1n)
  f.reopen()
  f.role.identity=foreign
  assert.throws(()=>f.stage('resume',2n))
  f.role.identity=player
  f.stage('resume',2n)
  assert.equal(actors.get(foreign).roomId,'beta')
  assert.equal(clocks.size,1)
})

// Composition tests exercise the actual private exports, including their auth checks.
function composed() {
  const get=(name,redirect)=>load(name,redirect,process.argv[3])
  const tables=get('hosted/src/game-tables')
  const stage=get('hosted/src/solo-gameplay',{'../../private-solo/gameplay-checkpoint':
    get('private-solo/gameplay-checkpoint')})
  const life=get('hosted/src/lifecycle',{'./game-tables':tables,'./solo-gameplay':stage})
  const actions=get('hosted/src/actions',{'./game-tables':tables,'./lifecycle':life})
  const api=get('hosted/src/index',{'./lifecycle':life,'./actions':actions})
  const f=fixture(api)
  const pub=f.ctx(supervisor,session), actor=f.ctx(player,game)
  const moduleSha256='a'.repeat(64)
  const request=(kind,expected)=>({protocol:'private-owner-v1',database,moduleSha256,kind,expected})
  return {api,f,pub,actor,moduleSha256,request}
}

test('publisher explicitly binds a distinct player once; game has no lifecycle authority or Host',()=>{
  const {api,f,pub,actor,moduleSha256,request}=composed()
  assert.equal(api.joinRoom,undefined)
  assert.throws(()=>api.connected(actor))
  api.connected(pub)
  assert.throws(()=>api.bindPlayer(pub,{actor:supervisor,moduleSha256}))
  assert.throws(()=>api.bindPlayer(actor,{actor:player,moduleSha256}))
  api.bindPlayer(pub,{actor:player,moduleSha256})
  assert.throws(()=>api.bindPlayer(pub,{actor:foreign,moduleSha256}))
  assert.throws(()=>api.connected(f.ctx(foreign,game)))
  assert.throws(()=>api.connected({...actor,senderAuth:{hasJWT:false}}))
  api.connected(actor)
  assert.throws(()=>api.connected(f.ctx(player,rejoined)))
  assert.deepEqual(api.receipt(actor),[])
  assert.throws(()=>api.transition(actor,request('create',0n)))
  api.transition(pub,request('create',0n))
  assert.throws(()=>api.moveIntent(pub,{dx:0,dy:1}))
  assert.throws(()=>api.transition(actor,request('suspend',1n)))
  assert.throws(()=>api.transition(pub,{...request('suspend',1n),moduleSha256:'b'.repeat(64)}))
  assert.equal(api.receipt(pub)[0].generation,1n)
})

test('private gameplay reconnect and clean suspend/reopen preserve selection, tile, sequence and one clock',()=>{
  const {api,f,pub,actor,moduleSha256,request}=composed()
  api.connected(pub)
  api.bindPlayer(pub,{actor:player,moduleSha256})
  api.connected(actor)
  api.transition(pub,request('create',0n))
  const {player:players,entityClock:clocks}=f.tables
  const start=players.get(player), old=clocks.get(roomId)
  api.actionIntent(actor,{sequence:1,choice:1})
  api.actionIntent(actor,{sequence:2,choice:9})
  api.moveIntent(actor,{dx:0,dy:1})
  const marker=players.get(player)
  assert.deepEqual([marker.y,marker.equipment,marker.actionSeq],[start.y+1,'Hammer',2])
  api.disconnected(actor)
  assert.throws(()=>api.moveIntent(actor,{dx:0,dy:-1}))
  const rejoin=f.ctx(player,rejoined)
  api.connected(rejoin)
  api.disconnected(actor)
  assert.throws(()=>api.moveIntent(actor,{dx:0,dy:-1}))
  assert.equal(clocks.get(roomId),old)
  assert.deepEqual(players.get(player),marker)
  api.transition(pub,request('suspend',1n))
  assert.equal(players.size,0)
  assert.equal(clocks.size,0)
  assert.equal(api.receipt(pub)[0].generation,2n)
  api.disconnected(rejoin)
  api.disconnected(pub)
  const second=f.ctx(supervisor,restarted)
  api.connected(second)
  assert.equal(api.receipt(second)[0].writer,session.toHexString())
  assert.throws(()=>api.transition(second,request('resume',2n)))
  api.connected(actor)
  assert.throws(()=>api.transition(second,request('create',0n)))
  api.transition(second,request('resume',2n))
  assert.throws(()=>api.transition(second,request('resume',2n)))
  assert.equal(api.receipt(second)[0].writer,restarted.toHexString())
  assert.equal(players.size,1)
  assert.deepEqual(players.get(player),marker)
  assert.equal(clocks.size,1)
  assert.notEqual(clocks.get(roomId).scheduledId,old.scheduledId)
  api.moveIntent(actor,{dx:0,dy:-1})
  assert.equal(players.get(player).y,start.y)
})
