// Prototype Night's rules for the Static Void world server. Built in with
// STATIC_VOID_RULES=/abs/path/server/rules.ts (see network/world/build.sh).
// Kept small on purpose: one creature, a sword and a bow, enough to exercise
// the engine's combat path, plus a few items on the ground to pick up, wear and
// wield. Cells are world cells: x east, z north.
export type Cell = {x:number, z:number};
export interface Ground { walkable(x:number, z:number):boolean }
export type Hit = number | {health:number, cooldownMicros:bigint};

export const turnMicros = 1_000_000n;
export const initialPlayerHealth = 3;
const creatureHealth = 3;

// Choice numbers the client sends with actionIntent. Weapons come only from
// the player's real weapon kits (items below): the old 1 sword / 2 bow
// loadout picks (1 to 4) are refused, so no weapon exists outside the kits and
// selecting an empty kit frees both hands. Q swaps kits; 1 to 4 are quick slots.
export const SWORD = 1, BOW = 2;           // retired loadout picks, refused
export const USE_SWORD = 3, USE_BOW = 4;   // retired equipment switches, refused
export const RECOVER = 10, NEXT = 11;      // stand up, or call the next creature
export const WORLD = 100;                  // move the whole room to the next seed's world

const adjacent = (a:Cell, b:Cell) => Math.abs(a.x-b.x) + Math.abs(a.z-b.z) === 1;

// The creature waits a few cells east of the start, on the first open cell.
export function initialEntity(origin:Cell, ground:Ground) {
  for (let x = origin.x + 3; x < origin.x + 16; x++)
    if (ground.walkable(x, origin.z)) return {x, z:origin.z, health:creatureHealth};
  return undefined;
}

// It hits back only when standing next to the player who struck it.
export function counterDamage(from:Cell, target:Cell, _ground:Ground) { return adjacent(from,target) ? 1 : 0; }

// One step toward the nearest player, along whichever axis is open.
export function entityStep(from:Cell, players:Cell[], ground:Ground):Cell|undefined {
  let target:Cell|undefined, best = Infinity;
  for (const p of players) {
    const d = Math.abs(p.x-from.x) + Math.abs(p.z-from.z);
    if (d < best) { best = d; target = p; }
  }
  if (!target || best <= 1) return undefined;
  const dx = Math.sign(target.x-from.x), dz = Math.sign(target.z-from.z);
  const steps = Math.abs(target.x-from.x) >= Math.abs(target.z-from.z)
    ? [{x:from.x+dx, z:from.z}, {x:from.x, z:from.z+dz}]
    : [{x:from.x, z:from.z+dz}, {x:from.x+dx, z:from.z}];
  for (const c of steps)
    if ((c.x !== from.x || c.z !== from.z) && ground.walkable(c.x, c.z)) return c;
  return undefined;
}

// No loadout weapons: a weapon in hand is always a drawn kit, which the engine
// counts as busy hands for mantling, ledges and climbing. kitsOnly makes the
// engine hold to that too: it never attacks or shoots with a player's loadout
// equipment, even one resumed from before the picks were retired. Hands with
// nothing in them punch (fists below).
export const kitsOnly = true;
export function validLoadout(_choice:number) { return false; }
export function selectEquipment(_loadout:number, _choice:number):string|undefined { return undefined; }
export function equipmentFor(_loadout:number, _player:Cell, _entity?:Cell) { return ''; }

// The equipment string is item ids separated by spaces, weapon first.
export const weapon = (equipment:string) => equipment.split(' ')[0] ?? '';
// A melee weapon: an item that swings under its own name (every one but the bows,
// the mender's staff, the weaver's wand, the siege sling and the catapult).
const melee = (held:string) => items[held]?.equipment === held && !(held in bows);

// The old one-cell attack (actionIntent). The client swings with the melee
// sweep (sweepHit below) instead; this stays for the engine's legacy path.
export function primaryAction(player:Cell & {equipment:string}, entity:Cell & {health:number}, _ground:Ground):Hit {
  const held = weapon(player.equipment);
  if (melee(held) && adjacent(player, entity))
    return {health:entity.health-1, cooldownMicros:500_000n};
  return entity.health;
}

