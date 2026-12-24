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

school = 'movement'
D('Fleetfoot', 1, c.quick(12))
D('Runner\'s Reserve', 1, c.swift(20))
D('Grasshopper', 1, c.springy(12))
D('Feather Cordial', 1, c.nimble(10), c.surefooted(10))
D('Wall Dancer', 2, c.wallborne(12), c.surefooted(12))
D('Eel Oil', 1, c.nimble(15))
D('Ghost Pepper', 2, c.ghostly(12))
D('Bottled Door', 2, blink(6), anchor(5))
D('Homesick Rum', 3, anchor(20), cleanse)
D('Kangaroo Kick', 2, leap(12, 5), c.surefooted(6))
D('Hare and Hound', 2, c.quick(10), c.marked(10))
D('Wild Goose', 2, scatter(14))

school = 'utility'
D('Owl Eyes', 2, c.farsighted(20))
D('Hush Syrup', 1, c.hushed(25))
D('Chameleon Milk', 2, veil(12))
D('Dream Tea', 2, reveal(16, 6))
D('Scholar\'s Coffee', 2, c.primed(15))
D('Clean Slate', 1, cleanse, strip)

school = 'battle'
D('Bull\'s Blood', 2, c.forceful(12))
D('Hawk Tonic', 2, c.piercing(12))
D('Reaper\'s Cider', 2, c.sweeping(12))
D('Hot Blood', 2, c.hasty(10))
D('Berserker Mead', 3, c.hasty(10), c.forceful(10), c.exposed(10))
D('Ox Heart', 3, c.steadfast(10), c.keen(10), c.grounded(10))
D('Firebelly', 3, burst(2.5, c.burning(3)), c.unburnt(5))
D('Spite', 2, fell(20, burst(3, harm(2), push(3))))
D('Glass Dagger', 2, c.keen(12), c.withered(12))
D('Coward\'s Courage', 2, when('hurt', c.quick(8), c.hasty(8)))
D('Duelist\'s Drop', 2, when('alone', c.nimble(10), c.keen(10)))

school = 'oils'
O('Weighted Oil', 1, 4, push(1))
O('Frost Oil', 1, 4, c.slowed(4))
O('Barbed Oil', 1, 3, c.bleeding(6))
O('Witch Oil', 2, 3, c.silenced(3))
O('Blackout Oil', 2, 3, c.dazed(3))
O('Rust Oil', 2, 3, strip)
O('Sleeping Oil', 3, 1, when('unaware', c.asleep(6)))
O('Hunter\'s Oil', 1, 3, c.marked(10))
O('Leaden Oil', 1, 3, c.grounded(5), c.brittle(5))
O('Weakening Oil', 2, 3, c.dulled(6))
O('Surgeon\'s Oil', 2, 4, when('bleeding', harm(1)))
O('Wasp Oil', 2, 3, user(c.nimble(3)), c.withered(5))
