#if PROTOTYPE_NIGHT_ENCOUNTER_LOOP && (STATIC_VOID_DESKTOP_LAN || STATIC_VOID_BROWSER) && !STATIC_VOID_DESKTOP_SOLO
#define ENCOUNTER_LOOP
#endif
using StaticVoid;
using UnityEngine;

namespace PrototypeNight
{
    // No local damage or spawn prediction: even the defeated state is replicated.
    public sealed class KnightEncounter : MonoBehaviour
    {
        // Request specific equipment; only a server snapshot changes the HUD.
        private const uint SelectBow = 4, SelectKnife = 5, SelectSpark = 6, SelectBurst = 7;
        private const uint SelectSword = 8, SelectHammer = 9;
#if ENCOUNTER_LOOP
        private const uint Recover = 10, NextEncounter = 11;
#endif
        private StaticVoidRoomSession room;
        private StaticVoidEntityState slime;
        private GameObject model;
        private float tileSize;
        private StaticVoidPlayerState actor;
        private float hitUntil;
        private float damageUntil;
        private uint damage;

        public void Bind(StaticVoidRoomSession session, float spacing)
        {
            room = session;
            tileSize = spacing;
            room.StateChanged += Apply;
        }

        private void OnDestroy()
        {
            if (room != null) room.StateChanged -= Apply;
        }

        private void ClearEncounter()
        {
            slime = null;
            actor = default(StaticVoidPlayerState);
            damage = 0;
            hitUntil = damageUntil = 0f;
            if (model != null) model.SetActive(false);
        }

        private void Apply(StaticVoidRoomSnapshot snapshot)
        {
            if (!room.IsConnected || snapshot.entities == null || snapshot.entities.Length != 1 ||
                snapshot.entities[0] == null || snapshot.entities[0].roomId != room.roomId ||
                snapshot.players == null || string.IsNullOrEmpty(room.Identity))
            {
                ClearEncounter();
                return;
            }
            var entity = snapshot.entities[0];
            foreach (var player in snapshot.players)
            {
                if (player.roomId != entity.roomId || player.identity != room.Identity) continue;
                if (actor.identity != player.identity || actor.roomId != player.roomId ||
                    (actor.health == 0 && player.health > 0) ||
                    (slime != null && slime.health == 0 && entity.health > 0))
                    ClearEncounter();
                // Shared HP delta, not a claim about who landed the hit. A switch,
                // a rejected attack or a duplicate snapshot cannot refresh it.
                if (slime != null && entity.revision > slime.revision && entity.health < slime.health)
                {
                    damage = slime.health - entity.health;
                    damageUntil = Time.unscaledTime + 1.5f;
                }
                slime = entity;
                if (actor.identity == player.identity && player.health < actor.health)
                    hitUntil = Time.unscaledTime + 1.5f;
                actor = player;
                if (slime.health == 0)
                {
                    if (model != null) model.SetActive(false);
                    return;
                }
                if (model == null) model = CreateSlime();
                model.transform.position = new Vector3(slime.x * tileSize, .55f, slime.y * tileSize);
                model.SetActive(true);
                return;
            }
            ClearEncounter();
        }

        private GameObject CreateSlime()
        {
            var body = GameObject.CreatePrimitive(PrimitiveType.Sphere);
            body.name = "Dungeon slime";
            body.transform.SetParent(transform, true);
            body.transform.localScale = new Vector3(1.35f, 1.1f, 1.35f);
            body.GetComponent<Collider>().enabled = false;
            var renderer = body.GetComponent<MeshRenderer>();
            renderer.sharedMaterial = Resources.Load<Material>("StaticVoidFloor");
            var tint = new MaterialPropertyBlock();
            tint.SetColor("_Color", new Color(.85f, .22f, .12f, 1f));
            renderer.SetPropertyBlock(tint);
            return body;
        }

