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
S('Spark Spray', 2, fan(), c.burning(4))
S('Ember Bed', 2, lob(), zone(1.8, 8, 2, harm(1)))
S('Wall of Flame', 3, line(), c.burning(5))
S('Flashpoint', 2, bolt(), ends('burning', burst(2.2, harm(2), push(1))))
S('Backdraft', 2, nova({radius:6}), when('burning', pull(4)))
S('Dragon Breath', 2, cone(), harm(1), c.burning(6))
S('Kindled Edge', 1, coat(), c.burning(4))
S('Funeral Pyre', 2, bolt(), c.burning(4), fell(8, burst(2.5, c.burning(6))))
S('Slow Fuse', 2, bolt(), after(3, burst(2.2, harm(2), push(2))))
S('Hot Coals', 2, trap(), burst(1.8, c.burning(6)))
S('Fire Spout', 2, spot(), lift(8), c.burning(4))
S('Wildfire', 3, bolt(), c.burning(6), spread(3))
S('Cautery', 2, touch(F), cleanse, mend(2), user(c.burning(2)))
S('Burning Trail', 2, self(), leap(5, 9), zone(1.4, 6, 1, c.burning(4)))
S('Cloak of Cinders', 3, aura(), c.burning(3))
S('Falling Star', 4, spot({delay:1.6, radius:3}), harm(3), push(3), breach(3))
S('Hunting Flame', 2, seeker(), harm(1), c.burning(6), c.marked(6))
S('Fire Eater', 1, self(), ends('burning', mend(1), c.forceful(8)))
S('Ember Swap', 2, returning(), when('burning', harm(1)), c.burning(3))
S('Chain of Embers', 2, chain(), c.burning(4))
S('Volcano', 4, spot({delay:1.2}), zone(3, 8, 2, harm(1)), lift(9))

// ---- Frost: slows, holds and makes fragile ----------------------------------------------
school = 'frost'
S('Ice Shard', 1, bolt(), harm(1), c.slowed(4))
S('Frost Lance', 2, lance(), harm(1), c.brittle(6))
S('Hoarfrost', 2, nova(), c.slowed(5))
S('Deep Freeze', 3, bolt(), c.slowed(3), after(2, c.rooted(3), c.brittle(3)))
S('Shatter', 2, bolt(), ends('brittle', burst(2.5, harm(2))))
S('Cold Snap', 2, cone(), when('slowed', c.rooted(3)))
S('Icicle Rain', 3, spot({delay:1.2, radius:3}), harm(1), c.slowed(5), c.brittle(5))
S('Numbing Edge', 1, coat(), c.clumsy(4))
S('Winter Garden', 3, lob(), zone(3, 10, 2, when('slowed', c.brittle(4)), c.slowed(3)))
S('Ice Coffin', 3, touch(), c.asleep(6), c.brittle(6))
S('Shell of Ice', 2, self(), c.shelled(12), c.slowed(4))
S('Snowblind', 2, cone(), c.dazed(5), c.slowed(3))
S('Frost Snare', 2, trap(), c.rooted(3), c.brittle(5))
S('Glacial Pull', 2, tether(), c.slowed(1.5), after(5, pull(5)))
S('Cold Iron', 1, bolt(), c.brittle(5), c.exposed(5))
S('Thaw', 2, nova(F), when('slowed', cleanse, c.quick(4)))
S('Rime Orbit', 3, aura(), c.slowed(2.5), c.brittle(2.5))
S('Hailstorm', 3, volley({count:6}), harm(1), when('brittle', push(1)))
S('Freezing Chain', 2, chain(), c.slowed(4), c.dulled(8))

