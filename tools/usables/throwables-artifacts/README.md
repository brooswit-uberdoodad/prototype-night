# Throwables, devices and artifacts

`server/usables/throwables.json`, `devices.json` and `artifacts.json` are written from `items.mjs`.
The game has the ones named in `server/build-usables.mjs`. The shops' side (`price`, `recipe`) is read once a shop sells them.

- **Change an item:** edit its line in `items.mjs`, then run `node tools/usables/throwables-artifacts/check.mjs --write`.
- **Check:** the same without `--write`. It fails when the files differ from `items.mjs`, when two items differ only in name or number, or when a recipe grows past a few resources.
- **Throwables and devices** are used in the free offhand. **Artifacts** are worn and work with both hands full.
- **Shops:** `recipe` is an entry for the `wares` of its `building`: shop goods, apart from the building's `recipes` and from every job kit. `target` is how many the shop keeps.
- **Where:** only buildings with a shopkeeper. `FLAGSHIPS` in `items.mjs` names what a shop always wants to have, at most 6 pieces of a shelf's 24 in each building; check.mjs writes them as `"flagship": true`, which server/build-usables.mjs reads. Everything else takes turns from day to day.

These are the 73 the engine can do: 20 throwables, 21 devices and 32 artifacts. Every number is a placeholder to tune.

## Putting them in the game

An item is in the game once its id is in `THROWABLES`, `DEVICES` or `ARTIFACTS` in `server/build-usables.mjs`. Then run `node server/build-usables.mjs --write`, `node tools/items/usables.mjs --write` and `python3 tools/characters/build.py`.

Being in the game is not being for sale. A shop makes and sells an item once its id is in `SOLD` too, and `shops()` refuses that until the building has:

- the bench its `recipe` names: `workbench` (hall), `rack` (barracks), `sigil-bench` (temple, arcane) and `bench` (smith, siege)
- a `counter`
- a shopkeeper in every town
