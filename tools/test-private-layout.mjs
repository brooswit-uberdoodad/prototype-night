// Offline compiler + pure grid tests. No Unity editor, database or network.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {mkdtempSync, readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

const root = fileURLToPath(new URL('../',import.meta.url))
const engine = resolve(process.argv[2])
const work = mkdtempSync(join(resolve(process.argv[3]), 'layout-'))
const mono = process.env.UNITY_MONO + '/bin/mono'
const probe = join(work,'preview.exe')
const run = (cmd,args,env=process.env) => execFileSync(cmd,args,{cwd:root,env,encoding:'utf8',stdio:['ignore','pipe','pipe']})
const require = createRequire(import.meta.url)
run(mono,[process.env.UNITY_MONO+'/lib/mono/4.5/mcs.exe','-out:'+probe,
  'Packages/com.brooswit.staticvoid/Runtime/SeededDungeonGenerator.cs','tools/TestPrivateLayout.cs'])
const env = {...process.env,PROTOTYPE_NIGHT_CHANNEL:'private-lan'}
delete env.PROTOTYPE_NIGHT_PRIVATE_LAYOUT
const variant = {...env,PROTOTYPE_NIGHT_PRIVATE_LAYOUT:'split-gallery'}
for (const bad of [{...variant,PROTOTYPE_NIGHT_CHANNEL:'private-solo'},
                   {...variant,PROTOTYPE_NIGHT_CHANNEL:'staging'},
                   {...variant,PROTOTYPE_NIGHT_PRIVATE_LAYOUT:'unknown'}]) {
  assert.throws(()=>run(process.execPath,['tools/build-hosted.mjs',engine,join(work,'reject')],bad),
                /Unknown or incompatible private dungeon layout/)
}
for (const gallery of [false,true]) {
  const out = join(work,gallery?'gallery':'original')
  run(process.execPath,['tools/build-hosted.mjs',engine,out],gallery?variant:env)
  const grid = require(join(out,'grid-check/grid.js'))
  const seed = gallery?20262426:20261214
  assert.equal(grid.seed,seed)
  if (!gallery) {
    const hash = file => createHash('sha256').update(readFileSync(join(out,file))).digest('hex')
    assert.equal(hash('src/layout.ts'),'8fd1dd85223b2f72923f0e312ee3581a4abd4c56177b1332824a0b951cfab8c7')
    assert.equal(hash('dist/bundle.js'),'a365df6cd881e33daf6cee49fb98fa6bc68603647e460d026db06165aa9d6de6')
  }
  run(process.execPath,[join(env.STATIC_VOID_SDK_ROOT,'typescript/bin/tsc'),'--skipLibCheck','--target','es2020',
    '--module','commonjs','--outDir',join(out,'rules-check'),join(out,'src/rules.ts')])
  const rules = require(join(out,'rules-check/rules.js'))
  const [start,...rows] = run(mono,[probe,String(seed)]).trim().split(/\r?\n/)
  assert.equal(start,gallery?'9,11,1,0':'11,12,0,-1')
  assert.deepEqual(grid.spawn,gallery?{x:9,y:11}:{x:7,y:5})
  const actor = {roomId:'alpha',...grid.spawn}
  const enemy = grid.step(actor,1,0)
  assert(enemy && grid.safe(enemy.x,enemy.y))
  assert.deepEqual(rules.initialEntity(grid.spawn),{...enemy,health:3})
  const requester = gallery?{x:16,y:7}:{x:16,y:5}
  assert(grid.safe(requester.x,requester.y))
  const next = rules.nextEntity(grid.spawn,requester,[requester],0)
  assert(grid.safe(next.x,next.y))
  assert.equal(next.health,gallery?4:5)
  assert.deepEqual(grid.availableStart('alpha',[actor],undefined,enemy),{x:actor.x,y:actor.y-1})
  assert.deepEqual(grid.availableStart('beta',[actor],undefined,enemy),grid.spawn)
  let floor = 0
  for (let y=-1;y<=24;y++) for (let x=-1;x<=24;x++) {
    assert.equal(grid.safe(x,y),rows[y+1][x+1]==='.')
    if (grid.safe(x,y)) {
      assert(x>0 && x<23 && y>0 && y<23)
      floor++
    }
  }
  const seen = new Set(), queue = [grid.spawn]
  for (const p of queue) {
    const key = p.x+','+p.y
    if (seen.has(key)) continue
    seen.add(key)
    for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const next = grid.step(p,dx,dy)
      if (next) queue.push(next)
    }
  }
  assert.equal(seen.size,floor)
  if (gallery) {
    // Reach the far gallery by either the direct passage or the northern loop.
    for (let x=9;x<=19;x++) assert(grid.safe(x,11)&&grid.safe(x,17))
    for (let y=11;y<=17;y++) assert(grid.safe(9,y)&&grid.safe(19,y))
    assert(!grid.safe(14,14))
  }
  console.log('PASS',seed,'floor',floor,'preview',start,'hosted',grid.spawn)
}
console.log('PASS private-only selection; compiler outputs:',work)
