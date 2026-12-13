import {test,expect} from 'bun:test'
import {World,merge,compile,blocked} from './engine.js'
test('negative boundaries and multiplayer union',()=>{
 const w=new World()
 for(const x of [-17,-16,-1,0,15,16])w.set([x,0,0],[])
 expect(w.chunks.size).toBe(4)
 expect([...w.near([[-2,0,0],[0,0,0]],0)]).toHaveLength(4)
 expect([...w.near([[0,0,0]],1)]).toHaveLength(5)
})
test('box merging preserves gaps',()=>{
 expect(merge([[0,0,0],[0,0,1],[1,0,0],[1,0,1]])).toHaveLength(1)
 expect(merge([[0,0,0],[0,0,2]])).toHaveLength(2)
})
test('scale, yaw, tile offset and solid flag',()=>{
 const entry={object:{model:'a'},offset:[1,1,0],rotation:Math.PI/2,scale:[2,2,.1],solid:true}
 const {solids}=compile([{pos:[1,0,0],definition:[entry,{...entry,solid:false}]}],{a:{size:[1,1,1],boxes:merge([[0,0,0]])}})
 expect(solids).toHaveLength(1)
 expect(blocked(solids,3,.9)).toBe(true)
 expect(blocked(solids,3.6,0)).toBe(false)
})

test('jump clears the floor, respects overhead clearance and lands',async()=>{
 const {walker}=await import('./engine.js')
 const body=walker([{center:[0,-.1,0],half:[2,.1,2],rotation:0},
   {center:[0,2.25,0],half:[2,.1,2],rotation:0}],0,0)
 body.move(0,0,.1,true)
 expect(body.y).toBeGreaterThan(.3)
 expect(body.y).toBeLessThanOrEqual(.401)
 body.move(0,0,1)
 expect(body.grounded).toBe(true)
 expect(body.y).toBe(0)
})