        private void Update()
        {
            if (slime == null) return;
            var next = actor.actionSeq + 1;
            if (actor.health == 0 || slime.health == 0)
            {
#if ENCOUNTER_LOOP
                // No optimistic revive or reset: wait for the next room snapshot.
                if (actor.health == 0)
                {
                    if (Input.GetKeyDown(KeyCode.R)) room.SendActionIntent(next, Recover);
                }
                else if (Input.GetKeyDown(KeyCode.N)) room.SendActionIntent(next, NextEncounter);
#endif
                return;
            }
            if (actor.loadout == 0)
            {
                if (Input.GetKeyDown(KeyCode.Alpha1)) room.SendActionIntent(next, 1);
                else if (Input.GetKeyDown(KeyCode.Alpha2)) room.SendActionIntent(next, 2);
                else if (Input.GetKeyDown(KeyCode.Alpha3)) room.SendActionIntent(next, 3);
            }
            else if (actor.loadout == 1 && Input.GetKeyDown(KeyCode.Q))
            {
                if (actor.equipment == "Sword") room.SendActionIntent(next, SelectHammer);
                else if (actor.equipment == "Hammer") room.SendActionIntent(next, SelectSword);
            }
            else if (actor.loadout == 2 && Input.GetKeyDown(KeyCode.Q))
            {
                if (actor.equipment == "Bow") room.SendActionIntent(next, SelectKnife);
                else if (actor.equipment == "Knife") room.SendActionIntent(next, SelectBow);
            }
            else if (actor.loadout == 3 && Input.GetKeyDown(KeyCode.Q))
            {
                if (actor.equipment == "Spark") room.SendActionIntent(next, SelectBurst);
                else if (actor.equipment == "Burst") room.SendActionIntent(next, SelectSpark);
            }
            else if (Input.GetKeyDown(KeyCode.Space)) room.SendActionIntent(next);
        }

        private void OnGUI()
        {
            if (slime == null) return;
            string status;
#if ENCOUNTER_LOOP
            if (actor.health == 0) status = "You fell!   [R] Recover at spawn";
            else if (slime.health == 0) status = "Slime defeated   |   [N] Next encounter (keep current HP)";
#else
            if (slime.health == 0) status = "Slime defeated";
#endif
            else if (actor.loadout == 0)
                status = "[1] Knight: Sword / Hammer   [2] Archer: Bow / Knife   [3] Wizard: Spark / Burst";
            else if (actor.loadout == 3)
            {
                var burst = actor.equipment == "Burst";
                var other = burst ? "Spark" : "Burst";
                var hint = burst ? "Adjacent, 2 dmg, 3s" : "Clear 1-5, 1 dmg, 2s";
                status = $"Slime: {slime.health} HP | Wizard: {actor.equipment} | Q: {other} | Space: Cast | {hint}";
            }
            else if (actor.loadout == 2)
            {
                var bow = actor.equipment == "Bow";
                var mode = actor.manualEquipment ? "Manual" : "Auto";
                var other = bow ? "Knife" : "Bow";
                var hint = bow ? "Clear path, 2-5 steps" : "Adjacent tile";
                status = $"Slime: {slime.health} HP | Archer: {actor.equipment} ({mode}) | Q: {other} | Space: Attack | {hint}";
            }
            else
            {
                var hammer = actor.equipment == "Hammer";
                var other = hammer ? "Sword" : "Hammer";
                var hint = hammer ? "2 dmg, 2s" : "1 dmg, 0s";
                status = $"Slime: {slime.health} HP | Knight: {actor.equipment} | Q: {other} | Space: Attack | Adjacent, {hint}";
            }
            GUI.Box(new Rect(12, 54, 600, 36), status);
            var hit = Time.unscaledTime < hitUntil ? "  |  Slime countered!" : "";
            GUI.Box(new Rect(12, 94, 260, 30), $"Your HP: {actor.health}{hit}");
            if (Time.unscaledTime < damageUntil)
                GUI.Box(new Rect(276, 94, 200, 30), $"Slime lost {damage} HP");
            else if (slime.health > 0 && actor.health > 0 && actor.loadout != 0)
            {
                var steps = Mathf.Abs(actor.x - slime.x) + Mathf.Abs(actor.y - slime.y);
                GUI.Box(new Rect(276, 94, 200, 30), steps == 1 ? "Adjacent" : $"Distance: {steps} steps");
            }
        }
    }
}
