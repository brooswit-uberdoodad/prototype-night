using System.Collections.Generic;
using System.Linq;
using StaticVoid;
using UnityEngine;

namespace PrototypeNight
{
    // Keys and a small status line for the one-creature fight. The engine draws
    // the creature; the rules live on the server (server/rules.ts), and the
    // choice numbers here match it. Melee weapons swing the engine's crescent
    // with a wind-up: one press commits a swing, and holding keeps swinging.
    // The right mouse button holds a shield up, or kicks while the off hand is free, and B is the Bash control. A line over the status
    // line says what the server confirmed: contact, a miss, a wall, a raised
    // shield, a landed bash or a reaction, each in its own colour, so they
    // read apart without reading the words.
    public sealed class PrototypeNightEncounter : MonoBehaviour
    {
        const uint Recover = 10, Next = 11, NewWorld = 100;

        StaticVoidRoomSession session;
        StaticVoidPlayerState me;
        bool joined;
        StaticVoidEntityState creature;

        public static void Attach(StaticVoidRoomSession session)
        {
            var encounter = session.gameObject.AddComponent<PrototypeNightEncounter>();
            encounter.session = session;
            session.StateChanged += encounter.Apply;
            session.SwingsChanged += encounter.Swung;
            session.HitsChanged += encounter.Hit;
            session.ItemsChanged += encounter.ItemsChanged;
            // The quick slots' keys are the game's only while it is played:
            // not in a panel, not with the pointer elsewhere, not while down.
            StaticVoidQuickBar.Blocked = encounter.NotPlaying;
            StaticVoidQuickBar.Pressed += encounter.Use;
        }

        // The engine's trade screen is there only once the items JSON names `traders`. What it
        // asks for is numbered with everything else this player does.
        private void Start()
        {
            if (!TryGetComponent<StaticVoidTrading>(out var trading)) return;
            trading.key = PrototypeNightControls.Trade;
            trading.nextSequence = NextSeq;
        }

        private void OnDestroy()
        {
            if (session == null) return;
            session.StateChanged -= Apply;
            session.SwingsChanged -= Swung;
            session.HitsChanged -= Hit;
            session.ItemsChanged -= ItemsChanged;
            StaticVoidQuickBar.Pressed -= Use;
            if (StaticVoidQuickBar.Blocked == NotPlaying) StaticVoidQuickBar.Blocked = null;
        }

        private bool NotPlaying() => !joined || me.health == 0 || PrototypeNightPointerLock.PanelOpen || !PrototypeNightPointerLock.InPlay;

        private void Apply(StaticVoidRoomSnapshot snapshot)
        {
            joined = false;
            foreach (var row in snapshot.players ?? System.Array.Empty<StaticVoidPlayerState>())
                if (!string.IsNullOrEmpty(row.identity) && row.identity == session.Identity)
                {
                    me = row;
                    joined = true;
                }
            creature = null;
            foreach (var entity in snapshot.entities ?? System.Array.Empty<StaticVoidEntityState>())
                if (entity != null && entity.roomId == me.roomId) creature = entity;
        }

