#!/bin/bash
# Offline only. Pass the existing reviewed encounter's generated layout.ts.
set -euo pipefail
test "$#" = 1
printf '%s  %s\n' 8fd1dd85223b2f72923f0e312ee3581a4abd4c56177b1332824a0b951cfab8c7 "$1" | sha256sum -c -
engine=${ENGINE:?}
sdk=${STATIC_VOID_SDK_ROOT:?}
dir=$(mktemp -d "${TMPDIR:?}/turn.XXXXXXXX")
game=$(cd "$(dirname "$0")/.." && pwd)
cp -R "$engine/network/hosted/src" "$engine/network/hosted/tsconfig.json" "$dir/"
cp "$1" "$dir/src/layout.ts"
ln -s "$sdk" "$dir/node_modules"
cd "$dir"
node node_modules/typescript/bin/tsc --noEmit
cp "$game/network/encounter.ts" src/rules.ts
node node_modules/typescript/bin/tsc --noEmit
echo 'PASS strict TypeScript: default engine and game rules'
node "$game/network/test-entity-turn.mjs"