// Bows don't swing: they release an arrow the server flies (Static Void's
// network/world/README.md, "shootIntent and projectile"). Speed and range in
// cells, gravity in cells per second squared. pierce N passes through N
// targets and stops at the next; solid ground and walls stop it anyway. The
// plain bow doesn't pierce; the longbow passes through one. The staff looses a
// mending light by the same rules: it flies straight, does no harm and gives the
// first hurt friend it meets `mends` health, never past what they had whole
// (network/world/README.md, "Healers"), and leaves a halo on the floor by them,
// which takes up to `takes` of what would hurt them or a friend within `radius`
// cells, until it fades or the healer leaves another ("Wards"). Whoever it mends goes
// unseen by their foes for `veils.seconds`, or until they strike or shoot ("Going
// unseen"). The wand looses an arcane bolt: slow to
// fly and slow to follow up, it hits harder than an arrow and bursts where it
// stops, which hurts whoever else it could have hit within `radius` cells with
// no wall between ("Casters"), and leaves a sigil on the floor there, which hurts
// whoever of them stays by it every so often until it fades or its caster leaves
// another ("What a shot leaves"), and an eye over it that shows its caster's side
// everybody within `reveals.radius` cells, unseen or not ("Seeing"). `kind` is what the client draws, and an NPC only
// trades its weapon for one of the same kind. The catapult lobs a heavy stone,
// once in a long while, that breaks walls (breaks, below); whoever is up on it
// draws it down for `windupMicros` first, for all to see ("Ridables"). The siege
// sling throws the same stone from the hands: no town trains anybody with one any
// more, and those that saved players carry still work. PLACEHOLDER numbers for John to tune.
// The crossbow's bolt is quicker, flatter and harder than an arrow, and has to be
// loaded first ("Loading"): a click loads it over `windupMicros`, at `loads` of
// their walk for whoever does, and the next one shoots. The Scattershot is loaded
// the same way and takes longer: its shot is several that do an arrow's harm each,
// spread round where it is aimed (scatter, "Scattering"), so it hits hardest up
// close and doesn't reach far. No weapon here ever runs out.
type Shot = {speed:number, range:number, gravity:number, damage:number, cooldownMicros:bigint, windupMicros?:bigint, loads?:number, pierce?:number, mends?:number,
  kind?:string, burst?:{radius:number, damage:number},
  leaves?:{kind:string, radius:number, damage:number, seconds:number, every:number},
  wards?:{kind:string, radius:number, seconds:number, takes:number},
  veils?:{kind:string, seconds:number}, reveals?:{kind:string, radius:number, seconds:number},
  scatter?:{count:number, spread:number}};
const bows: Record<string, Shot> = {
  bow:     {speed:24, range:16, gravity:6, damage:1, cooldownMicros:1_000_000n},
  longbow: {speed:30, range:24, gravity:4, damage:1, cooldownMicros:1_200_000n, pierce:1},
  crossbow: {speed:40, range:20, gravity:3, damage:2, windupMicros:2_100_000n, loads:0.4, cooldownMicros:300_000n},
  scattergun: {speed:36, range:9, gravity:3, damage:1, windupMicros:3_600_000n, loads:0.4, cooldownMicros:400_000n, scatter:{count:4, spread:12}},
  staff:   {speed:14, range:10, gravity:0, damage:0, cooldownMicros:1_500_000n, mends:1, wards:{kind:'halo', radius:1.6, seconds:4, takes:2}, veils:{kind:'veil', seconds:5}},
  wand:    {speed:13, range:14, gravity:0, damage:2, cooldownMicros:2_200_000n, kind:'arcane', burst:{radius:1.6, damage:1}, leaves:{kind:'sigil', radius:1.6, damage:1, seconds:4, every:2}, reveals:{kind:'eye', radius:9, seconds:5}},
  // What the masters of the chapel and the spire carry: the same spells, stronger.
  greatstaff: {speed:14, range:12, gravity:0, damage:0, cooldownMicros:1_500_000n, mends:2, wards:{kind:'halo', radius:1.6, seconds:4, takes:3}, veils:{kind:'veil', seconds:5}},
  greatwand: {speed:13, range:16, gravity:0, damage:3, cooldownMicros:2_200_000n, kind:'arcane', burst:{radius:1.6, damage:1}, leaves:{kind:'sigil', radius:1.6, damage:1, seconds:4, every:2}, reveals:{kind:'eye', radius:9, seconds:5}},
  sling:   {speed:16, range:24, gravity:11, damage:2, cooldownMicros:6_000_000n, kind:'stone', burst:{radius:1.4, damage:1}},
  catapult: {speed:16, range:24, gravity:11, damage:2, cooldownMicros:6_000_000n, windupMicros:1_200_000n, kind:'stone', burst:{radius:1.4, damage:1}},
};
// What a kind of shot does to a town's walls and houses (network/world/README.md,
// "Siege"): a catapult's or a siege sling's stone takes `blows` off each block within `burst`
// cells of where it lands, anybody's from a player and only the rival's from a
// town's pilot. No other shot breaks anything. PLACEHOLDER numbers for John to tune.
export const breaks = {stone: {blows:3, burst:0.9}};
export function projectile(player:Cell & {equipment:string}) {
  return bows[weapon(player.equipment)];
}

