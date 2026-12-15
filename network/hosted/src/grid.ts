// Matches the generated Unity dungeon (2m per cell).
import { rows, seed } from './layout';
export { seed };
type Point = {x:number, y:number};
export function safe(x:number, y:number) {
  return rows[y]?.[x]==='.';
}
function start(): Point {
  let best=0, result:Point|undefined;
  for (let y=0;y<rows.length;y++) for (let x=0;x<rows[y].length;x++) {
    if (!safe(x,y) || !safe(x,y-1) || !safe(x,y+1)) continue;
    let length=1;
    while (safe(x+length,y)) length++;
    if (length>best) { best=length; result={x,y}; }
  }
  if (!result) throw Error('No safe spawn');
  return result;
}
export const spawn=start();

type Location = Point & {roomId:string};

// Breadth-first in walkable steps, not through walls. Occupied cells still
// connect the grid. Fixed south/east/north/west order breaks distance ties.
export function availableStart(roomId:string, players:Iterable<Location>, last?:Location):Point|undefined {
  const dungeon=roomId==='alpha';
  const valid=(x:number,y:number)=>!dungeon || safe(x,y);
  const key=(x:number,y:number)=>x+','+y;
  const occupied=new Set<string>();
  for(const p of players) if(p.roomId===roomId) occupied.add(key(p.x,p.y));
  const origin=last?.roomId===roomId && valid(last.x,last.y) ? last : dungeon ? spawn : {x:0,y:0};
  const queue:Point[]=[{x:origin.x,y:origin.y}];
  const seen=new Set([key(origin.x,origin.y)]);
  // At most occupied.size + 1 distinct probes, even on the open beta grid.
  for(let i=0;i<queue.length && i<=occupied.size;i++){
    const p=queue[i];
    if(!occupied.has(key(p.x,p.y))) return p;
    for(const [dx,dy] of [[0,-1],[1,0],[0,1],[-1,0]]){
      const x=p.x+dx, y=p.y+dy, id=key(x,y);
      if(!seen.has(id) && valid(x,y)){
        seen.add(id);
        queue.push({x,y});
      }
    }
  }
}

export function step(p:Point, dx:number, dz:number):Point|undefined {
  // Same world-space intent as the room reducer. Unity Z is grid Y.
  const x=p.x+dx, y=p.y+dz;
  if (safe(x,y) && safe(x,p.y) && safe(p.x,y)) return {x,y};
}
