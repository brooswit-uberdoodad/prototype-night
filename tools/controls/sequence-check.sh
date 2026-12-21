#!/usr/bin/env bash
# bash tools/controls/sequence-check.sh
# Compiles and runs tools/controls/sequence-check.cs against
# Assets/Scripts/PrototypeNightSequence.cs (plain C#, no Unity) with Mono's mcs.
set -euo pipefail
game=$(cd "$(dirname "$0")/../.." && pwd)
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
mcs -nologo -langversion:7.2 -out:"$out/check.exe" "$game/Assets/Scripts/PrototypeNightSequence.cs" "$game/tools/controls/sequence-check.cs"
mono "$out/check.exe"
