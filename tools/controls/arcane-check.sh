#!/usr/bin/env bash
# bash tools/controls/arcane-check.sh
# Compiles and runs tools/controls/arcane-check.cs against
# Assets/Scripts/PrototypeNightArcaneShape.cs (plain C#, no Unity) with Mono's mcs.
set -euo pipefail
game=$(cd "$(dirname "$0")/../.." && pwd)
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
mcs -nologo -langversion:7.2 -out:"$out/check.exe" "$game/Assets/Scripts/PrototypeNightArcaneShape.cs" "$game/tools/controls/arcane-check.cs"
mono "$out/check.exe"
