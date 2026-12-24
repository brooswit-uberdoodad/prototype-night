#!/usr/bin/env bash
# bash tools/controls/sprint-check.sh ENGINE_CHECKOUT
# Compiles and runs tools/controls/sprint-check.cs against the real
# PrototypeNightEncounter.cs and the engine's session and first-person scripts
# with Mono's mcs. sprint-stubs.cs stands in for Unity and sprint-bridge.c (cc)
# for the page's bridge.
set -euo pipefail
engine=$(cd "${1:?usage: tools/controls/sprint-check.sh ENGINE_CHECKOUT}" && pwd)
game=$(cd "$(dirname "$0")/../.." && pwd)
runtime="$engine/Packages/com.brooswit.staticvoid/Runtime"
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
cc -shared -fPIC "$game/tools/controls/sprint-bridge.c" -o "$out/libbridge.so"
echo '<configuration><dllmap dll="__Internal" target="libbridge.so" /></configuration>' > "$out/check.exe.config"
mcs -nologo -nowarn:0649,0169,0414 -langversion:7.2 -define:UNITY_WEBGL -out:"$out/check.exe" \
  "$runtime"/{StaticVoidFirstPerson,StaticVoidWallLean,StaticVoidBodies,StaticVoidRoomSession,StaticVoidSessionContracts,StaticVoidWalk,BrowserSessionAddress,StaticVoidMeleeHold,CharacterLook,QuickSlots,UseEvents,CombatEvents}.cs \
  "$game"/Assets/Scripts/PrototypeNight{Encounter,Controls,MeleeInput,Sequence,Ride}.cs \
  "$game"/tools/controls/sprint-{stubs,check}.cs
LD_LIBRARY_PATH="$out" mono "$out/check.exe"
