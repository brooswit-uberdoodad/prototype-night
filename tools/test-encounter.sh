#!/bin/bash
# Disposable Linux-only integration. Arguments: built module JS and matching browser overlay.
set -euo pipefail
test "$#" -eq 2
sdk=${SPACETIMEDB_283:?}
here=$(cd "$(dirname "$0")/.." && pwd)
printf '%s  %s\n' \
  e0f306bfa1e5e09c4243b8bc6075a6a390135830c9df600002fc986823c2f32a "$sdk/spacetimedb-cli" \
  d53ce792f9fa4a6ff3bca3831c67e5451f5fa45f8489e1d4f0f500bb7b15fd44 "$sdk/spacetimedb-standalone" | sha256sum -c -
ulimit -c 0
exec timeout -k 3 40 bwrap --unshare-net --unshare-pid --die-with-parent --clearenv \
  --dev /dev --proc /proc --tmpfs /tmp --ro-bind /usr /usr --ro-bind /etc /etc \
  --ro-bind /lib /lib --ro-bind /lib64 /lib64 --ro-bind /bin /bin \
  --ro-bind "$sdk/spacetimedb-cli" /cli --ro-bind "$sdk/spacetimedb-standalone" /spacetimedb-standalone \
  --ro-bind "$1" /module.js --ro-bind "$2" /overlay \
  --ro-bind "$here/network/test-encounter.mjs" /test.mjs \
  --setenv PATH /usr/local/bin:/usr/bin:/bin --setenv HOME /tmp --chdir /tmp \
  node --experimental-websocket --experimental-default-type=module /test.mjs
