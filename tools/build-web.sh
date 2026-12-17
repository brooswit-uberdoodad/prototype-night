#!/usr/bin/env bash
set -euo pipefail

project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
unity_editor="${UNITY_EDITOR:-/srv/butchr-storage/brooswit-codex/toolchains/unity/6000.3.30f1/Editor/Unity}"
: "${PROTOTYPE_NIGHT_WEB_OUTPUT:?Set PROTOTYPE_NIGHT_WEB_OUTPUT to a mount-backed output directory}"
test -x "$unity_editor"

channel=()
case "${PROTOTYPE_NIGHT_CHANNEL:-offline}" in
  offline) ;;
  staging) channel=(-prototypeNightChannel staging) ;;
  private-solo) channel=(-prototypeNightChannel private-solo) ;;
  private-lan) channel=(-prototypeNightChannel private-lan) ;;
  *) exit 2 ;;
esac
if [[ -v PROTOTYPE_NIGHT_PRIVATE_LAYOUT ]]; then
  [[ ${PROTOTYPE_NIGHT_CHANNEL:-} == private-lan && $PROTOTYPE_NIGHT_PRIVATE_LAYOUT == split-gallery ]] || exit 2
  channel+=(-prototypeNightLayout split-gallery)
fi
exec "$unity_editor" "${channel[@]}" \
  -batchmode -quit -nographics \
  -projectPath "$project_root" \
  -buildTarget WebGL \
  -executeMethod PrototypeNight.EditorBuild.BuildWeb \
  -prototypeNightOutput "$PROTOTYPE_NIGHT_WEB_OUTPUT" \
  -logFile -
