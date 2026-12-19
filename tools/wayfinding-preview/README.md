# Wayfinding preview

Offline before/after pictures of a new host's spawn view, for reviewing the
compass, ground and landmark changes without a Unity build. Not used by CI.

```
source ci/engine.sh /tmp/engine                     # locked Static Void + node_modules
NODE_PATH="$STATIC_VOID_SDK_ROOT" node tools/wayfinding-preview/window.cjs /tmp/engine /tmp/window.json 0
python3 -I tools/wayfinding-preview/render.py /tmp/window.json /tmp/preview
```

`window.cjs` generates the chunks the server streams around cell 0,0 of room
alpha for the room's first seed (or the given seed index), with this game's
world pack and tile catalog. `render.py` draws them with numpy, mirroring the
shaders and `PrototypeNightCompass.cs`; Unity's own frames differ in detail.

It also writes `goals-1280x720-*.png` and `goals-1024x576-*.png`: the compass
with the open Playtester Goals panel's rectangle drawn in (a stand-in box, not
its contents), with the keep in the strip and pinned to the left and right.
These check the layout only; the real WebGL build is the check of record.
