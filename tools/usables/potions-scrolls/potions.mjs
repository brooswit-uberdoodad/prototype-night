// Every potion: drinks work on the drinker, oils on the drawn weapon. Same parts as scrolls.
import {p, c, mend, harm, cleanse, strip, when, ends, after, fell, user, burst, veil, blink, scatter, anchor, leap, push, reveal, noise, coat, self, decoy} from './scrolls.mjs'
export const potions = []
let school = ''
const D = (name, weight, ...does) => potions.push({name, school, weight, form:self(), does})
const O = (name, weight, hits, ...does) => potions.push({name, school, weight, form:coat({hits}), does})

school = 'recovery'
D('Healing Draught', 1, mend(2))
D('Slow Mending Tonic', 1, c.regrowing(16))
D('Antidote', 1, cleanse)
D('Restorative', 2, cleanse, mend(1))
D('Last Gasp', 3, when('hurt', mend(3)))
D('Shared Flask', 3, burst(3, mend(1)))
D('Bitter Remedy', 2, mend(3), c.slowed(6))

school = 'resistance'
D('Stoneskin Brew', 2, c.shelled(15))
D('Fireproof Tonic', 1, c.unburnt(20))
D('Bulwark Ale', 1, c.steadfast(15))
D('Iron Gut', 2, c.unburnt(12), c.regrowing(12))
D('Brave Face', 2, when('hurt', c.shelled(10), c.steadfast(10)))

school = 'utility'
D('Chameleon Milk', 2, veil(12))
D('Dream Tea', 2, reveal(16, 6))
D('Clean Slate', 1, cleanse, strip)

school = 'battle'
D('Bull\'s Blood', 2, c.forceful(12))
D('Firebelly', 3, burst(2.5, c.burning(3)), c.unburnt(5))
D('Glass Dagger', 2, c.keen(12), c.withered(12))
