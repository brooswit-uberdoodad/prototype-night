using StaticVoid;
using UnityEngine;

namespace PrototypeNight
{
    // Keys and a small status line for the one-creature fight. The engine draws
    // the creature; the rules live on the server (server/rules.ts), and the
    // choice numbers here match it.
    public sealed class PrototypeNightEncounter : MonoBehaviour
    {
        const uint Attack = 0, Sword = 1, Bow = 2, UseSword = 3, UseBow = 4, UseSwordBoots = 5, UseBowBoots = 6,
            Recover = 10, Next = 11, NewWorld = 100;

        StaticVoidRoomSession session;
        StaticVoidPlayerState me;
        bool joined;
        StaticVoidEntityState creature;

        public static void Attach(StaticVoidRoomSession session)
        {
            var encounter = session.gameObject.AddComponent<PrototypeNightEncounter>();
            encounter.session = session;
            session.StateChanged += encounter.Apply;
        }

        private void OnDestroy()
        {
            if (session != null) session.StateChanged -= Apply;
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
            if (Input.GetKeyDown(KeyCode.Alpha1)) Send(me.loadout == 0 ? Sword : Use(sword: true, Booted));
            if (Input.GetKeyDown(KeyCode.Alpha2)) Send(me.loadout == 0 ? Bow : Use(sword: false, Booted));
            // Placeholder until inventory: put on or take off leather boots, same weapon.
            if (Input.GetKeyDown(KeyCode.B) && me.loadout != 0) Send(Use(Weapon == "sword", !Booted));
            if (Input.GetKeyDown(KeyCode.Space)) { if (Ranged) Shoot(); else Send(Attack); }
            if (Input.GetKeyDown(KeyCode.R)) Send(Recover);
            if (Input.GetKeyDown(KeyCode.N)) Send(Next);
            // The server moves everyone in the room to the next seed's world.
            if (Input.GetKeyDown(KeyCode.L)) Send(NewWorld);
        }

        // The server takes exactly the next number in this player's sequence, so a
        // second press before the snapshot catches up is simply ignored.
        private void Send(uint choice) => session.SendActionIntent(me.actionSeq + 1, choice);

        // A bow releases an arrow where the camera looks; the server flies it
        // (server/rules.ts projectile) and every client draws it.
        private void Shoot()
        {
            var view = Camera.main != null ? Camera.main.transform : transform;
            session.SendShoot(me.actionSeq + 1, view.forward);
        }

        // What the server attacks with: the drawn main-hand item first, then the
        // loadout's weapon. Item ids and attack names agree for the bows.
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
                return Weapon;
            }
        }

        // The server's equipment string: item ids, weapon first.
        string Weapon => (me.equipment ?? "").Split(' ')[0];
        bool Booted => (" " + me.equipment + " ").Contains(" boots_leather ");
        static uint Use(bool sword, bool boots) => sword ? (boots ? UseSwordBoots : UseSword) : (boots ? UseBowBoots : UseBow);

        private void OnGUI()
        {
            if (!joined) return;
            string line;
            if (me.health == 0) line = "You are down. R to stand up.";
            else if (me.loadout == 0) line = "Pick a weapon: 1 sword, 2 bow, or pick one up (E) and draw it (F).";
            else if (creature == null || creature.health == 0) line = $"Health {me.health} · {me.equipment} · N for the next creature, B for boots";
            else line = $"Health {me.health} · {me.equipment} · creature {creature.health} · Space to {(Ranged ? "shoot" : "attack")}, 1 or 2 to switch, B for boots";
            GUI.Box(new Rect(12, Screen.height - 56, 520, 44), line + " · L for a new world");
        }
    }
}
