using System.Collections.Generic;
using StaticVoid;
using UnityEngine;

namespace PrototypeNight
{
    // Keys and a small status line for the one-creature fight. The engine draws
    // the creature; the rules live on the server (server/rules.ts), and the
    // choice numbers here match it. Melee weapons swing the engine's front-arc
    // sweep with a wind-up: the left mouse button readies it (held, it stays
    // readied), and letting go swings exactly once. The right mouse button
    // holds a shield up, and B is the Bash control. A line over the status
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
        }

        private void OnDestroy()
        {
            if (session == null) return;
            session.StateChanged -= Apply;
            session.SwingsChanged -= Swung;
            session.HitsChanged -= Hit;
            session.ItemsChanged -= ItemsChanged;
        }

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
            // 1 and 2 draw that real weapon kit (kit 1 or kit 2 on the equipment
            // screen); F holsters it. There is no other weapon, so a holstered
            // kit always leaves the hands free to mantle.
            if (PrototypeNightPointerLock.PanelOpen)
            {
                // A note or key binding in a panel must not draw a kit,
                // recover, advance the encounter or change the whole room's seed.
                session.HoldGuard(false, View.forward);
                CancelAttack();
                return;
            }
            if (Input.GetKeyDown(KeyCode.H)) showControls = !showControls;
            if (Input.GetKeyDown(KeyCode.Alpha1)) DrawKit(0);
            if (Input.GetKeyDown(KeyCode.Alpha2)) DrawKit(1);
            // Attack is the left mouse button, and only once the game has the
            // pointer; Space is the engine's jump and never attacks.
            bool captured = PrototypeNightPointerLock.Captured;
            // A readied swing is dropped, never fired later, when the pointer or
            // focus goes or the weapon in hand changes; going down drops it on
            // the server too.
            if (me.health == 0) { attackHeld = false; releasedUntil = -10; }
            if (PrototypeNightControls.CancelsAttack(Armed, captured, focused, Wielded == heldWeapon)) CancelAttack();
            if (PrototypeNightControls.Attacks(Input.GetKeyDown(PrototypeNightControls.Attack), captured))
            {
                if (Ranged) Shoot(); else Swing();
            }
            if (PrototypeNightControls.Releases(Input.GetKeyUp(PrototypeNightControls.Attack), attackHeld)) Release();
            // The shield is up while the right button is held (and a shield is
            // drawn), facing where the camera looks: it takes a melee strike from
            // within 60 degrees of that (meleeBlockArc in server/rules.ts). The
            // server lowers it by itself on a holster, a swap or a flinch,
            // stagger or knockdown; HoldGuard keeps the facing current and
            // raises it again once the reaction is over if the button is still
            // held, and lowers it once on release.
            bool guard = PrototypeNightControls.Blocks(Input.GetKey(PrototypeNightControls.Block), captured) && ShieldDrawn;
            session.HoldGuard(guard, View.forward);
            if (PrototypeNightControls.Bashes(Input.GetKeyDown(PrototypeNightControls.Bash), captured)) Bash();
            if (Input.GetKeyDown(KeyCode.R)) Send(Recover);
            if (Input.GetKeyDown(KeyCode.N)) Send(Next);
            // The server moves everyone in the room to the next seed's world.
            if (Input.GetKeyDown(KeyCode.L)) Send(NewWorld);
        }

        // Make a kit active and draw it, through the engine's own stance
        // reducers, which apply them in order. The server refuses a draw that
        // would fill the hands mid-mantle.
        private void DrawKit(int kit)
        {
            if (!session.TryStance(session.Identity, out var stance) || stance.activeKit != kit) session.SetKit(kit);
            if (!session.TryStance(session.Identity, out stance) || !stance.drawn || stance.activeKit != kit) session.SetDrawn(true);
        }

        // The server takes exactly the next number in this player's sequence.
        // A press soon after another (a chained swing) counts on the one just
        // sent before the snapshot catches up; one the server never took (the
        // snapshot doesn't move within half a second) is forgotten.
        uint lastSent;
        float lastSentAt = -10;
        uint NextSeq()
        {
            var next = lastSent > me.actionSeq && Time.unscaledTime - lastSentAt < SeqWait ? lastSent + 1 : me.actionSeq + 1;
            lastSent = next;
            lastSentAt = Time.unscaledTime;
            return next;
        }
        const float SeqWait = .5f;

        private void Send(uint choice) => session.SendActionIntent(NextSeq(), choice);

        // A bow releases an arrow where the camera looks; the server flies it
        // (server/rules.ts projectile) and every client draws it. Arrows are
        // unlimited: the quiver is a worn look, never a count.
        private void Shoot() => session.SendShoot(NextSeq(), View.forward);

        // A melee weapon readies its swing on the press: everyone sees the
        // wind-up, and it stays readied while the button is held. Pressed
        // during a swing or its recovery, it waits and winds up as the
        // recovery ends. Holding never repeats. Nothing drawn, nothing swings.
        bool attackHeld, focused = true;
        string heldWeapon;
        uint pressSeq;
        // A release can wait on the server: a tap during a swing's recovery
        // winds up only once it ends. Until that could have happened, losing
        // the pointer still drops it (one that already began still lands).
        float releasedUntil = -10;
        const float ReleaseWait = 1.5f;
        bool Armed => attackHeld || Time.unscaledTime < releasedUntil;
        private void Swing()
        {
            if (Wielded == null) return;
            pressSeq = NextSeq();
            attackHeld = true;
            heldWeapon = Wielded;
            session.SendWindUp(pressSeq, View.forward, Strafe);
        }

        // Letting go swings exactly once, around where the camera looks now.
        // Strafing left makes it right to left, strafing right left to right;
        // otherwise the server alternates them. A quick tap still shows a
        // short wind-up, because the server lands it only once that has run.
        private void Release()
        {
            attackHeld = false;
            releasedUntil = Time.unscaledTime + ReleaseWait;
            session.SendReleaseAttack(pressSeq, View.forward, Strafe);
        }

        // Drops a readied swing (and a buffered one) without swinging.
        private void CancelAttack()
        {
            if (!Armed) return;
            attackHeld = false;
            releasedUntil = -10;
            session.SendCancelAttack();
        }

        static int Strafe => System.Math.Sign(Input.GetAxisRaw("Horizontal"));

        private void OnApplicationFocus(bool hasFocus)
        {
            focused = hasFocus;
            if (!hasFocus && session != null && session.IsConnected) CancelAttack();
        }

        private void OnApplicationPause(bool paused)
        {
            focused = !paused;
            if (paused && session != null && session.IsConnected) CancelAttack();
        }

        // The Bash control: the server makes it a shield bash while the shield
        // is up, else a kick, and decides whether it lands. It drops a readied
        // swing on the server; here too.
        private void Bash()
        {
            bashKind = Blocking ? "Shield bash" : "Kick";
            bashAt = Time.time;
            attackHeld = false;
            releasedUntil = -10;
            session.SendBash(NextSeq(), View.forward);
        }

        Transform View => Camera.main != null ? Camera.main.transform : transform;

        // What the server attacks with: the drawn kit's main-hand item, or
        // nothing. Item ids and attack names agree for the bows.
        static readonly string[] Bows = { "bow", "longbow" };
        bool Ranged => System.Array.IndexOf(Bows, Wielded) >= 0;
        string Wielded
        {
            get
            {
                var frame = session.Items;
                if (frame != null && frame.items != null && session.TryStance(session.Identity, out var stance) && stance.drawn)
                    foreach (var item in frame.items)
                        if (item.owner == session.Identity && item.slot == "kit" + stance.activeKit + ".mainHand") return item.def;
                return null;
            }
        }

        // The drawn kit's off hand holds the shield (only the shield blocks).
        bool ShieldDrawn
        {
            get
            {
                var frame = session.Items;
                if (frame != null && frame.items != null && session.TryStance(session.Identity, out var stance) && stance.drawn)
                    foreach (var item in frame.items)
                        if (item.owner == session.Identity && item.slot == "kit" + stance.activeKit + ".offHand") return item.def == "shield";
                return false;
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

        // A new swing of mine: contact, a wall or a miss.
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
                swingSeq[w.identity] = w.seq;
                if (frame.initial || (known && w.seq == before) || w.identity != session.Identity) continue;
                // The weapon the server swung, not the one drawn now: a kit can
                // change while the confirmation is on its way.
                var weapon = w.weapon;
                var result = w.hits > 0 ? "contact" : w.reason == "wall" ? "wall" : "miss";
                if (result == "contact") Show(w.hits == 1 ? $"Contact: {weapon} hit 1" : $"Contact: {weapon} hit {w.hits}", Contact);
                else if (result == "wall") Show("Wall: the blade stopped on it", Wall);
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

        string ItemName(string id)
        {
            if (string.IsNullOrEmpty(id)) return "Hands free";
            if (inventory == null) inventory = FindAnyObjectByType<StaticVoidInventory>();
            return inventory != null ? inventory.catalog.Name(id) : id;
        }

        // These are display-only prompts; the existing pointer handler still
        // owns the click. Nothing here consumes clicks or changes game state.
        private void OnGUI()
        {
            if (!joined || session == null || !session.IsConnected || PrototypeNightPointerLock.PanelOpen ||
                !PrototypeNightPointerLock.InPlay) return;
            StyleHud();
            GUI.depth = 80;
            string pick = Key("pickUp", "E"), bag = Key("inventory", "I"), holster = Key("drawHolster", "F");
            string weapon = Wielded;
            bool packed = false;
            int readyKit = 0;
            if (weapon == null && session.Items?.items != null)
                foreach (var item in session.Items.items)
                {
                    if (item.owner != session.Identity) continue;
                    packed = true;
                    if (item.slot == "kit0.mainHand") readyKit = 1;
                    else if (readyKit == 0 && item.slot == "kit1.mainHand") readyKit = 2;
                }
            bool captured = PrototypeNightPointerLock.Captured;
            var text = me.health == 0 ? "R to stand up." :
                !captured ? "Click the world to look around. Esc frees the mouse." :
                weapon != null ? (Ranged ? $"Left click to shoot  •  {holster} to holster" : $"Hold left click to ready, let go to swing  •  {holster} to holster") :
                readyKit > 0 ? $"Press {readyKit} to draw your weapon. Holster it to climb." :
                packed ? $"Open equipment with {bag}. To equip a weapon, select it, then select a kit’s Main slot." :
                $"Walk up to gear and press {pick} to pick it up.";
            if (captured && me.health > 0 && !showControls)
                text += $"\nWASD move  •  Space jump  •  {PrototypeNightControls.CrouchKeys} crouches";
            if (showControls)
                text += $"\n\nWASD moves  •  Space jumps  •  {PrototypeNightControls.CrouchKeys} crouches" +
                    $"\nHold Space + forward to climb with hands free." +
                    $"\n{bag} equipment  •  {holster} holster  •  {Key("swapKit", "Q")} swap kits" +
                    "\nRight mouse guards with a shield  •  B bashes or kicks" +
                    "\nG playtest goals  •  Esc releases mouse" +
                    "\nR recover  •  N next creature  •  L new world (everyone in the room)";
            text += showControls ? "\n\nH  Hide controls" : "\nH  Controls  •  G  Playtest goals";
            float width = Mathf.Min(336, Screen.width - 24);
            float left = 12, top = 66;
            string headline = me.health == 0 ? "You are down" : $"Health {me.health}  /  {ItemName(weapon)}";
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
            float y = Mathf.Max(top + headingHeight + copyHeight + 32, Screen.height - 147);
            if (y + 36 > Screen.height - 96) return; // keep clear of equipment hints at the bottom
            var area = new Rect((Screen.width - messageWidth) / 2, y, messageWidth, 36);
            Backplate(area);
            GUI.Label(area, message, resultText);
        }
    }
}