        private void Update()
        {
            if (session == null || !session.IsConnected || !joined) return;
            // Q selects the other weapon kit (the engine's equipment key);
            // 1 to 4 use the quick slots (StaticVoidQuickBar). Select an empty
            // kit to leave both hands free to mantle.
            if (PrototypeNightPointerLock.PanelOpen)
            {
                // A note or key binding in a panel must not swap kits,
                // recover, advance the encounter or change the whole room's seed.
                session.HoldGuard(false, View.forward);
                LoseAttack();
                return;
            }
            if (Input.GetKeyDown(KeyCode.H)) showControls = !showControls;
            // Attack is the left mouse button, and only once the game has the
            // pointer; Space is the engine's jump and never attacks.
            bool captured = PrototypeNightPointerLock.Captured;
            // Sprinting, or just after it (server/rules.ts sprint), the server
            // refuses every attack and keeps none for later, so nothing is sent
            // or numbered: a press let go before it is over does nothing, then
            // or later. A melee button still down as it ends swings on; a bow
            // needs a new click.
            bool winded = session.Winded;
            if (PrototypeNightControls.Attacks(Input.GetKeyDown(PrototypeNightControls.Attack), captured))
            {
                if (!Ranged) swingPressed = true; else if (!winded) Shoot();
            }
            // A melee press commits one attack; holding keeps attacking and
            // letting go stops the next. The loop ends, dropping anything
            // buffered, when the pointer or focus goes, the player goes down
            // or the weapon in hand changes; a sprint only pauses it.
            HoldMelee(captured, winded);
            // The shield is up while the right button is held (and a shield is
            // drawn), facing where the camera looks: it takes a melee strike from
            // within 60 degrees of that (meleeBlockArc in server/rules.ts). The
            // server lowers it by itself on a kit swap or a flinch,
            // stagger or knockdown; HoldGuard keeps the facing current and
            // raises it again once the reaction is over if the button is still
            // held, and lowers it once on release. Sprinting lowers it too, and
            // it goes up again after the recovery.
            bool guard = PrototypeNightControls.Blocks(Input.GetKey(PrototypeNightControls.Block), captured) && ShieldDrawn;
            session.HoldGuard(guard, View.forward);
            if (PrototypeNightControls.Rides(Input.GetKeyDown(PrototypeNightControls.Ride), captured)) Ride();
            NoteRide();
            // Held, one stroke after another, as a town's worker does it. The server says
            // what there is and how much comes off; the backpack shows it. It takes no
            // stroke while sprinting either, so none is sent or numbered.
            if (!winded && me.health > 0 && Time.unscaledTime >= gatherAt &&
                PrototypeNightControls.Gathers(Input.GetKey(PrototypeNightControls.Gather), captured)) Gather();
            // With nothing to do for the off hand (session.OffhandFree, the same
            // test as the server's for anybody), the right button kicks instead; a
            // bow, a second blade or both hands on one weapon leaves it nothing, nor is there a kick from a seat.
            bool kick = PrototypeNightControls.Kicks(Input.GetKeyDown(PrototypeNightControls.Block), session.OffhandFree && !session.TryRiding(out _, out _), captured);
            if (!winded && (kick || PrototypeNightControls.Bashes(Input.GetKeyDown(PrototypeNightControls.Bash), captured))) Bash();
            if (Input.GetKeyDown(KeyCode.R)) Send(Recover);
            if (Input.GetKeyDown(KeyCode.N)) Send(Next);
            // The server moves everyone in the room to the next seed's world.
            if (Input.GetKeyDown(KeyCode.L)) Send(NewWorld);
        }

        // The server takes exactly the next number in this player's sequence
        // (PrototypeNightSequence): a chained press counts on the ones just
        // sent, and a gap left by a send that never arrived closes half a
        // second after it, however fast the presses keep coming.
        readonly PrototypeNightSequence sequence = new PrototypeNightSequence();
        uint NextSeq() => sequence.Next(me.actionSeq, Time.unscaledTime);

        private void Send(uint choice) => session.SendActionIntent(NextSeq(), choice);

        // A bow releases an arrow where the camera looks; the server flies it
        // (server/rules.ts projectile) and every client draws it. A crossbow or a
        // Scattershot that isn't loaded yet is loaded instead, by the same press. Arrows are
        // unlimited: the quiver is a worn look, never a count.
        private void Shoot() => session.SendShoot(NextSeq(), View.forward);

        // 1 to 4 use the very item that was in that quick slot, toward where the
        // camera looks. The server decides: a hand that is taken, a sprint or no
        // charge left is its answer, which the quick bar says, and costs nothing.
        private void Use(int slot, StaticVoidItemState item) => session.SendUse(NextSeq(), slot, item.id, View.forward);

        // T gets on the nearest mount or catapult that would have this player
        // (StaticVoidRoomSession.TryMountable), and off whatever they are up on.
        // The server decides. Up there, walking and the left mouse button are
        // what they always were: at the beast's pace, and with the catapult's stone.
        private void Ride()
        {
            if (session.TryRiding(out _, out _)) session.SendDismount(NextSeq());
            else if (Beside(out var found)) session.SendMount(NextSeq(), found.key);
        }

