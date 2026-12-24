#!/usr/bin/env bash
# Run the pure visual day-cycle and the actual pinned engine's server clock without Unity.
set -euo pipefail
game=$(cd "$(dirname "$0")/../.." && pwd)
engine=$(realpath "${1:?usage: day-cycle-check.sh STATIC_VOID_CHECKOUT}")
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
mcs -nologo -langversion:7.2 -out:"$out/check.exe" "$game/Assets/Scripts/PrototypeNightDayCycle.cs" "$engine/Packages/com.brooswit.staticvoid/Runtime/QuickSlots.cs" "$game/tools/controls/day-cycle-check.cs"
mono "$out/check.exe"
