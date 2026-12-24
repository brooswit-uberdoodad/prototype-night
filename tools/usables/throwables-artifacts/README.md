# Throwables, devices and artifacts

`server/usables/throwables.json`, `devices.json` and `artifacts.json` are written from `items.mjs`.
The game has the ones named in `IN_GAME` in `server/build-usables.mjs`. The shops' side (`price`, `recipe`) is read by nothing yet.

- **Change an item:** edit its line in `items.mjs`, then run `node tools/usables/throwables-artifacts/check.mjs --write`.
- **Check:** the same without `--write`. It fails when the files differ from `items.mjs`, when two items differ only in name or number, or when a recipe grows past a few resources.
- **Throwables and devices** are used in the free offhand. **Artifacts** are worn and work with both hands full.
- **Shops:** `recipe` is an entry for the `wares` of its `building`: shop goods, apart from the building's `recipes` and from every job kit. `target` is how many the shop keeps.
- **Where:** only buildings with a shopkeeper. `FLAGSHIPS` in `items.mjs` names what a shop always wants to have, at most 6 pieces of a shelf's 24 in each building; check.mjs writes them as `"flagship": true`, which server/build-usables.mjs reads. Everything else takes turns from day to day.

These are the 73 the engine can do: 20 throwables, 21 devices and 32 artifacts. `changeling_dagger` needs Static Void 7e39a3d or newer. Seven need ad6fd5e or newer, for its effects on moving: `rootbound_axe`, `snare_vine`, `leaping_plate`, `swift_ring`, `captains_pin`, `couriers_sash` and `kite_belt`. Name those in `IN_GAME` only once the pin has it. Every number is a placeholder to tune.

## Putting them in the game

`throwing_knife`, `ember_rune` and `phoenix_feather` are in it already. The other 70 go in as three pull requests, in this order, each on top of the one before. Every one of them only adds its ids to `IN_GAME` and regenerates `server/world.json`, `Assets/Resources/PrototypeNightItems.json` and `Assets/Resources/PrototypeNightCharacters.json` (`server/build-usables.mjs --write`, `tools/items/usables.mjs --write`, `tools/characters/build.py`).

All three wait for:

- The pull request with the job masters, which moves the engine pin. It must be at the commit named below or newer.
- The potions and scrolls. Theirs brings the looks of these items (`claude/usable-item-looks-by-group`) and makes `server/usables.test.cjs` expect only the starter items on a new room's ground.

An item can be in the game before a shop sells it. `SOLD` also needs the shopkeepers and their counters, and paying with gold needs trading (#166).

1. **Throwables, 19:** Static Void 7e39a3d for `changeling_dagger`, ad6fd5e for `rootbound_axe`. This one also brings the data of all 73. `briar_thorn`, `changeling_dagger`, `cinder_axe`, `drowse_dart`, `fan_of_knives`, `gale_axe`, `hook_axe`, `hunters_mark`, `hush_dart`, `kind_dart`, `lantern_dart`, `long_needle`, `red_thimble`, `reed_dart`, `rime_shiv`, `rootbound_axe`, `shield_biter`, `splitting_axe`, `throwing_axe`.
2. **Devices, 20:** Static Void ad6fd5e for `snare_vine` and `leaping_plate`. `bramble_seed`, `chime_thread`, `dull_glass`, `ember_pot`, `gathering_star`, `jar_of_wind`, `leaping_plate`, `mercy_censer`, `rime_rune`, `scatter_pod`, `shelter_stone`, `sleeping_bell`, `snapper`, `snare_vine`, `spring_plate`, `tell_tale_rune`, `thunder_bell`, `watch_candle`, `wildfire_lantern`, `winter_flask`.
3. **Artifacts, 31:** Static Void ad6fd5e for `swift_ring`, `captains_pin`, `couriers_sash` and `kite_belt`. This one also brings the row that keeps an artifact without a sound silent, if the potions have not. `boar_grips`, `captains_pin`, `cat_charm`, `clear_water_ring`, `climbers_gloves`, `couriers_sash`, `cutpurse_ring`, `echo_ring`, `falcon_eye`, `fencers_gloves`, `first_bite_ring`, `fletchers_tab`, `glass_heart`, `grudge_coin`, `hoarfrost_ring`, `ironbark_sash`, `jugglers_gloves`, `kite_belt`, `last_candle`, `menders_gloves`, `peddlers_belt`, `quiet_bell`, `red_garnet_ring`, `sand_locket`, `second_wind_belt`, `shared_cup_ring`, `spark_ring`, `storm_medal`, `swift_ring`, `thorn_girdle`, `tinkers_bandolier`.
