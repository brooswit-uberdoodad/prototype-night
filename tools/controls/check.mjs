// node tools/controls/check.mjs [STATIC_VOID_CHECKOUT]
// Movement and fighting never share an input. Reads the game's sources (and,
// given a checkout of the locked engine, its first-person controller) and
// checks both directions: Space and the crouch keys never attack, and the
// attack input never jumps or crouches. A click attacks only while the game
// already has the pointer, so the click that captures it does nothing else.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
const game = new URL('../..', import.meta.url).pathname
const read = file => readFileSync(join(game, file), 'utf8')

const controls = read('Assets/Scripts/PrototypeNightControls.cs')
const key = name => {
  const m = controls.match(new RegExp(`public const KeyCode ${name} = KeyCode\\.(\\w+);`))
  assert(m, `PrototypeNightControls has no ${name} key`)
  return m[1]
}
const keys = {jump:key('Jump'), crouch:key('Crouch'), crouchAlt:key('CrouchAlt'), attack:key('Attack'), block:key('Block'), bash:key('Bash')}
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
for (const fight of ['attack', 'block', 'bash'])
  assert(![keys.jump, keys.crouch, keys.crouchAlt].includes(keys[fight]), `${fight} (${keys[fight]}) shares a movement key`)
assert.equal(new Set([keys.attack, keys.block, keys.bash]).size, 3, 'attack, block and bash share an input')
assert.equal(keys.block, 'Mouse1', 'the right mouse button holds the shield up')
assert.equal(keys.bash, 'B', 'B is the Bash control')
assert.match(controls, /Movement = \{ Jump, Crouch, CrouchAlt \}/, 'every movement key is listed as one')
assert.match(controls, /Attacks\(bool attackDown, bool captured\) => attackDown && captured;/,
  'an attack needs the attack input and a captured pointer, nothing else')
assert.match(controls, /Blocks\(bool blockHeld, bool captured\) => blockHeld && captured;/, 'a block needs the block input and the pointer')
assert.match(controls, /Bashes\(bool bashDown, bool captured\) => bashDown && captured;/, 'a bash needs the bash input and the pointer')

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
for (const call of ['Shoot()', 'Swing()', 'Bash()'])
  assert.equal(encounter.split(call).length - 1, 2, `${call} is reached only from its input`)
assert.match(encounter, /if \(Ranged\) Shoot\(\); else Swing\(\);/)
// Telegraphed melee: the press readies (a wind-up everyone sees), letting go
// swings exactly once, and holding never repeats. A readied swing is dropped,
// never fired later, when the pointer or focus goes, a panel opens or the
// weapon in hand changes.
assert.match(controls, /Releases\(bool attackUp, bool held\) => attackUp && held;/, 'only a held swing is released')
assert.match(controls, /CancelsAttack\(bool held, bool captured, bool focused, bool sameWeapon\) =>\s*held && \(!captured \|\| !focused \|\| !sameWeapon\);/,
  'a lost pointer, lost focus or a new weapon drops a readied swing')
assert(encounter.includes('PrototypeNightControls.Releases(Input.GetKeyUp(PrototypeNightControls.Attack), attackHeld)) Release();'),
  'letting go of the attack input releases the readied swing')
