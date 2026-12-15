// Installed as rules.ts alongside the server's generated dungeon grid.
import { safe } from './grid';
type Tile = {x:number, y:number};
export function initialEntity(origin:Tile) {
  return {x:origin.x + 1, y:origin.y, health:3};
}

const distance = (a:Tile, b:Tile) => Math.abs(a.x-b.x) + Math.abs(a.y-b.y);
export function validLoadout(choice:number) {
  return choice === 1 || choice === 2 || choice === 3;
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
  if (actor.equipment==='Spark' && slime.health>0 && d>=1 && d<=5 && clearLine(actor,slime))
    return {health:slime.health-1, cooldownMicros:2_000_000n};
  const hit=actor.equipment==='Bow' ? d>=2 && d<=5 && clearLine(actor,slime)
    : (actor.equipment==='Knife' || actor.equipment==='Sword') && d===1;
  return hit && slime.health>0 ? slime.health-1 : slime.health;
}
