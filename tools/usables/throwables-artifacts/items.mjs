// Throwables, devices and artifacts, one line each. check.mjs turns them into server/usables/.
// Every number is a placeholder to tune.

const has = (is, seconds) => ({do: 'has', is, ...(seconds ? {seconds} : {})})
const harm = n => ({do: 'harm', n}), mend = n => ({do: 'mend', n}), push = n => ({do: 'push', n})
const burst = (radius, who, ...then) => ({do: 'burst', radius, who, then})
const zone = (radius, seconds, every, ...then) => ({do: 'zone', radius, seconds, every, who: 'foes', then})
const reveal = (radius, seconds) => ({do: 'reveal', radius, seconds})

// How it reaches somebody. lob: thrown, and falls by `gravity`. trap: laid at the user's feet, live after `arm` seconds;
// with `keeps` it stays and works on whoever stands there, without it the first one uses it up.
const lob = (speed, range, gravity, more = {}) => ({kind: 'lob', who: 'foes', speed, range, gravity, ...more})
const trap = (arm, seconds, reach, more = {}) => ({kind: 'trap', who: 'foes', arm, seconds, reach, keeps: false, ...more})

// [charges, seconds for one charge to come back, seconds to wind up, seconds to recover]; then form, effects, recipe, where it is made and sold, and how long making takes.
// Each is used in the free offhand, thrown or put down. `ai`: when an NPC that has one uses it.
const use = kind => (family, id, name, text, [charges, every, cast, recover], form, does, from, building, seconds, more = {}) =>
  ({family, id, name, kind, text, charges, every, cast, recover, motion: form.kind === 'trap' || form.kind === 'self' ? 'place' : 'throw', form, does, from, building, seconds, ...more})
const T = use('throwable'), D = use('device')
const FOE = {ai: 'foe'}, FRIEND = {ai: 'friend'}

export const throwables = [
  // Knives: quick, flat, close.
  T('knife', 'throwing_knife', 'Throwing knife', 'A quick, straight throw.', [3, 5, 0.1, 0.35], lob(26, 14, 4), [harm(1)], {wood: 5, metal: 3}, 'smith', 8, FOE),
  T('knife', 'rime_shiv', 'Rime shiv', 'Whoever it hits walks at half speed for 3 seconds, and can\u2019t sprint.', [2, 8, 0.1, 0.4], lob(24, 13, 4), [harm(1), has('slowed', 3)], {metal: 4, gems: 3}, 'smith', 10, FOE),
  T('knife', 'hunters_mark', 'Hunter\u2019s mark', 'No damage. For 6 seconds they can\u2019t hide, and the next hit on them does 1 more damage.', [2, 9, 0.1, 0.4], lob(26, 14, 4), [has('marked', 6)], {metal: 3, gems: 4}, 'smith', 10, FOE),
  // Darts: light and far, mostly for what they carry.
  T('dart', 'reed_dart', 'Reed dart', 'Light, fast and easy to spare.', [5, 3, 0.05, 0.3], lob(34, 20, 6), [harm(1)], {wood: 10, metal: 1}, 'barracks', 6, FOE),
  T('dart', 'hush_dart', 'Hush dart', 'No damage. For 3 seconds they can\u2019t use quick items, a staff or a wand.', [2, 14, 0.05, 0.4], lob(32, 20, 6), [has('silenced', 3)], {wood: 8, gems: 5}, 'arcane', 10, FOE),
  T('dart', 'lantern_dart', 'Lantern dart', 'Shows your side everybody within 6 cells of where it lands, for 8 seconds.', [2, 15, 0.05, 0.3], lob(30, 30, 8), [harm(1), reveal(6, 8)], {wood: 8, gems: 3}, 'barracks', 10),
  T('dart', 'long_needle', 'Long needle', 'Goes through three foes in a line.', [2, 7, 0.15, 0.45], {kind: 'lance', who: 'foes', speed: 40, range: 24, through: 2}, [harm(1)], {wood: 5, metal: 4}, 'smith', 10, FOE),
  T('dart', 'kind_dart', 'Kind dart', 'Gives a hurt friend 1 health.', [2, 12, 0.05, 0.4], lob(30, 18, 5, {who: 'friends'}), [mend(1)], {wood: 8, cloth: 2, gems: 3}, 'temple', 10, FRIEND),
  // Axes: slow, heavy, falling.
  T('axe', 'throwing_axe', 'Throwing axe', 'A heavy throw that can knock somebody off balance.', [2, 7, 0.3, 0.6], lob(18, 12, 12), [harm(1), push(1)], {wood: 6, metal: 5}, 'barracks', 12, FOE),
  T('axe', 'splitting_axe', 'Splitting axe', 'Slow to throw. For 6 seconds, the next hit on them throws them much harder.', [1, 10, 0.6, 0.8], lob(16, 10, 14), [harm(1), has('brittle', 6)], {wood: 8, metal: 9}, 'barracks', 18, FOE),
  T('axe', 'cinder_axe', 'Cinder axe', 'Whoever it hits burns for 4 seconds: 1 more damage every 2 seconds.', [1, 12, 0.35, 0.6], lob(18, 12, 12), [harm(1), has('burning', 4)], {wood: 6, metal: 6, gems: 4}, 'smith', 16, FOE),
  T('axe', 'gale_axe', 'Gale axe', 'Knocks whoever it hits down, and 2 cells back.', [1, 10, 0.4, 0.6], lob(20, 12, 10), [harm(1), push(3)], {wood: 6, metal: 6, gems: 3}, 'barracks', 16, FOE),
]

