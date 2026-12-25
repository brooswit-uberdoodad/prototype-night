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
# What runs the longer checks below stops the build for every way one can fail.
node "$game/ci/run-checks.test.mjs"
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
# From here to run-checks.mjs each check only goes on a list, which that runs three at a time, the longest
# first, each with a TMPDIR and a printed log of its own. One that fails, crashes or is killed ends this script.
# To add one: check SECONDS COMMAND..., with about how long it takes (rough is fine, it only sets the order).
check() { printf '%s\0' "$#" "$@" >>"$work/checks"; }
# Rooms in use when the coast worlds joined the seed list: they stay on their own ground, places and items kept.
check 25 env NODE_PATH="$STATIC_VOID_SDK_ROOT" node "$work/engine/network/world/upgrade.test.cjs" --world "$world" --catalog "$catalog" --rules "$rules"
# The engine's reducers with these rules: a resumed old loadout fights with nothing.
check 4 node "$game/server/legacy-resume.test.cjs" "$work/engine"
# The engine's sweep, Bash and reaction odds with these rules and items.
check 4 node "$game/server/combat.test.cjs" "$work/engine"
# The crossbow: one click loads it, slowing the walk, and the next one shoots, with no bolt ever counted.
check 4 node "$game/server/crossbow.test.cjs" "$work/engine"
# The Scattershot: loaded the same way for longer, and four go at one press, spread out.
check 4 node "$game/server/scattershot.test.cjs" "$work/engine"
# A raised shield against front, rear and lowered strikes, reactions and arrows.
check 4 node "$game/server/guard.test.cjs" "$work/engine"
# Sprinting with these rules: how fast, and nothing attacks during it or just after.
check 4 node "$game/server/sprint.test.cjs" "$work/engine"
# Usable items and artifacts: the world pack has those in the game as server/usables has them, and each works, for a player and for somebody of a town.
node "$game/server/build-usables.mjs"
# No shop can be left without what it is always to have: its flagships fit the shelf, and it has a bench, a counter and a shopkeeper.
node "$game/server/build-usables.test.mjs"
node "$game/tools/items/usables.mjs"
check 30 node "$game/server/usables.test.cjs" "$work/engine"
# Wallrunning with these rules: how long players can, beside the tower's own walls, the leap off one, and that of the towns only Rogues can.
check 4 node "$game/server/wallrun.test.cjs" "$work/engine"
# Falls with these rules: what each height takes, landing on somebody, and a town hall floor broken under a player and an NPC.
check 6 node "$game/server/fall.test.cjs" "$work/engine"
# The creature by the tower, in a room saved before it had a body: as it was left, and it falls and is landed on like a player.
check 10 node "$game/server/creature.test.cjs" "$work/engine"
# Ladders, vines and brick faces on the tower's outside, climbed with the engine's walking.
check 5 node "$game/server/climb.test.cjs" "$work/engine"
# The lodge's ledges and beams on every seed: caught, gone along and round every corner, dropped between, leapt from.
check 29 node "$game/server/ledges.test.cjs" "$work/engine"
# The rival towns: where they stand on every seed, both growing and raiding with nobody near, on foot in their
# halls, gates and wall walks, the scores they keep of a player and what the fallen leave, and rooms from before them.
check 605 node "$game/server/towns.test.cjs" "$work/engine"
# The siege works on foot, and its crews breaking into the rival, whose workers mend it.
check 62 node "$game/server/siege.test.cjs" "$work/engine"
# The militia yard and guardhouse: what their people cost and carry, and how they hold the town, none of them marching.
check 108 node "$game/server/defenders.test.cjs" "$work/engine"
# What each job wears and carries: a recipe for every piece, a place for it in every town, the ways on from job to job, and what each building keeps by.
check 5 node "$game/server/gear.test.cjs" "$work/engine"
# Four whole towns from no cloth to a knight: every piece they wear was made by one of them, out of what the town had.
check 330 node "$game/server/crafts.test.cjs" "$work/engine"
# Places to work at inside every building, militia and guards at the hall from the first minutes, and what those without a job do.
check 50 node "$game/server/jobs.test.cjs" "$work/engine"
# Rogues: what they cost and carry, a town training them, and a raid in which they leap a wall while the rest use the gate.
check 26 node "$game/server/rogue.test.cjs" "$work/engine"
# They gather stone, ore, gems and berries round them, smelt ore, and arm soldiers with the metal of it.
check 63 node "$game/server/resources.test.cjs" "$work/engine"
# A player gathers from the same mines, deposits and trees as the towns' workers, into the backpack.
check 10 node "$game/server/gather.test.cjs" "$work/engine"; check 10 node "$game/server/gather.test.cjs" "$work/engine" natural
# The towns' outposts: a place for each on every seed that stands by itself, and a saved room that builds, staffs and uses them and grows round them.
check 280 node "$game/server/outposts.test.cjs" "$work/engine"
# A town grown under the game as it was keeps all it has and builds what is new next.
check 275 node "$game/server/towns-upgrade.test.cjs" "$work/engine"
# A whole room saved from the game as it was on staging, seed 4242 with outposts and buildings round them, goes on under this one,
# and so does one of seed 21, the last from before towns took the land as they find it.
check 60 node "$game/server/saved-room.test.cjs" "$work/engine"
# The floor a storey stands on is laid with the tiles of those above, in the tower, the ruins and the towns, and towns saved without them keep all they have.
check 178 node "$game/server/floors.test.cjs" "$work/engine"
# Every building of the towns is held up by what is under and beside it, and a player brings down what is not.
check 52 node "$game/server/support.test.cjs" "$work/engine"
# The playtest room: only in staging's database, by the same module as everywhere. Two testers join one
# room there, whoever comes first, and leave every other row as it was.
check 32 node "$game/server/playtest.test.cjs" "$work/engine"
# Towns on land left as it is: the older seeds and saved rooms keep theirs levelled, and on each new one every
# town has its wall, gates you walk out of, no gap a person fits through beside them, and room for its order.
for part in old 117 127; do check 100 node "$game/server/natural.test.cjs" "$work/engine" $part; done
check 15 node "$game/server/wall-variants.test.cjs" "$work/engine"
# The coast worlds: everything stands on dry ground, and a walk from the water to the snow.
check 11 node "$game/server/landscape.test.cjs" "$work/engine"
# Ground too steep to stand on cuts nothing off: every tower, town and ruin in all six worlds is reached and left on foot.
check 17 node "$game/server/steep.test.cjs" "$work/engine"
node "$game/ci/run-checks.mjs" "$work/checks" "$work/running"
# The list has run, so a check added below this line would be left out: refuse it.
check() { echo "ci/build-server.sh: put this check above run-checks.mjs: $*" >&2; exit 1; }
: "${SPACETIMEDB_283:?folder with the SpacetimeDB 2.8.3 CLI and standalone}"
STATIC_VOID_RULES="$rules" STATIC_VOID_WORLD="$world" STATIC_VOID_CATALOG="$catalog" bash "$work/engine/network/world/build.sh" "$work/world"
rm -rf "$out"; mkdir -p "$out"
cp "$work/world/dist/bundle.js" "$out/bundle.js"
cp -R "$work/world/client" "$out/client"
echo "Server module: $out/bundle.js"
