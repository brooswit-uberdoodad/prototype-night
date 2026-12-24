// The parts every potion and scroll is put together from. An item is one FORM (how it
// reaches somebody) and a list of PARTS (what it then does). Nothing here is one item's own.
// `engine`: 'has' = Static Void main bd751c9 does it today through a Shot (arrow.ts);
// 'lacks' = somebody has to build it. `rule` is exact, and is what the tooltip may say.
// All numbers in the catalog are placeholders for John.
// Written {do:PART, ...}; a condition is {do:'has', is:CONDITION, seconds}; what is inside a part is `then`.
// burst and zone carry `who`: the foes or the friends they act on.

// ---- how it reaches somebody. who: 'foes' | 'friends' | 'self'
export const FORMS = {
  bolt:   {engine:'has',   rule:'Flies straight at the first one it can touch.'},
  lob:    {engine:'has',   rule:'Thrown in an arc, over cover, to where it lands.'},
  lance:  {engine:'has',   rule:'Flies straight through `through` bodies and stops in the next.'},
  self:   {engine:'lacks', rule:'The user, at once.'},
  touch:  {engine:'lacks', rule:'The nearest one in front within `reach` cells.'},
  fan:    {engine:'lacks', rule:'`count` bolts at once, spread over `arc` degrees.'},
  volley: {engine:'lacks', rule:'`count` bolts one after the other, all the way the user looked, each from where they are by then.'},
  chain:  {engine:'lacks', rule:'A bolt that goes on from whom it meets to the nearest other in sight within `jump` cells, `count` in all, nobody twice.'},
  seeker: {engine:'lacks', rule:'A slow bolt that turns after the nearest one it can see.'},
  returning: {engine:'lacks', rule:'Flies out, then back to the hand: each way it may meet somebody once.'},
  cone:   {engine:'lacks', rule:'Everybody in front within `reach` cells and `arc` degrees, unless a wall is between.'},
  nova:   {engine:'lacks', rule:'Everybody within `radius` cells of the user, unless a wall is between.'},
  spot:   {engine:'lacks', rule:'A ring shows on the floor where it is aimed, and after `delay` seconds it happens to everybody inside.'},
  line:   {engine:'lacks', rule:'A strip `length` cells long across the aim, for `seconds`: whoever crosses it.'},
  trap:   {engine:'lacks', rule:'Laid at the user\'s feet, live after `arm` seconds, until the first one comes within `reach` cells or `seconds` are over. A foe sees it from 2 cells.'},
  aura:   {engine:'lacks', rule:'Goes with the user for `seconds`: everybody within `radius` cells, every `every` seconds.'},
  tether: {engine:'lacks', rule:'Ties the user to the one aimed at for `seconds`, or until they are over `reach` cells apart or lose sight.'},
  coat:   {engine:'lacks', rule:'On the weapon of the kit in use, drawn or put away: its next `hits` hits do this as well. Refused with no weapon there.'},
}

// ---- when Static Void can do it: the steps in ../contract.md section 10. A word it doesn't name is in none.
const words = t => t.split(' ')
export const STEPS = {
  A1:words('self bolt lob lance nova trap harm mend push burst has cleanse strip burning poisoned regrowing shelled steadfast unburnt brittle marked keen forceful withered silenced'),
  A2:words('zone halo reveal breach veil slowed'),
  B:words('inside when user after fell spread steal hand cone touch fan coat spot line aura lift pull bleeding dazed cowed surefooted clearheaded unyielding hushed farsighted clumsy dulled exposed disarmed charged arrowproof mirrored piercing sweeping hasty leeching thorny primed'),
  C:words('blink scatter swap anchor leap hook fetch chain seeker returning volley asleep linked rooted quick swift springy feathered wallborne slippery slight ghostly nimble grounded climbing blocking sprinted duel'),
  D:words('raise call decoy noise taunt quit tether lamp lit maddened'),
}
// What a burst can hold from the first step on; anything else inside a part is `inside`, step B.
export const IN_BURST = words('harm mend push burst has cleanse strip')

