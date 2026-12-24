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
D('Second Heart', 4, c.unyielding(6))
D('Aftercare', 2, after(6, mend(2)))
D('Field Dressing', 1, ends('bleeding', mend(1)), c.surefooted(5))
D('Shared Flask', 3, burst(3, mend(1)))
D('Vampire Wine', 2, c.leeching(15))
D('Bitter Remedy', 2, mend(3), c.slowed(6))
D('Parting Gift', 3, fell(30, burst(4, mend(2))))

school = 'resistance'
D('Stoneskin Brew', 2, c.shelled(15))
D('Fireproof Tonic', 1, c.unburnt(20))
D('Bulwark Ale', 1, c.steadfast(15))
D('Clear Water', 2, c.clearheaded(15))
D('Archer\'s Bane', 2, c.arrowproof(15))
D('Quicksilver', 3, c.mirrored(12))
D('Hedgehog Tea', 1, c.thorny(15))
D('Iron Gut', 2, c.unburnt(12), c.regrowing(12))
D('Cat\'s Milk', 1, c.surefooted(20))
D('Troll Broth', 3, c.shelled(12), c.regrowing(12), c.clumsy(12))
D('Brave Face', 2, when('hurt', c.shelled(10), c.steadfast(10)))

school = 'utility'
D('Chameleon Milk', 2, veil(12))
D('Dream Tea', 2, reveal(16, 6))
D('Clean Slate', 1, cleanse, strip)

school = 'battle'
D('Bull\'s Blood', 2, c.forceful(12))
D('Glass Dagger', 2, c.keen(12), c.withered(12))