// ---- Storm: jumps from one to the next, and catches people in the act --------------------
school = 'storm'
S('Forked Bolt', 2, chain(), harm(1))
S('Static', 1, bolt(), c.charged(8))
S('Thunderclap', 2, nova({radius:3}), push(2), c.dazed(2))
S('Lightning Rod', 2, trap({reach:3}), harm(2), c.charged(6))
S('Interrupting Jolt', 1, bolt({speed:36}), when('winding', harm(1), push(2)))
S('Storm Call', 4, lob(), zone(4, 8, 1.5, harm(1), when('charged', push(1))))
S('Ball Lightning', 3, seeker({speed:5}), burst(2.5, harm(1), c.charged(5)))
S('Discharge', 2, nova({radius:7}), ends('charged', harm(2)))
S('Conductor', 2, tether(), harm(1), user(c.quick(3)))
S('Live Wire', 2, line(), harm(1), c.clumsy(4))
S('Storm Stride', 2, self(), blink(5), c.swift(5))
S('Thunder Hammer', 2, coat({hits:1}), push(2), burst(2, harm(1)))
S('Overload', 2, bolt(), when('aided', harm(2), strip))
S('Crackling Skin', 2, self(), c.thorny(10), c.arrowproof(10))
S('Rolling Thunder', 3, cone({reach:7, arc:40}), harm(1), push(2), c.charged(4))
S('Sky Spear', 3, spot({delay:1, radius:1.2}), harm(3), when('mounted', push(4)))
S('Galvanise', 2, touch(F), c.hasty(6), c.keen(6))
S('Shock Chain', 3, chain(), c.disarmed(2))
S('Charged Volley', 2, volley(), when('charged', harm(1)), c.charged(5))
S('Tempest Eye', 4, aura({radius:5}), push(1), when('airborne', harm(1)))
S('Grounding Rod', 2, spot({radius:4}), c.grounded(6), when('airborne', harm(2)))
S('Lightning Return', 2, returning({speed:28}), harm(1), c.dulled(5))
S('Ground Current', 2, lob(), zone(3, 6, 1, when('slowed', harm(1))))

// ---- Stone: weight, walls and the ground itself ------------------------------------------
school = 'stone'
S('Hurled Rock', 1, lob({gravity:12}), harm(1), push(2))
S('Boulder', 3, lob({gravity:14}), harm(2), push(3), breach(3))
S('Upheaval', 2, spot(), lift(10))
S('Tremor', 2, nova({radius:5}), push(1), c.grounded(4))
S('Leaden Feet', 1, bolt(), c.grounded(8), c.slowed(3))
S('Sinkhole', 3, spot({radius:3}), pull(3), c.rooted(2))
S('Avalanche', 4, cone({reach:8, arc:45}), harm(2), push(3), c.slowed(4))
S('Quarry Hammer', 2, spot({delay:1.2, range:8}), breach(6, 1.5))
S('Granite Skin', 2, self(), c.steadfast(10), c.shelled(10))
S('Rockslide Trap', 2, trap(), lift(7), after(1, harm(1), push(1)))
S('Keystone', 2, touch(F), c.steadfast(10), halo(3, 6))
S('Fault Line', 3, line({seconds:4}), lift(7), push(1))
S('Heavy Blows', 1, coat(), push(1), c.grounded(4))
S('Siege Drill', 3, lance({through:1, speed:14}), breach(4), harm(1))
S('Crushing Grip', 2, tether(), c.rooted(1), harm(1))
S('Dust Veil', 2, spot({delay:0.3, radius:3}), zone(3, 8, 1, c.dazed(1.5)), user(veil(5)))
S('Anvil Drop', 2, bolt(), when('airborne', harm(3), push(3)))