        // One within reach of where the server has this player, free to take.
        bool Beside(out StaticVoidRidable found)
        {
            found = default;
            if (!session.TryMotion(session.Identity, out var at)) return false;
            return session.TryMountable(at.x, at.z, at.y, out found);
        }

        // One ride as the server's frames told it, for the goals: what it was on,
        // whether it went anywhere and how many times it shot.
        readonly PrototypeNightRide ride = new PrototypeNightRide();
        void NoteRide()
        {
            bool up = session.TryRiding(out var on, out var kind);
            OwnAttack(out var seq, out var phase);
            if (!ride.Frame(up, on.key, on.kind, kind.weapon, on.x, on.z, seq, phase, out var done)) return;
            PlaytestEvents.Raise("ride.ended", ("kind", done.kind), ("moved", done.moved ? "yes" : "no"), ("shot", done.shots > 0 ? "yes" : "no"));
        }

        // A melee press: everyone sees the drawn weapon's wind-up, then the
        // fast cut lands by itself; letting go early neither cancels nor sets
        // it off. Pressed during a swing's wind-up or recovery, it waits and
        // winds up as the recovery ends (one at most). Free hands punch. A pair
        // of weapons and two fists take turns, right hand then left, whatever
        // the movement; every cut is centered on where the camera looks. The
        // server decides which hand is next.
        readonly PrototypeNightMeleeInput melee = new PrototypeNightMeleeInput();
        bool swingPressed, focused = true;

        // Every frame: the press above, the held button and this player's own
        // attack row (PrototypeNightMeleeInput decides what to send).
        private void HoldMelee(bool captured, bool winded)
        {
            OwnAttack(out var seq, out var phase);
            var act = melee.Frame(Time.unscaledTime, swingPressed, Input.GetKey(PrototypeNightControls.Attack), captured, focused,
                me.health > 0, Ranged ? null : Melee, seq, phase, winded);
            swingPressed = false;
            SendMelee(act);
        }

        // Ends the held loop and drops anything buffered (a panel, lost focus).
        private void LoseAttack()
        {
            OwnAttack(out var seq, out var phase);
            swingPressed = false;
            SendMelee(melee.Lose(Time.unscaledTime, seq, phase));
        }

        private void SendMelee(StaticVoidMeleeHold.Act act)
        {
            // Strafe is sent as 0: movement never picks the cut's side.
            if (act == StaticVoidMeleeHold.Act.Press) session.SendWindUp(NextSeq(), View.forward, 0);
            else if (act == StaticVoidMeleeHold.Act.Cancel) session.SendCancelAttack();
        }

        void OwnAttack(out uint seq, out string phase)
        {
            seq = 0; phase = "";
            var rows = session.Attacks;
            if (rows == null) return;
            foreach (var a in rows)
                if (a.target == "player" && a.who == session.Identity) { seq = a.seq; phase = a.phase ?? ""; return; }
        }

        private void OnApplicationFocus(bool hasFocus)
        {
            focused = hasFocus;
            if (!hasFocus && session != null && session.IsConnected) LoseAttack();
        }

        private void OnApplicationPause(bool paused)
        {
            focused = !paused;
            if (paused && session != null && session.IsConnected) LoseAttack();
        }

        // One stroke, and none sooner than the server would take the next: it rests
        // whoever gathers for 0.8 seconds (Static Void townsfolk.ts WORKING), and
        // the rest is for a message that comes late.
        const float GatherSeconds = .9f;
        float gatherAt;
        private void Gather()
        {
            gatherAt = Time.unscaledTime + GatherSeconds;
            session.SendGather(NextSeq(), View.forward);
        }

        // The Bash control: the server makes it a shield bash while the shield
        // is up, else a kick, and decides whether it lands. It ends a held
        // melee loop and drops a waiting attack.
        private void Bash()
        {
            bashKind = Blocking ? "Shield bash" : "Kick";
            bashAt = Time.time;
            LoseAttack();
            session.SendBash(NextSeq(), View.forward);
        }

