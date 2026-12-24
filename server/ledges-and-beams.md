# Ledge and beam tiles

What `Assets/Resources/PrototypeNightTiles.json` has to hang from, and how to put it on a building: the lodge in `server/world.json` uses it, and so can every town building, wall, gate, bastion, corner and outpost, and the tower. These are plain working shapes, to be drawn over. The rules behind them (what hands need, corners, support, old saves) are in Static Void's `network/world/README.md`, Ledges and beams.

## The tiles

| Id | What | Sticks out or reaches to | Heights in its cube | In `towns.blocks` |
| --- | --- | --- | --- | --- |
| 780 | Stone course | north | top 1, 0.2 thick, 0.2 out | 1 stone, strength 4 |
| 781 | Its corner | north and east | the same | the same |
| 782 | Timber sill or plate | north | top 1, 0.2 thick, 0.2 out | 1 wood, strength 5 |
| 783 | Its corner | north and east | the same | the same |
| 784 | Beam, straight | north, south | underside 0.7, 0.3 thick, 0.3 wide | 1 wood, strength 6 |
| 785 | Beam, elbow | north, east | the same | the same |
| 786 | Beam, T | north, east, south | the same | the same |
| 787 | Beam, crossing | all four | the same | the same |
| 788 | Beam, end | north | the same | the same |

A ledge is a whole wall cube with a lip, so it takes a wall cube's place. A beam has a cube to itself and leaves the rest of it open. `turns` turns either as it does any object. The lodge uses all of them but 787.

9100 to 9168 are kept for the building art. Nothing here uses them.

## On a wall

In a `frame` a cube's north is always the side it stands on, so one id does for all four walls, and where two walls meet the cell becomes the `corner` by itself. A frame's `solid` lists the wall cell by cell, each from the ground up. This is a town house with a stone course beside its windows, a sill under them and a timber plate over all of it. The door keeps the plate:

```json
"house": {
  "solid": [[706, 706, 780, 782], [700, 701, 780, 782], [700, 782, 0, 782], [700, 782, 0, 782], [700, 701, 780, 782], [706, 706, 780, 782]],
  "entry": [[706, 706, 780, 782], [700, 701, 780, 782], [0, 0, 0, 782], [0, 0, 0, 782], [700, 701, 780, 782], [706, 706, 780, 782]]
}
```

In a tile's own `rows` or `over`, as in the lodge, turn the cube yourself: `turns` 0 faces north, 1 west, 2 south and 3 east. A corner with 0 faces north and east.

- **First hold:** its top at most 3.2 over the ground, or nobody gets it from there. So the third cube up (`y` 2) is the highest.
- **Next one up:** a jump from hang to hang rises 1.2, so tops one cube apart, and there has to be a solid cube right under the one held to push off from.
- **Going down:** any distance. Whoever lets go catches the next one under them.
- **Sideways:** level tops go on as one. A step, a gap, a window or a door ends it.
- **Room:** half a cube free over the ledge, and room for a body outside the wall under it. Town walls that should stay hard to climb want no course with its top under 3.2, and none one cube apart.

## Under a ceiling

`over` in a tile is a second set of `rows` for what hangs above the floor. This lets a town wall's gallery have two beams across, from wall to wall, once `|` is in the tileset's `legend`:

```json
"legend": {"|": {"id": 784, "y": 2}},
"tiles": [{
  "name": "gallery-beams", "group": "gallery", "sockets": ["solid", "open", "solid", "open"],
  "rows": ["......", "......", "......", "......", "......", "......"],
  "over": [".|..|.", ".|..|.", ".|..|.", ".|..|.", ".|..|.", ".|..|."],
  "rotate": true, "weight": 6
}]
```

- **Height:** `y` 2 puts the underside 2.7 over the floor. A jump reaches it, people walk under it, and it ends where the slab above begins.
- **From tile to tile:** arms that meet go on as one. Every tile with the same socket has to have its beams at the same cells of that side, or give sides with beams a socket of their own (`beam` in Static Void's `fixtures/ledges-and-beams.json`). The lodge has them at the second and fifth cell of every inner side.
- **Ends:** each arm should end at a wall, a pillar or another arm. For one that ends in the air use 788.
- **Holes:** keep beams from under a hole in the floor above and the cell round it, or they are in the way of whoever leaps in from its edge.

## Ruins, camps and tents

These stand on the ground as whole objects (`build` and `object`), which can hold no cubes, so no ledge or beam either. To give one some, make it a `tower` like the lodge: `"tower": {"tileset": "lodge", "width": 3, "depth": 3, "storeys": 2}`, with `flatten` and a `radius` of 11. That works for the ruin as it stands in `structures`, many to a world. A tent or a low ruin can be a tower of one storey, from 1 by 1 tile up; its tileset then needs no `stairs`. With two storeys or more it takes at least 2 by 2 tiles.

## Drawing them

Give an object `boxes` and those are drawn instead of the plain shape, turned with it. What hands hold stays as `ledge` and `beam` say, so draw as far as that and no less: a ledge 0.7 out from the middle of its cube with its top at `base` + `height`, a beam 0.15 to each side and down to its `base`. `node server/check-engine.mjs ENGINE_CHECKOUT` lets a block with a ledge be drawn that 0.2 past its cube, and `node server/ledges.test.cjs ENGINE_CHECKOUT` fails if one is drawn shorter or longer.

A variant with another look or height is a new object with a number of its own, a `corner` to match, and a price for both in `towns.blocks`. A town's `paint` may put it in place of another only if the ledge or beam is the same.

## In rooms people already play in

- **Town buildings** keep the blueprint they were laid out by. A frame or tile changed here shows in those begun afterwards, and nobody loses a block. Don't give a ledge to an object that is in use already (700, 706 and the like): old walls would change with it.
- **The lodge, the tower and the ruins** are laid out from the seed each time, so they change with their tiles everywhere at once.

After a change run `ledges`, `support`, `towns-upgrade` and `floors`, all `node server/NAME.test.cjs ENGINE_CHECKOUT`. The first says whether hands can go round the lodge, the second whether everything a town raises stands.
