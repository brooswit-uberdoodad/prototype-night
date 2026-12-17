#!/usr/bin/env bash
# Build the edited town and prepare a fresh disposable Unity preview. No server.
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
out=${1:?fresh absolute output directory}
[[ "$out" = /* && ! -e "$out" && ! -L "$out" ]]
mkdir "$out"
bash network/world/build.sh "$out/module" --town
NODE_PATH="${STATIC_VOID_SDK_ROOT:?}" node network/world/town-frame.cjs "$out/module"
bash tools/world/prepare-demo.sh "$out/Survey" "$out/module/Frame.json" --town
