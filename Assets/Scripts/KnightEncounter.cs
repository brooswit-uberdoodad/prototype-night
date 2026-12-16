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
        private StaticVoidRoomSession room;
        private StaticVoidEntityState slime;
        private GameObject model;
        private float tileSize;
        private StaticVoidPlayerState actor;
        private float hitUntil;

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

        private void Apply(StaticVoidRoomSnapshot snapshot)
        {
            slime = null;
            if (model != null) model.SetActive(false);
            if (!room.IsConnected)
            {
                actor = default(StaticVoidPlayerState);
                hitUntil = 0f;
                return;
            }
            if (snapshot.entities == null || snapshot.entities.Length != 1 || snapshot.players == null) return;
            var entity = snapshot.entities[0];
            if (entity.roomId != room.roomId) return;
            foreach (var player in snapshot.players)
            {
                if (player.roomId != entity.roomId || player.identity != room.Identity) continue;
                slime = entity;
                if (actor.identity == player.identity && player.health < actor.health)
                    hitUntil = Time.unscaledTime + 1.5f;
                actor = player;
                if (slime.health == 0) return;
                if (model == null) model = CreateSlime();
                model.transform.position = new Vector3(slime.x * tileSize, .55f, slime.y * tileSize);
                model.SetActive(true);
                return;
            }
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
            if (slime == null || slime.health == 0) return;
            var next = actor.actionSeq + 1;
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
            if (slime.health == 0) status = "Slime defeated";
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
            GUI.Box(new Rect(12, 54, 520, 36), status);
            var hit = Time.unscaledTime < hitUntil ? "  |  Slime countered!" : "";
            GUI.Box(new Rect(12, 94, 260, 30), $"Your HP: {actor.health}{hit}");
        }
    }
}
