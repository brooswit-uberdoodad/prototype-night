# Prototype Night

A small game that exercises the [Static Void](https://github.com/brooswit-uberdoodad/static-void) engine. Build with Unity 6000.3.30f1 and its Web module.

- **Engine:** `Packages/manifest.json` pulls `com.brooswit.staticvoid` from Static Void at the commit in `staging/static-void-package.lock.json`. Change both together.
- **World server:** the engine's world server, built with this game's rules: `STATIC_VOID_RULES=$PWD/server/rules.ts network/world/build.sh OUT` from a Static Void checkout at the locked commit.
- **Rules:** one creature east of the start, a sword (next to it) and a bow (straight line, up to 6 cells, walls block arrows). Test with `node --experimental-strip-types server/rules.test.mjs`.
- **Tiles:** `Assets/Resources/PrototypeNightTiles.json` is a copy of the engine's tile catalog. `node server/check-engine.mjs ENGINE_CHECKOUT` checks it, and the pins, against the locked engine.

## Playing

The web page's host and join links start a session; the desktop app's menu does the same for solo and LAN. Move with WASD and the mouse.

- **1 / 2:** pick the sword or the bow, then switch between them.
- **Space:** attack.
- **R:** stand up after you're knocked down.
- **N:** call the next creature once this one is down.
