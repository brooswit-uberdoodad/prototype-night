using StaticVoid;
using UnityEngine;

namespace PrototypeNight
{
    public sealed class PrototypeNightBootstrap : MonoBehaviour
    {
        [Min(0)] public int seed = 20261214;
        [Min(3)] public int width = 24;
        [Min(3)] public int height = 24;
        [Min(1)] public int roomCount = 6;
        public float tileSize = 2f;

        private void Start()
        {
            var dungeon = FindObjectOfType<StaticVoidDungeonPreview>();
            if (dungeon == null) dungeon = GetComponent<StaticVoidDungeonPreview>();
            if (dungeon == null) dungeon = gameObject.AddComponent<StaticVoidDungeonPreview>();
            dungeon.seed = seed;
            dungeon.width = width;
            dungeon.height = height;
            dungeon.roomCount = roomCount;
            dungeon.tileSize = tileSize;
            dungeon.buildRuntime = false;
            dungeon.BuildRuntime();
            StaticVoidDungeonPreview.LogStartup(dungeon);
        }
    }
}
