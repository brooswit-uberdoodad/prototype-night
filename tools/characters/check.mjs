// node tools/characters/check.mjs [path]
// Checks Prototype Night's character set (Assets/Resources/PrototypeNightCharacters.json,
// written by tools/characters/build.py) against the engine's format: every
// reference resolves, every model's layers are a full box, every world character
// (spawned NPCs included) matches the base rig, every spawn-list creature has a
// kind, and the boots swap both feet on every rig that has feet and nothing else.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

const path = process.argv[2] ?? fileURLToPath(new URL('../../Assets/Resources/PrototypeNightCharacters.json', import.meta.url))
const set = JSON.parse(readFileSync(path, 'utf8'))
assert.equal(set.format, 1, 'format 1')
assert(set.voxel > 0, 'voxel size')

const byId = (list, key, what) => {
  const map = new Map()
  for (const x of list ?? []) {
    assert(x[key], `${what} without ${key}`)
    assert(!map.has(x[key]), `duplicate ${what} ${x[key]}`)
    map.set(x[key], x)
  }
  return map
}
const models = byId(set.models, 'id', 'model')
const rigs = byId(set.rigs, 'id', 'rig')
const clips = byId(set.clips, 'name', 'clip')
const items = byId(set.items, 'id', 'item')
const kinds = byId(set.kinds, 'kind', 'kind')
const model = id => { assert(id === '' || models.has(id), `unknown model ${id}`) }