// ---- what it does
export const PARTS = {
  // Shots do these today.
  harm:   {engine:'has',   rule:'Takes n health.', helps:false},
  mend:   {engine:'has',   rule:'Gives back n health, never past whole.', helps:true, hasOnly:'friends'},
  push:   {engine:'has',   rule:'Adds n Impact: a flinch, a stagger, a knockdown and a throw, as any hit.', helps:false},
  burst:  {engine:'has',   rule:'Does what is inside it to everybody within `radius` cells of there, unless a wall is between.', helps:null, inner:['harm']},
  zone:   {engine:'has',   rule:'Stays on the floor there for `seconds` and does what is inside it every `every` seconds to whoever is within `radius` cells.', helps:null, inner:['harm']},
  halo:   {engine:'has',   rule:'A ward on the floor that takes the next `takes` harm meant for friends within `radius` cells, for `seconds`.', helps:true, hasOnly:'friends'},
  reveal: {engine:'has',   rule:'The user\'s side sees everybody within `radius` cells of there for `seconds`, hidden or not.', helps:null},
  breach: {engine:'has',   rule:'Takes n blows off town blocks within `radius` cells. Whose blocks may be hit is the siege rule, unchanged.', helps:false},
  veil:   {engine:'has',   rule:'Unseen by foes for `seconds`, or until they strike, shoot or cast at somebody.', helps:true, hasOnly:'friends'},
  // Timed conditions: one table, one row a body and name. See CONDITIONS.
  has:    {engine:'lacks', rule:'Puts a condition on them for `seconds`.', helps:null},
  // Acts on conditions.
  when:   {engine:'lacks', rule:'Does what is inside it only if `if` is true of them. `ends`: the condition is used up by it.', helps:null},
  cleanse:{engine:'lacks', rule:'Ends every bad condition on them.', helps:true},
  strip:  {engine:'lacks', rule:'Ends every good condition on them, and what hides them.', helps:false},
  steal:  {engine:'lacks', rule:'Takes one good condition from them, with the time it has left, for the user.', helps:false},
  hand:   {engine:'lacks', rule:'Moves the user\'s own bad conditions onto them, with the time they have left.', helps:false},
  spread: {engine:'lacks', rule:'Copies the bad conditions on them to every foe within `radius` cells.', helps:false},
  // Later, or on an event.
  after:  {engine:'lacks', rule:'Does what is inside it to them, wherever they are by then, after `seconds`.', helps:null},
  fell:   {engine:'lacks', rule:'If they go down within `seconds`, does what is inside it where they fell.', helps:null},
  user:   {engine:'lacks', rule:'Does what is inside it to the user, once, if it reached anybody.', helps:null},
  // Moving bodies. All go through the same room checks as a throw: never into a wall or a body.
  pull:   {engine:'lacks', rule:'Drags them n cells toward where it came from.', helps:false},
  lift:   {engine:'lacks', rule:'Throws them straight up at n cells a second. What the fall costs is the ordinary landing rule.', helps:null},
  blink:  {engine:'lacks', rule:'Moves them up to n cells the way the user faces, to free ground in plain sight.', helps:null},
  scatter:{engine:'lacks', rule:'Moves them to free ground n cells off, in a direction nobody chooses.', helps:null},
  swap:   {engine:'lacks', rule:'The user and they change places.', helps:null},
  hook:   {engine:'lacks', rule:'Pulls the user to where it stops, on somebody, on a wall or at its end; one that returns, to where it turns back.', helps:null},
  fetch:  {engine:'lacks', rule:'Brings them to free ground beside the user.', helps:null},
  anchor: {engine:'lacks', rule:'Leaves a mark where they stand. After `seconds`, or on a second use, they are back on it if there is room.', helps:null},
  leap:   {engine:'lacks', rule:'Throws them up at `up` and forward at `out` cells a second.', helps:true},
  // Things in the world, each gone by itself and never in a cell that holds anything.
  raise:  {engine:'lacks', rule:'Puts up a `shape` of conjured blocks for `seconds`. They are not town blocks: worth nothing, never in a taken cell, and anybody can knock them down.', helps:null},
  lamp:   {engine:'lacks', rule:'A light `radius` cells wide for `seconds`.', helps:null},
  decoy:  {engine:'lacks', rule:'A likeness of the user that does `act` (stand, run or fight) for `seconds` or until struck. An AI takes it for them.', helps:null},
  noise:  {engine:'lacks', rule:'Every AI foe within `radius` cells with nobody in sight goes to look there.', helps:null},
  quit:   {engine:'lacks', rule:'An AI drops whom it is after, and does not take them up again for `seconds` unless hurt. No score or grudge changes.', helps:null},
  taunt:  {engine:'lacks', rule:'An AI goes after the user before anybody else for `seconds`.', helps:null},
  call:   {engine:'lacks', rule:'A `kind` stands there for `seconds` and fights as a friend: one at a time for each user, no gear, nothing left behind.', helps:null},
}