// ---- Thorn: traps, poison, and roots that hold -------------------------------------------
school = 'thorn'
S('Thorn Shot', 1, bolt(), harm(1), c.bleeding(8))
S('Grasping Roots', 2, spot(), c.rooted(3))
S('Bramble Hedge', 2, line(), c.bleeding(6), c.slowed(2))
S('Poison Spit', 1, lob(), c.poisoned(9))
S('Spore Cloud', 3, lob(), zone(2.8, 10, 2, c.poisoned(4)))
S('Barkskin', 2, self(), c.thorny(12), c.slowed(3))
S('Creeper Pull', 2, bolt(), pull(6), c.rooted(1))
S('Vine Swing', 1, bolt({range:14}), hook)
S('Festering', 2, bolt(), when('ailing', harm(1), c.withered(8)))
S('Venom Edge', 1, coat(), c.poisoned(6))
S('Plague Bearer', 3, touch(), c.poisoned(9), spread(4), c.withered(6))
S('Seedling Heart', 3, touch(F), after(4, mend(3)))
S('Undergrowth', 2, nova({radius:5}), c.bleeding(6), user(c.nimble(6)))
S('Nettle Ward', 3, aura({who:'friends'}), c.thorny(2.5))
S('Carnivorous Bloom', 3, trap({reach:1.8}), pull(2), after(1.5, harm(2)))
S('Pollen Sleep', 3, cone(), c.asleep(5))
S('Rot', 2, lance(), c.withered(8), c.poisoned(6))
S('Strangling Vine', 2, tether(), c.silenced(1.5), c.slowed(1.5))
S('Thicket Walk', 2, self(), veil(6), c.unburnt(6))
S('Bramble Fan', 2, fan(), harm(1), when('bleeding', c.rooted(2)))
S('Harvest', 2, nova({radius:6}), ends('poisoned', harm(1)), user(mend(1)))
S('Seeker Seeds', 2, volley({count:4}), c.bleeding(4), c.slowed(1))

// ---- Light: mends, wards and shows --------------------------------------------------------
school = 'light'
S('Mending Light', 1, bolt(F), mend(1))
S('Healing Rain', 3, spot({who:'friends', delay:0.5, radius:3}), zone(3, 6, 2, mend(1)))
S('Sanctuary', 3, bolt(F), mend(1), halo(4, 8))
S('Purify', 2, bolt(F), cleanse)
S('Radiant Burst', 3, nova(F), mend(1))
S('Sunbeam', 2, lance(), harm(1), c.dazed(3))
S('Watchful Eye', 1, lob(), reveal(14, 12))
S('Halo Shield', 2, touch(F), c.shelled(10))
S('Second Dawn', 4, touch(F), c.unyielding(5), mend(1))
S('Judgement', 2, bolt(), when('marked', harm(2), push(2)))
S('Beacon', 1, bolt({range:24}), c.marked(10), reveal(4, 10))
S('Truth Flash', 2, nova({radius:6}), strip, reveal(6, 4))
S('Shared Burden', 2, tether({who:'friends', seconds:12}), c.linked(1.5))
S('Ward of Clarity', 2, touch(F), cleanse, c.clearheaded(8))
S('Blessed Ground', 3, self(), zone(3, 10, 1, c.regrowing(4)))
S('Blinding Halo', 2, aura({every:3}), c.dazed(1.5), c.marked(3))
S('Chain of Mending', 3, chain(F), mend(1))
S('Searing Truth', 2, bolt(), when('aided', harm(2)), c.marked(5))
S('Guiding Star', 2, seeker(F), mend(1), c.swift(5))
S('Martyrdom', 3, nova({who:'friends', radius:6}), mend(2), user(harm(1)))
S('Aegis Line', 3, line({who:'friends', seconds:10}), c.arrowproof(4))
S('Daybreak', 4, spot({delay:1.2, radius:4}), strip, harm(1), c.dazed(4))

// ---- Shade: hides, blinds, quiets and takes away ------------------------------------------
school = 'shade'
S('Veil of Dusk', 2, bolt(F), mend(1), veil(8))
S('Shadow Cloak', 2, self(), veil(10), when('hurt', c.quick(4)))
S('Blackout', 2, spot({radius:3}), c.dazed(5))
S('Hush', 2, bolt(), c.silenced(5))
S('Wither', 2, bolt(), harm(1), c.withered(8))
S('Life Thief', 2, bolt(), harm(1), user(mend(1)))
S('Night Edge', 1, coat({hits:1}), when('unaware', harm(3)))
S('Curse Transfer', 2, bolt(), hand)
S('Pickpocket Charm', 2, touch(), steal)
S('Long Shadow', 2, line(), c.silenced(3), c.marked(5))
S('Gloom', 3, aura(), c.dazed(2.5), c.dulled(2.5))
S('Whisper Step', 1, self(), c.hushed(15), c.nimble(15))
S('Ambush Ground', 2, trap(), c.silenced(4), c.exposed(6))
S('Umbral Lance', 2, lance(), when('unaware', harm(2)), c.dulled(6))
S('Hexed Seeker', 2, seeker(), c.clumsy(6), c.silenced(3))
S('Dread Mark', 2, bolt(), c.marked(12), fell(12, user(veil(6))))
S('Mass Vanish', 4, nova({who:'friends', radius:5}), veil(6))
S('Shadow Hook', 2, bolt(), pull(4), c.dazed(3))
S('Leech Field', 3, spot({delay:0.8}), zone(2.5, 8, 2, harm(1), user(mend(1))))
S('Eclipse', 4, nova({radius:8}), c.dazed(4), c.silenced(4))
S('Doubt', 1, bolt(), c.dulled(8), c.clumsy(4))
S('Sap Chain', 2, chain(), when('ailing', harm(1)), c.withered(6))

