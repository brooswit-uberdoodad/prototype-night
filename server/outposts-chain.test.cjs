// Verify that independent road roots have no hall connector, beyond the first two outposts.
// Run with node server/outposts-chain.test.cjs ENGINE_CHECKOUT
'use strict'
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path')
const [, , engine] = process.argv, game = path.join(__dirname, '..')
assert(engine, 'usage: node server/outposts-chain.test.cjs ENGINE_CHECKOUT')
const world = path.resolve(engine, 'network/world'), ts = require(path.join(world, 'node_modules/typescript'))
const lock = JSON.parse(fs.readFileSync(path.join(game, 'staging/static-void-package.lock.json'), 'utf8')), file = path.join(game, lock.world)
const pack = JSON.parse(fs.readFileSync(file, 'utf8')), {towns} = pack
function build(from) {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-natural-')); process.on('exit', () => fs.rmSync(out, {recursive: true, force: true}))
  require(path.join(world, 'stage.cjs')).stage(out, {rules: path.join(game, lock.rules), world: from, catalog: path.join(game, lock.tiles)})
  const program = ts.createProgram(['survey', 'walk', 'nav', 'support', 'grades', 'seeking', 'streets', 'masonry', 'towns', 'country'].map(f => out + '/src/' + f + '.ts'),
    {strict: true, skipLibCheck: true, target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, outDir: out + '/check'})
  assert.equal(ts.getPreEmitDiagnostics(program).length, 0); program.emit()
  return {out, load: name => require(out + '/check/' + name + '.js')}
}
const now = build(file), c = now.load('country'), survey = now.load('survey'), {findPath} = now.load('nav'), streets = now.load('streets'), {townsOf} = survey


// Actual game pack and terrain, with a distant tactical goal. No road assets are placed
// between the roots; build one local road and building at each qualifying foothold.
const rule = towns.outposts, {ranged} = now.load('outposts'), off = (a,b) => Math.hypot(a.x-b.x,a.z-b.z)
assert.equal(rule.most, 24)
let success = false
for (const number of towns.natural.seeds) {
  const seed = survey.seedAs(number, true), raw = townsOf(seed)
  const ground = (x,z) => c.groundAt('alpha',seed,x,z)
  const halls = raw.map(t => c.hallFor('alpha', seed,t))
  if (halls.some(h => !h)) continue
  for (const [i, bare] of raw.entries()) {
    const hall = halls[i], initial = c.settle('alpha',seed,bare,[hall])
    const rows = [hall], built = new Map(), posts = halls.map((h,k) => ({faction:raw[k].name,x:h.x,z:h.z,door:{x:h.doorX,z:h.doorZ},hall:true,stands:true}))
    const home = posts[i], length = Math.hypot(home.x,home.z)||1
    const rival = {x:Math.round(home.x+700*home.x/length),z:Math.round(home.z+700*home.z/length)}
    const notes = []
    for(let j=0;j<4;j++) {
      const here = c.withOutposts(initial,rows, n => built.get(n),ground), all = raw.map((t,k) => k===i ? here : c.withOutposts(c.settle('alpha',seed,t,[halls[k]]), [halls[k]], () => undefined,ground))
      const box = ranged(rule,posts.filter(p=>p.faction===bare.name),[])
      for(let at=0;at>=0;) at=c.surveyed('alpha',seed,box,at,1000)
      const chosen = c.chooseOutpost('alpha',seed,here,posts,[],c.landFor('alpha',seed,here,all),[rival])
      if (!chosen) break
      const {row,raised,site} = chosen
      assert.equal(row.n,j)
      assert(posts.every(p=>off(p,row)>=rule.apart), 'spacing includes every faction')
      assert(posts.filter(p=>p.faction===bare.name).some(p=>off(p,row)<=rule.far), 'in reach of a standing ally')
      assert(!here.paved?.(row.doorX,row.doorZ),'no existing road at new outpost door')
      assert.deepEqual(c.unpackWay(row.way), [{x:row.doorX,z:row.doorZ}], 'no connecting road saved')
      assert(site.way.length>1 && site.way.length<=rule.walk, 'worker can reach over open unpaved ground')
      rows.push(row); posts.push({faction:bare.name,x:row.x,z:row.z,door:{x:row.doorX,z:row.doorZ},stands:true})
      const feet = new Map()
      for(const cube of raised.cubes){const k=cube.x+','+cube.z, old=feet.get(k); if(!old||old.y>cube.y)feet.set(k,cube)}
      built.set(c.hallAt(row.n),[...feet.values()])
      let wide = c.withOutposts(initial,rows,n=>built.get(n),ground), root=c.rootAt('alpha',seed,wide,c.outpostsOf(wide).at(-1))
      assert.equal(root.n,row.n); assert.equal(root.starts.length,1,'a new outpost has one start at its own door')
      assert.deepEqual(root.door,{x:row.doorX,z:row.doorZ})
      for(let at=0;at>=0;)at=c.surveyed('alpha',seed,root.box,at,1000)
      let lots
      for(const name of rule.grows.order) if(lots=c.chooseLot('alpha',seed,wide,all.map(t=>t.name===bare.name?wide:t),root,name))break
      if(lots) {
        assert(lots.every(l=>l.post===row.n)); assert.equal(lots.at(-2).name,'path')
        const roads = new Set(lots.filter(l=>streets.isStreet(l.name)).flatMap(l=>streets.rowsOf(c.pieceOf(l)).flat()).map(p=>p.x+','+p.z))
        assert(roads.has(row.doorX+','+row.doorZ),'local road starts at door')
        assert(!roads.has(hall.doorX+','+hall.doorZ),'local road does not connect to hall')
        rows.push(...lots)
        notes.push({n:row.n, distance:Math.round(off(home,row)),localBuilding:lots.at(-1).name})
      } else notes.push({n:row.n,distance:Math.round(off(home,row)),localBuilding:null})
    }
    console.log(number,bare.name,JSON.stringify(notes))
    if(notes.length>=3 && notes.some(n=>n.distance>rule.far) && notes.filter(n=>n.localBuilding).length>=2){success=true;break}
  }
  if(success)break
}
assert(success,'game terrain permits more than two chained outposts, independent roots and local buildings')
console.log('PASS actual game terrain: >2 independent outposts with local roads and buildings')
