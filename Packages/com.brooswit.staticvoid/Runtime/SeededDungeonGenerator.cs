using System;
using System.Collections.Generic;

namespace StaticVoid
{
    public sealed class DungeonLayout
    {
        public readonly int Width;
        public readonly int Height;
        public readonly int Seed;
        public readonly bool[] Walkable;

        public DungeonLayout(int width, int height, int seed)
        {
            Width = width; Height = height; Seed = seed; Walkable = new bool[width * height];
        }

        public bool IsWalkable(int x, int y)
        { return x >= 0 && y >= 0 && x < Width && y < Height && Walkable[y * Width + x]; }
    }

    public static class SeededDungeonGenerator
    {
        public static DungeonLayout Generate(int seed, int width = 24, int height = 24, int roomCount = 6)
        {
            if (width < 3 || height < 3 || roomCount < 1) throw new ArgumentOutOfRangeException();
            var layout = new DungeonLayout(width, height, seed);
            var random = new XorShift((uint)seed == 0 ? 0x9E3779B9u : (uint)seed);
            var centers = new List<(int x, int y)>();
            for (var i = 0; i < roomCount; i++)
            {
                var roomWidth = 3 + random.Next(Math.Max(1, Math.Min(6, width - 2)));
                var roomHeight = 3 + random.Next(Math.Max(1, Math.Min(6, height - 2)));
                var x = 1 + random.Next(Math.Max(1, width - roomWidth - 1));
                var y = 1 + random.Next(Math.Max(1, height - roomHeight - 1));
                roomWidth = Math.Min(roomWidth, width - x - 1);
                roomHeight = Math.Min(roomHeight, height - y - 1);
                for (var yy = y; yy < y + roomHeight; yy++)
                    for (var xx = x; xx < x + roomWidth; xx++) layout.Walkable[yy * width + xx] = true;
                var center = (x + roomWidth / 2, y + roomHeight / 2);
                if (centers.Count > 0) CarveCorridor(layout, centers[centers.Count - 1], center);
                centers.Add(center);
            }
            return layout;
        }

        private static void CarveCorridor(DungeonLayout layout, (int x, int y) from, (int x, int y) to)
        {
            var x = from.x; var y = from.y;
            while (x != to.x) { layout.Walkable[y * layout.Width + x] = true; x += Math.Sign(to.x - x); }
            while (y != to.y) { layout.Walkable[y * layout.Width + x] = true; y += Math.Sign(to.y - y); }
            layout.Walkable[y * layout.Width + x] = true;
        }

        private struct XorShift
        {
            private uint state;
            public XorShift(uint state) { this.state = state; }
            public int Next(int exclusiveMax)
            {
                state ^= state << 13; state ^= state >> 17; state ^= state << 5;
                return (int)((state / (double)uint.MaxValue) * exclusiveMax) % exclusiveMax;
            }
        }
    }
}
