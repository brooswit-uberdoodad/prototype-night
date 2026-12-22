#!/usr/bin/env bash
# bash tools/controls/crescent-check.sh
# Compiles and runs tools/controls/crescent-check.cs against
# Assets/Scripts/PrototypeNightCrescentShape.cs (plain C#, no Unity) with Mono's mcs.
set -euo pipefail
game=$(cd "$(dirname "$0")/../.." && pwd)
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
mcs -nologo -langversion:7.2 -out:"$out/check.exe" "$game/Assets/Scripts/PrototypeNightCrescentShape.cs" "$game/tools/controls/crescent-check.cs"
mono "$out/check.exe"
