#!/usr/bin/env bash
# bash tools/controls/melee-check.sh ENGINE_CHECKOUT
# Compiles and runs tools/controls/melee-check.cs against
# Assets/Scripts/PrototypeNightMeleeInput.cs and the engine's
# StaticVoidMeleeHold.cs (plain C#, no Unity) with Mono's mcs.
set -euo pipefail
engine=$(cd "${1:?usage: tools/controls/melee-check.sh ENGINE_CHECKOUT}" && pwd)
game=$(cd "$(dirname "$0")/../.." && pwd)
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
mcs -nologo -langversion:7.2 -out:"$out/check.exe" "$engine/Packages/com.brooswit.staticvoid/Runtime/StaticVoidMeleeHold.cs" \
  "$game/Assets/Scripts/PrototypeNightMeleeInput.cs" "$game/tools/controls/melee-check.cs"
mono "$out/check.exe"