export const devices = [
  // Thrown in an arc.
  D('bomb', 'ember_pot', 'Ember pot', 'Bursts where it lands. 1 damage to foes within 2 cells.', [2, 12, 0.3, 0.6], lob(13, 13, 14), [burst(2, 'foes', harm(1))], {stone: 5, metal: 4, wood: 5}, 'siege', 12, FOE),
  D('bomb', 'wildfire_lantern', 'Wildfire lantern', 'Burns the ground for 6 seconds.', [1, 20, 0.35, 0.6], lob(12, 12, 14), [zone(2, 6, 2, harm(1))], {metal: 5, gems: 4}, 'siege', 16, FOE),
  D('bomb', 'winter_flask', 'Winter flask', 'No damage. Every foe within 3 cells walks at half speed for 3 seconds.', [1, 16, 0.3, 0.6], lob(13, 13, 14), [burst(3, 'foes', has('slowed', 3))], {stone: 5, gems: 5}, 'arcane', 14, FOE),
  D('bomb', 'thunder_bell', 'Thunder bell', 'No damage. Knocks every foe within 2 cells off balance.', [1, 18, 0.35, 0.6], lob(13, 12, 14), [burst(2, 'foes', push(2))], {metal: 10}, 'siege', 16, FOE),
  D('bomb', 'mercy_censer', 'Mercy censer', 'You and your friends within 3 cells of it get 1 health.', [1, 30, 0.35, 0.6], lob(12, 12, 14, {who: 'friends'}), [burst(3, 'friends', mend(1))], {metal: 4, cloth: 3, gems: 7}, 'temple', 18, FRIEND),
  D('bomb', 'dull_glass', 'Dull glass', 'Foes within 3 cells lose every condition, good and bad. You and your friends lose only the bad ones.', [1, 22, 0.3, 0.5], lob(14, 14, 12),
    [burst(3, 'foes', {do: 'cleanse'}, {do: 'strip'}), burst(3, 'friends', {do: 'cleanse'})], {stone: 8, gems: 7}, 'arcane', 18),
  // Laid at the user's feet. Only a foe sets one off, and none hurts a wall or a house.
  D('trap', 'snapper', 'Snapper', 'Does 1 damage to the first foe who steps on it. They walk at half speed for 4 seconds.', [2, 20, 0.5, 0.4], trap(1, 90, 0.6), [harm(1), has('slowed', 4)], {wood: 5, metal: 8}, 'smith', 16),
  D('trap', 'ember_rune', 'Ember rune', 'Bursts when a foe comes close. 1 damage to foes within 2 cells.', [1, 24, 0.6, 0.4], trap(1.5, 90, 1), [burst(2, 'foes', harm(1))], {stone: 8, gems: 6}, 'arcane', 18),
  D('trap', 'rime_rune', 'Rime rune', 'Slows every foe within 3 cells by half for 4 seconds.', [1, 22, 0.6, 0.4], trap(1.5, 90, 1), [burst(3, 'foes', has('slowed', 4))], {stone: 8, gems: 5}, 'arcane', 16),
  D('trap', 'sleeping_bell', 'Sleeping bell', 'Rings when a foe steps on it, and knocks every foe within 2 cells off balance.', [1, 24, 0.6, 0.4], trap(1.5, 90, 0.8), [burst(2, 'foes', push(2))], {metal: 10, stone: 5}, 'siege', 16),
  D('trap', 'chime_thread', 'Chime thread', 'When a foe crosses it, your side sees everybody within 8 cells for 8 seconds.', [2, 20, 0.4, 0.3], trap(0.5, 240, 1.5), [reveal(8, 8)], {metal: 3, fiber: 10}, 'siege', 10),
  D('trap', 'bramble_seed', 'Bramble seed', 'A patch of thorns for 20 seconds. Foes in it walk at half speed.', [1, 30, 0.6, 0.4], trap(1, 20, 2, {keeps: true}), [has('slowed', 0.5)], {wood: 12, food: 8, gems: 2}, 'siege', 14),
  D('trap', 'tell_tale_rune', 'Tell-tale rune', 'Whoever steps on it can\u2019t hide for 10 seconds, and the next hit on them does 1 more damage.', [1, 20, 0.5, 0.4], trap(1, 120, 0.8), [has('marked', 10)], {stone: 6, gems: 4}, 'arcane', 14),
  D('ward', 'shelter_stone', 'Shelter stone', 'Takes the next 2 damage meant for you and your friends within 2 cells. It lasts 12 seconds.', [1, 45, 0.6, 0.5], {kind: 'self', who: 'self'}, [{do: 'halo', takes: 2, seconds: 12, radius: 2}], {stone: 12, gems: 9}, 'temple', 22, {ai: 'hurt'}),
]

