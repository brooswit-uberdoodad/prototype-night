# Potions and scrolls

`server/usables/potions.json` and `scrolls.json` are written from the files here. `server/build-usables.mjs` names those
that are in the game (`IN_GAME`) and those a shop sells (`SOLD`). The rest are data only.

| File | What it is |
|---|---|
| `potions.mjs`, `scrolls.mjs` | The entries, one line each. **Edit these** |
| `parts.mjs` | The words an entry is made of: ways to reach somebody, effects, conditions and tests, one exact rule each |
| `build.mjs` | Adds timings, price, recipe, use motion and the tooltip, which is written from the effects |
| `check.mjs` | Writes the two files and checks them: `node tools/usables/potions-scrolls/check.mjs` |

**No recolors.** The check takes every name, word and number out of an entry and compares what is left. Two entries alike
there fail, and so does the same thing with some damage on top.

Entries come in batches, in the order the engine learns to do them. These are the 18 potions and 44 scrolls that Static
Void can do whole since 727f2aa. Each has a retail `target`, and `flagship` marks what its shop is never to be without.
Every number is a placeholder to tune.
