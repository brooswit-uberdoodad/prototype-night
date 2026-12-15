using System;
using StaticVoid;
class ExportGrid {
    static int Read(string text, int min, int max) {
        int value;
        if (!int.TryParse(text, System.Globalization.NumberStyles.None,
                          System.Globalization.CultureInfo.InvariantCulture, out value)
            || value < min || value > max)
            throw new ArgumentException("Invalid dungeon parameter");
        return value;
    }

    public static void Main(string[] args) {
        if (args.Length != 4) throw new ArgumentException("Expected seed width height roomCount");
        int seed = Read(args[0], 0, int.MaxValue);
        var map = SeededDungeonGenerator.Generate(seed, Read(args[1], 3, 1024),
                                                Read(args[2], 3, 1024), Read(args[3], 1, 1024));
        Console.WriteLine("export const seed = " + seed + ";");
        Console.WriteLine("export const rows = [");
        for (int y = 0; y < map.Height; y++) {
            Console.Write("  '");
            for (int x = 0; x < map.Width; x++)
                Console.Write(map.IsWalkable(x, y) ? '.' : '#');
            Console.WriteLine("',");
        }
        Console.WriteLine("];");
    }
}
