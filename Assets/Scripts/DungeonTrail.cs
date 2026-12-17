#if PROTOTYPE_NIGHT_ENCOUNTER_LOOP && (STATIC_VOID_DESKTOP_LAN || STATIC_VOID_BROWSER) && !STATIC_VOID_DESKTOP_SOLO
using System;
using System.Collections.Generic;
using StaticVoid;

namespace PrototypeNight
{
    // Local field notes, never a server room ID or saved progress. A chamber
    // is one connected expanse of open floor, not a generator carve count.
    internal sealed class DungeonTrail
    {
        private static readonly string[] Names = {
            "Ash Cloister", "Bell Vault", "Moss Court", "Ember Hall",
            "Salt Gallery", "Moon Crypt", "Echo Keep", "Frost Chapel"
        };
        private readonly DungeonLayout map;
        private readonly int[] chamber;
        private readonly HashSet<int> known = new HashSet<int>();
        private readonly List<int> trail = new List<int>();
        private int current;
        public int Discovered => known.Count;
        public string Place => current == 0 ? "Passage" : Name(current);
        public bool NewChamber { get; private set; }

        public DungeonTrail(DungeonLayout layout)
        {
            map = layout;
            chamber = new int[map.Walkable.Length];
            // A tile in a full 2x2 square is open floor. One-tile corridors
            // remain unnamed, even at an elbow or a four-way intersection.
            for (int y = 0; y < map.Height-1; y++)
                for (int x = 0; x < map.Width-1; x++)
                    if (map.IsWalkable(x,y) && map.IsWalkable(x+1,y) &&
                        map.IsWalkable(x,y+1) && map.IsWalkable(x+1,y+1))
                    {
                        int a = y*map.Width+x, b = a+map.Width;
                        chamber[a] = chamber[a+1] = chamber[b] = chamber[b+1] = -1;
                    }

            int id = 0;
            var cells = new Queue<int>();
            for (int i = 0; i < chamber.Length; i++)
            {
                if (chamber[i] != -1) continue;
                id++;
                Mark(i,id,cells);
                while (cells.Count > 0)
                {
                    int tile = cells.Dequeue();
                    if (tile % map.Width > 0) Mark(tile-1,id,cells);
                    if (tile % map.Width+1 < map.Width) Mark(tile+1,id,cells);
                    Mark(tile-map.Width,id,cells);
                    Mark(tile+map.Width,id,cells);
                }
            }
        }

        private void Mark(int tile, int id, Queue<int> cells)
        {
            if (tile < 0 || tile >= chamber.Length || chamber[tile] != -1) return;
            chamber[tile] = id;
            cells.Enqueue(tile);
        }

        private string Name(int id)
        {
            int n = (int)(((uint)map.Seed + (uint)(id-1)) % (uint)Names.Length);
            return id <= Names.Length ? Names[n] : Names[n] + " " + (1+(id-1)/Names.Length);
        }

        public void Clear()
        {
            known.Clear();
            trail.Clear();
            current = 0;
            NewChamber = false;
        }

        public bool Observe(uint seed, int x, int y, bool relocated)
        {
            if (seed != (uint)map.Seed || !map.IsWalkable(x,y))
            {
                Clear();
                return false;
            }
            int tile = y*map.Width+x;
            current = chamber[tile];
            NewChamber = current != 0 && known.Add(current);
            if (trail.Count > 0)
            {
                int last = trail[trail.Count-1], px = last%map.Width, py = last/map.Width;
                // No invented steps after recovery, a snapshot gap or a cut corner.
                if (relocated || Math.Abs(px-x)>1 || Math.Abs(py-y)>1 ||
                    !map.IsWalkable(px,y) || !map.IsWalkable(x,py)) trail.Clear();
                else if (last == tile) return true;
            }
            int seen = trail.LastIndexOf(tile);
            if (seen < 0) trail.Add(tile);
            else trail.RemoveRange(seen+1,trail.Count-seen-1);
            return true;
        }

        public string Objective(StaticVoidEntityState target)
        {
#if PROTOTYPE_NIGHT_SPLIT_GALLERY
            // The party goal survives a late join. Local discoveries and
            // backtracking never advance it or unlock the next encounter.
            if (map.Seed == 20262426 && target.health == 0)
            {
                switch (target.objective)
                {
                    case 0: return "Loop: head north from start";
                    case 1: return "Loop: cross east";
                    case 2: return "Loop: south to junction";
                    case 3: return "North loop complete!";
                }
            }
#endif
            if (target.health == 0) return "Explore or replay";
            if (map.IsWalkable(target.x,target.y))
            {
                int area = chamber[target.y*map.Width+target.x];
                if (known.Contains(area))
                    return area == current ? "Hunt the slime here" : "Hunt: " + Name(area);
            }
            return "Find the slime";
        }

        private static readonly string[] Bearings = {
            "ahead", "ahead-right", "right", "back-right", "behind", "back-left", "left", "ahead-left"
        };

        // Point only at the preceding observed tile, relative to current view.
        public string ReturnHint(float yaw, StaticVoidEntityState target)
        {
            if (trail.Count < 2) return "Trail start";
            int from = trail[trail.Count-1], to = trail[trail.Count-2];
            int x = to%map.Width, y = to/map.Width;
            if (target.health > 0 && x == target.x && y == target.y) return "Trail blocked";
            double angle = Math.Atan2(x-from%map.Width,y-from/map.Width) * 180/Math.PI;
            int sector = (int)Math.Round((angle-yaw)/45) & 7;
            return "Backtrack: " + Bearings[sector];
        }
    }
}
#endif
