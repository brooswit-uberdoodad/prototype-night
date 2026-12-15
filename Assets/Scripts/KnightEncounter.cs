using StaticVoid;
using UnityEngine;

namespace PrototypeNight
{
    // No local damage or spawn prediction: even the defeated state is replicated.
    public sealed class KnightEncounter : MonoBehaviour
    {
        private StaticVoidRoomSession room;
        private StaticVoidEntityState slime;
        private GameObject model;
        private float tileSize;
        private bool adjacent;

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
            if (snapshot.entities == null || snapshot.entities.Length != 1 || snapshot.players == null) return;
            var entity = snapshot.entities[0];
            if (entity.roomId != room.roomId) return;
            foreach (var player in snapshot.players)
            {
                if (player.roomId != entity.roomId || player.identity != room.Identity) continue;
                slime = entity;
                adjacent = Mathf.Abs(player.x - slime.x) + Mathf.Abs(player.y - slime.y) == 1;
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
            if (slime != null && slime.health > 0 && adjacent && Input.GetKeyDown(KeyCode.Space))
                room.SendActionIntent(slime.revision);
        }

        private void OnGUI()
        {
            if (slime == null) return;
            var status = slime.health == 0 ? "Slime defeated" :
                $"Slime: {slime.health} HP  |  " + (adjacent ? "Space: Knight strike" : "Move next to the slime");
            GUI.Box(new Rect(12, 54, 350, 36), status);
        }
    }
}
