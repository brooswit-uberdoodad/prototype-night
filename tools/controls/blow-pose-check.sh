#!/usr/bin/env bash
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
mcs -out:"$out/check.exe" "$root/Assets/Scripts/BlowPoseState.cs" "$root/tools/controls/blow-pose-check.cs"
mono "$out/check.exe"
