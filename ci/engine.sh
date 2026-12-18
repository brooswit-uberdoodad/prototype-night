#!/usr/bin/env bash
# Shared by the CI scripts: check out the Static Void commit locked in
# staging/static-void-package.lock.json into DIR, with the world server's
# locked node_modules. usage: source ci/engine.sh DIR
engine=${1:?engine checkout dir}
game=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
lock=$game/staging/static-void-package.lock.json
engine_commit=$(node -p 'require(process.argv[1]).commit' "$lock")
[[ $engine_commit =~ ^[0-9a-f]{40}$ ]] || { echo "bad engine commit in $lock" >&2; exit 1; }
git init -q "$engine"
git -C "$engine" fetch -q --depth 1 https://github.com/brooswit-uberdoodad/static-void.git "$engine_commit"
git -C "$engine" checkout -q FETCH_HEAD
(cd "$engine/network/world" && npm ci --silent --ignore-scripts)
export STATIC_VOID_SDK_ROOT=$engine/network/world/node_modules