        Transform View => Camera.main != null ? Camera.main.transform : transform;

        // What the server attacks with: what a ridable with a weapon brings,
        // else the drawn kit's main-hand item, or nothing. Item ids and attack names agree for the bows and for the
        // staff, the wand, the sling and the catapult, which shoot too: one mends,
        // one bursts and two break walls.
        static readonly string[] Bows = { "bow", "longbow", "crossbow", "scattergun", "staff", "wand", "greatstaff", "greatwand", "sling", "catapult" };
        bool Ranged => System.Array.IndexOf(Bows, Wielded) >= 0;
        string Wielded
        {
            get
            {
                if (session.TryRiding(out _, out var on) && !string.IsNullOrEmpty(on.weapon)) return on.weapon;
                var frame = session.Items;
                if (frame != null && frame.items != null && session.TryStance(session.Identity, out var stance) && stance.drawn)
                    foreach (var item in frame.items)
                        if (item.owner == session.Identity && item.slot == "kit" + stance.activeKit + ".mainHand") return item.def;
                return null;
            }
        }

        // What a melee press would swing: the main hand's weapon, else a lone one
        // in the off hand, else bare fists while the hands hold on to nothing.
        // Null for none: a shield alone, a ledge, a climb or a mount. The two
        // hands of a pair keep one name here, so a held button goes on through both.
        string Melee => Wielded ?? (OffHand == null || ShieldDrawn ? (session.FistsReady ? "fists" : null) : OffHand);

        // What a click does with a bow in hand. A crossbow or a Scattershot is loaded
        // by the first one and shot by the next, as the server says (TryLoading).
        string ShootPrompt => !session.TryLoading(out var load) || load.weapon != Wielded ? "Left click to shoot" :
            load.loaded ? "Loaded: left click to shoot" : load.loading ? "Loading: you walk slower" : "Left click to load";

        // The active kit's off hand holds the shield (only the shield blocks).
        bool ShieldDrawn => OffHand == "shield";
        string OffHand
        {
            get
            {
                var frame = session.Items;
                if (frame != null && frame.items != null && session.TryStance(session.Identity, out var stance) && stance.drawn)
                    foreach (var item in frame.items)
                        if (item.owner == session.Identity && item.slot == "kit" + stance.activeKit + ".offHand") return item.def;
                return null;
            }
        }
        bool Blocking => session.TryStance(session.Identity, out var stance) && stance.blocking;

        // What the server confirmed, shown for a moment over the status line.
        // Every line comes from a server frame, never from a key press.
        bool wasBlocking;
        string bashKind;
        float bashAt = -10;
        string feedback;
        Color feedbackColor;
        float feedbackUntil;
        static readonly Color Contact = new Color(.35f, .9f, .4f), Miss = new Color(.75f, .75f, .75f),
            Wall = new Color(.95f, .65f, .2f), Shield = new Color(.45f, .7f, 1f), Hurt = new Color(1f, .35f, .3f);

        void Show(string text, Color color, float seconds = 1.6f)
        {
            feedback = text;
            feedbackColor = color;
            feedbackUntil = Time.time + seconds;
        }

