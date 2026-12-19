using System;
using StaticVoid;
using UnityEngine;

namespace PrototypeNight
{
    // A compact compass strip at the top of the screen: N/E/S/W around the camera's
    // heading (north is +Z, east is +X, one cell per unit). While the playtest goal
    // "Reach the stone keep" is tracked and not yet met, it also shows a labeled
    // tick for the nearest keep the server streamed, with its distance in cells.
    // The keep comes only from the server's chunk regions, so it follows a seed
    // change. Display only: it reads the camera and the world, and changes nothing
    // in the game or on the server.
    public sealed class PrototypeNightCompass : MonoBehaviour
    {
        // The goal whose target the keep tick points at, and the fields it matches.
        public const string KeepGoal = "reach-building";
        const float Span = 60f; // degrees either side of the heading shown on the strip

        StreamedWorld world;
        ChunkData[] chunks = Array.Empty<ChunkData>();
        PlaytestGoals goals;
        GUIStyle label, small, keepLabel;
        Texture2D white;

        public static PrototypeNightCompass Install()
        {
            var existing = FindAnyObjectByType<PrototypeNightCompass>();
            if (existing != null) return existing;
            var go = new GameObject("Prototype Night Compass");
            DontDestroyOnLoad(go);
            return go.AddComponent<PrototypeNightCompass>();
        }

        void OnEnable() => StaticVoidSessionMenu.SessionStarted += Watch;
        void OnDisable() => StaticVoidSessionMenu.SessionStarted -= Watch;

        void Watch(StaticVoidRoomSession session, StreamedWorld streamed)
        {
            if (world != null) world.WindowApplied -= Window;
            world = streamed;
            chunks = Array.Empty<ChunkData>();
            if (world != null) world.WindowApplied += Window;
        }

        // Each window is every chunk the server streams around this player, with
        // the buildings that overlap them; a new seed's window replaces the old.
        void Window(WorldWindow w)
        {
            var list = new ChunkData[w?.Chunks?.Count ?? 0];
            for (int i = 0; i < list.Length; i++) list[i] = w.Chunks[i];
            chunks = list;
        }

        /// 0 is north (+Z), 90 east (+X).
        public static float Heading(Vector3 forward) =>
            Mathf.Repeat(Mathf.Atan2(forward.x, forward.z) * Mathf.Rad2Deg, 360f);

        /// The region named by the goal's where fields that is nearest to a cell, or null.
        public static WorldRegion Nearest(ChunkData[] chunks, string name, string kind, int x, int z)
        {
            WorldRegion best = null;
            int bestDistance = int.MaxValue;
            foreach (var c in chunks)
                foreach (var r in c?.regions ?? Array.Empty<WorldRegion>())
                {
                    if (r == null || (name != null && r.name != name) || (kind != null && r.kind != kind)) continue;
                    int d = r.Distance(x, z);
                    if (d < bestDistance) { best = r; bestDistance = d; }
                }
            return best;
        }

        /// Degrees to turn from the heading to face a point, -180..180 (positive is clockwise).
        public static float Turn(float heading, float fromX, float fromZ, float toX, float toZ) =>
            Mathf.DeltaAngle(heading, Mathf.Atan2(toX - fromX, toZ - fromZ) * Mathf.Rad2Deg);

        // The keep goal's target while it is the tracked, unmet goal; otherwise false.
        bool KeepTarget(out string name, out string kind, out string title)
        {
            name = kind = title = null;
            if (goals == null) goals = FindAnyObjectByType<PlaytestGoals>();
            var run = goals != null ? goals.Run : null;
            if (run == null || !run.State.tracking) return false;
            var goal = Array.Find(run.List.goals, g => g.id == KeepGoal);
            var result = run.ResultOf(KeepGoal);
            if (goal == null || result == null || result.status != PlaytestRun.Pending) return false;
            foreach (var f in goal.where ?? Array.Empty<PlaytestField>())
            {
                if (f?.key == "region") name = f.value;
                if (f?.key == "kind") kind = f.value;
            }
            title = name == null ? "Target" : char.ToUpperInvariant(name[0]) + name.Substring(1);
            return name != null || kind != null;
        }

