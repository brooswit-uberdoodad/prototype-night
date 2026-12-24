// Every scroll, by school. S(name, weight, form, ...parts). weight 1..4 sets the wind-up,
// the recovery, the charges and the recharge (build.mjs), unless `with` changes one.
import {CONDITIONS} from './parts.mjs'
const f = (kind, d) => (o = {}) => ({kind, who:'foes', ...d, ...o})
export const bolt = f('bolt', {speed:20, range:18}), lob = f('lob', {speed:14, range:18, gravity:9}),
  lance = f('lance', {speed:26, range:20, through:3}), touch = f('touch', {reach:1.8}),
  self = () => ({kind:'self', who:'self'}), fan = f('fan', {speed:18, range:9, count:5, arc:50}),
  volley = f('volley', {speed:22, range:18, count:3}), chain = f('chain', {speed:24, range:14, jump:5, count:4}),
  seeker = f('seeker', {speed:8, range:22}), returning = f('returning', {speed:16, range:10}),
  cone = f('cone', {reach:5, arc:60}), nova = f('nova', {radius:4}), spot = f('spot', {range:16, radius:2.2, delay:0.8}),
  line = f('line', {range:12, length:7, seconds:8}), trap = f('trap', {arm:1, reach:1.4, seconds:25, keeps:false}),
  aura = f('aura', {radius:3.5, seconds:8, every:2}), tether = f('tether', {reach:9, seconds:6}), coat = f('coat', {hits:3})
const F = {who:'friends'}
export const p = (what, o) => ({do:what, ...o})
export const harm = n => p('harm', {n}), mend = n => p('mend', {n}), push = n => p('push', {n}), pull = n => p('pull', {n}),
  lift = n => p('lift', {n}), burst = (radius, ...does) => p('burst', {radius, then:does}),
  zone = (radius, seconds, every, ...does) => p('zone', {radius, seconds, every, then:does}),
  halo = (takes, seconds) => p('halo', {takes, seconds, radius:1.8}), reveal = (radius, seconds) => p('reveal', {radius, seconds}),
  breach = (n, radius = 0.9) => p('breach', {n, radius}), veil = seconds => p('veil', {seconds}),
  when = (is, ...does) => p('when', {if:is, then:does}), ends = (is, ...does) => p('when', {if:is, ends:true, then:does}),
  cleanse = p('cleanse'), strip = p('strip'), steal = p('steal'), hand = p('hand'), spread = radius => p('spread', {radius}),
  after = (seconds, ...does) => p('after', {seconds, then:does}), fell = (seconds, ...does) => p('fell', {seconds, then:does}),
  user = (...does) => p('user', {then:does}), blink = n => p('blink', {n}), scatter = n => p('scatter', {n}), swap = p('swap'),
  hook = p('hook'), fetch = p('fetch'), anchor = seconds => p('anchor', {seconds}), leap = (up, out) => p('leap', {up, out}),
  raise = (shape, seconds) => p('raise', {shape, seconds}), lamp = (radius, seconds) => p('lamp', {radius, seconds}),
  decoy = (act, seconds) => p('decoy', {act, seconds}), noise = radius => p('noise', {radius}),
  quit = seconds => p('quit', {seconds}), taunt = seconds => p('taunt', {seconds}), call = (kind, seconds) => p('call', {kind, seconds})
export const c = Object.fromEntries(Object.keys(CONDITIONS).map(is => [is, seconds => p('has', {is, seconds})]))

export const scrolls = []
let school = ''
const S = (name, weight, form, ...does) => scrolls.push({name, school, weight, form, does})

// ---- Ember: sets things alight, then makes use of what burns ----------------------------
school = 'ember'
S('Ember Dart', 1, bolt(), harm(1), c.burning(4))
S('Fireball', 3, lob(), harm(1), burst(2, harm(1)), push(1))
S('Ember Bed', 2, lob(), zone(1.8, 8, 2, harm(1)))
S('Flashpoint', 2, bolt(), ends('burning', burst(2.2, harm(2), push(1))))
S('Hot Coals', 2, trap(), burst(1.8, c.burning(6)))
S('Fire Eater', 1, self(), ends('burning', mend(1), c.forceful(8)))

