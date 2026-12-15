// No entity by default. A consuming game can supply this module at build time.
type Point = {x:number, y:number};
export function initialEntity(_origin:Point): (Point & {health:number}) | undefined {
  return undefined;
}
export function validLoadout(_choice:number):boolean { return false; }
export function equipmentFor(_loadout:number, _player:Point, _entity?:Point):string { return ''; }
export function primaryAction(_player:Point & {equipment:string}, entity:Point & {health:number}):number {
  return entity.health;
}