export function encounterRequest(choice:number) {
  if (choice === RECOVER) return 'recover' as const;
  if (choice === NEXT) return 'next' as const;
  if (choice === WORLD) return 'world' as const;
  return undefined;
}

// Items (Static Void's network/world/README.md, "Items and weapon kits"). The
// engine owns pick up, drop, slots and grip rules; this is only what exists.
// equipment is the name the rules see while the item is drawn in the main
// hand: each weapon's own id, so a confirmed swing names the item that swung. pierce N
// passes through N targets and stops at the next (Pierce 0 hits one); cleave
// widens the melee swing past the narrow front arc, 20 degrees each, without
// more reach or more hits. impact is the Impact a drawn weapon adds to every
// hit (raising the reaction odds, not the damage): the mace's +1. block marks
// what can be raised to block (the shield), which turns Bash into a shield
// bash. worth is how good an NPC thinks a weapon is when it looks for something
// better than what it holds (Static Void's network/world/README.md, "Items":
// it only trades up, and only between weapons that fight its own way), never a
// stat of the item. PLACEHOLDER order for John to tune.
// `price` is what a piece is worth in gold where towns trade in it, whole
// numbers from 4: the least a fence can still give something for.
// PLACEHOLDER numbers for John to tune.
type Hand = 'one' | 'versatile' | 'two' | 'off';
type Swing = {windupMicros:bigint, activeMicros:bigint, recoveryMicros:bigint};
type ItemDef = {slots?:string[], hand?:Hand, dual?:boolean, equipment?:string, twoHandedEquipment?:string,
  pierce?:number, cleave?:number, impact?:number, block?:boolean, swing?:Swing, drawMicros?:bigint, stowMicros?:bigint, worth?:number, price?:number};
// Melee swing timing (Static Void's network/world/README.md, "Telegraphed
// melee"): one press winds up for windupMicros where everyone can read it,
// the blade crosses the arc in activeMicros (a quick woosh, the same short
// cut for every weapon class) and recoveryMicros passes before the next
// wind-up may begin. Weight lives in the wind-up and recovery: light blades
// are quickest, one-handed weapons in the middle, two-handed weapons slowest.
// PLACEHOLDER numbers for John to tune; server/rules.test.mjs keeps the order.
const swing = (windupMs:number, activeMs:number, recoveryMs:number):Swing =>
  ({windupMicros:BigInt(windupMs * 1000), activeMicros:BigInt(activeMs * 1000), recoveryMicros:BigInt(recoveryMs * 1000)});
// How long each weapon takes to bring to hand and to put away (Static Void's
// network/world/README.md, "Changing gear"). Until then nobody, player or NPC,
// attacks, blocks or climbs with it, and swapping one kit for the other takes
// putting away and then bringing out. Short enough to change in a fight: light
// ones quickest, two-handed ones slowest. PLACEHOLDER numbers for John to tune;
// server/rules.test.mjs keeps the order.
const hold = (drawMs:number, stowMs:number) => ({drawMicros:BigInt(drawMs * 1000), stowMicros:BigInt(stowMs * 1000)});
export const equipmentSlots = ['head', 'chest', 'hands', 'feet', 'belt', 'amulet', 'ringLeft', 'ringRight', 'ammo'];
export const backpackSize = 24;
// What the towns live on, carried by the unit (Static Void's network/world/README.md,
// "Gathering by hand"): a player takes gold, wood, stone, ore, gems and food from
// the same trees, mines and deposits as the towns' workers, a stroke at a time, and
// it is theirs until they sell it. One item is up to `stack` units and fills one place
// in the backpack; gold packs closer, being what the others are paid in. Metal and
// cloth lie nowhere: towns make them, of ore and of fiber. `hundred` is what a
// hundred units usually cost in gold; what a town gives and asks moves round it with
// what it has and needs. A stroke takes as much of anything, gold too, so what costs
// 100 is worth a gold miner's time only where a town is short of it, and the few
// gems there are pay best. PLACEHOLDER prices for John to tune.
type Units = {resource?:string, stack?:number, hundred?:number};
const resource = (what:string, hundred?:number):Record<string, ItemDef & Units> =>
  ({[what]: hundred ? {resource:what, stack:150, hundred} : {resource:what, stack:1000}});
