// Run in a fresh objective build directory with the pinned SDK on NODE_PATH.
// Actual reducer callbacks, in-memory tables. The view predicate resolves in
// the caller's context; the harness cannot pass a preferred room to the view.
import assert from 'node:assert/strict'
import {db,modules} from './offline-tables.mjs'

const api = modules['./index']
const pin = 'e5795b5a6e661a5a7f520d8a06d045bc1b04362c9b846f54b092e20775e568b9'
const id = () => ({isEqual(other){return this === other}})
const context = () => ({db, sender:id(), connectionId:id(), timestamp:{microsSinceUnixEpoch:1n}})
const enter = (p,verb,roomId='alpha') => api.joinRoom(p,{roomId,intent:verb+':sv1o1:'+pin})
function view(p) {
  const entity = {where:fn => ({build:()=>[...db.entity.iter()].filter(e=>
    fn({roomId:{eq:value=>e.roomId===value}}))})}
  const rows=api.entityInMyRoom({...p,from:{entity}})
  assert.equal(rows.length,1)
  return rows[0]
}
const actor = p => db.player.identity.find(p.sender)
const move = (p,dx,dy) => api.moveIntent(p,{dx,dy})
const act = (p,choice) => api.actionIntent(p,{choice,sequence:actor(p).actionSeq+1})
function walk(p,dx,dy,count) {
  for (let i=0;i<count;i++) {
    const {x,y}=actor(p)
    move(p,dx,dy)
    assert.deepEqual([actor(p).x,actor(p).y],[x+dx,y+dy])
  }
}
const a=context(), b=context(), c=context()
api.init(a)
assert.throws(()=>api.joinRoom(a,{roomId:'alpha',intent:'host:sv1:'+pin}),/incompatible LAN layout/)
enter(a,'host')
enter(c,'host','beta')
const control=view(c)
assert.equal(view(a).objective,0)
// Before the clear, walking through the first gate has no effect.
walk(a,0,1,6)
assert.equal(view(a).objective,0)
walk(a,0,-1,6)
act(a,1)
for(let i=0;i<3;i++) act(a,0)
const cleared=view(a)
assert.equal(cleared.health,0)
walk(a,1,0,10)
walk(a,0,1,1)
walk(a,0,-1,1)
assert.equal(view(a).objective,0,'short hall')
walk(a,-1,0,10)
walk(a,0,1,4)
move(a,1,1)
assert.equal(actor(a).y,15,'blocked diagonal')
assert.throws(()=>move({...a,connectionId:id()},0,1),/join a room/)
assert.equal(view(a).objective,0)
walk(a,0,1,2)
assert.equal(view(a).objective,1)
walk(a,1,0,10)
assert.equal(view(a).objective,2)
walk(a,0,-1,5)
assert.equal(view(a).objective,2)
walk(a,0,-1,1)
assert.deepEqual(view(a),{...cleared,objective:3})
walk(a,0,-1,4)
walk(a,-1,0,3)
enter(b,'join')
assert.deepEqual(view(b),{...cleared,objective:3})
api.clientDisconnected(a)
a.connectionId=id()
enter(a,'resume')
assert.equal(view(a).objective,3)
assert.equal(actor(a).actionSeq,4)
assert.deepEqual(view(c),control)
api.actionIntent(a,{sequence:4,choice:11})
assert.equal(view(b).objective,3,'stale replay')
act(a,11)
assert.deepEqual(view(b),{...cleared,x:19,y:7,health:4,revision:cleared.revision+1,objective:0})
assert.deepEqual(view(a),view(b))
assert.deepEqual(view(c),control)
assert.equal([...db.entityClock.iter()].length,2)
// N is still allowed before the route. No partial credit carries forward.
act(c,1)
for(let i=0;i<3;i++) act(c,0)
walk(c,0,1,5)
assert.equal(view(c).objective,1)
act(c,11)
assert.equal(view(c).health,4)
assert.equal(view(c).objective,0)
console.log('PASS actual reducer callbacks: post-clear gates, shortcut/wall/foreign lease denied, late join, resume, room isolation, stale N, full and partial replay')
