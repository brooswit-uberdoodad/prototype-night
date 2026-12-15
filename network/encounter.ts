// One stationary dungeon slime. Only the server calls these rules.
type Tile = {x:number, y:number};
export function initialEntity(origin:Tile) {
  return {x:origin.x + 1, y:origin.y, health:3};
}

export function primaryAction(knight:Tile, slime:Tile & {health:number}):number {
  const adjacent = Math.abs(knight.x - slime.x) + Math.abs(knight.y - slime.y) === 1;
  return adjacent && slime.health > 0 ? slime.health - 1 : slime.health;
}