// ---- conditions. bad ones are what `cleanse` ends, good ones what `strip` ends.
export const CONDITIONS = {
  burning:    {bad:true,  rule:'takes 1 harm every 2 seconds'},
  poisoned:   {bad:true,  rule:'takes 1 harm every 3 seconds, but never the last point'},
  bleeding:   {bad:true,  rule:'takes 1 harm for every 8 cells walked'},
  withered:   {bad:true,  rule:'can\'t be mended'},
  slowed:     {bad:true,  rule:'walks at half speed and can\'t sprint'},
  rooted:     {bad:true,  rule:'can\'t walk or jump, but may turn, fight and use items'},
  grounded:   {bad:true,  rule:'can\'t jump, climb, wallrun or fall slowly'},
  slippery:   {bad:true,  rule:'keeps sliding when it stops or turns'},
  brittle:    {bad:true,  rule:'the next hit on it has 2 more Impact, which ends this'},
  marked:     {bad:true,  rule:'can\'t hide, and the next hit on it does 1 more harm, which ends this'},
  exposed:    {bad:true,  rule:'no shield, ward or guard takes anything for it'},
  dulled:     {bad:true,  rule:'its next hit does no harm, which ends this'},
  clumsy:     {bad:true,  rule:'winds up and recovers half again as slowly'},
  disarmed:   {bad:true,  rule:'its weapon is put away and can\'t be drawn'},
  silenced:   {bad:true,  rule:'can\'t use quick items, a staff or a wand'},
  dazed:      {bad:true,  rule:'sees nobody further than 4 cells off'},
  cowed:      {bad:true,  rule:'can\'t strike or shoot whoever did this to it'},
  maddened:   {bad:true,  rule:'its hits land on its own friends too, and an AI goes for whoever is nearest'},
  asleep:     {bad:true,  rule:'does nothing until it is hurt'},
  charged:    {bad:true,  rule:'each hit on it also does 1 harm to the nearest of its friends within 3 cells'},
  quick:      {bad:false, rule:'walks half as fast again'},
  swift:      {bad:false, rule:'sprints faster and gets there sooner'},
  nimble:     {bad:false, rule:'loses no speed in a turn'},
  springy:    {bad:false, rule:'jumps twice as high'},
  wallborne:  {bad:false, rule:'can wallrun for as long as this lasts'},
  surefooted: {bad:false, rule:'takes no harm from a landing'},
  slight:     {bad:false, rule:'is as low as when crouched, at full speed'},
  ghostly:    {bad:false, rule:'walks through people, never through walls'},
  regrowing:  {bad:false, rule:'mends 1 every 4 seconds until it is hurt'},
  shelled:    {bad:false, rule:'the next 2 harm meant for it are taken by this'},
  unburnt:    {bad:false, rule:'takes nothing from steady harm: fire, poison, bleeding and what lies on the floor'},
  arrowproof: {bad:false, rule:'the next 2 shots that would hit it stop dead'},
  steadfast:  {bad:false, rule:'can\'t be thrown, dragged or knocked down'},
  clearheaded:{bad:false, rule:'no bad condition can take hold'},
  mirrored:   {bad:false, rule:'the next shot that would hit it flies back the way it came'},
  unyielding: {bad:false, rule:'can\'t drop below 1 health'},
  keen:       {bad:false, rule:'its next hit does 1 more harm, which ends this'},
  forceful:   {bad:false, rule:'its hits have 1 more Impact'},
  piercing:   {bad:false, rule:'its hits pass through one more body'},
  sweeping:   {bad:false, rule:'its swings are 2 Cleave wider'},
  hasty:      {bad:false, rule:'winds up and recovers a third quicker'},
  leeching:   {bad:false, rule:'mends it 1 with every second hit that does harm'},
  thorny:     {bad:false, rule:'whoever strikes it in melee takes 1'},
  hushed:     {bad:false, rule:'makes no sound, and no enemy notices it from further than 7 cells'},
  farsighted: {bad:false, rule:'its side sees everybody within 10 cells of it, hidden or not'},
  lit:        {bad:false, rule:'gives light for 6 cells round it'},
  primed:     {bad:false, rule:'its next scroll needs no wind-up'},
  linked:     {bad:false, rule:'half of what would hurt it goes to whoever linked it instead'},
}

// ---- what `when` may ask, besides any condition by its name
export const TESTS = {
  down:     'knocked down',
  airborne: 'off the ground',
  hurt:     'at half health or less',
  whole:    'at full health',
  unaware:  'after nobody',
  alone:    'with no friend within 6 cells',
  aided:    'under any good condition',
  ailing:   'under any bad condition',
  winding:  'winding up an attack or a cast',
  mounted:  'up on a mount or machine',
  far:      'more than 8 cells from the user',
}
