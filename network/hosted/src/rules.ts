// No entity by default. A consuming game can supply this module at build time.
type Point = {x:number, y:number};
export function initialEntity(_origin:Point): (Point & {health:number}) | undefined {
  return undefined;
}
export function primaryAction(_player:Point, entity:Point & {health:number}):number {
  return entity.health;
}