export const items: Record<string, ItemDef> = {
  sword:      {price:60, worth:2, hand:'versatile', dual:true, equipment:'sword', twoHandedEquipment:'sword', swing:swing(200, 20, 330), ...hold(350, 300)},
  knife:      {price:20, worth:1, hand:'one', dual:true, equipment:'knife', swing:swing(120, 20, 220), ...hold(200, 150)},
  shield:     {price:48, hand:'off', block:true, ...hold(300, 250)},
  mace:       {price:72, worth:3, hand:'one', equipment:'mace', impact:1, swing:swing(240, 20, 400), ...hold(400, 300)},
  // All wood, for the towns' militia: about as slow as a mace, without its Impact.
  club:       {price:24, worth:1, hand:'one', equipment:'club', swing:swing(230, 20, 380), ...hold(350, 300)},
  handaxe:    {price:40, worth:3, hand:'one', equipment:'handaxe', pierce:1, swing:swing(210, 20, 360), ...hold(300, 250)},
  battleaxe:  {price:140, worth:6, hand:'two', equipment:'battleaxe', pierce:3, cleave:2, swing:swing(380, 20, 620), ...hold(650, 500)},
  greatsword: {price:160, worth:5, hand:'two', equipment:'greatsword', pierce:1, cleave:1, swing:swing(340, 20, 560), ...hold(600, 500)},
  katana:     {price:140, worth:4, hand:'versatile', equipment:'katana', twoHandedEquipment:'katana', pierce:1, swing:swing(190, 20, 320), ...hold(350, 300)},
  bow:        {price:48, worth:1, hand:'two', equipment:'bow', ...hold(450, 350)},
  longbow:    {price:100, worth:2, hand:'two', equipment:'longbow', pierce:1, ...hold(550, 450)},
  crossbow:   {price:120, worth:1, hand:'two', equipment:'crossbow', ...hold(500, 400)},
  // The Scattershot.
  scattergun: {price:160, worth:1, hand:'two', equipment:'scattergun', ...hold(550, 450)},
  staff:      {price:160, worth:1, hand:'two', equipment:'staff', ...hold(400, 350)},
  wand:       {price:180, worth:1, hand:'two', equipment:'wand', ...hold(250, 200)},
  greatstaff: {price:320, worth:2, hand:'two', equipment:'greatstaff', ...hold(500, 400)},
  greatwand:  {price:360, worth:2, hand:'two', equipment:'greatwand', ...hold(300, 250)},
  sling:      {worth:1, hand:'two', equipment:'sling', ...hold(300, 250)},
  // Nobody carries one: it is what the catapult brings whoever is up on it
  // (server/world.json ridables).
  catapult:   {worth:0, hand:'two', equipment:'catapult'},
  // The quiver is a worn slot and a look, never an ammunition count: bows
  // shoot without limit.
  quiver_basic: {price:16, slots:['ammo']},
  boots_leather: {price:16, slots:['feet']},
  helmet:     {price:32, slots:['head']},
  // What the rival towns' people wear and leave behind (server/world.json
  // towns, each unit's gear). Looks only, like every other armour so far.
  ember_coat:   {price:32, slots:['chest']},
  ember_helmet: {price:32, slots:['head']},
  tide_coat:    {price:32, slots:['chest']},
  tide_helmet:  {price:32, slots:['head']},
  briar_coat:   {price:32, slots:['chest']},
  briar_helmet: {price:32, slots:['head']},
  dusk_coat:    {price:32, slots:['chest']},
  dusk_helmet:  {price:32, slots:['head']},
  // A knight's, in every town the same: the helmet over it says whose.
  plate:        {price:180, slots:['chest']},
  ...resource('gold'),
  ...resource('wood', 100),
  ...resource('stone', 100),
  ...resource('food', 100),
  ...resource('ore', 120),
  ...resource('fiber', 120),
  ...resource('metal', 300),
  ...resource('cloth', 300),
  ...resource('gems', 400),
};

