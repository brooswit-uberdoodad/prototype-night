#!/usr/bin/env bash
# bash tools/controls/mend-check.sh
# Compiles and runs tools/controls/mend-check.cs against
# Assets/Scripts/PrototypeNightMendShape.cs (plain C#, no Unity) with Mono's mcs.
set -euo pipefail
game=$(cd "$(dirname "$0")/../.." && pwd)
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
mcs -nologo -langversion:7.2 -out:"$out/check.exe" "$game/Assets/Scripts/PrototypeNightMendShape.cs" "$game/tools/controls/mend-check.cs"
mono "$out/check.exe"
