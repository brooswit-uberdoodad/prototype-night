// node tools/controls/check.mjs [STATIC_VOID_CHECKOUT]
// Movement and fighting never share an input. Reads the game's sources (and,
// given a checkout of the locked engine, its first-person controller) and
// checks both directions: Space, the crouch keys and the sprint keys never
// attack, and the attack input never jumps, crouches or sprints. A click attacks only while the game
// already has the pointer, so the click that captures it does nothing else.
import assert from 'node:assert/strict'
import {existsSync, readFileSync} from 'node:fs'
import {join} from 'node:path'
const game = new URL('../..', import.meta.url).pathname
const read = file => readFileSync(join(game, file), 'utf8')

const controls = read('Assets/Scripts/PrototypeNightControls.cs')
const key = name => {
  const m = controls.match(new RegExp(`public const KeyCode ${name} = KeyCode\\.(\\w+);`))
  assert(m, `PrototypeNightControls has no ${name} key`)
  return m[1]
}
const keys = {jump:key('Jump'), crouch:key('Crouch'), crouchAlt:key('CrouchAlt'), sprint:key('Sprint'), sprintAlt:key('SprintAlt'), attack:key('Attack'), block:key('Block'), bash:key('Bash'), ride:key('Ride'), gather:key('Gather'), trade:key('Trade')}
assert.equal(keys.jump, 'Space', 'Space is the jump')
// In the browser (the first, UNITY_WEBGL branch) crouch is C alone, because
// Ctrl+W closes the tab; the desktop app wraps the same web build. Only the
// Unity editor keeps Left Ctrl.
const web = controls.match(/#if UNITY_WEBGL && !UNITY_EDITOR([\s\S]*?)#else([\s\S]*?)#endif/)
assert(web, 'the crouch keys have a browser branch')
assert(/Crouch = KeyCode\.C;/.test(web[1]) && /CrouchAlt = KeyCode\.C;/.test(web[1]) && /CrouchKeys = "C";/.test(web[1]),
  'in the browser, C is the only crouch key')
assert(!/Control|Command|Alt\b|Shift/.test(web[1].replace(/CrouchAlt/g, '')), 'no modifier key crouches in the browser')
assert(/Crouch = KeyCode\.LeftControl;/.test(web[2]), 'in the editor, Left Ctrl still crouches')
assert.deepEqual([keys.sprint, keys.sprintAlt], ['LeftShift', 'RightShift'], 'either Shift sprints')
for (const fight of ['attack', 'block', 'bash', 'ride', 'gather', 'trade'])
  assert(![keys.jump, keys.crouch, keys.crouchAlt, keys.sprint, keys.sprintAlt].includes(keys[fight]), `${fight} (${keys[fight]}) shares a movement key`)
assert.equal(new Set([keys.attack, keys.block, keys.bash, keys.ride, keys.gather, keys.trade]).size, 6, 'attack, block, bash, getting on, gathering and trading share an input')
assert.equal(keys.block, 'Mouse1', 'the right mouse button holds the shield up')
assert.equal(keys.bash, 'B', 'B is the Bash control')
assert.equal(keys.ride, 'T', 'T gets on and off, as the prompts say')
assert.equal(keys.gather, 'Y', 'Y gathers, as the goals say')
assert.equal(keys.trade, 'K', 'K trades, as the goals say')
for (const [, k] of read('Assets/Scripts/PrototypeNightEncounter.cs').matchAll(/GetKeyDown\(KeyCode\.(\w+)\)/g))
  assert(!Object.values(keys).includes(k), `${k} does two things`)
assert.match(controls, /Movement = \{ Jump, Crouch, CrouchAlt, Sprint, SprintAlt \}/, 'every movement key is listed as one')
assert.match(controls, /Attacks\(bool attackDown, bool captured\) => attackDown && captured;/,
  'an attack needs the attack input and a captured pointer, nothing else')
assert.match(controls, /Blocks\(bool blockHeld, bool captured\) => blockHeld && captured;/, 'a block needs the block input and the pointer')
assert.match(controls, /Bashes\(bool bashDown, bool captured\) => bashDown && captured;/, 'a bash needs the bash input and the pointer')
assert.match(controls, /Kicks\(bool blockDown, bool offhandFree, bool captured\) => blockDown && offhandFree && captured;/, 'the right button kicks only with a free off hand and the pointer')
assert.match(controls, /Rides\(bool rideDown, bool captured\) => rideDown && captured;/, 'getting on needs its own input and the pointer')
assert.match(controls, /Gathers\(bool gatherHeld, bool captured\) => gatherHeld && captured;/, 'gathering needs its own input and the pointer')

// The fight reads its inputs only through Attacks, Blocks and Bashes, with the pointer state.
const encounter = read('Assets/Scripts/PrototypeNightEncounter.cs')
assert(!/KeyCode\.Space/.test(encounter), 'the fight reads Space')
assert(!/KeyCode\.(LeftControl|C)\b/.test(encounter), 'the fight reads a crouch key')
assert(encounter.includes('{PrototypeNightControls.CrouchKeys} crouches') && !/Ctrl/.test(encounter),
  'the HUD names the crouch keys of this build')
// The page leaves the browser's own shortcuts alone: no key handlers of its own.
const plugin = read('Assets/Plugins/WebGL/PrototypeNightPointerLock.jslib')
assert(!/keydown|keyup|keypress|preventDefault/.test(plugin), 'the page catches keys')
assert.equal(encounter.split('PrototypeNightControls.Attacks(').length - 1, 1, 'one place decides an attack')
assert(encounter.includes('PrototypeNightControls.Attacks(Input.GetKeyDown(PrototypeNightControls.Attack), captured))'),
  'the attack is the attack input with the pointer state')
for (const call of ['Shoot()', 'Bash()', 'swingPressed = true'])
  assert.equal(encounter.split(call).length - 1, call.endsWith('()') ? 2 : 1, `${call} is reached only from its input`)
// Sprinting, or just after it, no attack is sent or numbered; a melee button
// still down when it is over swings on (sprint-check.sh runs it).
assert(encounter.includes('bool winded = session.Winded;'), 'the fight asks the engine whether a sprint is over')
assert(encounter.includes('if (!Ranged) swingPressed = true; else if (!winded) Shoot();'), 'a press while sprinting still shoots')
assert(encounter.includes('HoldMelee(captured, winded);'), 'the melee input is not told of a sprint')
assert(encounter.includes('if (!winded && (kick || PrototypeNightControls.Bashes('), 'a bash while sprinting is still sent')
assert(/WASD moves  •  Shift sprints/.test(encounter) && /WASD move  •  Shift sprints/.test(encounter), 'the HUD names the sprint key')
// Telegraphed melee, one press: the press commits one attack (a wind-up
// everyone sees, then the fast cut lands by itself), holding keeps attacking,
// and letting go stops the next one; PrototypeNightMeleeInput decides, and
// tools/controls/melee-check.sh runs it against a model of the server. The
// held loop ends, dropping anything buffered, when the pointer or focus goes,
// a panel opens, the player goes down or the weapon in hand changes. Bows
// never come through it: they shoot on the press as before.
const melee = read('Assets/Scripts/PrototypeNightMeleeInput.cs')
assert(!/Releases\(|CancelsAttack\(/.test(controls), 'the old hold-to-ready helpers are gone')
assert(!/session\.SendReleaseAttack\(/.test(encounter), 'letting go no longer releases a swing')
assert(!/GetKeyUp\(PrototypeNightControls\.Attack\)/.test(encounter), 'the swing never waits for the button to come up')
assert(encounter.includes('var act = melee.Frame(Time.unscaledTime, swingPressed, Input.GetKey(PrototypeNightControls.Attack), captured, focused,'),
  'every frame hands the press, the held button and the pointer state to the melee input')
assert(encounter.includes('me.health > 0, Ranged ? null : Melee, seq, phase, winded);'), 'a bow never repeats a swing')
// What it swings: the drawn weapon, one in the off hand alone, or fists while the hands are free and hold on to nothing.
assert(encounter.includes('string Melee => Wielded ?? (OffHand == null || ShieldDrawn ? (session.FistsReady ? "fists" : null) : OffHand);'), 'free hands punch')
assert.equal(encounter.split('melee.Frame(').length - 1, 1, 'one place runs the melee input')
assert.match(encounter, /if \(PrototypeNightPointerLock\.PanelOpen\)\s*\{[^}]*LoseAttack\(\);\s*return;/, 'opening a panel ends the loop')
assert.match(encounter, /OnApplicationFocus\(bool hasFocus\)[\s\S]*?if \(!hasFocus[^)]*\) LoseAttack\(\);/, 'losing focus ends the loop')
assert.match(encounter, /SendWindUp\(NextSeq\(\), View\.forward, 0\)/, 'a press sends no strafe: movement never picks the side')
assert(/session\.SendCancelAttack\(\)/.test(encounter))
assert.match(melee, /if \(!captured \|\| !focused \|\| !alive \|\| wielded == null \|\| \(weapon != null && wielded != weapon\)\)\s*return Lose\(/,
  'a lost pointer or focus, going down, nothing drawn or a new weapon ends the loop')
// Every action is numbered by PrototypeNightSequence (tools/controls/sequence-check.sh
// runs it against a model of the server), never straight from the snapshot.
assert(encounter.includes('uint NextSeq() => sequence.Next(me.actionSeq, Time.unscaledTime);'), 'actions are numbered by PrototypeNightSequence')
assert(!/me\.actionSeq \+ 1/.test(encounter), 'no action counts on the snapshot alone')
assert.equal(encounter.split('GetKeyDown(PrototypeNightControls.Attack)').length - 1, 1, 'only a new press starts an attack; holding repeats through the melee input')
// The melee swing is the engine's sweep, never the old one-cell attack choice.
assert(!/Send\(Attack\)|SendActionIntent\([^)]*, 0\)/.test(encounter), 'the fight still sends the old attack choice')
assert.equal(encounter.split('PrototypeNightControls.Blocks(').length - 1, 1, 'one place decides the shield')
assert(encounter.includes('PrototypeNightControls.Blocks(Input.GetKey(PrototypeNightControls.Block), captured)'))
assert.equal(encounter.split('PrototypeNightControls.Bashes(').length - 1, 1, 'one place decides a bash')
assert(encounter.includes('PrototypeNightControls.Bashes(Input.GetKeyDown(PrototypeNightControls.Bash), captured))) Bash();'))
assert.equal(encounter.split('PrototypeNightControls.Kicks(').length - 1, 1, 'one place decides a kick on the right button')
assert(encounter.includes('PrototypeNightControls.Kicks(Input.GetKeyDown(PrototypeNightControls.Block), session.OffhandFree && !session.TryRiding(out _, out _), captured)'), 'a right click kicks with a free off hand')
assert(encounter.includes('PrototypeNightControls.Blocks(Input.GetKey(PrototypeNightControls.Block), captured) && ShieldDrawn'), 'with a shield drawn it guards')
assert(encounter.includes('Right mouse guards with a shield, or kicks with the off hand free') && encounter.includes('B bashes with the shield up, otherwise kicks'),
  'the H guide names both ways to kick')
// Gathering is the engine's one stroke for everybody: the game only says when, no sooner than the
// server takes the next, never in a sprint, and never what comes off. The hint names the same key.
assert.equal(encounter.split('PrototypeNightControls.Gathers(').length - 1, 1, 'one place decides a stroke')
assert.match(encounter, /if \(!winded && me\.health > 0 && Time\.unscaledTime >= gatherAt &&\s*PrototypeNightControls\.Gathers\(Input\.GetKey\(PrototypeNightControls\.Gather\), captured\)\) Gather\(\);/)
assert(encounter.includes('session.SendGather(NextSeq(), View.forward);'), 'a stroke is numbered like every action and goes the way one looks')
assert(+encounter.match(/GatherSeconds = (\.\d+)f/)[1] > .8, 'a stroke is sent before the server takes one')
assert(read('Assets/Scripts/PrototypeNightBootstrap.cs').includes('inventory.gather = PrototypeNightControls.Gather;'), 'the hint names another key than gathers')
assert(encounter.includes('bool captured = PrototypeNightPointerLock.Captured;'), 'the fight reads the pointer state')
// Combat lines and playtest events come from server frames only.
for (const [handler, event] of [['Swung', 'SwingsChanged'], ['Hit', 'HitsChanged'], ['ItemsChanged', 'ItemsChanged']])
  assert(encounter.includes(`session.${event} += encounter.${handler};`), `${handler} listens to ${event}`)
for (const raised of encounter.matchAll(/PlaytestEvents\.Raise\("([\w.]+)"/g))
  assert(['combat.swing', 'combat.reaction', 'combat.bash', 'combat.block', 'ride.ended'].includes(raised[1]), `raises ${raised[1]}`)
const update = encounter.slice(encounter.indexOf('private void Update()'), encounter.indexOf('uint NextSeq()'))
assert(!/PlaytestEvents/.test(update), 'a key press raises a playtest event')

// Q swaps kits (the engine's equipment key) and 1 to 4 are the quick
// slots', which do nothing in a panel, out of play or while down; there are
// no loadout weapons, so an empty kit always leaves the hands free to mantle.
assert(!/KeyCode\.Alpha\d/.test(encounter), 'the fight still listens to a number key')
assert(!/session\.Set(Kit|Drawn)\(/.test(encounter), 'the fight works the kits itself')
assert(!/drawHolster|holster|KeyCode\.F\b/i.test(encounter), 'the fight still hints at a separate put-away control')
assert(encounter.includes('Kit {activeKit + 1}: {kitName}') && encounter.includes('empty Kit {otherKit + 1} (hands free)'), 'the HUD shows selected and empty kits')
assert.match(encounter, /StaticVoidQuickBar\.Blocked = encounter\.NotPlaying;/)
// A press is asked for once, naming the very item that was shown in the slot.
assert.match(encounter, /StaticVoidQuickBar\.Pressed \+= encounter\.Use;/)
assert.match(encounter, /StaticVoidQuickBar\.Pressed -= Use;/)
assert.match(encounter, /void Use\(int slot, StaticVoidItemState item\) => session\.SendUse\(NextSeq\(\), slot, item\.id, View\.forward\);/)
assert.match(encounter, /bool NotPlaying\(\) => !joined \|\| me\.health == 0 \|\| PrototypeNightPointerLock\.PanelOpen \|\| !PrototypeNightPointerLock\.InPlay;/)
assert.match(encounter, /\{QuickKeys\} use the quick slots/, 'the key help names the quick slots as bound')
for (const doc of ['README.md', 'Assets/Resources/PlaytestGoalsMovement.json', 'Assets/Resources/PlaytestGoalsCombat.json', 'Assets/Resources/PlaytestGoalsItems.json'])
  assert(!/[Pp]ress(ing)? [12]\b(?! to 4)|\([12] or [12]\)|\*\*1 \/ 2/.test(read(doc)), `${doc} still draws a kit with 1 or 2`)
assert(!/\b(Sword|Bow|UseSword|UseBow)\b\s*[=,)]/.test(encounter.replace(/\/\/.*$/gm, '')), 'the fight still sends loadout picks')
assert(!/me\.equipment/.test(encounter), 'the fight reads the old loadout equipment')
const rules = read('server/rules.ts')
assert.match(rules, /export function validLoadout\(_choice:number\) \{ return false; \}/, 'the server still takes loadout picks')
assert.match(rules, /export function equipmentFor\([^)]*\) \{ return ''; \}/, 'loadouts still carry a weapon')

// First-person timing is independent of the server's 20 ms cut.
const feel = read('Assets/Scripts/PrototypeNightCombatFeel.cs')
assert.match(feel, /PoseViewRelease\(viewRig, t, t.feet\(\), t.stopProgress, visualAge, left\)/)
assert.match(feel, /float visualAge = t.launched \? now - t.smearShownAt : 0;/)
// The swipe is the swing's crescent projectile (Static Void sweep.ts), drawn
// from its own row where the server has it, and the only swipe: nothing is
// drawn from the swing row.
assert.match(feel, /StaticVoidShots\.CreateShotFor = feel\.CreateShot;/, 'the game draws its own shots')
assert.match(feel, /CreateShot\(StaticVoidShotState row\) =>\s*row\.kind == PrototypeNightMendShot\.Kind \? PrototypeNightMendShot\.Create\(\) :\s*row\.kind == PrototypeNightHalo\.Kind \? PrototypeNightHalo\.Create\(\) :\s*row\.kind == PrototypeNightArcaneShot\.Kind \? PrototypeNightArcaneShot\.Create\(\) :\s*row\.kind == PrototypeNightSigil\.Kind \? PrototypeNightSigil\.Create\(\) :\s*row\.kind == PrototypeNightOmens\.VeilKind \|\| row\.kind == PrototypeNightOmens\.EyeKind \? PrototypeNightOmens\.Create\(row\.kind\) : CreateCrescent\(row\);/,
  "a shot that mends and the halo it leaves, a wand's bolt and the sigil it leaves, and what hides or shows people draw as their own, by their kind and not by who sent them, and the crescent as the swipe")
assert.match(feel, /row\.kind != StaticVoidCrescentView\.Kind/, 'only melee crescents draw as the swipe')
assert(!/DrawTrail/.test(feel), 'a second swipe is still drawn from the swing row')
assert.match(feel, /float radius = new Vector2\(offset\.x, offset\.z\)\.magnitude;/, 'the swipe sits where the crescent has flown')
// A genuine short contact (under 0.3 cells) still draws, as a close smear at
// the contact (tools/controls/crescent-check.sh checks the shape).
assert.match(feel, /PrototypeNightCrescentShape\.At\(radius, arc\)/, 'short contacts draw as a close smear')
assert(!/NearestRadius/.test(feel), 'close crescents are still hidden')
assert.match(feel, /MinimumLaunchSeconds = \.16f/, 'the short crescent still visibly travels')
assert(feel.includes('t.visualRadius + .015f < contact'), 'wait for the crescent before showing contact')
// Everyone's swings and hits are heard through the engine, from this game's
// table, and the scripts that draw them do not play them a second time.
for (const file of ['PrototypeNightCombatFeel.cs', 'PrototypeNightCrescentShot.cs'])
  assert(!/AudioSource|AudioClip|AudioListener/.test(read('Assets/Scripts/' + file)), `${file} plays the fight a second time`)
assert.match(read('Assets/Scripts/PrototypeNightBootstrap.cs'), /StaticVoidCombatSounds\.Install\(Resources\.Load<TextAsset>\("PrototypeNightCombatSounds"\)\);/)
const heard = JSON.parse(read('Assets/Resources/PrototypeNightCombatSounds.json'))
assert.equal(heard.format, 1)
for (const event of ['swing', 'flesh', 'block', 'wall'])
  assert.equal(heard.sounds.filter(s => s.event === event && s.weapon === '').length, 1, `${event} has one sound for any weapon`)
for (const s of heard.sounds) {
  assert(['swing', 'flesh', 'block', 'wall'].includes(s.event), `${s.event} is no combat sound`)
  // Volume 0 is a weapon whose clips are still to be made (fists): silent, as
  // a row without clips would play the one for any weapon.
  assert((s.volume > 0 || s.volume === 0 && s.weapon) && s.volume <= 1 && s.near > 0 && s.far > s.near, `${s.event}: volume over 0 to 1, near over 0, far beyond near`)
  clipsThere(s)
}
// A punch never sounds like a blade: all four are its own.
for (const event of ['swing', 'flesh', 'block', 'wall'])
  assert.equal(heard.sounds.filter(s => s.event === event && s.weapon === 'fists').length, 1, `a punch has its own ${event}`)
function clipsThere(s) {
  assert(s.clips.length, `${s.event} names no clip`)
  for (const clip of s.clips) {
    const found = ['wav', 'ogg', 'mp3', 'aif', 'aiff'].filter(e => existsSync(join(game, `Assets/Resources/${clip}.${e}`)))
    assert.equal(found.length, 1, `${clip} is one file under Assets/Resources`)
    assert(existsSync(join(game, `Assets/Resources/${clip}.${found[0]}.meta`)), `${clip} has its .meta`)
  }
}
// And what they do with their gear. The game has no clips for it yet: a row
// without one is silent, and says which sound is still to be made.
assert.match(read('Assets/Scripts/PrototypeNightBootstrap.cs'), /StaticVoidGearSounds\.Install\(Resources\.Load<TextAsset>\("PrototypeNightGearSounds"\)\);/)
const gear = JSON.parse(read('Assets/Resources/PrototypeNightGearSounds.json'))
assert.equal(gear.format, 1)
for (const s of gear.sounds) {
  assert(['draw', 'stow', 'swap', 'equip', 'unequip', 'move'].includes(s.event), `${s.event} is no gear sound`)
  assert(s.volume > 0 && s.volume <= 1 && s.near > 0 && s.far > s.near, `${s.event} ${s.item}: volume over 0 to 1, near over 0, far beyond near`)
  if (s.clips.length) clipsThere(s)
}
// How everybody moves is heard the same way, from a table of its own.
assert.match(read('Assets/Scripts/PrototypeNightBootstrap.cs'), /StaticVoidMovementSounds\.Install\(Resources\.Load<TextAsset>\("PrototypeNightMovementSounds"\)\);/)
const moving = JSON.parse(read('Assets/Resources/PrototypeNightMovementSounds.json'))
const movements = ['step', 'wallstep', 'climb', 'jump', 'land', 'catch', 'mantle', 'slide']
// These two loop while they last. Without a clip yet they are silent, and said so at the end.
const airy = ['feather', 'fall']
assert.equal(moving.format, 1)
assert(moving.stride > 0 && moving.lengthen >= 0 && moving.rung > 0, 'a stride and a hold have a length')
for (const event of movements)
  assert.equal(moving.sounds.filter(s => s.event === event && !s.from).length, 1, `${event} has one sound from any speed`)
for (const s of moving.sounds) {
  assert(movements.includes(s.event) || airy.includes(s.event), `${s.event} is no movement`)
  assert(s.volume > 0 && s.volume <= 1 && s.near > 0 && s.far > s.near, `${s.event}: volume over 0 to 1, near over 0, far beyond near`)
  assert(!s.full && (s.soft === undefined || s.event === 'fall' && s.soft >= 0 && s.soft <= 1) || s.full > (s.from ?? 0) && s.soft >= 0 && s.soft <= 1, `${s.event}: soft, 0 to 1, grows to all of it at full, beyond from`)
  if (s.clips.length || !airy.includes(s.event)) clipsThere(s)
}
// How loud a fall rushes is the engine's to say, from the server's fall rule and
// the health of whoever falls: no speeds here, which could only disagree with it.
const rushes = moving.sounds.filter(s => s.event === 'fall')
assert(rushes.length === 1 && !rushes[0].from && !rushes[0].full, 'one sound for every fall that would hurt, at no speed of its own')
assert.match(rules, /^export const fall = \{/m, 'falls hurt, or nobody would hear one')
const silent = moving.sounds.filter(s => !s.clips.length).map(s => s.event)

assert.match(read('Assets/Scripts/PrototypeNightCrescentShot.cs'), /IStaticVoidShotView[\s\S]*feel\.DrawCrescent\(this, row, from, at, along, flying, seconds\)/)
assert.match(feel, /CutGripHeight\(phase\) \+ offset.y - \.60f \* lower/)
assert.match(feel, /CrescentFadeSeconds = \.065f;/)
const swipeShader = read('Assets/Shaders/PrototypeNightSwipe.shader')
assert.match(swipeShader, /Cull Off[\s\S]*ZWrite Off[\s\S]*Blend SrcAlpha OneMinusSrcAlpha/)
const swipeGuid = read('Assets/Shaders/PrototypeNightSwipe.shader.meta').match(/guid: ([a-f0-9]+)/)?.[1]
assert(swipeGuid && read('Assets/Resources/PrototypeNightSwipe.mat').includes(swipeGuid), 'the game ships the shader in a referenced material')

// A mending staff shoots like a bow, and its shot never looks like an arrow
// (tools/controls/mend-check.sh checks the shape): the client's shooters are
// the server's, and the kind it draws is the engine's name for one that mends.
const mendShot = read('Assets/Scripts/PrototypeNightMendShot.cs')
const shooters = encounter.match(/string\[\] Bows = \{ ([^}]*) \}/)[1].match(/\w+/g)
assert.deepEqual(shooters, [...rules.match(/const bows[^=]*= \{([\s\S]*?)\n\};/)[1].matchAll(/^ {2}(\w+):/gm)].map(m => m[1]), 'the client shoots with other items than the server')
assert.match(mendShot, /const string Kind = "mend";/)
assert(!/\bowner\b|\bsession\b/.test(mendShot.replace(/\/\/.*$/gm, '')), 'a mending shot looks different by who sent it')
assert.match(mendShot, /Resources\.Load<Material>\("PrototypeNightSwipe"\)/, 'the light needs the unlit see-through material')
assert(!/staff|wand|sling/.test(read('Assets/Scripts/PrototypeNightBowString.cs')), 'a staff, a wand or a sling has no string and no nocked arrow')
// Bow camera presentation is a closed visual loop and only runs on the local
// view rig after the actual bow/longbow mesh gate. The shared shot stays intact.
const bowView = read('Assets/Scripts/PrototypeNightBowString.cs')
assert(bowView.indexOf('model != "bow" && model != "longbow"') < bowView.indexOf('PoseViewBow(c, held)'))
assert.match(bowView, /c\.Rig\.id == StaticVoidCharacters\.ViewModel[\s\S]*?PoseViewBow\(c, held\)/)
assert.match(bowView, /arm\.position \+= grip - held\.position/, 'the forearm pose must preserve the attached grip')
assert.match(bowView, /view\.RotateAround\(grip, cam\.transform\.forward, roll\)/, 'only rotate the visual rig around the held grip')
const rolls = bowView.match(/ViewRoll = \{([^}]+)\}/)[1].split(',').map(Number)
assert.equal(rolls[0], rolls.at(-1), 'recovery returns to the ready pose')
assert(Math.min(...rolls) <= -15, 'recovery has a readable visual change')
assert.match(bowView, /float t = c\.State == Shoot \? Mathf\.Clamp01\(c\.StateTime\) : 0/)
assert(bowView.indexOf('PoseViewBow(c, held)') < bowView.indexOf('held.InverseTransformPoint(hand.position)'), 'draw the string after the attached hand pose')


// And the halo it leaves by whom it mends: as wide as it shelters.
const halo = read('Assets/Scripts/PrototypeNightHalo.cs'), wards = rules.match(/^ {2}staff: .*wards:\{(.*?)\}/m)[1]
assert.equal(halo.match(/const string Kind = "(\w+)";/)[1], wards.match(/kind:'(\w+)'/)[1], "the client draws the staff's halo by another kind")
assert.equal(Number(halo.match(/Radius = ([\d.]+)f/)[1]), Number(wards.match(/radius:([\d.]+)/)[1]), 'the halo shows another width than it shelters')
assert(!/\bowner\b|\bsession\b/.test(halo.replace(/\/\/.*$/gm, '')), 'a halo looks different by who left it')
assert.match(halo, /Resources\.Load<Material>\("PrototypeNightSwipe"\)/, 'the halo needs the unlit see-through material')

// The sigil wand the same (tools/controls/arcane-check.sh checks the shape):
// its kind and how far its burst shows are the server's.
const arcaneShot = read('Assets/Scripts/PrototypeNightArcaneShot.cs')
const wand = rules.match(/^ {2}wand: +\{speed:[\s\S]*?\},?$/m)[0]
assert.equal(arcaneShot.match(/const string Kind = "(\w+)";/)[1], wand.match(/kind:'(\w+)'/)[1], "the client draws the wand's bolt by another kind")
assert.equal(Number(read('Assets/Scripts/PrototypeNightArcaneShape.cs').match(/float Burst = ([\d.]+)f;/)[1]), Number(wand.match(/burst:\{radius:([\d.]+)/)[1]),
  'the burst shows further or nearer than it hurts')
assert(!/\bowner\b|\bsession\b/.test(arcaneShot.replace(/\/\/.*$/gm, '')), 'an arcane shot looks different by who sent it')
assert.match(arcaneShot, /Resources\.Load<Material>\("PrototypeNightSwipe"\)/, 'the bolt needs the unlit see-through material')
// And the sigil the bolt leaves on the floor: as wide as it hurts, and pulsing
// as often.
const sigil = read('Assets/Scripts/PrototypeNightSigil.cs'), leaves = wand.match(/leaves:\{(.*?)\}/)[1], left = name => leaves.match(new RegExp(name + ":'?([\\w.]+)"))[1]
assert.equal(sigil.match(/const string Kind = "(\w+)";/)[1], left('kind'), "the client draws the wand's sigil by another kind")
assert.deepEqual(['Radius', 'Every'].map(n => Number(sigil.match(new RegExp(n + ' = ([\\d.]+)f'))[1])), [left('radius'), left('every')].map(Number), 'the sigil shows another width or beat than it hurts by')
assert(!/\bowner\b|\bsession\b/.test(sigil.replace(/\/\/.*$/gm, '')), 'a sigil looks different by who left it')
assert.match(sigil, /Resources\.Load<Material>\("PrototypeNightSwipe"\)/, 'the sigil needs the unlit see-through material')

// What hides whom the staff mends and shows who is about where the wand's bolt lands.
const omens = read('Assets/Scripts/PrototypeNightOmens.cs'), kindOf = row => rules.match(new RegExp(row + ":\\{kind:'(\\w+)', (?:radius:\\d+, )?seconds"))[1]
assert.deepEqual(omens.match(/VeilKind = "(\w+)", EyeKind = "(\w+)"/).slice(1), [kindOf('veils'), kindOf('reveals')], 'the client draws what hides or shows people by other kinds')
assert(!/\bowner\b|\bsession\b/.test(omens.replace(/\/\/.*$/gm, '')), 'it looks different by who left it')
assert.match(omens, /Resources\.Load<Material>\("PrototypeNightSwipe"\)/, 'it needs the unlit see-through material')

// A catapult's stone is the character set's model for its kind, the same as the
// siege sling's that saved players still carry.
const [stone, slung] = ['catapult', 'sling'].map(name => rules.match(new RegExp(`^ {2}${name}: +\\{speed.*kind:'(\\w+)'`, 'm'))[1])
assert.equal(stone, slung, 'the sling and the catapult throw different stones')
assert(rules.includes(`export const breaks = {${stone}: `), "the catapult's shot breaks walls")
assert(JSON.parse(read('Assets/Resources/PrototypeNightCharacters.json')).models.some(m => m.id === 'shot_' + stone), 'its stone has no model, so it draws as a box')

// The player is given exactly these movement keys.
const bootstrap = read('Assets/Scripts/PrototypeNightBootstrap.cs')
for (const [field, constant] of [['jumpKey', 'Jump'], ['crouchKey', 'Crouch'], ['crouchKeyAlt', 'CrouchAlt'], ['sprintKey', 'Sprint'], ['sprintKeyAlt', 'SprintAlt']])
  assert.match(bootstrap, new RegExp(`player\\.${field} = PrototypeNightControls\\.${constant};`), `the player's ${field} isn't the game's`)

// The capturing click: Captured is false until the browser is seen holding the lock,
// and while the Goals panel, the equipment screen or the trade screen is open, so clicks there never attack.
const lock = read('Assets/Scripts/PrototypeNightPointerLock.cs')
assert.match(lock, /public static bool Captured =>\s*current != null && current\.wanted && current\.held && !current\.GoalsOpen\(\) && !current\.InventoryOpen\(\) && !current\.TradingOpen\(\);/,
  'Captured needs the lock held and no panel open')

// The town goals stay this milestone's list; movement goals are a list of their own.
const goalList = file => JSON.parse(read(`Assets/Resources/${file}`))
const town = goalList('PlaytestGoalsTowns.json'), movement = goalList('PlaytestGoalsMovement.json')
assert.equal(town.milestone, 'rival-towns')
assert.equal(movement.milestone, 'jump-and-crouch')
const townIds = new Set(town.goals.map(g => g.id))
for (const id of ['jump', 'crouch', 'crouch-air', 'step-down', 'duck-drop', 'ledge-leap', 'others-see-moves', 'space-not-attack', 'shoot-from-view', 'mantle', 'kit-shortcuts', 'mantle-hands',
  'climb-tagged', 'climb-plain', 'climb-let-go', 'climb-leap', 'climb-others', 'ledge-catch', 'ledge-pull-peek', 'ledge-drop', 'ladder-top', 'ledge-others', 'sprint', 'sprint-build-up', 'sprint-turn', 'sprint-no-attack', 'sprint-others', 'slide', 'slide-ends', 'slide-others', 'wallrun', 'wallrun-hands', 'wallrun-lean', 'walljump', 'wallslide', 'wall-poses', 'feather', 'feather-wallrun',
  'hear-steps', 'hear-landings', 'hear-walls', 'hear-ledges', 'hear-others',
  'fall-safe', 'fall-damage', 'fall-slowed', 'land-on-head']) {
  assert(movement.goals.some(g => g.id === id), `movement goals lack ${id}`)
  assert(!townIds.has(id), `town goals carry movement goal ${id}`)
}
assert(/Space/.test(movement.goals.find(g => g.id === 'space-not-attack').prompt))
const crouch = movement.goals.find(g => g.id === 'crouch').prompt
assert(/Hold C\b/.test(crouch) && /C and W/.test(crouch) && !/Ctrl/.test(crouch), 'the crouch goal uses C and checks C with W')
assert(/only for the ground/.test(crouch) && /hold C/.test(movement.goals.find(g => g.id === 'crouch-air').prompt), 'crouching is for the ground, and a goal tries C in the air')
assert(movement.version >= 23, 'the combined movement list (crouch on C and only on the ground, slides off a walk or a sprint, small and big edges, mantle, climbing, ledge hang, leaps off both, sprint, wallrun with free hands and a leaning view, leaps up off a run and out off a slide, poses, movement sounds, feathering, falls) has a new version')
for (const id of ['wallrun', 'walljump', 'wallslide']) assert(/^With an empty kit selected/.test(movement.goals.find(g => g.id === id).prompt), `${id} needs free hands`)
for (const id of ['wallrun', 'wallrun-hands']) {
  const {title, prompt} = movement.goals.find(g => g.id === id)
  assert(/\bShift\b/.test(prompt) && !/(hold|holding|let go of|Hold) Space|Space held/.test(title + prompt), `${id} goes by Shift, not Space`)
}
for (const id of ['walljump', 'wallslide']) {
  const {title, prompt} = movement.goals.find(g => g.id === id)
  assert(/hold Shift/.test(prompt) && /^Press Space\b/.test(title) && !/let go of Shift[^.]*(: you|and you) leap/i.test(prompt), `${id} leaps on a press of Space while Shift holds the wall`)
}
for (const id of ['feather', 'feather-wallrun']) assert(/\bSpace\b/.test(movement.goals.find(g => g.id === id).prompt), `${id} goes by Space`)
for (const doc of [read('README.md'), bootstrap]) assert(!/Left Ctrl or C/.test(doc), 'docs still offer Ctrl in the browser')

// The engine jumps and crouches only on its own keys, never on a mouse button.
// The HUD guides a real pickup/equip/draw loop without covering or controlling panels.
assert.match(encounter, /if \(PrototypeNightPointerLock\.PanelOpen\)\s*\{[\s\S]*?return;\s*\}[\s\S]*?swingPressed = true/)
assert.match(encounter, /\|\| PrototypeNightPointerLock\.PanelOpen \|\|\s*!PrototypeNightPointerLock\.InPlay\) return;/)
assert.match(encounter, /inventory\.KeyFor\(action\)/, 'equipment prompts follow custom bindings')
assert.match(encounter, /GetKeyDown\(KeyCode\.H\)\) showControls = !showControls;/)
assert.match(encounter, /Mathf\.Min\(336, Screen\.width - 24\)/, 'guide is bounded by the game window')
assert.match(lock, /PanelOpen => current != null && \(current\.GoalsOpen\(\) \|\| current\.InventoryOpen\(\) \|\| current\.TradingOpen\(\)\);/)
// The trade screen's asks are numbered with everything else, on the game's key.
assert.match(encounter, /trading\.key = PrototypeNightControls\.Trade;\s*trading\.nextSequence = NextSeq;/)
assert.match(encounter, /Click to play/, 'the game clearly explains how to recapture the pointer')
assert(!encounter.includes('new Rect(12, Screen.height - 56, 1100'), 'no fixed-width status line overlaps inventory')
const engine = process.argv[2]
if (engine) {
  const player = readFileSync(join(engine, 'Packages/com.brooswit.staticvoid/Runtime/StaticVoidFirstPerson.cs'), 'utf8')
  assert.match(player, /Input\.GetKeyDown\(jumpKey\)\) jumpPressed = true;/, 'the engine jumps on jumpKey')
  assert.match(player, /Input\.GetKey\(crouchKey\) \|\| Input\.GetKey\(crouchKeyAlt\)/, 'the engine crouches on its crouch keys')
  assert.match(player, /Input\.GetKey\(sprintKey\) \|\| Input\.GetKey\(sprintKeyAlt\)/, 'the engine sprints on its sprint keys')
  assert(!/GetMouseButton|KeyCode\.Mouse/.test(player), 'the engine moves on a mouse button')
  assert.match(player, /\((?:!up && )?Input\.GetKey\(jumpKey\) \? StaticVoidWalk\.Hold : 0\)/, 'the engine mantles on a held jumpKey')
}
console.log(`PASS controls: Space jumps, C crouches (Left Ctrl too in the editor), Shift sprints and stops every attack until it is over, ${keys.attack} swings (held: keeps swinging) or shoots, ${keys.block} holds the shield up or, with a free off hand, kicks, and ${keys.bash} bashes once the pointer is captured, 1 to 4 are left to the quick slots, and none of them does another's job${engine ? ' (engine checked)' : ''}`)
if (silent.length) console.log(`NO CLIP YET: ${silent.join(', ')} (silent until PrototypeNightMovementSounds.json names one)`)