        // A new swing of mine, once its crescent stopped: contact, a wall or a miss.
        readonly Dictionary<string, uint> swingSeq = new Dictionary<string, uint>();
        void Swung(StaticVoidSwingFrame frame)
        {
            if (frame == null) return;
            var present = new HashSet<string>();
            foreach (var w in frame.rows ?? System.Array.Empty<StaticVoidSwing>())
            {
                if (string.IsNullOrEmpty(w.identity)) continue;
                present.Add(w.identity);
                bool known = swingSeq.TryGetValue(w.identity, out var before);
                // Reported once its crescent has stopped (reason set): until
                // then the row says nothing about contact.
                if (frame.initial || w.identity != session.Identity) { swingSeq[w.identity] = w.seq; continue; }
                if ((known && w.seq == before) || string.IsNullOrEmpty(w.reason)) continue;
                swingSeq[w.identity] = w.seq;
                // The weapon the server swung, not the one drawn now: a kit can
                // change while the confirmation is on its way.
                var weapon = w.weapon;
                var result = w.hits > 0 ? "contact" : w.reason == "wall" ? "wall" : "miss";
                if (result == "contact") Show(w.hits == 1 ? $"Contact: {weapon} hit 1" : $"Contact: {weapon} hit {w.hits}", Contact);
                else if (result == "wall") Show(weapon == "fists" ? "Wall: the punch stopped on it" : "Wall: the blade stopped on it", Wall);
                else Show("Miss", Miss);
                PlaytestEvents.Raise("combat.swing", ("weapon", weapon), ("result", result), ("side", w.side),
                    ("hits", (int)w.hits), ("arc", Mathf.RoundToInt((float)w.arc)));
            }
            Forget(swingSeq, present);
        }

        // A row that went (a player left, a new creature) starts again from nothing.
        static void Forget(Dictionary<string, uint> seen, HashSet<string> present)
        {
            var gone = new List<string>();
            foreach (var key in seen.Keys) if (!present.Contains(key)) gone.Add(key);
            foreach (var key in gone) seen.Remove(key);
        }

        // A new reaction or shove: one I dealt (with a landed bash or kick), or one I took.
        readonly Dictionary<string, uint> hitSeq = new Dictionary<string, uint>();
        void Hit(StaticVoidHitFrame frame)
        {
            if (frame == null) return;
            var present = new HashSet<string>();
            foreach (var h in frame.rows ?? System.Array.Empty<StaticVoidHitState>())
            {
                if (string.IsNullOrEmpty(h.key)) continue;
                present.Add(h.key);
                bool known = hitSeq.TryGetValue(h.key, out var before);
                hitSeq[h.key] = h.seq;
                if (frame.initial || (known && h.seq == before)) continue;
                bool mine = h.by == session.Identity, taken = h.target == "player" && h.who == session.Identity;
                if (!mine && !taken) continue;
                var what = h.state == "knockdown" ? "knocked down" : h.state == "stagger" ? "staggered" : h.state == "flinch" ? "flinched" : "shoved";
                if (taken) Show("You were " + what, Hurt, h.state == "knockdown" ? (float)(h.duration / 1e6) + .5f : 1.6f);
                else
                {
                    var target = h.target == "creature" ? "creature" : h.target == "npc" ? "NPC" : "player";
                    var move = h.cause == "bash" ? "Shield bash: " : h.cause == "kick" ? "Kick: " : "";
                    Show($"{move}{target} {what}", h.cause == "bash" ? Shield : Contact);
                    if (h.cause == "bash" || h.cause == "kick")
                    {
                        bashAt = -10;
                        PlaytestEvents.Raise("combat.bash", ("kind", h.cause == "bash" ? "shield" : "kick"), ("state", h.state));
                    }
                }
                if (h.state == "flinch" || h.state == "stagger" || h.state == "knockdown")
                    PlaytestEvents.Raise("combat.reaction", ("role", taken ? "taken" : "dealt"), ("target", h.target),
                        ("state", h.state), ("cause", h.cause));
            }
            Forget(hitSeq, present);
        }

        // The shield going up, as the server's stance shows it.
        void ItemsChanged(StaticVoidItemsFrame frame)
        {
            bool blocking = Blocking;
            if (blocking && !wasBlocking)
            {
                Show("Shield up", Shield);
                PlaytestEvents.Raise("combat.block", ("item", "shield"));
            }
            wasBlocking = blocking;
        }

        bool showControls;
        GUIStyle hudText, hudTitle, hudBox, resultText;
        StaticVoidInventory inventory;
        static readonly Color Ink = new Color(.08f, .11f, .15f, .95f);
        static readonly Color Warm = new Color(1f, .82f, .49f);
        static readonly Color Muted = new Color(.82f, .88f, .94f);