for (const m of models.values()) {
  assert.equal(m.pivot?.length, 3, `${m.id} pivot`)
  const colors = new Set(m.palette.map(p => { assert.match(p, /^.=#[0-9a-f]{6}$/i, `${m.id} palette ${p}`); return p[0] }))
  const width = m.layers[0].split('/')[0].length, depth = m.layers[0].split('/').length
  let solid = 0
  for (const layer of m.layers) {
    const rows = layer.split('/')
    assert.equal(rows.length, depth, `${m.id} depth`)
    for (const row of rows) {
      assert.equal(row.length, width, `${m.id} width`)
      for (const ch of row) if (ch !== '.' && ch !== ' ') { assert(colors.has(ch), `${m.id} colour ${ch}`); solid++ }
    }
  }
  assert(solid > 0, `${m.id} is empty`)
}

for (const rig of rigs.values()) {
  const bones = byId(rig.bones, 'name', `${rig.id} bone`)
  for (const b of bones.values()) {
    assert(!b.parent || bones.has(b.parent), `${rig.id} bone ${b.name} parent ${b.parent}`)
    assert.equal(b.pivot.length, 3, `${rig.id} bone ${b.name} pivot`)
  }
  for (const p of byId(rig.parts, 'name', `${rig.id} part`).values()) {
    assert(bones.has(p.bone), `${rig.id} part ${p.name} bone`)
    model(p.model)
  }
  for (const s of byId(rig.sockets, 'name', `${rig.id} socket`).values()) assert(bones.has(s.bone), `${rig.id} socket ${s.name} bone`)
  for (const s of rig.states ?? []) {
    const clip = clips.get(s.clip)
    assert(clip, `${rig.id} state ${s.state} clip ${s.clip}`)
    for (const t of clip.tracks) {
      assert(bones.has(t.bone), `${rig.id} plays ${clip.name} on missing bone ${t.bone}`)
      if (t.rotations) assert.equal(t.rotations.length, t.times.length * 3, `${clip.name} ${t.bone} rotations`)
      if (t.positions) assert.equal(t.positions.length, t.times.length * 3, `${clip.name} ${t.bone} positions`)
      for (let i = 1; i < t.times.length; i++) assert(t.times[i] > t.times[i - 1], `${clip.name} ${t.bone} times`)
      assert(t.times.at(-1) <= clip.length + 1e-6, `${clip.name} ${t.bone} past the clip's length`)
    }
  }
}

// Swings mark where their cut ends, so a timed swing plays only the cut over
// the weapon's short active time and the rest over the recovery.
for (const name of ['attack', 'swing_rl', 'swing_lr', 'view.swing_rl', 'view.swing_lr', 'mossback.counter']) {
  const c = clips.get(name)
  assert(c && c.active > 0 && c.active < c.length, `${name} marks where its cut ends`)
}

const partNames = new Set([...rigs.values()].flatMap(r => r.parts.map(p => p.name)))
const socketNames = new Set([...rigs.values()].flatMap(r => r.sockets.map(s => s.name)))
for (const item of items.values()) {
  for (const swap of item.parts ?? []) { assert(partNames.has(swap.part), `${item.id} swaps unknown part ${swap.part}`); model(swap.model) }
  if (item.held) model(item.held)
  for (const s of [item.socket, item.offSocket, item.holster, item.holsterOff]) assert(!s || socketNames.has(s), `${item.id} socket ${s}`)
}
// Ignore colour: faction gear must read as a different cut even in silhouette.
const silhouette = id => {
  const out = new Set()
  const mesh = models.get(id)
  assert(mesh, `missing faction mesh ${id}`)
  mesh.layers.forEach((layer, y) => layer.split('/').forEach((row, z) => {
    Array.from(row).forEach((ch, x) => {
      if (ch !== '.') out.add(`${x - mesh.pivot[0]},${y - mesh.pivot[1]},${z - mesh.pivot[2]}`)
    })
  }))
  return out
}
const factions = ['ember', 'tide', 'briar', 'dusk'], pairs = factions.flatMap((a, i) => factions.slice(0, i).map(b => [b, a]))
for (const piece of ['torso', 'helm_expedition']) for (const [a, b] of pairs) {
  const one = silhouette(`${a}_${piece}`), other = silhouette(`${b}_${piece}`)
  assert([...one].some(v => !other.has(v)) && [...other].some(v => !one.has(v)), `${a}'s and ${b}'s ${piece} are a palette swap`)
}
for (const piece of ['head', 'torso']) for (const [a, b] of pairs) {
  const one = silhouette(`${a}_folk_${piece}`), other = silhouette(`${b}_folk_${piece}`)
  assert([...one].some(v => !other.has(v)) && [...other].some(v => !one.has(v)), `${a}'s and ${b}'s civilian ${piece} are a palette swap`)
}
for (const faction of factions) {
  const helmet = items.get(`${faction}_helmet`)
  assert.notEqual(helmet.held, helmet.parts[0].model, 'standalone helmet must not use the fitted head')
  const shell = models.get(helmet.held)
  assert(shell.layers.every(layer => !/[sS123ehV]/.test(layer)), 'standalone helmet contains face voxels')
}
for (const k of kinds.values()) {
  assert(rigs.has(k.rig), `kind ${k.kind} rig ${k.rig}`)
  for (const id of [...(k.worn ?? []), k.mainHand, k.offHand]) assert(!id || items.has(id), `kind ${k.kind} item ${id}`)
}
for (const kind of ['player', 'creature', 'viewmodel']) assert(kinds.has(kind), `kind ${kind}`)

// Spawned NPCs: every creature a spawn list names has its own kind
// ('npc:<creature>', what the engine draws it with), and the default 'npc'
// kind covers anything else. NPC kinds are world characters, so the base-rig
// check below holds them to the same skeleton as the player.
const worldPack = JSON.parse(readFileSync(new URL('../../server/world.json', import.meta.url), 'utf8'))
assert(kinds.has('npc'), 'default npc kind')
for (const [list, spawns] of Object.entries(worldPack.spawnLists ?? {}))
  for (const entry of spawns.entries ?? []) assert(kinds.has(`npc:${entry.creature}`), `spawn list ${list} creature ${entry.creature} has no npc kind`)
// Rival towns: everyone a town trains has a kind, dressed so that no two towns
// share a coat, and holds the weapon the server fights with.
const coats = new Map()
assert.deepEqual(worldPack.towns.towns.map(t => t.name), factions, 'four rival towns')
for (const town of worldPack.towns.towns) for (const unit of town.units) {
  const kind = kinds.get(`npc:${unit.creature}`)
  assert(kind, `${town.name} trains ${unit.creature}, which has no npc kind`)
  assert.equal(kind.mainHand ?? '', unit.equipment, `${unit.creature} shows the weapon it fights with`)
  if (unit.role === 'folk') { // clothing belongs to the base rig, never loot.
    assert(!unit.gear && !kind.mainHand && !kind.offHand && !kind.worn.length, `${unit.creature} has no equipment`)
    assert.equal(kind.rig, `${town.name}_folk`, 'distinct civilian rig')
    const torso = rigs.get(kind.rig).parts.find(p => p.name === 'torso')?.model
    assert.equal(torso, `${town.name}_folk_torso`, 'civilian clothing is part of the rig')
    continue
  }
  const coat = kind.worn.flatMap(id => items.get(id).parts).find(p => p.part === 'torso')?.model
  assert(coat, `${unit.creature} wears no coat of its town's`)
  // A knight's plate is the same everywhere: the helmet over it says whose they are.
  const plated = kind.worn.includes('plate'), clothes = plated ? `${town.name}_helmet` : `${town.name}_coat`
  if (plated) assert(kind.worn.includes(clothes), `${unit.creature} wears its town's helmet over the plate`)
  else {
    assert((coats.get(coat) ?? town.name) === town.name, `${unit.creature} wears ${coats.get(coat)}'s coat`)
    coats.set(coat, town.name)
  }
  // What it really carries (gear, sets of slot: item) is drawn from these same
  // items, on it and on the ground after it falls; the kind is the usual set.
  // Who comes with the town is given `gear`; everybody after is fitted out from what it made (`kit`), the same sets.
  assert(unit.kit?.length, `${unit.creature} carries real gear`)
  if (unit.gear) assert.deepEqual(new Set(unit.gear.map(set => JSON.stringify(set))), new Set(unit.kit.map(set => JSON.stringify(set))), `${unit.creature}'s gear is what the town can make`)
  for (const set of unit.kit) {
    for (const id of Object.values(set)) assert(items.has(id), `${unit.creature} carries ${id}, which has no art`)
    assert(Object.values(set).includes(clothes), `every ${unit.creature} wears its town's ${plated ? 'helmet' : 'coat'}`)
  }
  assert.deepEqual(Object.values(unit.kit[0]).sort(), [...kind.worn, kind.mainHand, kind.offHand].filter(Boolean).sort(), `${unit.creature}'s first set is how its kind looks`)
}
// Those a town's casters call up and its healers raise have a body of their own and nothing on it or in
// its hands: what the server gives them to fight with is their fists.
const summoned = new Set()
for (const town of worldPack.towns.towns) for (const unit of town.called ?? []) {
  const kind = kinds.get(`npc:${unit.creature}`)
  assert(kind, `${town.name} calls ${unit.creature}, which has no npc kind`)
  assert(!kind.mainHand && !kind.offHand && !kind.worn?.length, `${unit.creature} shows gear it doesn't have`)
  for (const p of rigs.get(kind.rig).parts) if (p.model) {
    assert(!summoned.has(p.model), `${unit.creature} shares ${p.model} with another`)
    summoned.add(p.model)
  }
}
assert.equal(summoned.size, 28 * factions.length, 'each town calls one creature and raises another, each with a body of its own')
for (const k of kinds.values()) if (k.kind.startsWith('npc')) assert(k.rig !== 'viewmodel', `${k.kind} uses the first-person rig`)

// One base rig: every character in the world (not the first-person arms)
// shares the same skeleton, part slots, sockets and core state names.
// Clips and optional states may be authored per rig.
const shape = rig => JSON.stringify({
  bones: rig.bones.map(b => [b.name, b.parent]),
  parts: rig.parts.map(p => [p.name, p.bone]),
  sockets: rig.sockets.map(s => [s.name, s.bone, s.rotation]),
  states: rig.states.map(s => s.state).filter(s => s !== 'windup'),
})
const world = [...kinds.values()].filter(k => k.kind !== 'viewmodel' && !k.kind.startsWith('ridable:')).map(k => rigs.get(k.rig))
for (const rig of world) assert.equal(shape(rig), shape(world[0]), `${rig.id} drifts from the base rig`)

// Worker silhouettes may change, but never their skeleton, sockets, clip
// contract or existing equipped item IDs. Their default visuals do not act as
// inventory items; real helmets/boots still override them.
const human = rigs.get('humanoid')
for (const name of factions) {
  const k = kinds.get('npc:'+name+'-worker')
  const rig = rigs.get(k.rig)
  assert.deepEqual(rig.bones, human.bones)
  assert.deepEqual(rig.sockets, human.sockets)
  assert.deepEqual(rig.states, human.states)
  assert.equal(rig.parts.find(p=>p.name==='head').model, name+'_worker_head')
  const head = models.get(name+'_worker_head')
  assert.equal(head.layers.length, 9)
  assert.equal(head.pivot[0]-1,models.get('head').pivot[0])
  assert.equal(head.pivot[2]-1,models.get('head').pivot[2])
}
for (const [a, b] of pairs) assert.notDeepEqual(models.get(a + '_worker_head').layers, models.get(b + '_worker_head').layers, 'distinct worker silhouettes')

// The shield is a plate with a +Y face. In camera space the forearm is pitched
// forward; its shield-only grip must counter that so the plate faces +Z.
for (const side of ['r', 'l']) {
  const shield = items.get('shield')
  const target = side === 'r' ? shield.socket : shield.offSocket
  const fps = rigs.get('viewmodel')
  const hand = fps.sockets.find(s => s.name === target)
  assert.equal(hand.bone, `hand.${side}`)
  const forearm = fps.bones.find(b => b.name === `forearm.${side}`)
  for (const clip of ['view.idle', 'view.walk']) {
    const pitch = clips.get(clip).tracks.find(t => t.bone === forearm.name).rotations.filter((_, i) => i % 3 === 0)
    for (const animated of pitch)
      assert(Math.sin((forearm.rest[0] + hand.rotation[0] + animated) * Math.PI / 180) > .95,
        `the first-person shield should face forward during ${clip}`)
  }
  const third = rigs.get(kinds.get('player').rig).sockets
  const old = third.find(s => s.name === `grip.${side}`)
  const equipped = third.find(s => s.name === target)
  assert.deepEqual({...equipped, name: old.name}, old, 'the third-person pose stays as it was')
}

// The worker's handaxe is turned around its own haft. The cutting edge
// now sits at positive local Z, opposite the old rear-facing edge.
const axe = models.get('handaxe')
const depth = axe.layers[0].split('/').length
assert(axe.pivot[2] < depth / 2, 'axe grip stays on the haft, away from the outward edge')
assert(axe.layers.some(layer => layer.split('/').at(-1).includes('M')), 'axe edge faces outward')
// A staff is asymmetric unlike a bow: its +Y crown must be upright in
// bowReady. The staff-only socket turns 180 degrees around the same hand
// grip, preserving bow, sling, wand, and the holstered staff pose.
assert.equal(items.get('staff').socket, 'staff.l')
for (const rig of rigs.values()) if (rig.sockets.length) {
  const staff = rig.sockets.find(s => s.name === 'staff.l')
  const bow = rig.sockets.find(s => s.name === 'bow.l')
  assert.equal(staff.bone, bow.bone)
  assert.deepEqual(staff.offset, bow.offset)
  assert.equal(staff.rotation[0] - bow.rotation[0], 180)
  // A crossbow is held by the same hand, its stock ahead and its bow level.
  const crossbow = rig.sockets.find(s => s.name === 'crossbow.l')
  assert.deepEqual({...crossbow, name:bow.name, rotation:bow.rotation}, bow)
  assert.deepEqual(crossbow.rotation, [0, 0, 180])
}
assert.equal(items.get('crossbow').socket, 'crossbow.l')
assert.equal(items.get('scattergun').socket, 'crossbow.l')

// What there is to ride (ridables.py): a rig for each kind with nobody up, that
// stands, goes, is hurt and falls; one with a weapon winds up and looses it too,
// and the cup's stone is out of sight while the server's is in the air.
for (const [name, {weapon}] of Object.entries(worldPack.ridables.kinds)) {
  const kind = kinds.get(`ridable:${name}`), rig = rigs.get(kind?.rig)
  assert(rig, `${name} has no rig`)
  assert(!kind.mainHand && !kind.worn && !rig.sockets.length, `${name} wears and holds nothing`)
  for (const state of ['idle', 'walk', 'run', 'hurt', 'death', ...weapon ? ['windup', 'shoot'] : []]) {
    const clip = clips.get(rig.states.find(s => s.state === state)?.clip)
    assert(clip, `${name} has no ${state} clip`)
    assert(clip.tracks.some(t => rig.bones.some(b => b.name === t.bone)), `${name}'s ${state} moves none of its bones`)
  }
}
{
  const end = (clip, bone) => clips.get(clip).tracks.find(t => t.bone === bone)
  for (const bone of ['arm', 'stone', 'drum']) for (const field of ['rotations', 'positions']) {
    const drawn = end('catapult.draw', bone)[field], loosed = end('catapult.loose', bone)[field]
    if (drawn) assert.deepEqual(drawn.slice(-3), loosed.slice(0, 3), `the catapult looses from where it was wound down: ${bone}`)
  }
  const stone = end('catapult.loose', 'stone'), heights = stone.times.map((_, i) => stone.positions[3 * i + 1])
  assert(heights.some((y, i) => stone.times[i] > .1 && stone.times[i] < .2 && y < -5), 'the thrown stone stays in the cup')
}
// A town's rider and its own beast are one rig, and off it a person.
for (const town of factions) {
  const pair = kinds.get(`npc:${town}-rider+${town}-steed`), foot = kinds.get(`npc:${town}-rider`), beast = rigs.get(`${town}_steed`)
  assert.equal(pair?.rig, `${town}_rider`, `${town}'s rider is up on its beast`)
  assert.deepEqual([foot.rig, foot.worn, foot.mainHand], [`${town}_worker`, pair.worn, pair.mainHand], `${town}'s rider on foot is dressed the same`)
  for (const slot of ['leg.lower.l', 'leg.lower.r', 'foot.l', 'foot.r']) {
    const model = rig => rig.parts.find(p => p.name === slot).model
    assert.equal(model(beast), model(rigs.get(pair.rig)), `${town}'s beast walks on the legs it has with somebody up`)
  }
}

// The boots acceptance check: each pair replaces both feet and nothing else.
for (const id of ['boots_leather', 'boots_iron']) {
  const swaps = items.get(id).parts.map(p => p.part).sort()
  assert.deepEqual(swaps, ['foot.l', 'foot.r'], `${id} replaces exactly both feet`)
}
for (const kind of ['player', 'creature']) {
  const parts = rigs.get(kinds.get(kind).rig).parts.map(p => p.name)
  assert(parts.includes('foot.l') && parts.includes('foot.r'), `${kind} rig has both feet`)
}
// Combat: the player and the creature play each hit reaction, the player its
// raised shield, Bash moves and both swing directions, and the first-person
// arms sweep the view itself across a confirmed swing.
const stateOf = (kind, state) => rigs.get(kinds.get(kind).rig).states.find(s => s.state === state)
const creatureTell = clips.get(stateOf('creature', 'windup')?.clip)
const creatureStrike = clips.get(stateOf('creature', 'attack')?.clip)
assert.equal(creatureTell?.name, 'mossback.windup')
assert.equal(creatureStrike?.name, 'mossback.counter')
assert.equal(stateOf('player', 'attack')?.clip, 'attack')
assert.equal(stateOf('viewmodel', 'attack')?.clip, 'view.attack')
assert(!stateOf('player', 'windup') && !stateOf('viewmodel', 'windup'))
for (const t of creatureTell.tracks) {
  const strike = creatureStrike.tracks.find(s => s.bone === t.bone)
  assert.deepEqual(t.rotations.slice(-3), strike?.rotations.slice(0, 3), `counter continuity at ${t.bone}`)
}
const pose = (clip, bone) => clip.tracks.find(t => t.bone === bone).rotations.slice(-3)
assert(pose(creatureTell, 'spine')[0] > 15 && pose(creatureTell, 'arm.r')[2] > 45
  && pose(creatureTell, 'forearm.r')[0] < -75, 'wind-up leans in and cocks one fist')
for (const state of ['flinch', 'stagger', 'knockdown']) for (const kind of ['player', 'creature'])
  assert(stateOf(kind, state), `${kind} has no ${state} clip`)
for (const state of ['block', 'bash', 'kick', 'swing_rl', 'swing_lr']) assert(stateOf('player', state), `player has no ${state} clip`)
for (const state of ['swing_rl', 'swing_lr']) assert(stateOf('viewmodel', state), `viewmodel has no ${state} clip`)
const view = rigs.get(kinds.get('viewmodel').rig)
// Using a quick slot's item: every person and the first-person arms have a socket for it
// and all four motions, each with its moment of use, and a person's ends at rest.
for (const rig of rigs.values()) if (rig.sockets.length) {
  assert(rig.sockets.some(s => s.name === 'use.l'), `${rig.id} has nowhere to show an item in use`)
  for (const state of ['useDrink', 'useRead', 'useThrow', 'usePlace']) {
    const clip = clips.get(rig.states.find(s => s.state === state)?.clip)
    assert(clip && !clip.loop && clip.active > 0 && clip.active < clip.length, `${rig.id} ${state}`)
    assert(clip.tracks.some(t => t.bone === 'hand.l') && !clip.tracks.some(t => t.bone.endsWith('.r')), `${rig.id} ${state} is the off hand's`)
    if (rig.id !== 'viewmodel') for (const t of clip.tracks) assert.deepEqual([...t.rotations.slice(0, 3), ...t.rotations.slice(-3)], [0, 0, 0, 0, 0, 0], `${state} ${t.bone} starts and ends at rest`)
  }
}
for (const m of models.values()) assert(m.voxel === undefined || m.voxel > 0, `model ${m.id} voxel size`)
assert(view.bones.some(b => b.name === view.swingBone), 'the viewmodel sweeps one of its own bones')
// The block clip poses only the arms, so a raised shield never stops the legs.
for (const t of clips.get(stateOf('player', 'block').clip).tracks) assert(/^(arm|forearm|hand)\./.test(t.bone), `block poses ${t.bone}`)
// Every item a hand can hold shows in the hand: a sword, axe, mace, club and shield look different.
const held = ['sword', 'knife', 'katana', 'greatsword', 'handaxe', 'battleaxe', 'mace', 'club', 'shield', 'bow', 'longbow', 'crossbow', 'scattergun', 'staff', 'wand', 'greatstaff', 'greatwand', 'sling']
for (const id of held) assert(items.get(id)?.held, `${id} has no held model`)
// The militia's club is all wood: nothing on it is drawn in a metal's colour.
assert(!/[mMiIJU]/.test(models.get('club').layers.join('')), 'metal on the wooden club')
// Each town's defenders have a look of their own before the towns train them:
// militia with a club in cloth, guards with a sword, a shield and a helmet.
for (const town of worldPack.towns.towns) {
  const militia = kinds.get(`npc:${town.name}-militia`), guard = kinds.get(`npc:${town.name}-guard`)
  assert(militia?.mainHand === 'club' && !militia.offHand && !militia.worn.includes(`${town.name}_helmet`), `${town.name}'s militia`)
  assert(guard?.mainHand === 'sword' && guard.offHand === 'shield' && guard.worn.includes(`${town.name}_helmet`), `${town.name}'s guards`)
  for (const [role, kind] of [['militia', militia], ['guard', guard]]) {
    const rig = rigs.get(kind.rig)
    assert.equal(rig.id, town.name+'_'+role)
    assert.deepEqual(rig.bones, human.bones)
    assert.deepEqual(rig.sockets, human.sockets)
    assert.deepEqual(rig.states, human.states)
    for (const slot of ['head', 'hand.l', 'hand.r', 'leg.lower.l', 'leg.lower.r', 'leg.upper.l', 'leg.upper.r']) {
      assert(rig.parts.find(p=>p.name===slot).model.startsWith(rig.id+'_'), rig.id+' distinct '+slot)
    }
  }
}
// And their Rogues: hooded, a knife in each hand.
for (const town of worldPack.towns.towns) {
  const kind = kinds.get(`npc:${town.name}-rogue`), rig = rigs.get(kind?.rig)
  assert(kind?.mainHand === 'knife' && kind.offHand === 'knife' && kind.worn.includes(`${town.name}_coat`) && !kind.worn.includes(`${town.name}_helmet`), `${town.name}'s Rogue`)
  assert.equal(rig.id, town.name + '_rogue')
  assert.deepEqual([rig.bones, rig.sockets, rig.states], [human.bones, human.sockets, human.states])
  for (const slot of ['head', 'hand.l', 'hand.r', 'leg.lower.l', 'leg.lower.r', 'leg.upper.l', 'leg.upper.r'])
    assert(rig.parts.find(p => p.name === slot).model.startsWith(rig.id + '_'), rig.id + ' distinct ' + slot)
}
assert.equal(new Set(held.map(id => items.get(id).held)).size, held.length, 'two held items share a model')
// What goes in a quick slot or works while worn (tools/characters/usables.py): each has art, thinnest
// front to back so its picture shows its face, and no two are one shape in another colour.
const gameItems = JSON.parse(readFileSync(new URL('../../Assets/Resources/PrototypeNightItems.json', import.meta.url), 'utf8')).items
const usables = gameItems.filter(i => i.kind)
const shapes = new Map()
for (const {id} of usables) {
  const look = items.get(id)
  assert(look?.held, `${id} has no art`)
  const mesh = models.get(look.held), rows = mesh.layers[0].split('/')
  assert(rows.length <= rows[0].length && rows.length <= mesh.layers.length, `${id} is deeper than it is wide or tall`)
  const outline = mesh.layers.join('|').replace(/[^./|]/g, '#')
  assert(!shapes.has(outline), `${id} is ${shapes.get(outline)} in another colour: give it a number in AGAIN (usables.py)`)
  shapes.set(outline, id)
}
const drawn = new Set(usables.map(i => `use_${i.id}`))
for (const id of models.keys()) assert(!id.startsWith('use_') || drawn.has(id), `${id} is art for an item the game doesn't have`)
console.log(`PASS character set: ${models.size} models, ${rigs.size} rigs, ${clips.size} clips, ${items.size} items`)