assert.equal(encounter.split('Release()').length - 1, 2, 'Release() is reached only from letting go')
assert(encounter.includes('PrototypeNightControls.CancelsAttack(Armed, captured, focused, Wielded == heldWeapon)) CancelAttack();'))
assert.match(encounter, /if \(PrototypeNightPointerLock\.PanelOpen\)\s*\{[^}]*CancelAttack\(\);\s*return;/, 'opening a panel drops a readied swing')
assert.match(encounter, /OnApplicationFocus\(bool hasFocus\)[\s\S]*?if \(!hasFocus[^)]*\) CancelAttack\(\);/, 'losing focus drops a readied swing')
assert(/session\.SendWindUp\(/.test(encounter) && /session\.SendReleaseAttack\(/.test(encounter) && /session\.SendCancelAttack\(\)/.test(encounter))
assert(!/session\.SendSwing\(/.test(encounter), 'a press swings at once')
// Every action is numbered by PrototypeNightSequence (tools/controls/sequence-check.sh
// runs it against a model of the server), never straight from the snapshot.
assert(encounter.includes('uint NextSeq() => sequence.Next(me.actionSeq, Time.unscaledTime);'), 'actions are numbered by PrototypeNightSequence')
assert(!/me\.actionSeq \+ 1/.test(encounter), 'no action counts on the snapshot alone')
assert.equal(encounter.split('GetKeyDown(PrototypeNightControls.Attack)').length - 1, 1, 'only a new press readies a swing (no hold-to-repeat)')
// The melee swing is the engine's sweep, never the old one-cell attack choice.
assert(!/Send\(Attack\)|SendActionIntent\([^)]*, 0\)/.test(encounter), 'the fight still sends the old attack choice')
assert.equal(encounter.split('PrototypeNightControls.Blocks(').length - 1, 1, 'one place decides the shield')
assert(encounter.includes('PrototypeNightControls.Blocks(Input.GetKey(PrototypeNightControls.Block), captured)'))
assert.equal(encounter.split('PrototypeNightControls.Bashes(').length - 1, 1, 'one place decides a bash')
assert(encounter.includes('PrototypeNightControls.Bashes(Input.GetKeyDown(PrototypeNightControls.Bash), captured)) Bash();'))
assert(encounter.includes('bool captured = PrototypeNightPointerLock.Captured;'), 'the fight reads the pointer state')
// Combat lines and playtest events come from server frames only.
for (const [handler, event] of [['Swung', 'SwingsChanged'], ['Hit', 'HitsChanged'], ['ItemsChanged', 'ItemsChanged']])
  assert(encounter.includes(`session.${event} += encounter.${handler};`), `${handler} listens to ${event}`)
for (const raised of encounter.matchAll(/PlaytestEvents\.Raise\("([\w.]+)"/g))
  assert(['combat.swing', 'combat.reaction', 'combat.bash', 'combat.block'].includes(raised[1]), `raises ${raised[1]}`)
const update = encounter.slice(encounter.indexOf('private void Update()'), encounter.indexOf('private void DrawKit'))
assert(!/PlaytestEvents/.test(update), 'a key press raises a playtest event')

// 1 and 2 draw the real kits through the engine's stance reducers; there are
// no loadout weapons, so a holstered kit always leaves the hands free to mantle.
assert.match(encounter, /GetKeyDown\(KeyCode\.Alpha1\)\) DrawKit\(0\);/, '1 draws kit 1')
assert.match(encounter, /GetKeyDown\(KeyCode\.Alpha2\)\) DrawKit\(1\);/, '2 draws kit 2')
assert.match(encounter, /session\.SetKit\(kit\)/)
assert.match(encounter, /session\.SetDrawn\(true\)/)
assert(!/\b(Sword|Bow|UseSword|UseBow)\b\s*[=,)]/.test(encounter.replace(/\/\/.*$/gm, '')), 'the fight still sends loadout picks')
assert(!/me\.equipment/.test(encounter), 'the fight reads the old loadout equipment')
const rules = read('server/rules.ts')
assert.match(rules, /export function validLoadout\(_choice:number\) \{ return false; \}/, 'the server still takes loadout picks')
assert.match(rules, /export function equipmentFor\([^)]*\) \{ return ''; \}/, 'loadouts still carry a weapon')

// The player is given exactly these movement keys.
const bootstrap = read('Assets/Scripts/PrototypeNightBootstrap.cs')
for (const [field, constant] of [['jumpKey', 'Jump'], ['crouchKey', 'Crouch'], ['crouchKeyAlt', 'CrouchAlt']])
  assert.match(bootstrap, new RegExp(`player\\.${field} = PrototypeNightControls\\.${constant};`), `the player's ${field} isn't the game's`)

// The capturing click: Captured is false until the browser is seen holding the lock,
// and while the Goals panel or the equipment screen is open, so clicks there never attack.
const lock = read('Assets/Scripts/PrototypeNightPointerLock.cs')
assert.match(lock, /public static bool Captured =>\s*current != null && current\.wanted && current\.held && !current\.GoalsOpen\(\) && !current\.InventoryOpen\(\);/,
  'Captured needs the lock held and no panel open')

