#!/usr/bin/env bash
# bash tools/controls/goals-check.sh ENGINE_CHECKOUT
# Compiles and runs tools/controls/goals-check.cs against the real
# PrototypeNightGoalLists.cs and the engine's goals panel with Mono's mcs. The
# check's own few stand-ins for Unity press buttons and keep what is saved.
set -euo pipefail
engine=$(cd "${1:?usage: tools/controls/goals-check.sh ENGINE_CHECKOUT}" && pwd)
game=$(cd "$(dirname "$0")/../.." && pwd)
runtime="$engine/Packages/com.brooswit.staticvoid/Runtime"
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
# mcs has no ??=, and takes no pair apart in a foreach.
sed -E 's/^( *)(State\.[a-z]+) \?\?= (.*;)/\1if (\2 == null) \2 = \3/; s/foreach \(var \(key, value\) in fields\)/foreach (var pair in fields)/; s/map\[key\] = Convert.ToString\(value,/map[pair.key] = Convert.ToString(pair.value,/' "$runtime/PlaytestRun.cs" > "$out/PlaytestRun.cs"
mcs -nologo -nowarn:0649,0169,0414 -langversion:7.2 -out:"$out/check.exe" \
  "$out/PlaytestRun.cs" "$runtime/PlaytestGoals.cs" "$game/Assets/Scripts/PrototypeNightGoalLists.cs" "$game/tools/controls/goals-check.cs"
mono "$out/check.exe" "$game/Assets/Resources"