        void StyleHud()
        {
            if (hudText != null) return;
            hudText = new GUIStyle(GUI.skin.label) { fontSize = 13, wordWrap = true, richText = false };
            hudText.normal.textColor = Muted;
            hudTitle = new GUIStyle(hudText) { fontSize = 15, fontStyle = FontStyle.Bold };
            hudTitle.normal.textColor = Warm;
            hudBox = new GUIStyle(GUI.skin.box)
            {
                normal = new GUIStyleState { background = Texture2D.whiteTexture },
                border = new RectOffset(0, 0, 0, 0),
            };
            resultText = new GUIStyle(hudTitle) { fontSize = 17, alignment = TextAnchor.MiddleCenter };
        }

        void Backplate(Rect rect)
        {
            var previous = GUI.color;
            GUI.color = Ink;
            GUI.Box(rect, GUIContent.none, hudBox);
            GUI.color = previous;
        }

        string Key(string action, string fallback)
        {
            if (inventory == null) inventory = FindAnyObjectByType<StaticVoidInventory>();
            var key = inventory != null ? inventory.KeyFor(action) : KeyCode.None;
            return key == KeyCode.None ? fallback : key.ToString();
        }

        // The quick slots' keys as this player has them: "1 2 3 4".
        string QuickKeys => string.Join(" ", new[] { 0, 1, 2, 3 }.Select(slot =>
            QuickWords.Key(Key(StaticVoidInventory.QuickAction(slot), "Alpha" + (slot + 1)))));

        // How much of the bottom of the screen the quick slots take.
        float BarHeight => inventory != null && inventory.bar != null ? inventory.bar.Height : 0;

        string ItemName(string id)
        {
            if (string.IsNullOrEmpty(id)) return "Hands free";
            if (inventory == null) inventory = FindAnyObjectByType<StaticVoidInventory>();
            return inventory != null ? inventory.catalog.Name(id) : id;
        }

        // "ember-steed" is a steed to whoever stands beside it.
        static string RidableName(string kind) => string.IsNullOrEmpty(kind) ? "" : kind.Substring(kind.LastIndexOf('-') + 1);