// ---- Wind: moves you, and moves them -------------------------------------------------------
school = 'wind'
S('Gust', 1, cone(), push(2))
S('Updraft', 1, self(), leap(12, 0), c.surefooted(4))
S('Dash', 1, self(), leap(2, 13))
S('Air Step', 2, self(), c.springy(10), c.surefooted(10))
S('Vacuum', 2, spot({radius:4}), pull(4))
S('Wind Blade', 1, returning(), harm(1))
S('Tailwind', 2, nova(F), c.quick(6))
S('Whirlwind', 3, lob(), zone(2.5, 7, 1, pull(1), lift(6)))
S('Feather Fall', 1, nova({who:'friends', radius:5}), c.surefooted(12))
S('Arrow Ward', 2, aura({who:'friends', every:3}), c.arrowproof(3.5))
S('Gale Volley', 2, volley({count:4}), push(1), when('airborne', harm(1)))
S('Skyhook', 2, bolt(), lift(9), when('mounted', push(3)))
S('Wall Runner', 1, self(), c.wallborne(12))
S('Breath Stealer', 2, tether({reach:6}), c.silenced(1.5), when('far', pull(3)))
S('Slipstream', 2, self(), c.swift(8), c.nimble(8))
S('Parting Gale', 2, nova({radius:3}), push(3), user(leap(4, -8)))
S('Zephyr Edge', 1, coat({hits:4}), push(1), user(c.quick(2)))
S('Windborne Friend', 2, bolt(F), leap(11, 0), c.surefooted(6))
S('Shearing Fan', 2, fan({count:3, arc:30}), harm(1), strip)
S('Eye of Calm', 2, self(), zone(3, 8, 1, c.mirrored(1.5), c.arrowproof(1.5)))
S('Spring Trap', 1, trap(), leap(10, 6))
S('Thin Air', 2, bolt(), c.clumsy(5), when('airborne', c.grounded(4)))
S('Hurricane', 4, aura({radius:5, seconds:6, every:1.5}), push(2), c.dazed(1))

// ---- War: weapons, warbands and marks ------------------------------------------------------
school = 'war'
S('Keen Edge', 1, self(), c.keen(12))
S('Rallying Cry', 3, nova({who:'friends', radius:7}), c.keen(8), c.steadfast(8))
S('Mark for Death', 2, bolt({range:24}), c.marked(8), c.exposed(8))
S('Sundering Strike', 1, coat(), c.exposed(6))
S('Battle Trance', 2, self(), c.hasty(8), c.leeching(8))
S('Spectral Spear', 2, returning({range:14, speed:22}), harm(1), hook)
S('Blade Fan', 2, fan({count:7, arc:90, range:6}), harm(1))
S('Whirling Steel', 3, aura({radius:2.2, seconds:5, every:1}), harm(1))
S('Execution', 2, touch(), when('hurt', harm(2)), when('down', harm(1)))
S('Giant Slayer', 2, bolt(), when('whole', harm(2)), when('mounted', harm(1)))
S('Disarming Word', 2, bolt(), c.disarmed(3))
S('Shield Wall', 3, line({who:'friends', length:5}), c.shelled(5), c.steadfast(5))
S('Blood Oath', 2, self(), harm(1), c.keen(10), c.leeching(10))
S('Sweeping Stance', 1, self(), c.sweeping(10), c.piercing(10))
S('War Drum', 3, aura({who:'friends', radius:6}), c.quick(2.5), c.forceful(2.5))
S('Finisher', 1, coat({hits:1}), when('down', harm(2)), user(c.quick(3)))
S('Rain of Spears', 4, spot({delay:1.3, radius:3.5}), harm(2), c.grounded(3), c.bleeding(4))
S('Duel', 3, tether({seconds:10}), c.cowed(0.5), c.marked(1.5))
S('Hold the Line', 2, spot({who:'friends', delay:0.4}), zone(3, 8, 1, c.steadfast(1.5), c.forceful(1.5)))
S('Vengeance', 2, touch(F), fell(12, {...burst(4, harm(2), push(2)), who:'foes'}))
S('Trophy Hunter', 2, bolt(), harm(1), fell(6, user(mend(1), c.keen(8))))
S('Second Volley', 2, volley({count:2}), harm(1), c.exposed(3))