// Worn, never used by hand: they work with both hands full. Each answers one event, then rests for `cooldown` seconds, or works all the `while` its test (`if`) holds.
// All that answer `falling` share one deadline, so a second one never saves somebody sooner.
const SLOT = {amulet: ['amulet'], ring: ['ringLeft', 'ringRight'], belt: ['belt']}
const A = (slot, id, name, text, what, from, building, seconds) => ({family: 'artifact', id, name, kind: 'artifact', text, slots: SLOT[slot], ...what, ...(what.on === 'falling' ? {shares: 'falling'} : {}), from, building, seconds})
const on = (event, cooldown, does) => ({on: event, cooldown, does})
export const artifacts = [
  A('amulet', 'phoenix_feather', 'Phoenix feather', 'When you would fall, you go down for a moment, then stand up with 2 health. Once every 30 minutes.', on('falling', 1800, [{do: 'revive', n: 2, down: 1.5}]), {gold: 80, gems: 20, cloth: 4}, 'temple', 40),
  A('ring', 'red_garnet_ring', 'Red garnet ring', 'Bringing down a foe gives you 1 health.', on('felled', 45, [mend(1)]), {metal: 4, gems: 9}, 'temple', 22),
  A('ring', 'cutpurse_ring', 'Cutpurse ring', 'A hit makes you unseen for 2 seconds. Attacking ends it.', on('struck', 60, [{do: 'veil', seconds: 2}]), {metal: 3, gems: 11}, 'arcane', 22),
  A('amulet', 'grudge_coin', 'Grudge coin', 'When you\u2019re hurt, your next hit within 4 seconds does 1 more damage.', on('struck', 20, [has('keen', 4)]), {gold: 60, metal: 4, gems: 4}, 'smith', 18),
  A('amulet', 'storm_medal', 'Storm medal', 'When you\u2019re hit, foes within 2 cells stagger back.', on('struck', 25, [burst(2, 'foes', push(2))]), {metal: 6, gems: 10}, 'arcane', 24),
  A('belt', 'ironbark_sash', 'Ironbark sash', 'At half health or less, you can\u2019t be thrown, dragged or knocked down.', {while: [has('steadfast')], if: 'hurt'}, {wood: 20, cloth: 4}, 'hall', 16),
]

// What its shop always wants to have, and how many: the rest of a shelf goes to what takes turns there from day to day.
export const FLAGSHIPS = {
  throwing_knife: 2, hunters_mark: 2, snapper: 1, grudge_coin: 1, // smith
  throwing_axe: 2, reed_dart: 2, gale_axe: 2, // barracks
  ember_pot: 1, wildfire_lantern: 1, thunder_bell: 1, sleeping_bell: 1, bramble_seed: 1, chime_thread: 1, // siege
  kind_dart: 2, mercy_censer: 1, shelter_stone: 1, phoenix_feather: 1, red_garnet_ring: 1, // temple
  ember_rune: 1, rime_rune: 1, winter_flask: 1, dull_glass: 1, storm_medal: 1, cutpurse_ring: 1, // arcane
  ironbark_sash: 1, // hall
}
