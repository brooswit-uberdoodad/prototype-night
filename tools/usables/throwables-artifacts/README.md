# Throwables, devices and artifacts

`server/usables/throwables.json`, `devices.json` and `artifacts.json` are written from `items.mjs`.
The game has the ones named in `IN_GAME` in `server/build-usables.mjs`. The shops' side (`price`, `recipe`) is read by nothing yet.

- **Change an item:** edit its line in `items.mjs`, then run `node tools/usables/throwables-artifacts/check.mjs --write`.
- **Check:** the same without `--write`. It fails when the files differ from `items.mjs`, when two items differ only in name or number, or when a recipe grows past a few resources.
- **Throwables and devices** are used in the free offhand. **Artifacts** are worn and work with both hands full.
- **Shops:** `recipe` is an entry for the `wares` of its `building`: shop goods, apart from the building's `recipes` and from every job kit. `target` is how many the shop keeps.
- **Where:** only buildings with a shopkeeper. `FLAGSHIPS` in `items.mjs` names what a shop always wants to have, at most 6 pieces of a shelf's 24 in each building; check.mjs writes them as `"flagship": true`, which server/build-usables.mjs reads. Everything else takes turns from day to day.

These are the 72 the engine can do: 19 throwables, 21 devices and 32 artifacts. Seven of them need Static Void ad6fd5e or newer, for its effects on moving: `rootbound_axe`, `snare_vine`, `leaping_plate`, `swift_ring`, `captains_pin`, `couriers_sash` and `kite_belt`. Name those in `IN_GAME` only once the pin has it. Every number is a placeholder to tune.
