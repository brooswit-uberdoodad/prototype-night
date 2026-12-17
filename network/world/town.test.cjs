'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const bind=require('./town.cjs')
const snapshot=require('./town-frame.cjs')
const out=process.argv[2]
const read=p=>fs.readFileSync(p,'utf8')
const survey=require(path.join(out,'check/survey.js'))
const {plan,transform}=require(path.join(out,'check/structures.js'))
const {layouts}=require(path.join(out,'check/layouts.js'))
const text=read('Assets/Editor/SurveyTown.json')
const roots=JSON.parse(text)
const source=read('network/world/survey.ts')
assert.equal(bind(source,text),read(path.join(out,'src/survey.ts')))
assert.throws(()=>bind(source,'[]'))
assert.throws(()=>bind(source,text.replace('"radius": 7','"radius": 6')),/undersized/)
assert.throws(()=>bind(source, text.replace('"id": 21','"id": 404')),/Unknown/)

const alpha=snapshot(out,'alpha'),beta=snapshot(out,'beta')
assert.deepEqual(alpha,JSON.parse(read(path.join(out,'Frame.json'))))
assert.notDeepEqual(alpha.chunks[0].heights,beta.chunks[0].heights)
for (const frame of [alpha,beta]) {
  const at=(x,z)=>frame.chunks.find(c=>c.cx===x&&c.cz===z)
  for (const c of frame.chunks.slice().reverse()) {
    assert.deepEqual(JSON.parse(survey.materialize(frame.roomId,c.cx,c.cz)),c)
    for(let i=0;i<=32;i++){
      const east=at(c.cx+1,c.cz), north=at(c.cx,c.cz+1)
      if(east) assert.equal(c.heights[i*33+32],east.heights[i*33])
      if(north) assert.equal(c.heights[32*33+i],north.heights[i])
    }
  }
  for(const p of frame.chunks.flatMap(c=>c.tiles)) assert([40,101,102,103,20,21].includes(p.id))
}
// Walk all floor cells of the rotated dungeon across the negative Z boundary,
// including the part outside the original 3x3 window.
const {seed,field}=survey.world('beta')
const root=plan(seed,field,0,-1,32,roots,3,24)
const dungeon=root.find(p=>p.id===40)
assert.deepEqual([dungeon.x,dungeon.z,dungeon.turns,dungeon.depth],[7,-34,2,1])
const rows=layouts[(dungeon.seed>>>0)%layouts.length]
const owners=new Set()
const tiles=[-1,-2].flatMap(z=>JSON.parse(survey.materialize('beta',0,z)).tiles)
let cells=0
rows.forEach((row,v)=>[...row].forEach((symbol,u)=>{
  if(symbol!=='.')return
  const {x,z}=transform(dungeon,u-7,v-7)
  owners.add(Math.floor(z/32))
  assert.deepEqual(tiles.filter(p=>p.x===x&&p.z===z),[{id:40,x,z,turns:dungeon.turns}])
  cells++
}))
assert.deepEqual(owners,new Set([-1,-2]))
// Simulate a single Inspector-source edit, then use the existing planner.
const changed=JSON.parse(text)
const house=changed[0].children.find(c=>c.rule.id===11)
house.turns=1
const before=root.find(p=>p.id===11)
const after=plan(seed,field,0,-1,32,changed,3,24).find(p=>p.id===11)
assert.deepEqual(after,{...before,turns:(before.turns+1)%4})
house.x=12
assert.throws(()=>plan(seed,field,0,-1,32,changed,3,24),/footprint/)
console.log('PASS alpha/beta, reversed loads, seams, nested rotation, rejected edits, flat tile ownership;',cells,'floor cells across -32')
