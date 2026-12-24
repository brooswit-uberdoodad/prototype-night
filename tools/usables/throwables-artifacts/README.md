# Throwables, devices and artifacts

`server/usables/throwables.json`, `devices.json` and `artifacts.json` are written from `items.mjs`. Nothing reads them yet:
the game gets quick slots and effects with a later engine pin, and `server/build-usables.mjs` then takes what that engine can do.

- **Change an item:** edit its line in `items.mjs`, then run `node tools/usables/throwables-artifacts/check.mjs --write`.
- **Check:** the same without `--write`. It fails when the files differ from `items.mjs`, when two items differ only in name or number, or when a recipe grows past a few resources.
- **Throwables and devices** are used in the free offhand. **Artifacts** are worn and work with both hands full.
- **Shops:** `recipe` is an entry for the `wares` of its `building`: shop goods, apart from the building's `recipes` and from every job kit. `target` is how many the shop keeps.

This is the first batch: what needs only the engine's first step of usable items. Every number is a placeholder to tune.