// ---- Rift: places, and who stands in them ---------------------------------------------------
school = 'rift'
S('Blink', 1, self(), blink(7))
S('Trade Places', 2, bolt(), swap)
S('Anchor Point', 2, self(), anchor(12))
S('Banish', 2, bolt(), scatter(8))
S('Rescue', 3, bolt({who:'friends', range:22}), fetch, c.shelled(4))
S('Summon Foe', 2, bolt({range:22}), fetch, c.clumsy(3))
S('Unravel', 2, touch(), scatter(5), strip)
S('Blink Strike', 2, self(), blink(5), c.keen(2))
S('Rift Snare', 2, trap(), scatter(10), c.dazed(3))
S('Fold Space', 3, spot({radius:3}), fetch)
S('Emergency Door', 2, self(), when('hurt', scatter(12), veil(4)))
S('Time Loop', 3, bolt(), anchor(4))
S('Leash', 2, tether({reach:7}), when('far', fetch))
S('Echo Bolt', 2, bolt(), harm(1), after(2, harm(1)))
S('Phase Walk', 2, self(), c.ghostly(8), c.arrowproof(8))
S('Mirror Trade', 2, bolt(F), swap, user(c.shelled(5)))
S('Scattering Nova', 3, nova({radius:3}), scatter(6))
S('Gravity Well', 3, lob(), zone(3.5, 6, 0.5, pull(1)), after(6, burst(3.5, push(3))))
S('Delayed Arrival', 2, self(), after(3, blink(12)))
S('Blade Out of Nowhere', 2, seeker({speed:12}), harm(1), when('unaware', scatter(4)))
S('Void Lance', 3, lance(), harm(1), strip)
S('Rift Edge', 1, coat({hits:1}), scatter(4))
S('Pull Through', 2, chain({count:2}), fetch)
S('Crossing', 2, line({seconds:10}), scatter(6))

// ---- Mind: what people believe, want and fear ------------------------------------------------
school = 'mind'
S('Lullaby', 2, bolt(), c.asleep(6))
S('Terror', 2, cone(), c.cowed(5))
S('Clear Mind', 1, self(), cleanse, c.clearheaded(6))
S('Empathy', 2, tether(), c.dulled(1.5), c.cowed(0.5))
S('Nightmare', 2, bolt(), ends('asleep', harm(2), c.cowed(6)))
S('Panic', 3, spot({radius:3}), c.cowed(4), scatter(3))
S('Foresight', 2, self(), c.farsighted(10), c.arrowproof(10))
S('Quicken Thought', 2, self(), c.primed(10), c.clearheaded(10))
S('Mind Spike', 2, bolt({speed:30}), when('winding', c.silenced(5)), when('aided', harm(1)))
S('Isolation', 2, bolt(), when('alone', harm(2), c.cowed(3)))
S('Mesmer Trap', 2, trap(), c.asleep(5), c.marked(8))
S('Battle Hymn', 3, aura({who:'friends', every:4}), cleanse)
S('Heavy Lids', 2, chain({count:3}), after(2, c.asleep(3)))
S('Crowd Fear', 3, nova({radius:6}), c.cowed(3), when('alone', c.disarmed(2)))
S('Focus', 2, touch(F), c.primed(8), c.hasty(5))
S('Dream Walk', 2, bolt(), when('asleep', swap), when('asleep', user(veil(4))))
