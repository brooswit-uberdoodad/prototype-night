public static class Test
{
    public static void Main()
    {
        var layout = StaticVoid.SeededDungeonGenerator.Generate(20261214, 24, 24, 6);
        int x, y;
        if (!StaticVoid.SeededDungeonGenerator.TryFindSafeSpawn(layout, out x, out y)
            || x != 11 || y != 12)
            throw new System.Exception("Unexpected staging spawn");
        if (!layout.IsWalkable(x + 1, y) || layout.IsWalkable(x + 2, y))
            throw new System.Exception("Expected short east sightline");
        var facing = StaticVoid.SeededDungeonGenerator.FindLookDirection(layout, x, y);
        if (facing.x != 0 || facing.y != -1)
            throw new System.Exception("Expected south");
        for (int i = 1; i <= 7; i++)
            if (!layout.IsWalkable(x, y - i))
                throw new System.Exception("Blocked staging sightline");
        if (layout.IsWalkable(x, y - 8))
            throw new System.Exception("Unexpected staging sightline length");

        var tie = new StaticVoid.DungeonLayout(3, 3, 1);
        tie.Walkable[4] = tie.Walkable[5] = tie.Walkable[7] = true;
        var first = StaticVoid.SeededDungeonGenerator.FindLookDirection(tie, 1, 1);
        if (first.x != 1 || first.y != 0)
            throw new System.Exception("Expected east on tie");
        System.Console.WriteLine("Spawn facing passed");
    }
}
