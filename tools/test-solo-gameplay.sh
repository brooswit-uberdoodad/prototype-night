#!/usr/bin/env bash
# Engine checkout, approved 2.8.3 node_modules and a NEW scratch path.
set -euo pipefail
umask 077
[[ ( $# == 3 || $# == 4 ) && $1 = /* && $2 = /* && $3 = /* ]] || exit 64
engine=$1 deps=$2 out=$3
cd "$(dirname "$0")/.."
node -e 'for(const [pkg,v] of [["spacetimedb","2.8.3"],["typescript","5.6.3"]])
  if(require(process.argv[1]+"/"+pkg+"/package.json").version!==v)process.exit(1)' "$deps"
mkdir "$out"
mkdir -p "$out/network/hosted/src" "$out/network/private-solo"
ln -s "$deps" "$out/node_modules"
cp "$engine"/network/private-solo/{slot,supervisor,transaction,gameplay-checkpoint}.ts "$out/network/private-solo/"
src="$out/network/hosted/src"
cp "$engine"/network/hosted/src/{index,grid}.ts network/solo-gameplay.ts "$src/"
cp network/encounter.ts "$src/rules.ts"
cp network/solo-gameplay-layout.fixture.ts "$src/layout.ts"
node "$deps/typescript/bin/tsc" --strict --noEmit --skipLibCheck --target es2022 \
  --module esnext --moduleResolution bundler "$src/solo-gameplay.ts"
# CommonJS callback harness substitutes only the platform APIs, not the gameplay.
node "$deps/typescript/bin/tsc" --noCheck --target es2022 --module commonjs \
  --rootDir "$out/network" --outDir "$out/test" "$src/solo-gameplay.ts" "$src/index.ts"
node "$engine/network/private-solo/compose-solo.mjs" "$PWD/network" \
  "${4:-$PWD/network/solo-gameplay-layout.fixture.ts}" "$out/composed"
node "$deps/typescript/bin/tsc" --project "$out/composed/tsconfig.json"
node "$deps/typescript/bin/tsc" --noCheck --target es2022 --module commonjs \
  --rootDir "$out/composed/src" --outDir "$out/private" "$out/composed/src/index.ts"
node network/solo-gameplay.test.cjs "$out/test" "$out/private"
