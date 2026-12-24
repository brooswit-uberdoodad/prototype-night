#!/usr/bin/env bash
# CI entry: build Prototype Night's world server module with the locked Static
# Void commit and the game's data: rules (server/rules.ts), world pack
# (server/world.json) and tile catalog (Assets/Resources/PrototypeNightTiles.json).
# Writes OUT/bundle.js and OUT/client/ (the client generated with it, for ci/build-web.sh).
# Needs node, bwrap and SPACETIMEDB_283 (the SpacetimeDB 2.8.3 CLI and standalone folder).
set -euo pipefail
out=$(realpath -m "${1:?usage: ci/build-server.sh OUT_DIR}")
game=$(cd "$(dirname "$0")/.." && pwd)
# The browser build's compiled host -> database routes must agree with Ship's deploys.
node "$game/ci/browser-routes.test.mjs"
node "$game/ci/browser-routes.mjs"
# The character art the client loads: every reference resolves, boots swap both feet.
node "$game/tools/characters/check.mjs"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
source "$game/ci/engine.sh" "$work/engine"
node "$game/server/check-engine.mjs" "$work/engine"
lockfile=$game/staging/static-void-package.lock.json
rules=$game/$(node -p 'require(process.argv[1]).rules' "$lockfile")
world=$game/$(node -p 'require(process.argv[1]).world' "$lockfile")
catalog=$game/$(node -p 'require(process.argv[1]).tiles' "$lockfile")
# The engine's own generation checks, run on this game's world pack and catalog.
NODE_PATH="$STATIC_VOID_SDK_ROOT" node "$work/engine/network/world/generation.test.cjs" --world "$world" --catalog "$catalog"
NODE_PATH="$STATIC_VOID_SDK_ROOT" node "$work/engine/network/world/spawns.test.cjs" --world "$world" --catalog "$catalog" --rules "$rules"
# Rooms in use when the coast worlds joined the seed list: they stay on their own ground, places and items kept.
NODE_PATH="$STATIC_VOID_SDK_ROOT" node "$work/engine/network/world/upgrade.test.cjs" --world "$world" --catalog "$catalog" --rules "$rules"
# The engine's reducers with these rules: a resumed old loadout fights with nothing.
node "$game/server/legacy-resume.test.cjs" "$work/engine"
# The engine's sweep, Bash and reaction odds with these rules and items.
node "$game/server/combat.test.cjs" "$work/engine"
# The crossbow: one click loads it, slowing the walk, and the next one shoots, with no bolt ever counted.
node "$game/server/crossbow.test.cjs" "$work/engine"
# A raised shield against front, rear and lowered strikes, reactions and arrows.
node "$game/server/guard.test.cjs" "$work/engine"
# Sprinting with these rules: how fast, and nothing attacks during it or just after.
node "$game/server/sprint.test.cjs" "$work/engine"
# Usable items and artifacts: the world pack has those in the game as server/usables has them, and each works, for a player and for somebody of a town.
node "$game/server/build-usables.mjs"
# No shop can be left without what it is always to have: its flagships fit the shelf, and it has a bench, a counter and a shopkeeper.
node "$game/server/build-usables.test.mjs"
node "$game/tools/items/usables.mjs"
node "$game/server/usables.test.cjs" "$work/engine"
# Wallrunning with these rules: how long players can, beside the tower's own walls, the leap off one, and that of the towns only Rogues can.
node "$game/server/wallrun.test.cjs" "$work/engine"
# Falls with these rules: what each height takes, landing on somebody, and a town hall floor broken under a player and an NPC.
node "$game/server/fall.test.cjs" "$work/engine"
# The creature by the tower, in a room saved before it had a body: as it was left, and it falls and is landed on like a player.
node "$game/server/creature.test.cjs" "$work/engine"
# Ladders, vines and brick faces on the tower's outside, climbed with the engine's walking.
node "$game/server/climb.test.cjs" "$work/engine"
# The rival towns: where they stand on every seed, both growing and raiding with nobody near, on foot in their
# halls, gates and wall walks, the scores they keep of a player and what the fallen leave, and rooms from before them.
node "$game/server/towns.test.cjs" "$work/engine"
# The siege works on foot, and its crews breaking into the rival, whose workers mend it.
node "$game/server/siege.test.cjs" "$work/engine"
# The militia yard and guardhouse: what their people cost and carry, and how they hold the town, none of them marching.
node "$game/server/defenders.test.cjs" "$work/engine"
# Places to work at inside every building, militia and guards at the hall from the first minutes, and what those without a job do.
node "$game/server/jobs.test.cjs" "$work/engine"
# Rogues: what they cost and carry, a town training them, and a raid in which they leap a wall while the rest use the gate.
node "$game/server/rogue.test.cjs" "$work/engine"
# They gather stone, ore, gems and berries round them, smelt ore, and arm soldiers with the metal of it.
node "$game/server/resources.test.cjs" "$work/engine"
# The towns' outposts: a place for each on every seed that stands by itself, and a saved room that builds, staffs and uses them and grows round them.
node "$game/server/outposts.test.cjs" "$work/engine"
# A town grown under the game as it was keeps all it has and builds what is new next.
node "$game/server/towns-upgrade.test.cjs" "$work/engine"
# A whole room saved from the game as it was on staging, seed 4242 with outposts and buildings round them, goes on under this one.
node "$game/server/saved-room.test.cjs" "$work/engine"
# The floor a storey stands on is laid with the tiles of those above, in the tower, the ruins and the towns, and towns saved without them keep all they have.
node "$game/server/floors.test.cjs" "$work/engine"
# Every building of the towns is held up by what is under and beside it, and a player brings down what is not.
node "$game/server/support.test.cjs" "$work/engine"
# The playtest room: only in staging's database, by the same module as everywhere. Two testers join one
# room there, whoever comes first, and leave every other row as it was.
node "$game/server/playtest.test.cjs" "$work/engine"
# The coast worlds: everything stands on dry ground, and a walk from the water to the snow.
node "$game/server/landscape.test.cjs" "$work/engine"
# Ground too steep to stand on cuts nothing off: every tower, town and ruin in all six worlds is reached and left on foot.
node "$game/server/steep.test.cjs" "$work/engine"
: "${SPACETIMEDB_283:?folder with the SpacetimeDB 2.8.3 CLI and standalone}"
STATIC_VOID_RULES="$rules" STATIC_VOID_WORLD="$world" STATIC_VOID_CATALOG="$catalog" bash "$work/engine/network/world/build.sh" "$work/world"
rm -rf "$out"; mkdir -p "$out"
cp "$work/world/dist/bundle.js" "$out/bundle.js"
cp -R "$work/world/client" "$out/client"
echo "Server module: $out/bundle.js"
