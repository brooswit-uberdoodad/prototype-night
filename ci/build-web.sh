#!/usr/bin/env bash
# CI entry: turn Unity's WebGL export (folder named "out") into OUT/game/ with
# Static Void's browser network overlay, built from the world client that
# ci/build-server.sh generated (SERVER_OUT) with the locked engine commit.
set -euo pipefail
unity=$(realpath "${1:?usage: SERVER_OUT=DIR ci/build-web.sh UNITY_OUT OUT_DIR}")
out=$(realpath -m "${2:?usage: SERVER_OUT=DIR ci/build-web.sh UNITY_OUT OUT_DIR}")
server=$(realpath "${SERVER_OUT:?set SERVER_OUT to the ci/build-server.sh output}")
game=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
source "$game/ci/engine.sh" "$work/engine"
node "$work/engine/tools/build-network-overlay.mjs" "$server" "$work/overlay"
rm -rf "$out"
node "$work/engine/tools/assemble-browser.mjs" "$unity" "$work/overlay" "$out"
echo "Web build: $out/game"
