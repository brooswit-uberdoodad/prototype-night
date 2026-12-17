// Appended to the Split Gallery rules only. Party relay: any standing
// participant can cross the next directed gate after the encounter clears.
// Reaching the junction via the short hall or walking backwards never counts.
export function afterClearStep(stage:number, from:Tile, to:Tile):number {
  if (stage === 0 && from.x === 9 && from.y === 15 && to.x === 9 && to.y === 16) return 1;
  if (stage === 1 && from.x === 18 && from.y === 17 && to.x === 19 && to.y === 17) return 2;
  if (stage === 2 && from.x === 19 && from.y === 12 && to.x === 19 && to.y === 11) return 3;
  return stage;
}

// N uses only the current room's confirmed progress. Never relocate a
// Sentinel onto another tile: its reserved position identifies it to peers.
export function nextEntity(origin:Tile, requester:Tile, occupied:Tile[], objective:number) {
  if (!Number.isInteger(objective) || objective < 0 || objective > 3)
    return {...plinth,health:0};
  if (objective === 3)
    return {...plinth,health:hasPlinth && !occupied.some(sentinel) ? 5 : 0};
  return nextSlime(origin,requester,occupied);
}
