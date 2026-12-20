using StaticVoid;
using UnityEngine;

namespace PrototypeNight
{
    // Keys and a small status line for the one-creature fight. The engine draws
    // the creature; the rules live on the server (server/rules.ts), and the
    // choice numbers here match it.
    public sealed class PrototypeNightEncounter : MonoBehaviour
    {
        const uint Attack = 0, Recover = 10, Next = 11, NewWorld = 100;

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
            // 1 and 2 draw that real weapon kit (kit 1 or kit 2 on the equipment
            // screen); F holsters it. There is no other weapon, so a holstered
            // kit always leaves the hands free to mantle.
            if (Input.GetKeyDown(KeyCode.Alpha1)) DrawKit(0);
            if (Input.GetKeyDown(KeyCode.Alpha2)) DrawKit(1);
            // Attack is the left mouse button, and only once the game has the
            // pointer; Space is the engine's jump and never attacks.
            if (PrototypeNightControls.Attacks(Input.GetKeyDown(PrototypeNightControls.Attack), PrototypeNightPointerLock.Captured))
            {
                if (Ranged) Shoot(); else Send(Attack);
            }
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
        // (server/rules.ts projectile) and every client draws it.
        private void Shoot()
        {
            var view = Camera.main != null ? Camera.main.transform : transform;
            session.SendShoot(me.actionSeq + 1, view.forward);
        }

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

        private void OnGUI()
        {
            if (!joined) return;
            string line;
            if (me.health == 0) line = "You are down. R to stand up.";
            else if (Wielded == null && creature != null && creature.health > 0)
                line = $"Health {me.health} · hands free · creature {creature.health} · pick up a weapon (E), put it in kit 1 or 2 (I), then 1 or 2 draws it and F holsters";
            else if (creature == null || creature.health == 0) line = $"Health {me.health} · {Hands} · N for the next creature, I for items";
            else line = $"Health {me.health} · {Hands} · creature {creature.health} · click to {(Ranged ? "shoot" : "attack")}, Space jumps (hold it into a ledge to climb, holstered), {PrototypeNightControls.CrouchKeys} crouches, 1 or 2 draws a kit, F holsters, I for items";
            GUI.Box(new Rect(12, Screen.height - 56, 960, 44), line + " · L for a new world");
        }
    }
}
