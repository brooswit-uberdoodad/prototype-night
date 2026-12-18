#!/usr/bin/env bash
# Private, separate Survey V1 database only. Never point this schema at the
# existing hosted dungeon or use its room/player bindings with this module.
set -euo pipefail
umask 077
[[ $# == 2 && $2 == /* ]] || { echo "usage: bash tools/build-survey-v1.sh STATIC_VOID_GIT NEW_ABS_DIR" >&2; exit 64; }
repo=$1
rev=c0dd2a076ce88c8518cff43114664ca1b404cf8e
mkdir -- "$2"
out=$(realpath -- "$2")
src="$out/source"
mkdir "$src"
pkg=Packages/com.brooswit.staticvoid
# Export only the reviewed server inputs, never the caller's working files.
git --no-replace-objects -C "$repo" archive "$rev" \
  network/world/{build.sh,index.ts,terrain.ts,structures.ts,survey.ts,layouts.ts,observe.ts,observeV1.ts} \
  network/hosted/{package.json,package-lock.json,tsconfig.json,ExportGrid.cs} \
  "$pkg/Runtime/SeededDungeonGenerator.cs" "$pkg/Samples~/WorldSurvey/Tiles.json" |
  tar --no-same-owner -xf - -C "$src"
cd "$out"
printf '%s  %s\n' \
  5743627f157c677da1980781850483fe8a8c4ebc6934b0bf101bdc9339bada35 source/network/hosted/package-lock.json \
  f65a4b9f718edd04c5921717a5632ac65dbd0ff7cc75577b929830c9e078a10e "source/$pkg/Samples~/WorldSurvey/Tiles.json" |
  sha256sum --strict -c -
bash "$src/network/world/build.sh" "$out/module"
# Pin the V1 artifact and complete CLI-generated TypeScript API separately
# from the two handwritten observers. No connection, installation or publish.
printf '%s  %s\n' b5d5897e9c751a312a0fb4a2d882a5c2905ce9297f0e02d4f246ddb2d91b553e module/dist/bundle.js |
  sha256sum --strict -c -
(
  cd module/client
  find . -type f ! -path './observe.ts' ! -path './observeV1.ts' -printf '%P\0' |
    LC_ALL=C sort -z | xargs -0 sha256sum
) > schema.sha256
printf '%s  %s\n' f333f26e3ac3a2a1c850d6b9d843e9e74952f50ba77dbb996244342f88637026 schema.sha256 |
  sha256sum --strict -c -
echo "Survey V1 only: module/dist/bundle.js, module/client and module/js/observeV1.js"
