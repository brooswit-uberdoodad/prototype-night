// What somebody's training takes in all: the gold for it, and what went into everything they are fitted out with first
// (server/world.json towns: a unit's cost and kit, and the recipes of its town's buildings).
// price(towns)(unit) is {gold, wood, …}. Cloth is counted as cloth, whatever it was woven from.
'use strict'
module.exports = towns => {
  const recipes = new Map(Object.values(towns.buildings).flatMap(b => b.recipes ?? []).flatMap(r => Object.keys(r.items ?? {}).map(item => [item, r])))
  return u => {
    const all = {...u.cost}
    for (const item of Object.values(u.kit?.[0] ?? {})) {
      const r = recipes.get(item); if (!r) throw new Error(`${u.creature} is to have ${item}, which nobody makes`)
      for (const [what, n] of Object.entries(r.from)) all[what] = (all[what] ?? 0) + n / r.items[item]
    }
    return all
  }
}
