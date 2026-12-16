// Installed as rules.ts alongside the server's generated dungeon grid.
import { availableStart, safe, seed, step } from './grid';
type Tile = {x:number, y:number};
export function initialEntity(origin:Tile) {
  return {x:origin.x + 1, y:origin.y, health:3};
}

export const turnMicros = 1_000_000n;
export const initialPlayerHealth = 3;
const replayHealth = 4;

// Private replay map: the eastern plinth is the encounter, not a hidden
// monster ID in HP or revision. A roaming slime may never stand on it.
const plinth = {x:18,y:5};
const hasPlinth = seed === 20261214 && safe(plinth.x,plinth.y);
const sentinel = (p:Tile) => hasPlinth && p.x === plinth.x && p.y === plinth.y;
const eastCourt = (p:Tile) => p.x >= 15 && p.x <= 22 && p.y >= 2 && p.y <= 8;

// The client can request a transition, never supply a tile or HP.
export function encounterRequest(choice:number): 'recover' | 'next' | undefined {
  if (choice === 10) return 'recover';
  if (choice === 11) return 'next';
}

// Test reach at both the provoking hit and the following turn.
export function counterDamage(slime:Tile, attacker:Tile):number {
  if (sentinel(slime)) {
    const range = distance(slime,attacker);
    return range > 0 && range <= 5 && (slime.x === attacker.x || slime.y === attacker.y)
      && clearLine(slime,attacker) ? 1 : 0;
  }
  return distance(slime,attacker) === 1 ? 1 : 0;
}

// Search the connected floor in fixed grid order, not player insertion order.
// A player is a terminal tile, never a waypoint or a legal destination.
export function entityStep(from:Tile, players:Tile[]):Tile|undefined {
  if (!players.length || sentinel(from)) return;
  const key = (p:Tile) => p.x+','+p.y;
  const targets = new Set(players.map(key));
  const seen = new Set([key(from)]);
  const queue:{at:Tile,first?:Tile}[] = [{at:from}];
  for (let i=0; i<queue.length; i++) {
    const {at,first} = queue[i];
    for (const [dx,dy] of [[0,-1],[1,0],[0,1],[-1,0]]) {
      const next = step(at,dx,dy);
      if (!next || seen.has(key(next))) continue;
      if (targets.has(key(next))) return first;
      // Players may cross the empty plinth or be approached there.
      if (sentinel(next)) continue;
      seen.add(key(next));
      queue.push({at:next,first:first ?? next});
    }
  }
}

const distance = (a:Tile, b:Tile) => Math.abs(a.x-b.x) + Math.abs(a.y-b.y);

// Replays use the same slime and turn rules. Give ranged players an opening,
// without a round counter or any assumption about entity revision numbers.
export function nextEntity(origin:Tile, requester:Tile, occupied:Tile[]) {
  if (hasPlinth && eastCourt(requester) && !occupied.some(sentinel))
    return {...plinth,health:5};
  const first = initialEntity(origin);
  const health = replayHealth;
  for (const range of [3,2]) {
    for (const [dx,dy] of [[1,0],[0,1],[-1,0],[0,-1]]) {
      let at = requester;
      for (let i=0; i<range; i++) {
        const next = step(at,dx,dy);
        if (!next || occupied.some(p => distance(p,next) === 0)) break;
        at = next;
      }
      if (!sentinel(at) && distance(requester,at) === range && occupied.every(p => distance(p,at) >= 2))
        return {x:at.x,y:at.y,health};
    }
  }
  // Resolve a crowded fallback with the same grid search as the reducer,
  // reserving the plinth. Zero HP declines N if there is no legal tile.
  if (hasPlinth && occupied.some(p => distance(p,first) === 0)) {
    const roomId = 'placement';
    const free = availableStart(roomId,occupied.map(p => ({...p,roomId})),{...first,roomId},plinth);
    return free ? {x:free.x,y:free.y,health} : {...first,health:0};
  }
  return {...first,health};
}

export function validLoadout(choice:number) {
  return choice === 1 || choice === 2 || choice === 3;
}
// Choices 1-3 remain class picks. Equipment requests are explicit, not toggles.
export function selectEquipment(loadout:number, choice:number):string|undefined {
  if (loadout === 1) {
    if (choice === 8) return 'Sword';
    if (choice === 9) return 'Hammer';
  } else if (loadout === 2) {
    if (choice === 4) return 'Bow';
    if (choice === 5) return 'Knife';
  } else if (loadout === 3) {
    if (choice === 6) return 'Spark';
    if (choice === 7) return 'Burst';
  }
}
export function equipmentFor(loadout:number, actor:Tile, target?:Tile) {
  if (loadout === 1) return 'Sword';
  if (loadout === 3) return 'Spark';
  if (loadout !== 2 || !target) return '';
  return distance(actor,target) === 1 ? 'Knife' : 'Bow';
}

// Walk the center-to-center segment in grid order. At an exact corner both
// neighboring tiles must be clear, just as for diagonal movement.
function clearLine(a:Tile,b:Tile) {
  let {x,y}=a;
  const dx=Math.abs(b.x-x), dy=Math.abs(b.y-y);
  const sx=Math.sign(b.x-x), sy=Math.sign(b.y-y);
  let i=0,j=0;
  while (i<dx || j<dy) {
    const cross=(2*i+1)*dy - (2*j+1)*dx;
    if (cross===0 && (!safe(x+sx,y) || !safe(x,y+sy))) return false;
    if (cross<=0) { x+=sx; i++; }
    if (cross>=0) { y+=sy; j++; }
    if (!safe(x,y)) return false;
  }
  return true;
}

export function primaryAction(actor:Tile & {equipment:string}, slime:Tile & {health:number}) {
  const d=distance(actor,slime);
  const spark=actor.equipment==='Spark';
  if (spark || actor.equipment==='Bow') {
    if (!slime.health || d<(spark?1:2) || d>5 || !clearLine(actor,slime)) return slime.health;
    // Only a pristine replay slime has 4 HP. The first hit closes the opening
    // for everyone, even if another player acts on the same server turn.
    const health=slime.health-(!sentinel(slime) && slime.health===replayHealth && d>=4 ? 2 : 1);
    return spark ? {health, cooldownMicros:2_000_000n} : health;
  }
  if ((actor.equipment==='Burst' || actor.equipment==='Hammer') &&
      slime.health>0 && d===1 && clearLine(actor,slime))
    return {health:Math.max(0,slime.health-2), cooldownMicros:actor.equipment==='Hammer' ? 2_000_000n : 3_000_000n};
  const hit=(actor.equipment==='Knife' || actor.equipment==='Sword') && d===1;
  return hit && slime.health>0 ? slime.health-1 : slime.health;
}
