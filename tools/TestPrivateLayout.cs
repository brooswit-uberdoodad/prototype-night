// Pure C# test of the same generator and preview spawn as Unity, not a player run.
using StaticVoid;
using System;

class TestPrivateLayout
{
    static void Main(string[] args)
    {
        int seed = int.Parse(args[0]);
        var map = SeededDungeonGenerator.Generate(seed, 24, 24, 6);
        int x, y;
        if (!SeededDungeonGenerator.TryFindSafeSpawn(map, out x, out y))
            throw new Exception("No preview spawn");
        var facing = SeededDungeonGenerator.FindLookDirection(map, x, y);
        Console.WriteLine($"{x},{y},{facing.x},{facing.y}");
        for (int row = -1; row <= map.Height; row++)
        {
            for (int col = -1; col <= map.Width; col++)
                Console.Write(map.IsWalkable(col, row) ? '.' : '#');
            Console.WriteLine();
        }
    }
}
