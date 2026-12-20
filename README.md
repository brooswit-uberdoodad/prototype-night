# Prototype Night

A small game that exercises the [Static Void](https://github.com/brooswit-uberdoodad/static-void) engine. Build with Unity 6000.3.30f1 and its Web module.

- **Engine:** `Packages/manifest.json` pulls `com.brooswit.staticvoid` from Static Void at the commit in `staging/static-void-package.lock.json`. Change both together.
- **World server:** the engine's world server, built with this game's data: `STATIC_VOID_RULES=$PWD/server/rules.ts STATIC_VOID_WORLD=$PWD/server/world.json STATIC_VOID_CATALOG=$PWD/Assets/Resources/PrototypeNightTiles.json network/world/build.sh OUT` from a Static Void checkout at the locked commit. `ci/build-server.sh` does this and first runs the engine's generation and NPC spawn checks on the world pack.
- **World:** `server/world.json` is a Static Void world pack, data only: four seeds, gentle hills, trees and shrubs, camps (a fire with tents and supplies as nested children), a four-storey tower 20 to 24 cells from the start, and smaller ruins. The tower's storeys are mazes of roomy chambers and corridors on whole 1-cell cubes, joined by walk-up staircases, from the `tower` tileset (wall, pillar, floor and stair-ramp objects 600 to 603); the ruins use the `keep` tileset of stone pillar, wall and brazier tiles. Both come from the engine's wave function collapse building generator. The engine generates everything from it and the room's seed. Its spawn lists put NPCs in each camp (friendly traders, neutral wanderers), on the tower's ground storey (hostile knights and archers, now and then a friendly captive) and in the ruins (neutral scavengers, hostile bandits); the server rolls them from the seed, the structure and the spawn point, so every player sees the same ones.
- **Rules:** one creature east of the start, a sword (next to it) and a bow (straight line, up to 6 cells, walls block arrows). Test with `node --experimental-strip-types server/rules.test.mjs`.
- **Tiles:** `Assets/Resources/PrototypeNightTiles.json` is the engine's sample objects, unchanged, plus this game's stone pillar, wall, brazier, crate, tent and campfire, and the tower's wall, pillar, floor and ramp cubes. The client and the world server are both built from it. `node server/check-engine.mjs ENGINE_CHECKOUT` checks it, the world pack and the pins against the locked engine.
- **Characters:** `Assets/Resources/PrototypeNightCharacters.json` is this game's voxel art for the engine's rigged characters: a humanoid player rig, a hunched creature rig with the same bone names, first-person arms, clips for idle, walk, run, attack, hurt, death, jump and crouch, and the sword, bow, quiver and two pairs of boots. Edit `tools/characters/build.py` and run it to rewrite the JSON (`--check` fails if the JSON is stale); `node tools/characters/check.mjs` checks every reference and that each pair of boots replaces both feet and nothing else. The creature wears iron boots until creatures carry items.
- **Playtester goals:** `Assets/Resources/PlaytestGoals.json` is this milestone's goal list for the engine's opt-in goals panel (G). A new milestone ships a new list with a higher `version`.

## Playing

The web page's host and join links start a session; the desktop app's menu does the same for solo and LAN. Move with WASD and the mouse.

- **Click the game:** captures the mouse so you can keep turning. Esc or opening the goals panel releases it; click the game again to recapture.
- **1 / 2:** pick the sword or the bow, then switch between them.
- **B:** put on or take off leather boots (a stand-in until items can be picked up). Both feet change for everyone in the room; the weapon stays.
- **Space:** attack.
- **R:** stand up after you're knocked down.
- **N:** call the next creature once this one is down.
- **L:** move everyone in the room to the next seed's world.
- **G:** open the playtester goals panel.