// Bare hands (Static Void's network/world/README.md, "Telegraphed melee"):
// whoever has nothing drawn punches, left and right in turn, players and NPCs
// alike. It is a melee swing like any other under its own name, with no item
// behind it: one point a hit (sweepHit below), the engine's own reach (1.5
// cells, like every weapon here) and no Pierce, Cleave or Impact. Hands that
// hold on to a ledge, a climb or a mount don't punch. PLACEHOLDER timing for
// John to tune: quicker than a sword, slower than a knife.
export const fists = {equipment:'fists', swing:swing(150, 20, 280)};

// The melee swing (Static Void's network/world/README.md, "The front-arc
// melee sweep"). The engine sweeps the drawn weapon's arc and finds the
// contacts; this says who counts and what a hit does. Everything that fights
// takes one point: the creature, hostile or neutral NPCs and other players.
// Friendly NPCs let the blade pass. The engine's defaults stand for reach
// (1.5 cells) and the arc (60 degrees); each weapon's swing sets its timing.
type Victim = {kind:'creature' | 'npc' | 'player', name:string, stance:string, health:number, x:number, z:number};
export function sweepHit(_attacker:Cell & {equipment:string}, target:Victim, _ground:Ground) {
  return target.kind === 'npc' && target.stance === 'friendly' ? undefined : 1;
}

// Telegraphed melee (Static Void's network/world/README.md, "Telegraphed
// melee"): a press winds up the drawn weapon (its swing above), then the cut
// lands by itself; letting go early changes nothing, and holding keeps
// attacking as each recovery ends. The creature's counter gets its own tell
// (0.6 s) on the shared rig before it lands, so a raised shield or a step back
// can answer it, then a short cut and its recovery on the rig. PLACEHOLDER
// timings for John to tune.
// One weapon cuts right to left every time; a pair of them, or two fists, takes
// turns hand by hand. Facing, Cleave and Pierce are unchanged.
export const sweep = { fixedSide: 'rl' as const };

export const counterWindupMicros = 600_000n;
export const counterActiveMicros = 20_000n;
export const counterRecoveryMicros = 450_000n;

// A player's skills (Static Void's network/world/README.md, "A character has
// skills"). An NPC's are its own: skills on its unit in world.json, which none
// has, so theirs are all 0. sprint is added to the most times its walking speed
// a character sprints at (2 without), acceleration gets it there sooner, juke
// makes a turn cost it less (each 0 here), wallrun is the seconds it has beside a
// wall, and feather the seconds it has of falling slower in the air: Space held
// halves gravity on the way up and down, beside a wall or not, hands free or not,
// and landing gives the time back. Each has its own time, and together they halve
// it twice on the way up a wall. PLACEHOLDERS for John to tune.
export const skills = {sprint: 1, wallrun: 3, feather: 3};

// Sprinting (Static Void's network/world/README.md, "Sprinting"): hold Shift
// while moving. It starts at 1.5 times the walking speed of 4 cells a second and
// builds up to 3 times, in 4 seconds: 6 cells a second, then 12. A turn takes
// degrees / (turnRate * a tick's .05 seconds) off those times, but never below
// the 1.5 it started at, and it builds up again from there. At 1800 that is 1
// for 90 degrees: .5 for 45 and 2 for turning right round, however many ticks
// the turn takes. The build-up gives .01875 back every tick, so turning up to 34
// degrees a second costs a full sprint nothing. Twice the turnRate is half the
// cost (1 to 100000).
// While sprinting, and for recoveryMicros after the last of it, nobody attacks,
// bashes, kicks or raises a shield, and a press made then is not kept for later.
// PLACEHOLDER numbers for John to tune: the server reads them and sends them to
// every client, so they change here and nowhere else.
export const sprint = {recoveryMicros: 350_000n, turnRate: 1800};

