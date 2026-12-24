// Throwables, devices and artifacts, one line each. check.mjs turns them into server/usables/.
// Every number is a placeholder to tune.

const has = (is, seconds) => ({do: 'has', is, ...(seconds ? {seconds} : {})})
const harm = n => ({do: 'harm', n}), mend = n => ({do: 'mend', n}), push = n => ({do: 'push', n}), pull = n => ({do: 'pull', n}), lift = n => ({do: 'lift', n})
const burst = (radius, who, ...then) => ({do: 'burst', radius, who, then})
const zone = (radius, seconds, every, ...then) => ({do: 'zone', radius, seconds, every, who: 'foes', then})
const reveal = (radius, seconds) => ({do: 'reveal', radius, seconds})
const user = (...then) => ({do: 'user', then}), other = (...then) => ({do: 'other', then}) // back on who used it; on the other one in the event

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
  T('knife', 'fan_of_knives', 'Fan of knives', 'Three knives at once, spread in front of you. Each foe is hit once.', [1, 9, 0.2, 0.6],
    {kind: 'fan', who: 'foes', speed: 24, range: 7, count: 3, arc: 40, once: true}, [harm(1)], {wood: 10, metal: 6}, 'smith', 14, FOE),
  T('knife', 'rime_shiv', 'Rime shiv', 'Whoever it hits walks at half speed for 3 seconds, and can\u2019t sprint.', [2, 8, 0.1, 0.4], lob(24, 13, 4), [harm(1), has('slowed', 3)], {metal: 4, gems: 3}, 'smith', 10, FOE),
  T('knife', 'hunters_mark', 'Hunter\u2019s mark', 'No damage. For 6 seconds they can\u2019t hide, and the next hit on them does 1 more damage.', [2, 9, 0.1, 0.4], lob(26, 14, 4), [has('marked', 6)], {metal: 3, gems: 4}, 'smith', 10, FOE),
  T('knife', 'red_thimble', 'Red thimble', 'If it hits, you get 1 health back.', [1, 20, 0.2, 0.6], lob(22, 9, 4), [harm(1), user(mend(1))], {metal: 4, gems: 8}, 'temple', 18, FOE),
  T('knife', 'changeling_dagger', 'Changeling dagger', 'You and whoever it hits trade places, if both places are clear.', [1, 18, 0.25, 0.5], lob(22, 12, 4), [harm(1), {do: 'swap'}], {metal: 4, gems: 8}, 'arcane', 18),
  // Darts: light and far, mostly for what they carry.
  T('dart', 'reed_dart', 'Reed dart', 'Light, fast and easy to spare.', [5, 3, 0.05, 0.3], lob(34, 20, 6), [harm(1)], {wood: 10, metal: 1}, 'barracks', 6, FOE),
  T('dart', 'briar_thorn', 'Briar thorn', 'Two seconds after it hits, it does 1 more damage.', [3, 7, 0.05, 0.4], lob(32, 18, 6), [harm(1), {do: 'after', seconds: 2, then: [harm(1)]}], {wood: 8, fiber: 10}, 'barracks', 8, FOE),
  T('dart', 'drowse_dart', 'Drowse dart', 'No damage. Attacks take half as long again for 4 seconds.', [2, 10, 0.05, 0.4], lob(32, 18, 6), [has('clumsy', 4)], {wood: 8, food: 10, gems: 2}, 'barracks', 10, FOE),
  T('dart', 'hush_dart', 'Hush dart', 'No damage. For 3 seconds they can\u2019t use quick items, a staff or a wand.', [2, 14, 0.05, 0.4], lob(32, 20, 6), [has('silenced', 3)], {wood: 8, gems: 5}, 'arcane', 10, FOE),
  T('dart', 'lantern_dart', 'Lantern dart', 'Shows your side everybody within 6 cells of where it lands, for 8 seconds.', [2, 15, 0.05, 0.3], lob(30, 30, 8), [harm(1), reveal(6, 8)], {wood: 8, gems: 3}, 'barracks', 10),
  T('dart', 'long_needle', 'Long needle', 'Goes through three foes in a line.', [2, 7, 0.15, 0.45], {kind: 'lance', who: 'foes', speed: 40, range: 24, through: 2}, [harm(1)], {wood: 5, metal: 4}, 'smith', 10, FOE),
  T('dart', 'kind_dart', 'Kind dart', 'Gives a hurt friend 1 health.', [2, 12, 0.05, 0.4], lob(30, 18, 5, {who: 'friends'}), [mend(1)], {wood: 8, cloth: 2, gems: 3}, 'temple', 10, FRIEND),
  // Axes: slow, heavy, falling.
  T('axe', 'throwing_axe', 'Throwing axe', 'A heavy throw that can knock somebody off balance.', [2, 7, 0.3, 0.6], lob(18, 12, 12), [harm(1), push(1)], {wood: 6, metal: 5}, 'barracks', 12, FOE),
  T('axe', 'splitting_axe', 'Splitting axe', 'Slow to throw. For 6 seconds, the next hit on them throws them much harder.', [1, 10, 0.6, 0.8], lob(16, 10, 14), [harm(1), has('brittle', 6)], {wood: 8, metal: 9}, 'barracks', 18, FOE),
  T('axe', 'hook_axe', 'Hook axe', 'Pulls whoever it hits 3 cells toward you.', [1, 11, 0.35, 0.6], lob(20, 12, 8), [harm(1), pull(3)], {wood: 6, metal: 8}, 'barracks', 16, FOE),
  T('axe', 'shield_biter', 'Shield biter', 'For 3 seconds, no ward or magic shell protects whoever it hits.', [1, 12, 0.4, 0.6], lob(18, 11, 12),
    [harm(1), has('exposed', 3)], {wood: 6, metal: 8}, 'smith', 16, FOE),
  T('axe', 'cinder_axe', 'Cinder axe', 'Whoever it hits burns for 4 seconds: 1 more damage every 2 seconds.', [1, 12, 0.35, 0.6], lob(18, 12, 12), [harm(1), has('burning', 4)], {wood: 6, metal: 6, gems: 4}, 'smith', 16, FOE),
  T('axe', 'rootbound_axe', 'Rootbound axe', 'Holds whoever it hits where they stand for 1.5 seconds. They can still fight.', [1, 13, 0.35, 0.6], lob(18, 11, 12), [harm(1), has('rooted', 1.5)], {wood: 14, metal: 5, gems: 3}, 'barracks', 16, FOE),
  T('axe', 'gale_axe', 'Gale axe', 'Knocks whoever it hits down, and 2 cells back.', [1, 10, 0.4, 0.6], lob(20, 12, 10), [harm(1), push(3)], {wood: 6, metal: 6, gems: 3}, 'barracks', 16, FOE),
]

