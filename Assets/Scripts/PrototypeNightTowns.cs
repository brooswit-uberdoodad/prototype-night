using System.Collections.Generic;
using StaticVoid;
using UnityEngine;

namespace PrototypeNight
{
    // What a player on foot can learn about the rival towns: a short notice while
    // near one (what it is raising, what it has in stock, how many people it has),
    // and the playtest events of the Towns goal list. Display only: the towns run
    // on the server whether or not anybody is near, nothing here gives an order,
    // and every number shown is the server's own.
    public sealed class PrototypeNightTowns : MonoBehaviour
    {
        /// Cells from a town's middle: the notice shows within the first, and the
        /// town counts as reached within the second (its land is 120 cells across).
        public const float Near = 100, Reached = 60;

        StaticVoidRoomSession session;
        StreamedWorld world;
        // The stock each town had before this frame. Everything that happened in the
        // frame shares the two: they are the whole town's, never one block's price.
        readonly Dictionary<string, (int gold, int wood)> stock = new Dictionary<string, (int, int)>();
        // Blocks seen knocked out, so that putting one back reads as a restore.
        readonly HashSet<(string work, int block)> gone = new HashSet<(string, int)>();
        readonly List<TownBlocks.Change> changes = new List<TownBlocks.Change>();
        string reached;
        GUIStyle title, body;

        public static PrototypeNightTowns Install()
        {
            var existing = FindAnyObjectByType<PrototypeNightTowns>();
            if (existing != null) return existing;
            var go = new GameObject("Prototype Night Towns");
            DontDestroyOnLoad(go);
            return go.AddComponent<PrototypeNightTowns>();
        }

        void OnEnable()
        {
            StaticVoidSessionMenu.SessionStarted += Watch;
            PlaytestEvents.RestateRequested += Restate;
        }

        void OnDisable()
        {
            StaticVoidSessionMenu.SessionStarted -= Watch;
            PlaytestEvents.RestateRequested -= Restate;
            Leave();
        }

        void Leave()
        {
            if (session != null) session.TownsChanged -= Told;
            if (world != null) { world.BlockChanged -= Changed; world.TreeFelled -= Felled; }
            session = null;
            world = null;
            stock.Clear();
            gone.Clear();
            changes.Clear();
            reached = null;
        }

        void Watch(StaticVoidRoomSession started, StreamedWorld streamed)
        {
            Leave();
            if (started == null || streamed == null) return;
            session = started;
            world = streamed;
            session.TownsChanged += Told;
            world.BlockChanged += Changed;
            world.TreeFelled += Felled;
        }

        void Restate() => reached = null;

        // The world hears of a frame's blocks before the session has that frame's
        // stock, so the blocks wait for it.
        void Changed(TownBlocks.Change change) => changes.Add(change);

        void Told(IReadOnlyList<StaticVoidTown> towns)
        {
            foreach (var c in changes)
            {
                var town = Named(towns, c.Work.Town);
                if (town == null) continue;
                var was = stock.TryGetValue(town.name, out var before) ? before : (town.gold, town.wood);
                PlaytestEvents.Raise("town.block", ("change", Word(c)), ("town", town.name), ("work", c.Work.Name),
                    ("block", c.Block), ("townGoldBefore", was.gold), ("townGold", town.gold), ("townWoodBefore", was.wood), ("townWood", town.wood));
            }
            changes.Clear();
            stock.Clear();
            foreach (var t in towns) stock[t.name] = (t.gold, t.wood);
            if (towns.Count == 0) gone.Clear();
        }

        // destroyed: knocked out. damaged: it can take fewer blows than before.
        // restored: a destroyed block is back. mended: a damaged one is whole or
        // nearer to it. placed: it stands for the first time.
        string Word(TownBlocks.Change c)
        {
            var id = (c.Work.Key, c.Block);
            if (c.Now == 0) { gone.Add(id); return "destroyed"; }
            if (c.Was == 0) return gone.Remove(id) ? "restored" : "placed";
            return c.Now < c.Was ? "damaged" : "mended";
        }

        void Felled(int x, int z) => PlaytestEvents.Raise("town.treeFelled", ("x", x), ("z", z));

        static StaticVoidTown Named(IReadOnlyList<StaticVoidTown> towns, string name)
        {
            foreach (var t in towns) if (t.name == name) return t;
            return null;
        }

