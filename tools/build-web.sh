#!/usr/bin/env bash
set -euo pipefail

project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
unity_editor="${UNITY_EDITOR:-/srv/butchr-storage/brooswit-codex/toolchains/unity/6000.3.30f1/Editor/Unity}"
: "${PROTOTYPE_NIGHT_WEB_OUTPUT:?Set PROTOTYPE_NIGHT_WEB_OUTPUT to a mount-backed output directory}"
test -x "$unity_editor"

exec "$unity_editor" \
  -batchmode -quit -nographics \
  -projectPath "$project_root" \
  -buildTarget WebGL \
  -executeMethod PrototypeNight.EditorBuild.BuildWeb \
  -prototypeNightOutput "$PROTOTYPE_NIGHT_WEB_OUTPUT" \
  -logFile -