        // These are display-only prompts; the existing pointer handler still
        // owns the click. Nothing here consumes clicks or changes game state.
        private void OnGUI()
        {
            if (!joined || session == null || !session.IsConnected || PrototypeNightPointerLock.PanelOpen ||
                !PrototypeNightPointerLock.InPlay) return;
            StyleHud();
            GUI.depth = 80;
            string pick = Key("pickUp", "E"), bag = Key("inventory", "I"), swap = Key("swapKit", "Q");
            string melee = Melee;
            bool bare = melee == "fists";
            string weapon = bare ? null : melee;
            bool packed = false;
            int activeKit = session.TryStance(session.Identity, out var stance) ? (int)stance.activeKit : 0;
            int otherKit = activeKit == 0 ? 1 : 0;
            string[] main = new string[2], off = new string[2];
            if (session.Items?.items != null)
                foreach (var item in session.Items.items)
                {
                    if (item.owner != session.Identity) continue;
                    packed = true;
                    for (int k = 0; k < 2; k++)
                    {
                        if (item.slot == "kit" + k + ".mainHand") main[k] = item.def;
                        if (item.slot == "kit" + k + ".offHand") off[k] = item.def;
                    }
                }
            bool empty = main[activeKit] == null && off[activeKit] == null;
            bool otherEmpty = main[otherKit] == null && off[otherKit] == null;
            string kitName = empty ? (session.HandsFree ? "Empty hands" : "Empty kit") : main[activeKit] == null ? ItemName(off[activeKit]) :
                ItemName(main[activeKit]) + (off[activeKit] == null ? "" : " + " + ItemName(off[activeKit]));
            string swapPrompt = otherEmpty ? $"{swap} empty Kit {otherKit + 1} (hands free)" : $"{swap} swap to Kit {otherKit + 1}";
            bool captured = PrototypeNightPointerLock.Captured;
            bool riding = session.TryRiding(out var under, out var mount);
            var text = me.health == 0 ? "R to stand up." :
                !captured ? "Click the world to look around. Esc frees the mouse." :
                riding ? (string.IsNullOrEmpty(mount.weapon) ? "" : "Left click to launch  •  ") + "T to get off" :
                weapon != null ? (Ranged ? $"{ShootPrompt}  •  {swapPrompt}" : $"Click to swing, hold to keep swinging  •  {swapPrompt}") :
                !otherEmpty || !empty ? $"{swapPrompt}. Select an empty kit to climb." :
                packed ? $"Open equipment with {bag}. Select a weapon, then a kit's Main slot." :
                $"Walk up to gear and press {pick} to pick it up.";
            if (captured && me.health > 0 && bare) text = "Click to punch, hold to keep punching\n" + text;
            if (captured && me.health > 0 && !riding && Beside(out var near))
                text = $"T to get on the {RidableName(near.kind)}\n" + text;
            if (captured && me.health > 0 && !showControls)
                text += riding ? "\nWASD move" : $"\nWASD move  •  Shift sprints  •  Space jump  •  {PrototypeNightControls.CrouchKeys} crouches, slides on the move";
            if (showControls)
                text += $"\n\nWASD moves  •  Shift sprints  •  Space jumps  •  {PrototypeNightControls.CrouchKeys} crouches, slides on the move" +
                    "\nNo attacks or guard while sprinting or just after." +
                    $"\nHold Space + forward to climb with hands free." +
                    $"\n{bag} equipment  •  {swap} swap kits (empty kit for free hands)" +
                    $"\n{QuickKeys} use the quick slots, with the off hand free" +
                    "\nRight mouse guards with a shield, or kicks with the off hand free" +
                    "\nB bashes with the shield up, otherwise kicks" +
                    "\nT gets on a mount or catapult, and off it" +
                    $"\nHold {PrototypeNightControls.Gather} at a tree, a mine, rocks or bushes to gather" +
                    (TryGetComponent<StaticVoidTrading>(out _) ? $"\n{PrototypeNightControls.Trade} beside a shopkeeper or a fence to trade" : "") +
                    "\nG playtest goals  •  Esc releases mouse" +
                    "\nR recover  •  N next creature  •  L new world (everyone in the room)";
            text += showControls ? "\n\nH  Hide controls" : "\nH  Controls  •  G  Playtest goals";
            float width = Mathf.Min(336, Screen.width - 24);
            float left = 12, top = 66;
            string headline = me.health == 0 ? "You are down" : $"Health {me.health}  /  Kit {activeKit + 1}: {kitName}";
            if (me.health > 0 && riding) headline += $"  /  {RidableName(under.kind)} {under.health}";
            if (creature != null && creature.health > 0 && showControls) headline += $"  /  Foe {creature.health}";
            float headingHeight = hudTitle.CalcHeight(new GUIContent(headline), width - 24);
            float copyHeight = hudText.CalcHeight(new GUIContent(text), width - 24);
            Backplate(new Rect(left, top, width, headingHeight + copyHeight + 23));
            GUI.Label(new Rect(left + 12, top + 8, width - 24, headingHeight), headline, hudTitle);
            GUI.Label(new Rect(left + 12, top + 12 + headingHeight, width - 24, copyHeight), text, hudText);

            if (bashAt > 0 && Time.time > bashAt + .6f) { Show(bashKind + ": no reaction", Miss); bashAt = -10; }
            string message = !captured ? "Click to play" : Time.time < feedbackUntil ? feedback : Blocking ? "Shield up" : null;
            if (message == null) return;
            resultText.normal.textColor = !captured ? Warm : Time.time < feedbackUntil ? feedbackColor : Shield;
            float messageWidth = Mathf.Min(380, Screen.width - 24);
            float y = Mathf.Max(top + headingHeight + copyHeight + 32, Screen.height - 147 - BarHeight);
            if (y + 36 > Screen.height - 96 - BarHeight) return; // keep clear of the quick slots and equipment hints at the bottom
            var area = new Rect((Screen.width - messageWidth) / 2, y, messageWidth, 36);
            Backplate(area);
            GUI.Label(area, message, resultText);
        }
    }
}