        void OnGUI()
        {
            var eye = Camera.main;
            if (world == null || world.Seed < 0 || eye == null) return;
            Styles();
            float width = Mathf.Clamp(Screen.width - 300, 220, 460), height = 30;
            var strip = new Rect((Screen.width - width) / 2, 8, width, height);
            Fill(strip, new Color(0, 0, 0, .55f));
            float heading = Heading(eye.transform.forward), mid = strip.center.x, half = width / 2 - 14;
            for (int mark = 0; mark < 360; mark += 15)
            {
                float d = Mathf.DeltaAngle(heading, mark);
                if (Mathf.Abs(d) > Span) continue;
                float x = mid + d / Span * half;
                string cardinal = mark % 90 == 0 ? "NESW".Substring(mark / 90, 1) : null;
                if (cardinal != null) GUI.Label(new Rect(x - 12, strip.y + 2, 24, 18), cardinal, label);
                else Fill(new Rect(x - .5f, strip.y + (mark % 45 == 0 ? 6 : 10), 1, mark % 45 == 0 ? 10 : 6), new Color(1, 1, 1, .6f));
            }
            Fill(new Rect(mid - 1, strip.yMax - 7, 2, 7), Color.white);
            GUI.Label(new Rect(mid - 20, strip.yMax - 2, 40, 14), Mathf.RoundToInt(heading) % 360 + "\u00B0", small);

            if (!KeepTarget(out var name, out var kind, out var title)) return;
            var at = world.transform.InverseTransformPoint(eye.transform.position);
            int px = Mathf.RoundToInt(at.x), pz = Mathf.RoundToInt(at.z);
            var keep = Nearest(chunks, name, kind, px, pz);
            if (keep == null) return;
            float turn = Turn(heading, at.x, at.z, (keep.minX + keep.maxX) * .5f, (keep.minZ + keep.maxZ) * .5f);
            int cells = keep.Distance(px, pz);
            string text = title + " " + cells + (cells == 1 ? " cell" : " cells");
            var amber = new Color(1f, .74f, .2f, 1f);
            if (Mathf.Abs(turn) <= Span)
            {
                float x = mid + turn / Span * half;
                Fill(new Rect(x - 2, strip.y, 4, height), amber);
                GUI.Label(new Rect(x - 70, strip.yMax + 12, 140, 18), text, keepLabel);
            }
            else
            {
                // Off the strip: pin it to the side to turn towards.
                bool right = turn > 0;
                float x = right ? strip.xMax - 4 : strip.x;
                Fill(new Rect(x, strip.y, 4, height), amber);
                var r = right ? new Rect(strip.xMax - 150, strip.yMax + 12, 150, 18) : new Rect(strip.x, strip.yMax + 12, 150, 18);
                keepLabel.alignment = right ? TextAnchor.MiddleRight : TextAnchor.MiddleLeft;
                GUI.Label(r, right ? text + " \u25B6" : "\u25C0 " + text, keepLabel);
                keepLabel.alignment = TextAnchor.MiddleCenter;
            }
        }

        void Styles()
        {
            if (label != null) return;
            white = Texture2D.whiteTexture;
            label = new GUIStyle(GUI.skin.label) { alignment = TextAnchor.MiddleCenter, fontStyle = FontStyle.Bold, fontSize = 14 };
            label.normal.textColor = Color.white;
            small = new GUIStyle(label) { fontStyle = FontStyle.Normal, fontSize = 11 };
            keepLabel = new GUIStyle(label) { fontSize = 13 };
            keepLabel.normal.textColor = new Color(1f, .8f, .35f, 1f);
        }

        void Fill(Rect r, Color c)
        {
            var old = GUI.color;
            GUI.color = c;
            GUI.DrawTexture(r, white);
            GUI.color = old;
        }
    }
}