// ---- Frost: slows, holds and makes fragile ----------------------------------------------
school = 'frost'
S('Ice Shard', 1, bolt(), harm(1), c.slowed(4))
S('Frost Lance', 2, lance(), harm(1), c.brittle(6))
S('Hoarfrost', 2, nova(), c.slowed(5))
S('Shatter', 2, bolt(), ends('brittle', burst(2.5, harm(2))))
S('Winter Garden', 3, lob(), zone(3, 10, 2, when('slowed', c.brittle(4)), c.slowed(3)))
S('Shell of Ice', 2, self(), c.shelled(12), c.slowed(4))

// ---- Storm: jumps from one to the next, and catches people in the act --------------------
school = 'storm'
S('Interrupting Jolt', 1, bolt({speed:36}), when('winding', harm(1), push(2)))
S('Overload', 2, bolt(), when('aided', harm(2), strip))
S('Ground Current', 2, lob(), zone(3, 6, 1, when('slowed', harm(1))))

// ---- Stone: weight, walls and the ground itself ------------------------------------------
school = 'stone'
S('Hurled Rock', 1, lob({gravity:12}), harm(1), push(2))
S('Boulder', 3, lob({gravity:14}), harm(2), push(3), breach(3))
S('Granite Skin', 2, self(), c.steadfast(10), c.shelled(10))
S('Siege Drill', 3, lance({through:1, speed:14}), breach(4), harm(1))
S('Anvil Drop', 2, bolt(), when('airborne', harm(3), push(3)))

// ---- Thorn: traps, poison, and roots that hold -------------------------------------------
school = 'thorn'
S('Poison Spit', 1, lob(), c.poisoned(9))
S('Spore Cloud', 3, lob(), zone(2.8, 10, 2, c.poisoned(4)))
S('Festering', 2, bolt(), when('ailing', harm(1), c.withered(8)))
S('Rot', 2, lance(), c.withered(8), c.poisoned(6))
S('Thicket Walk', 2, self(), veil(6), c.unburnt(6))

// ---- Light: mends, wards and shows --------------------------------------------------------
school = 'light'
S('Mending Light', 1, bolt(F), mend(1))
S('Sanctuary', 3, bolt(F), mend(1), halo(4, 8))
S('Purify', 2, bolt(F), cleanse)
S('Radiant Burst', 3, nova(F), mend(1))
S('Watchful Eye', 1, lob(), reveal(14, 12))
S('Judgement', 2, bolt(), when('marked', harm(2), push(2)))
S('Beacon', 1, bolt({range:24}), c.marked(10), reveal(4, 10))
S('Truth Flash', 2, nova({radius:6}), strip, reveal(6, 4))
S('Blessed Ground', 3, self(), zone(3, 10, 1, c.regrowing(4)))
S('Searing Truth', 2, bolt(), when('aided', harm(2)), c.marked(5))

// ---- Shade: hides, blinds, quiets and takes away ------------------------------------------
school = 'shade'
S('Veil of Dusk', 2, bolt(F), mend(1), veil(8))
S('Hush', 2, bolt(), c.silenced(5))
S('Wither', 2, bolt(), harm(1), c.withered(8))
S('Mass Vanish', 4, nova({who:'friends', radius:5}), veil(6))

// ---- War: weapons, warbands and marks ------------------------------------------------------
school = 'war'
S('Keen Edge', 1, self(), c.keen(12))
S('Rallying Cry', 3, nova({who:'friends', radius:7}), c.keen(8), c.steadfast(8))
S('Giant Slayer', 2, bolt(), when('whole', harm(2)), when('mounted', harm(1)))

// ---- Rift: places, and who stands in them ---------------------------------------------------
school = 'rift'
S('Void Lance', 3, lance(), harm(1), strip)

// ---- Mind: what people believe, want and fear ------------------------------------------------
school = 'mind'
S('Mind Spike', 2, bolt({speed:30}), when('winding', c.silenced(5)), when('aided', harm(1)))
