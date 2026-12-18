#!/usr/bin/env bash
# CI entry: build Prototype Night's world server module with the locked Static
# Void commit and the game's rules (server/rules.ts). Writes OUT/bundle.js and
# OUT/client/ (the client generated with it, for ci/build-web.sh).
# Needs node, bwrap and SPACETIMEDB_283 (the SpacetimeDB 2.8.3 CLI and standalone folder).
set -euo pipefail
out=$(realpath -m "${1:?usage: ci/build-server.sh OUT_DIR}")
game=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
source "$game/ci/engine.sh" "$work/engine"
node "$game/server/check-engine.mjs" "$work/engine"
rules=$game/$(node -p 'require(process.argv[1]).rules' "$game/staging/static-void-package.lock.json")
: "${SPACETIMEDB_283:?folder with the SpacetimeDB 2.8.3 CLI and standalone}"
STATIC_VOID_RULES="$rules" bash "$work/engine/network/world/build.sh" "$work/world"
rm -rf "$out"; mkdir -p "$out"
cp "$work/world/dist/bundle.js" "$out/bundle.js"
cp -R "$work/world/client" "$out/client"
echo "Server module: $out/bundle.js"
