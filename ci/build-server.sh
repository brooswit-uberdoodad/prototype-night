#!/usr/bin/env bash
# CI entry: build Prototype Night's SpacetimeDB module into OUT/bundle.js.
# Uses the Static Void commit pinned in staging/static-void-package.lock.json.
# Needs: node, mono (mcs), bwrap, and SPACETIME_CLI pointing at the 2.8.3 CLI.
set -euo pipefail
out=$(realpath -m "${1:?usage: ci/build-server.sh OUT_DIR}")
game=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
engine_commit=$(node -p 'require(process.argv[1]).commit' "$game/staging/static-void-package.lock.json")
git init -q "$work/engine"
git -C "$work/engine" fetch -q --depth 1 https://github.com/brooswit-uberdoodad/static-void.git "$engine_commit"
git -C "$work/engine" checkout -q FETCH_HEAD
(cd "$work/engine/network/hosted" && npm ci --silent --ignore-scripts)
mkdir -p "$work/sdk"
cp "${SPACETIME_CLI:?path to spacetimedb-cli 2.8.3}" "$work/sdk/spacetimedb-cli"
UNITY_MONO=${UNITY_MONO:-/usr} SPACETIMEDB_283="$work/sdk" STATIC_VOID_SDK_ROOT="$work/engine/network/hosted/node_modules" \
  node "$game/tools/build-hosted.mjs" "$work/engine" "$work/build"
mkdir -p "$out"
cp "$work/build/dist/bundle.js" "$out/bundle.js"
echo "Server module: $out/bundle.js"
