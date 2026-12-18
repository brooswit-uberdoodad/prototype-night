#!/usr/bin/env bash
# CI entry: turn Unity's WebGL export (folder named "out") into OUT/game/ with
# Static Void's browser network overlay, using the pinned engine commit.
set -euo pipefail
unity=$(realpath "${1:?usage: ci/build-web.sh UNITY_OUT OUT_DIR}")
out=$(realpath -m "${2:?usage: ci/build-web.sh UNITY_OUT OUT_DIR}")
game=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
engine_commit=$(node -p 'require(process.argv[1]).commit' "$game/staging/static-void-package.lock.json")
git init -q "$work/engine"
git -C "$work/engine" fetch -q --depth 1 https://github.com/brooswit-uberdoodad/static-void.git "$engine_commit"
git -C "$work/engine" checkout -q FETCH_HEAD
(cd "$work/engine/network/hosted" && npm ci --silent --ignore-scripts)
node "$work/engine/tools/build-network-overlay.mjs" "$work/overlay"
rm -rf "$out"
node "$work/engine/tools/assemble-browser.mjs" "$unity" "$work/overlay" "$out"
echo "Web build: $out/game"
