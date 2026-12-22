#!/usr/bin/env bash
# CI entry: build Prototype Night's world server module with the locked Static
# Void commit and the game's data: rules (server/rules.ts), world pack
# (server/world.json) and tile catalog (Assets/Resources/PrototypeNightTiles.json).
# Writes OUT/bundle.js and OUT/client/ (the client generated with it, for ci/build-web.sh),
# and OUT/staging/bundle.js: the same module with the playtest room, for staging only
# (server/staging-world.cjs). OUT/bundle.js, which refuses that room, is what the
# desktop apps, the stand-alone servers and production run.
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
# A raised shield against front, rear and lowered strikes, reactions and arrows.
node "$game/server/guard.test.cjs" "$work/engine"
# Ladders, vines and brick faces on the tower's outside, climbed with the engine's walking.
node "$game/server/climb.test.cjs" "$work/engine"
# The rival towns: where they stand on every seed, both growing and raiding with nobody near, on foot in their
# halls, gates and wall walks, a player's grudge and what the fallen leave, and rooms from before them.
node "$game/server/towns.test.cjs" "$work/engine"
# The siege works on foot, and its crews breaking into the rival, whose workers mend it.
node "$game/server/siege.test.cjs" "$work/engine"
# A town grown under the game as it was keeps all it has and builds what is new next.
node "$game/server/towns-upgrade.test.cjs" "$work/engine"
# The playtest room: with staging's pack, two testers join one room, whoever comes first, and leave every
# other row as it was; with the game's own pack the reducers refuse it.
node "$game/server/playtest.test.cjs" "$work/engine"
# The coast worlds: everything stands on dry ground, and a walk from the water to the snow.
node "$game/server/landscape.test.cjs" "$work/engine"
: "${SPACETIMEDB_283:?folder with the SpacetimeDB 2.8.3 CLI and standalone}"
node "$game/server/staging-world.cjs" "$work/staging-world.json"
build() { STATIC_VOID_RULES="$rules" STATIC_VOID_WORLD="$1" STATIC_VOID_CATALOG="$catalog" bash "$work/engine/network/world/build.sh" "$2"; }
build "$world" "$work/world"
build "$work/staging-world.json" "$work/staging"
# One web build talks to both, and they differ in the world pack alone.
diff -r "$work/world/client" "$work/staging/client"
! cmp -s "$work/world/dist/bundle.js" "$work/staging/dist/bundle.js" || { echo "Staging's module has no playtest room" >&2; exit 1; }
rm -rf "$out"; mkdir -p "$out/staging"
cp "$work/world/dist/bundle.js" "$out/bundle.js"
cp "$work/staging/dist/bundle.js" "$out/staging/bundle.js"
cp -R "$work/world/client" "$out/client"
echo "Server module: $out/bundle.js, and staging's: $out/staging/bundle.js"