// The tower goals stay this milestone's list; movement goals are a list of their own.
const goalList = file => JSON.parse(read(`Assets/Resources/${file}`))
const tower = goalList('PlaytestGoals.json'), movement = goalList('PlaytestGoalsMovement.json')
assert.equal(tower.milestone, 'climbable-tower')
assert.equal(movement.milestone, 'jump-and-crouch')
const towerIds = new Set(tower.goals.map(g => g.id))
for (const id of ['jump', 'crouch', 'others-see-moves', 'space-not-attack', 'shoot-from-view', 'mantle', 'kit-shortcuts', 'mantle-hands',
  'climb-tagged', 'climb-plain', 'climb-let-go', 'climb-others', 'ledge-catch', 'ledge-pull-peek', 'ledge-drop', 'ladder-top', 'ledge-others']) {
  assert(movement.goals.some(g => g.id === id), `movement goals lack ${id}`)
  assert(!towerIds.has(id), `tower goals carry movement goal ${id}`)
}
assert(/Space/.test(movement.goals.find(g => g.id === 'space-not-attack').prompt))
const crouch = movement.goals.find(g => g.id === 'crouch').prompt
assert(/Hold C\b/.test(crouch) && /C and W/.test(crouch) && !/Ctrl/.test(crouch), 'the crouch goal uses C and checks C with W')
assert(movement.version >= 5, 'the combined movement list (crouch on C, mantle, climbing, ledge hang) has a new version')
for (const doc of [read('README.md'), bootstrap]) assert(!/Left Ctrl or C/.test(doc), 'docs still offer Ctrl in the browser')

// The engine jumps and crouches only on its own keys, never on a mouse button.
// The HUD guides a real pickup/equip/draw loop without covering or controlling panels.
assert.match(encounter, /if \(PrototypeNightPointerLock\.PanelOpen\)\s*\{[\s\S]*?return;\s*\}[\s\S]*?DrawKit\(0\)/)
assert.match(encounter, /\|\| PrototypeNightPointerLock\.PanelOpen \|\|\s*!PrototypeNightPointerLock\.InPlay\) return;/)
assert.match(encounter, /inventory\.KeyFor\(action\)/, 'equipment prompts follow custom bindings')
assert.match(encounter, /GetKeyDown\(KeyCode\.H\)\) showControls = !showControls;/)
assert.match(encounter, /Mathf\.Min\(336, Screen\.width - 24\)/, 'guide is bounded by the game window')
assert.match(lock, /PanelOpen => current != null && \(current\.GoalsOpen\(\) \|\| current\.InventoryOpen\(\)\);/)
assert.match(encounter, /Click to play/, 'the game clearly explains how to recapture the pointer')
assert(!encounter.includes('new Rect(12, Screen.height - 56, 1100'), 'no fixed-width status line overlaps inventory')
const engine = process.argv[2]
if (engine) {
  const player = readFileSync(join(engine, 'Packages/com.brooswit.staticvoid/Runtime/StaticVoidFirstPerson.cs'), 'utf8')
  assert.match(player, /Input\.GetKeyDown\(jumpKey\)\) jumpPressed = true;/, 'the engine jumps on jumpKey')
  assert.match(player, /Input\.GetKey\(crouchKey\) \|\| Input\.GetKey\(crouchKeyAlt\)/, 'the engine crouches on its crouch keys')
  assert(!/GetMouseButton|KeyCode\.Mouse/.test(player), 'the engine moves on a mouse button')
  assert.match(player, /\(Input\.GetKey\(jumpKey\) \? StaticVoidWalk\.Hold : 0\)/, 'the engine mantles on a held jumpKey')
}
console.log(`PASS controls: Space jumps, C crouches (Left Ctrl too in the editor), ${keys.attack} swings or shoots, ${keys.block} holds the shield up and ${keys.bash} bashes once the pointer is captured, 1 and 2 draw real kits, and none of them does another's job${engine ? ' (engine checked)' : ''}`)
