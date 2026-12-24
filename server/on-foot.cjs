// Whether one of a town's people got from one look to the next as a body can, for the
// tests that watch them walk: on their feet, or down through the air once the floor they
// stood on is gone. A look is a tenth of a second, two ticks of whoever falls. With nobody
// near, folk take a whole second's steps in one look (3.2 cells), on the stairs too.
//   const follows = require('./on-foot.cjs')(walk)            the engine's own walk.ts
//   const wrong = follows(last, at, columns)                  what is wrong with it, or undefined
// A look is their body as saved, with floorless: whether the engine has them down as
// somebody whose floor went (its toppled table).
'use strict'
const TICKS = 2, NEAR = .01
module.exports = ({GRAVITY, FALL_SPEED, TICK_SECONDS, RADIUS, cellOf, fills, unheld, heightOf}) => {
  /** Whether anything stands in the way of a body on its way down from one height to another. */
  const blocked = (columns, {x, z}, from, to) => {
    const r = RADIUS - 2 * NEAR
    for (let y = from - NEAR; y > to + NEAR; y -= .05) for (const [px, pz] of [[x, z], [x - r, z - r], [x - r, z + r], [x + r, z - r], [x + r, z + r]]) {
      for (let k = cellOf(px) - 1; k <= cellOf(px) + 1; k++) for (let j = cellOf(pz) - 1; j <= cellOf(pz) + 1; j++) if (columns(k, j)?.spans.some(s => fills(s, k, j, px, y, pz))) return true
      if (y < (columns(cellOf(px), cellOf(pz))?.base ?? 0) - NEAR) return true
    }
    return false
  }
  return (last, at, columns) => {
    const far = Math.hypot(at.x - last.x, at.z - last.z), said = why => `${why}: ${far} cells at once, from ${last.y} to ${at.y}`
    if (far >= 3.5) return said('it goes on foot')
    // On their feet, up or down; y is 0 on open country.
    if (!at.y || !last.y || Math.abs(at.y - last.y) < 1.2 + far) return
    // Anything more is a fall or it is wrong: from where the floor went, already on the way down,
    if (!last.floorless || !(last.vy < 0) || at.y > last.y) return said('it goes on foot')
    // as far as the speed they had takes them and no further,
    let vy = last.vy, down = 0; for (let i = 0; i < TICKS; i++) { vy = Math.max(FALL_SPEED, vy - GRAVITY * TICK_SECONDS); down -= vy * TICK_SECONDS }
    const landed = !at.vy
    if (last.y - at.y > down + NEAR || !landed && (last.y - at.y < down - NEAR || Math.abs(at.vy - vy) > NEAR)) return said(`falling at ${-last.vy} is ${down} down`)
    // through nothing that stands, and onto something that does.
    if (blocked(columns, at, last.y, at.y)) return said('through a floor')
    if (landed && unheld(columns, at.x, at.z, at.y, heightOf(at))) return said('it lands on nothing')
  }
}
