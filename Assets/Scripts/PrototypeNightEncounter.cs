using System.Collections.Generic;
using StaticVoid;
using UnityEngine;

namespace PrototypeNight
{
    // Keys and a small status line for the one-creature fight. The engine draws
    // the creature; the rules live on the server (server/rules.ts), and the
    // choice numbers here match it. Melee weapons swing the engine's front-arc
    // sweep, the right mouse button holds a shield up, and B is the Bash
    // control. A line over the status line says what the server confirmed:
    // contact, a miss, a wall, a raised shield, a landed bash or a reaction,
    // each in its own colour, so they read apart without reading the words.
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
            if (Input.GetKeyDown(KeyCode.Alpha1)) DrawKit(0);
            if (Input.GetKeyDown(KeyCode.Alpha2)) DrawKit(1);
            // Attack is the left mouse button, and only once the game has the
            // pointer; Space is the engine's jump and never attacks.
            bool captured = PrototypeNightPointerLock.Captured;
            if (PrototypeNightControls.Attacks(Input.GetKeyDown(PrototypeNightControls.Attack), captured))
            {
                if (Ranged) Shoot(); else Swing();
            }
            // The shield is up while the right button is held (and a shield is
            // drawn); the server lowers it by itself on a holster or swap.
            bool guard = PrototypeNightControls.Blocks(Input.GetKey(PrototypeNightControls.Block), captured) && ShieldDrawn;
            if (guard != guardSent) { session.SetBlocking(guard); guardSent = guard; }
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

        // The server takes exactly the next number in this player's sequence, so a
        // second press before the snapshot catches up is simply ignored.
        private void Send(uint choice) => session.SendActionIntent(me.actionSeq + 1, choice);

        // A bow releases an arrow where the camera looks; the server flies it
        // (server/rules.ts projectile) and every client draws it. Arrows are
        // unlimited: the quiver is a worn look, never a count.
        private void Shoot() => session.SendShoot(me.actionSeq + 1, View.forward);

        // A melee weapon sweeps its arc around where the camera looks. Strafing
        // left makes every swing right to left, strafing right left to right;
        // otherwise the server alternates them. Nothing drawn, nothing swings.
        private void Swing()
        {
            if (Wielded == null) return;
            session.SendSwing(me.actionSeq + 1, View.forward, System.Math.Sign(Input.GetAxisRaw("Horizontal")));
        }

        // The Bash control: the server makes it a shield bash while the shield
        // is up, else a kick, and decides whether it lands.
        private void Bash()
        {
            bashKind = Blocking ? "Shield bash" : "Kick";
            bashAt = Time.time;
            session.SendBash(me.actionSeq + 1, View.forward);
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
        string Hands => Wielded ?? "hands free";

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
        bool guardSent, wasBlocking;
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

        private void OnGUI()
        {
            if (!joined) return;
            string line;
            if (me.health == 0) line = "You are down. R to stand up.";
            else if (Wielded == null && creature != null && creature.health > 0)
                line = $"Health {me.health} · hands free · creature {creature.health} · pick up a weapon (E), put it in kit 1 or 2 (I), then 1 or 2 draws it and F holsters";
            else if (creature == null || creature.health == 0) line = $"Health {me.health} · {Hands} · N for the next creature, I for items";
            else line = $"Health {me.health} · {Hands} · creature {creature.health} · click to {(Ranged ? "shoot" : "swing")}, right-click raises a shield, B bashes, Space jumps (hold it into a ledge, ladder or vines to climb, holstered), {PrototypeNightControls.CrouchKeys} crouches, 1 or 2 draws a kit, F holsters, I for items";
            GUI.Box(new Rect(12, Screen.height - 56, 1100, 44), line + " · L for a new world");
            // A bash that brought no reaction within a moment: it missed, or the
            // target shrugged it off (the server sends nothing either way).
            if (bashAt > 0 && Time.time > bashAt + .6f) { Show(bashKind + ": no reaction", Miss); bashAt = -10; }
            var flash = Time.time < feedbackUntil ? feedback : Blocking ? "Shield up" : null;
            if (flash == null) return;
            var style = new GUIStyle(GUI.skin.label) { fontSize = 22, fontStyle = FontStyle.Bold, alignment = TextAnchor.MiddleCenter };
            style.normal.textColor = Time.time < feedbackUntil ? feedbackColor : Shield;
            GUI.Label(new Rect(0, Screen.height - 100, Screen.width, 36), flash, style);
        }
    }
}