export const devices = [
  // Thrown in an arc.
  D('bomb', 'ember_pot', 'Ember pot', 'Bursts where it lands. 1 damage to foes within 2 cells.', [2, 12, 0.3, 0.6], lob(13, 13, 14), [burst(2, 'foes', harm(1))], {stone: 5, metal: 4, wood: 5}, 'siege', 12, FOE),
  D('bomb', 'wildfire_lantern', 'Wildfire lantern', 'Burns the ground for 6 seconds.', [1, 20, 0.35, 0.6], lob(12, 12, 14), [zone(2, 6, 2, harm(1))], {metal: 5, gems: 4}, 'siege', 16, FOE),
  D('bomb', 'winter_flask', 'Winter flask', 'No damage. Every foe within 3 cells walks at half speed for 3 seconds.', [1, 16, 0.3, 0.6], lob(13, 13, 14), [burst(3, 'foes', has('slowed', 3))], {stone: 5, gems: 5}, 'arcane', 14, FOE),
  D('bomb', 'thunder_bell', 'Thunder bell', 'No damage. Knocks every foe within 2 cells off balance.', [1, 18, 0.35, 0.6], lob(13, 12, 14), [burst(2, 'foes', push(2))], {metal: 10}, 'siege', 16, FOE),
  D('bomb', 'jar_of_wind', 'Jar of wind', 'Knocks foes within 2 cells down and back. If you\u2019re that close, it throws you up instead.', [1, 14, 0.25, 0.5], lob(13, 12, 14),
    [burst(2, 'foes', push(3)), burst(2, 'self', lift(10))], {stone: 5, gems: 6}, 'arcane', 14, FOE),
  D('bomb', 'gathering_star', 'Gathering star', 'Pulls every foe within 4 cells toward it.', [1, 18, 0.35, 0.6], lob(12, 13, 12), [burst(4, 'foes', pull(3))], {metal: 4, gems: 9}, 'arcane', 18, FOE),
  D('bomb', 'scatter_pod', 'Scatter pod', 'Five sparks in a wide spread. Whoever one hits burns for 3 seconds.', [1, 18, 0.35, 0.6], {kind: 'fan', who: 'foes', speed: 12, range: 9, gravity: 14, count: 5, arc: 50, once: true}, [has('burning', 3)], {wood: 12, gems: 5}, 'siege', 18, FOE),
  D('bomb', 'mercy_censer', 'Mercy censer', 'You and your friends within 3 cells of it get 1 health.', [1, 30, 0.35, 0.6], lob(12, 12, 14, {who: 'friends'}), [burst(3, 'friends', mend(1))], {metal: 4, cloth: 3, gems: 7}, 'temple', 18, FRIEND),
  D('bomb', 'dull_glass', 'Dull glass', 'Foes within 3 cells lose every condition, good and bad. You and your friends lose only the bad ones.', [1, 22, 0.3, 0.5], lob(14, 14, 12),
    [burst(3, 'foes', {do: 'cleanse'}, {do: 'strip'}), burst(3, 'friends', {do: 'cleanse'})], {stone: 8, gems: 7}, 'arcane', 18),
  D('bomb', 'watch_candle', 'Watch candle', 'Shows your side everybody within 10 cells for 12 seconds. Foes within 3 cells can\u2019t see far for 3 seconds.', [1, 30, 0.25, 0.5], lob(12, 14, 12),
    [reveal(10, 12), burst(3, 'foes', has('dazed', 3))], {cloth: 2, gems: 5}, 'temple', 14),
  // Laid at the user's feet. Only a foe sets one off, and none hurts a wall or a house.
  D('trap', 'snapper', 'Snapper', 'Does 1 damage to the first foe who steps on it. They walk at half speed for 4 seconds.', [2, 20, 0.5, 0.4], trap(1, 90, 0.6), [harm(1), has('slowed', 4)], {wood: 5, metal: 8}, 'smith', 16),
  D('trap', 'ember_rune', 'Ember rune', 'Bursts when a foe comes close. 1 damage to foes within 2 cells.', [1, 24, 0.6, 0.4], trap(1.5, 90, 1), [burst(2, 'foes', harm(1))], {stone: 8, gems: 6}, 'arcane', 18),
  D('trap', 'rime_rune', 'Rime rune', 'Slows every foe within 3 cells by half for 4 seconds.', [1, 22, 0.6, 0.4], trap(1.5, 90, 1), [burst(3, 'foes', has('slowed', 4))], {stone: 8, gems: 5}, 'arcane', 16),
  D('trap', 'spring_plate', 'Spring plate', 'Throws the first foe who steps on it high into the air.', [1, 20, 0.5, 0.4], trap(1, 90, 0.7), [lift(10)], {wood: 8, metal: 9}, 'siege', 18),
  D('trap', 'snare_vine', 'Snare vine', 'Holds the first foe who steps on it for 2.5 seconds.', [2, 18, 0.5, 0.4], trap(1, 120, 0.7), [has('rooted', 2.5)], {wood: 10, fiber: 15}, 'siege', 12),
  D('trap', 'leaping_plate', 'Leaping plate', 'You and your friends jump twice as high from it. It lasts 45 seconds.', [1, 40, 0.5, 0.4], trap(0.5, 45, 0.7, {who: 'friends', keeps: true}), [has('springy', 0.5)], {wood: 12, metal: 8, gems: 2}, 'siege', 18),
  D('trap', 'chime_thread', 'Chime thread', 'When a foe crosses it, your side sees everybody within 8 cells for 8 seconds.', [2, 20, 0.4, 0.3], trap(0.5, 240, 1.5), [reveal(8, 8)], {metal: 3, fiber: 10}, 'siege', 10),
  D('trap', 'bramble_seed', 'Bramble seed', 'A patch of thorns for 20 seconds. Foes in it walk at half speed.', [1, 30, 0.6, 0.4], trap(1, 20, 2, {keeps: true}), [has('slowed', 0.5)], {wood: 12, food: 8, gems: 2}, 'siege', 14),
  D('trap', 'sleeping_bell', 'Sleeping bell', 'Rings when a foe steps on it, and knocks every foe within 2 cells off balance.', [1, 24, 0.6, 0.4], trap(1.5, 90, 0.8), [burst(2, 'foes', push(2))], {metal: 10, stone: 5}, 'siege', 16),
  D('trap', 'tell_tale_rune', 'Tell-tale rune', 'Whoever steps on it can\u2019t hide for 10 seconds, and the next hit on them does 1 more damage.', [1, 20, 0.5, 0.4], trap(1, 120, 0.8), [has('marked', 10)], {stone: 6, gems: 4}, 'arcane', 14),
  D('ward', 'shelter_stone', 'Shelter stone', 'Takes the next 2 damage meant for you and your friends within 2 cells. It lasts 12 seconds.', [1, 45, 0.6, 0.5], {kind: 'self', who: 'self'}, [{do: 'halo', takes: 2, seconds: 12, radius: 2}], {stone: 12, gems: 9}, 'temple', 22, {ai: 'hurt'}),
]