// Wallrunning (Static Void's network/world/README.md, "Wallrunning"): in the air
// beside a wall with Shift held and nothing drawn, a player rises under half
// gravity and falls slowly, for as many seconds as its wallrun skill (above),
// until it stands on the ground again. The engine's own damper (.2) stands.
//
// walljump: press Space during it with more than a second left, and a second
// of it goes on a leap, whichever way the player moves. Off a run (rising, or
// going fast along the wall) it goes up, at up cells a second (an ordinary
// jump's is 7.5), and on along the wall. Off a slide (coming down with little way
// along it) it goes straight out from the wall, at out cells a second (walking is
// 4, the engine takes up to 6.5) for push seconds. grace is
// how many seconds after the last of the wallrun a press still counts. Letting go
// of Shift only ends the wallrun. Also
// PLACEHOLDERS for John, the engine's own defaults spelled out; the server and
// every client read them from here.
export const wallrun = {walljump: {up: 7.5, out: 6, push: .3, grace: .15}};

// Melee blocking (Static Void's network/world/README.md, "Melee blocking"): a
// raised shield takes a melee strike (another player's swing, the creature's
// counter) that comes from within 60 degrees either side of where it faces,
// with no damage and no reaction; from behind, from the side past that, or
// lowered it lands. Arrows are never blocked. Any flinch, stagger or knockdown
// drops the guard until the reaction ends.
export const meleeBlockArc = 60;

// Hit reactions. PLACEHOLDER odds for John to tune: the share of current
// health a hit took, capped at 0.9, split into half flinch, a third stagger and
// the rest knockdown. The engine then adds the attack's Impact whole, a tier a
// point, so it isn't in the odds too: a shield bash (1) is a flinch at least and a
// kick (2) a stagger at least, though neither deals damage. From a stagger up
// the target is thrown back, a cell for that and one more for each tier over it.
// The engine's default windows stand (0.3 s, 0.6 s, 1.5 s) and so do the shield bash's numbers.
type HitFacts = {ratio:number, impact:number, damage:number, health:number, cause:string, weapon:string};
export function reactionOdds(hit:HitFacts) {
  const p = Math.min(0.9, hit.ratio);
  return {flinch:p / 2, stagger:p / 3, knockdown:p / 6};
}

// A kick, by a player (B, or the right mouse button with a free off hand) or an NPC: force and no
// harm. `impact` is a reaction tier a point, as above, and from 2 up a cell of
// throw each (2: a cell back; 3: knocked down, two back). The character's kick
// skill adds its points to that: `kick` in `skills` above for every player, in a
// unit's `skills` in PrototypeNightWorld.json for an NPC, 0 where neither says.
// PLACEHOLDER numbers for John to tune.
// Both the kick and the shield bash meet the nearest foe in front, the
// creature, a player or an NPC, never a friend and never through a wall (`foes`).
export const bash = {kick:{impact:2, damage:0}, shield:{foes:true}};

// Falls, and coming down on somebody (the engine's landing rule), the same for
// players and NPCs. In cells a second: landing at up to `safe` does nothing, and
// from there it grows evenly to `damage` health at `full`, which is as fast as
// anybody falls. A jump on the level lands at 5.5, so with these a jump off
// something three cubes high is free, off four or five it takes 1, off six or seven 2
// and off eight 3, which is all a player has; just dropping off is a cube or two
// kinder. Whoever is landed on goes down, from any height, and takes what the fall
// would have done to the one who landed. PLACEHOLDER numbers for John to tune.
export const fall = {safe:10, full:20, damage:3, curve:1};

// What lies on the ground near the start, two of the things a duel needs so a
// second player can arm too (a sword and a shield each). Placed on the first open cells north and east of
// the start (cells west and south sit in chunks whose neighbours aren't
// streamed in yet), off the creature's row.
const groundItems = ['sword', 'shield', 'bow', 'quiver_basic', 'knife', 'knife', 'handaxe', 'battleaxe',
  'greatsword', 'sword', 'boots_leather', 'helmet', 'longbow', 'mace', 'katana', 'shield', 'crossbow',
  // One usable item of each kind and an artifact, for whoever comes first (server/build-usables.mjs).
  'potion_healing_draught', 'scroll_ember_dart', 'throwing_knife', 'ember_rune', 'phoenix_feather',
  'scattergun'];
export function roomItems(origin:Cell, ground:Ground) {
  const placed:{item:string, x:number, z:number}[] = [];
  for (let z = origin.z + 1; z <= origin.z + 8 && placed.length < groundItems.length; z++)
    for (let x = origin.x; x <= origin.x + 6 && placed.length < groundItems.length; x++)
      if (ground.walkable(x, z)) placed.push({item:groundItems[placed.length], x, z});
  return placed;
}
