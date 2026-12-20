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
// F always frees the hands. 1 and 2 on the keyboard now draw kit 1 or kit 2.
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
// equipment, even one resumed from before the picks were retired.
export const kitsOnly = true;
export function validLoadout(_choice:number) { return false; }
export function selectEquipment(_loadout:number, _choice:number):string|undefined { return undefined; }
export function equipmentFor(_loadout:number, _player:Cell, _entity?:Cell) { return ''; }

// The equipment string is item ids separated by spaces, weapon first.
export const weapon = (equipment:string) => equipment.split(' ')[0] ?? '';

export function primaryAction(player:Cell & {equipment:string}, entity:Cell & {health:number}, _ground:Ground):Hit {
  const held = weapon(player.equipment);
  if (held === 'sword' && adjacent(player, entity))
    return {health:entity.health-1, cooldownMicros:500_000n};
  return entity.health;
}

// Bows don't swing: they release an arrow the server flies (Static Void's
// network/world/README.md, "shootIntent and projectile"). Speed and range in
// cells, gravity in cells per second squared. pierce N passes through N
// targets and stops at the next; solid ground and walls stop it anyway. The
// plain bow doesn't pierce; the longbow passes through one.
type Shot = {speed:number, range:number, gravity:number, damage:number, cooldownMicros:bigint, pierce?:number};
const bows: Record<string, Shot> = {
  bow:     {speed:24, range:16, gravity:6, damage:1, cooldownMicros:1_000_000n},
  longbow: {speed:30, range:24, gravity:4, damage:1, cooldownMicros:1_200_000n, pierce:1},
};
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
// equipment is the name primaryAction sees while the item is drawn in the main
// hand: every blade and axe fights as 'sword' for now. pierce and cleave are
// kept for the coming melee sweep and arrows: pierce N passes through N targets
// and stops at the next; cleave widens the swing past the narrow front arc.
type Hand = 'one' | 'versatile' | 'two' | 'off';
type ItemDef = {slots?:string[], hand?:Hand, dual?:boolean, equipment?:string, twoHandedEquipment?:string,
  pierce?:number, cleave?:number};
export const equipmentSlots = ['head', 'chest', 'hands', 'feet', 'belt', 'amulet', 'ringLeft', 'ringRight', 'ammo'];
export const backpackSize = 24;
export const items: Record<string, ItemDef> = {
  sword:      {hand:'versatile', dual:true, equipment:'sword', twoHandedEquipment:'sword'},
  knife:      {hand:'one', dual:true, equipment:'sword'},
  shield:     {hand:'off'},
  handaxe:    {hand:'one', equipment:'sword', pierce:1},
  battleaxe:  {hand:'two', equipment:'sword', pierce:3, cleave:2},
  greatsword: {hand:'two', equipment:'sword', pierce:1, cleave:1},
  bow:        {hand:'two', equipment:'bow'},
  longbow:    {hand:'two', equipment:'longbow', pierce:1},
  quiver_basic: {slots:['ammo']},
  boots_leather: {slots:['feet']},
  helmet:     {slots:['head']},
};

// What lies on the ground near the start, two of the things a duel needs so a
// second player can arm too. Placed on the first open cells north and east of
// the start (cells west and south sit in chunks whose neighbours aren't
// streamed in yet), off the creature's row.
const groundItems = ['sword', 'shield', 'bow', 'quiver_basic', 'knife', 'knife', 'handaxe', 'battleaxe',
  'greatsword', 'sword', 'boots_leather', 'helmet', 'longbow'];
export function roomItems(origin:Cell, ground:Ground) {
  const placed:{item:string, x:number, z:number}[] = [];
  for (let z = origin.z + 1; z <= origin.z + 8 && placed.length < groundItems.length; z++)
    for (let x = origin.x; x <= origin.x + 6 && placed.length < groundItems.length; x++)
      if (ground.walkable(x, z)) placed.push({item:groundItems[placed.length], x, z});
  return placed;
}