// Worn, never used by hand: they work with both hands full. Each answers one event, then rests for `cooldown` seconds, or works all the `while` its test (`if`) holds.
// All that answer `falling` share one deadline, so a second one never saves somebody sooner.
const SLOT = {amulet: ['amulet'], ring: ['ringLeft', 'ringRight'], belt: ['belt'], hands: ['hands']}
const A = (slot, id, name, text, what, from, building, seconds) => ({family: 'artifact', id, name, kind: 'artifact', text, slots: SLOT[slot], ...what, ...(what.on === 'falling' ? {shares: 'falling'} : {}), from, building, seconds})
const on = (event, cooldown, does, more = {}) => ({on: event, cooldown, does, ...more})
export const artifacts = [
  // Staying alive
  A('amulet', 'phoenix_feather', 'Phoenix feather', 'When you would fall, you go down for a moment, then stand up with 2 health. Once every 30 minutes.', on('falling', 1800, [{do: 'revive', n: 2, down: 1.5}]), {gold: 80, gems: 20, cloth: 4}, 'temple', 40),
  A('amulet', 'last_candle', 'Last candle', 'When you would fall, you keep 1 health for 4 seconds, then fall. Hurt a foe in that time, and you live.', on('falling', 1200, [{do: 'linger', seconds: 4}]), {gold: 40, gems: 14, cloth: 3}, 'temple', 34),
  A('amulet', 'glass_heart', 'Glass heart', 'Takes one hit for you whole, then mends itself.', on('struck', 180, [{do: 'absorb'}]), {stone: 10, gems: 14}, 'arcane', 30),
  A('ring', 'red_garnet_ring', 'Red garnet ring', 'Bringing down a foe gives you 1 health.', on('felled', 45, [mend(1)]), {metal: 4, gems: 9}, 'temple', 22),
  A('hands', 'menders_gloves', 'Mender\u2019s gloves', 'When you heal a friend, you get 1 health too.', on('gaveHealth', 20, [mend(1)]), {cloth: 6, gems: 5}, 'temple', 18),
  A('belt', 'ironbark_sash', 'Ironbark sash', 'At half health or less, you can\u2019t be thrown, dragged or knocked down.', {while: [has('steadfast')], if: 'hurt'}, {wood: 20, cloth: 4}, 'hall', 16),
  A('amulet', 'sand_locket', 'Sand locket', 'For 2 seconds after a hit leaves you at 1 health, nothing can bring you down.', on('low', 240, [has('unyielding', 2)]), {gold: 40, stone: 10, gems: 12}, 'arcane', 30),
  A('ring', 'clear_water_ring', 'Clear water ring', 'A bad condition put on you ends at once.', on('afflicted', 40, [{do: 'cleanse'}]), {metal: 3, gems: 8}, 'temple', 20),
  // Hitting back
  A('belt', 'thorn_girdle', 'Thorn girdle', 'Whoever hits you up close takes 1 damage.', on('struck', 12, [other(harm(1))], {cause: 'strike'}), {wood: 10, metal: 6, fiber: 10}, 'smith', 18),
  A('amulet', 'storm_medal', 'Storm medal', 'When you\u2019re hit, foes within 2 cells stagger back.', on('struck', 25, [burst(2, 'foes', push(2))]), {metal: 6, gems: 10}, 'arcane', 24),
  A('ring', 'hoarfrost_ring', 'Hoarfrost ring', 'Whoever hits you up close walks at half speed for 2 seconds.', on('struck', 10, [other(has('slowed', 2))], {cause: 'strike'}), {metal: 3, gems: 7}, 'arcane', 18),
  A('ring', 'cutpurse_ring', 'Cutpurse ring', 'A hit makes you unseen for 2 seconds. Attacking ends it.', on('struck', 60, [{do: 'veil', seconds: 2}]), {metal: 3, gems: 11}, 'arcane', 22),
  A('hands', 'fencers_gloves', 'Fencer\u2019s gloves', 'For 2 seconds after your shield stops a hit, you wind up and recover a third quicker.', on('blocked', 6, [has('hasty', 2)]), {cloth: 5, metal: 5}, 'barracks', 16),
  A('hands', 'boar_grips', 'Boar grips', 'For 3 seconds after a bash or kick lands, your hits knock harder.', on('bashed', 8, [has('forceful', 3)]), {cloth: 4, metal: 6}, 'barracks', 14),
  A('amulet', 'grudge_coin', 'Grudge coin', 'When you\u2019re hurt, your next hit within 4 seconds does 1 more damage.', on('struck', 20, [has('keen', 4)]), {gold: 60, metal: 4, gems: 4}, 'smith', 18),
  // Hitting better
  A('ring', 'first_bite_ring', 'First bite ring', 'Your first hit on a foe at full health does 1 more damage.', on('hit', 15, [other(harm(1))], {if: {other: 'whole'}}), {metal: 6, gems: 8}, 'smith', 22),
  A('hands', 'fletchers_tab', 'Fletcher\u2019s tab', 'For 3 seconds after a shot of yours hits, your hits pass through one more foe.', on('shotHit', 10, [has('piercing', 3)]), {cloth: 4, wood: 10}, 'hall', 14),
  A('hands', 'jugglers_gloves', 'Juggler\u2019s gloves', 'A thrown item that hits takes 2 seconds off its own recharge.', on('thrownHit', 3, [{do: 'refund', what: 'this', seconds: 2}]), {cloth: 6, metal: 2}, 'hall', 14),
  A('belt', 'tinkers_bandolier', 'Tinker\u2019s bandolier', 'Your devices recharge a fifth faster while you wear it.', {while: [{do: 'recharge', what: 'device', by: 0.2}]}, {cloth: 8, metal: 4}, 'hall', 18),
  A('ring', 'echo_ring', 'Echo ring', 'After you use a scroll, your next one within 5 seconds needs no wind-up.', on('usedScroll', 45, [has('primed', 5)]), {metal: 3, gems: 11}, 'arcane', 24),
  A('amulet', 'falcon_eye', 'Falcon eye', 'Your shots show your side whoever is right around where they hit, for 5 seconds.', on('shotHit', 10, [other(reveal(1, 5))]), {wood: 10, gems: 7}, 'barracks', 18),
  A('ring', 'spark_ring', 'Spark ring', 'Bringing down a foe sends a spark to the nearest foe within 4 cells of you. 1 damage.', on('felled', 20, [{...burst(4, 'foes', harm(1)), most: 1}]), {metal: 5, gems: 12}, 'arcane', 26),
  // Moving
  A('amulet', 'cat_charm', 'Cat charm', 'The first hard landing does you no harm.', on('landing', 60, [{do: 'absorb'}]), {cloth: 4, gems: 6}, 'arcane', 16),
  A('hands', 'climbers_gloves', 'Climber\u2019s gloves', 'While you climb or hang from a ledge, foes notice you from half as far.', {while: [has('hushed')], if: 'climbing'}, {cloth: 6, metal: 3}, 'hall', 14),
  A('belt', 'couriers_sash', 'Courier\u2019s sash', 'You lose no speed when you turn.', {while: [has('nimble')]}, {cloth: 8, fiber: 10}, 'hall', 14),
  A('belt', 'kite_belt', 'Kite belt', 'At half health or less, you jump twice as high.', {while: [has('springy')], if: 'hurt'}, {cloth: 10, wood: 6, gems: 4}, 'hall', 20),
  A('ring', 'swift_ring', 'Swift ring', 'Bringing down a foe makes you walk half as fast again for 2 seconds.', on('felled', 8, [has('quick', 2)]), {metal: 4, gems: 7}, 'smith', 18),
  // With others
  A('amulet', 'captains_pin', 'Captain\u2019s pin', 'Bringing down a foe lets you and friends within 6 cells sprint faster for 5 seconds.', on('felled', 20, [burst(6, 'friends', has('swift', 5))]), {gold: 30, metal: 5, cloth: 3}, 'barracks', 18),
  A('ring', 'shared_cup_ring', 'Shared cup ring', 'When you drink a potion, the nearest hurt friend within 4 cells gets 1 health.', on('drank', 20, [{...burst(4, 'others', mend(1)), most: 1}]), {metal: 4, food: 15, gems: 6}, 'temple', 20),
  // Getting by
  A('belt', 'peddlers_belt', 'Peddler\u2019s belt', 'Your potions recharge a tenth faster while you wear it.', {while: [{do: 'recharge', what: 'potion', by: 0.1}]}, {cloth: 10, food: 10}, 'hall', 20),
  A('amulet', 'quiet_bell', 'Quiet bell', 'For 8 seconds after you bring down a foe, others notice you from half as far.', on('felled', 20, [has('hushed', 8)]), {metal: 4, cloth: 4, gems: 6}, 'arcane', 18),
  A('belt', 'second_wind_belt', 'Second wind belt', 'At 1 health, your four quick items come back one charge each.', on('low', 600, [{do: 'refund', what: 'quick', charges: 1}]), {gold: 40, cloth: 8, gems: 9}, 'hall', 30),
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