        /// The town whose middle is nearest to a cell, and how far that is, or null.
        public static StaticVoidTown Nearest(IReadOnlyList<StaticVoidTown> towns, float x, float z, out float cells)
        {
            StaticVoidTown best = null;
            cells = float.MaxValue;
            foreach (var t in towns)
            {
                float d = new Vector2(t.x - x, t.z - z).magnitude;
                if (d < cells) { best = t; cells = d; }
            }
            return best;
        }

        /// What a town has in stock besides gold and wood. The server says it apart
        /// from the rest: until it does, and with a server that never does, nobody
        /// knows, which is not the same as having none.
        public static string Stock(StaticVoidTown t) => t.stocked
            ? $"Stone {t.stone}  •  Ore {t.ore}  •  Metal {t.metal}  •  Gems {t.gems}  •  Food {t.food}  •  Fiber {t.fiber}  •  Cloth {t.cloth}"
            : "Stone, ore, metal, gems, food, fiber and cloth: unknown";

        /// The notice's lines under the town's name: what it does, what it has, and,
        /// where the server keeps scores, what it makes of this player.
        public static string Notice(StaticVoidTown t)
        {
            string work = t.building.Length > 0 ? $"Raising: {t.building}" :
                t.built < t.works ? "Saving for the next building" : "Every building stands";
            // Blocks missing from a finished town, or damaged in any, are repairs.
            if (t.building.Length == 0 && t.missing + t.hurt > 0) work = $"Repairs to make: {t.missing + t.hurt}";
            else if (t.hurt > 0) work += $"  •  {t.hurt} damaged";
            return work + $"\nGold {t.gold}  •  Wood {t.wood}  •  {Many(t.workers, "worker")}, {Many(t.soldiers, "soldier")}" +
                (t.away > 0 ? $" ({t.away} out raiding)" : "") + "\n" + Stock(t) +
                (t.Scored ? "\n" + Standing(t) : "");
        }

        /// The score in words. Below 0 the town is after them, and it climbs back by itself.
        public static string Standing(StaticVoidTown t) => $"You here: {PrototypeNightCompass.Score(t)}  \u2022  " +
            (t.Hostile ? "they are after you" : t.score > 0 ? "they think well of you" : "they leave you alone");

        static string Many(int n, string what) => n + " " + what + (n == 1 ? "" : "s");

        // Where the player stands, in the world's cells.
        bool Here(out StaticVoidTown town, out float cells)
        {
            town = null;
            cells = 0;
            var eye = Camera.main;
            if (session == null || world == null || world.Seed < 0 || eye == null || session.Towns.Count == 0) return false;
            var at = world.transform.InverseTransformPoint(eye.transform.position);
            town = Nearest(session.Towns, at.x, at.z, out cells);
            return town != null;
        }

        void Update()
        {
            if (!Here(out var town, out float cells) || cells > Reached || town.name == reached) return;
            reached = town.name;
            PlaytestEvents.Raise("town.reached", ("town", town.name), ("label", town.label), ("seed", world.Seed));
        }

        void OnGUI()
        {
            if (PrototypeNightPointerLock.PanelOpen || !PrototypeNightPointerLock.InPlay) return;
            if (!Here(out var town, out float cells) || cells > Near) return;
            if (title == null)
            {
                title = new GUIStyle(GUI.skin.label) { fontSize = 15, fontStyle = FontStyle.Bold };
                body = new GUIStyle(GUI.skin.label) { fontSize = 13, wordWrap = true };
                body.normal.textColor = new Color(.92f, .9f, .84f, 1f);
            }
            GUI.depth = 80;
            title.normal.textColor = PrototypeNightCompass.Colour(town.name);
            string text = Notice(town);
            float width = Mathf.Min(320, Screen.width - 24);
            float height = 30 + body.CalcHeight(new GUIContent(text), width - 24) + 10;
            // Bottom left, over the equipment hints; on a narrow screen it also
            // clears the line that says what a click did and the quick slots
            // under it, in the middle there.
            bool narrow = Screen.width / 2 - 200 < 12 + width;
            float y = Screen.height - (narrow ? 248 : 24) - height;
            var area = new Rect(12, y, width, height);
            var old = GUI.color;
            GUI.color = new Color(.055f, .07f, .09f, .78f);
            GUI.DrawTexture(area, Texture2D.whiteTexture);
            GUI.color = old;
            GUI.Label(new Rect(24, y + 6, width - 24, 22), town.label, title);
            GUI.Label(new Rect(24, y + 28, width - 24, height - 32), text, body);
        }
    }
}
