using System;
using StaticVoid;
using UnityEngine;

namespace PrototypeNight
{
    // A compact compass strip at the top of the screen: N/E/S/W around the camera's
    // heading (north is +Z, east is +X, one cell per unit). While the playtest goal
    // that names a landmark ("Reach the tower's entrance") is tracked and not yet
    // met, it also shows a labeled tick for the nearest such region the server
    // streamed, with its distance in cells. The region (still called the keep in
    // this file) comes only from the server's chunk regions, so it follows a seed
    // change. In a world with rival towns, each has a tick of its own all the time,
    // since they stand far out of sight of each other, and beside its distance the
    // score it keeps for this player, where the server keeps any. Players start at a
    // town there, so while a goal list is tracked and the tower is not near, a gray
    // tick shows the way to the open ground it stands by. Display only: it reads the
    // camera and the world, and changes nothing in the game or on the server.
    public sealed class PrototypeNightCompass : MonoBehaviour
    {
        // The goal whose target the keep tick points at, and the fields it matches.
        public const string KeepGoal = "reach-building";
        const float Span = 60f; // degrees either side of the heading shown on the strip
        const float TowerNear = 48f; // cells from the world's origin, which the tower stands 20 to 24 from

        StaticVoidRoomSession session;
        StreamedWorld world;
        ChunkData[] chunks = Array.Empty<ChunkData>();
        PlaytestGoals goals;
        GUIStyle label, small, tickLabel;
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
            this.session = session;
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
            var strip = Layout(Screen.width, Screen.height, out bool labelsAbove);
            Fill(strip, new Color(0, 0, 0, .55f));
            float heading = Heading(eye.transform.forward), mid = strip.center.x, half = strip.width / 2 - 14;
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

            var at = world.transform.InverseTransformPoint(eye.transform.position);
            int row = 0;
            bool towered = false;
            if (KeepTarget(out var name, out var kind, out var title))
            {
                int px = Mathf.RoundToInt(at.x), pz = Mathf.RoundToInt(at.z);
                var keep = Nearest(chunks, name, kind, px, pz);
                if (keep != null)
                {
                    towered = true;
                    Tick(strip, labelsAbove, row++, title, keep.Distance(px, pz), new Color(1f, .74f, .2f, 1f),
                        Turn(heading, at.x, at.z, (keep.minX + keep.maxX) * .5f, (keep.minZ + keep.maxZ) * .5f));
                }
            }
            if (session == null) return;
            bool scored = false;
            foreach (var t in session.Towns)
            {
                scored |= t.Scored;
                Tick(strip, labelsAbove, row++, t.label, Mathf.RoundToInt(new Vector2(t.x - at.x, t.z - at.z).magnitude),
                    Colour(t.name), Turn(heading, at.x, at.z, t.x, t.z), t.Scored ? "  " + Score(t, true) : "");
            }
            int start = Mathf.RoundToInt(new Vector2(at.x, at.z).magnitude);
            if (scored && !towered && start > TowerNear && goals != null && goals.Run != null && goals.Run.State.tracking)
                Tick(strip, labelsAbove, row, "Tower", start, new Color(.78f, .78f, .78f, 1f), Turn(heading, at.x, at.z, 0, 0));
        }

        /// What a town makes of this player, with its sign: +20, 0 or -40. With colour, a
        /// town that is after them is red and one that likes them green.
        public static string Score(StaticVoidTown t, bool colour = false)
        {
            string text = t.score > 0 ? "+" + t.score : t.score < 0 ? "\u2212" + -t.score : "0";
            return !colour ? text : t.Hostile ? $"<color=#ff5a4d>{text}</color>" : t.score > 0 ? $"<color=#7be07b>{text}</color>" : text;
        }

        /// A town's colour, the dye its people wear.
        public static Color Colour(string town) =>
            town == "ember" ? new Color(1f, .5f, .4f, 1f) : town == "tide" ? new Color(.5f, .78f, 1f, 1f) :
            town == "briar" ? new Color(.6f, .92f, .45f, 1f) : town == "dusk" ? new Color(.8f, .62f, 1f, 1f) : Color.white;

        // One place on the strip: a tick where it is, and its name and distance on a
        // row of its own, so two places the same way never write over each other.
        void Tick(Rect strip, bool labelsAbove, int row, string title, int cells, Color colour, float turn, string score = "")
        {
            float labelY = labelsAbove ? strip.y - 22 - 16 * row : strip.yMax + 12 + 16 * row;
            string text = title + " " + cells + (cells == 1 ? " cell" : " cells") + score;
            tickLabel.normal.textColor = Color.Lerp(colour, Color.white, .25f);
            if (Mathf.Abs(turn) <= Span)
            {
                float x = strip.center.x + turn / Span * (strip.width / 2 - 14);
                Fill(new Rect(x - 2, strip.y, 4, strip.height), colour);
                // Keep the label inside the strip's own width, clear of the Goals column.
                float lx = Mathf.Clamp(x - 100, strip.x, Mathf.Max(strip.x, strip.xMax - 200));
                GUI.Label(new Rect(lx, labelY, 200, 18), text, tickLabel);
            }
            else
            {
                // Off the strip: pin it to the side to turn towards.
                bool right = turn > 0;
                Fill(new Rect(right ? strip.xMax - 4 : strip.x, strip.y, 4, strip.height), colour);
                float w = Mathf.Min(220, strip.width);
                var r = right ? new Rect(strip.xMax - w, labelY, w, 18) : new Rect(strip.x, labelY, w, 18);
                tickLabel.alignment = right ? TextAnchor.MiddleRight : TextAnchor.MiddleLeft;
                GUI.Label(r, right ? text + " \u25B6" : "\u25C0 " + text, tickLabel);
                tickLabel.alignment = TextAnchor.MiddleCenter;
            }
        }

        // Where the strip goes. PlaytestGoals owns the right-hand column (its closed button, and
        // the open panel min(420, W - 20) wide from y 10), and exposes no open flag, so the strip
        // keeps out of that column whether or not the panel is open: centered in the free width
        // to its left, 220-460 px wide. When that is under 220 px it drops to the bottom edge,
        // below the open panel, with the labels above it. Only a viewport too small for
        // either (under about 670 x 640) lets the open panel cover it; Close or G hides the panel.
        public static Rect Layout(float screenW, float screenH, out bool labelsAbove)
        {
            const float height = 30, min = 220, max = 460;
            float panelW = Mathf.Min(420, screenW - 20), panelBottom = 10 + Mathf.Min(560, screenH - 20);
            float free = screenW - panelW - 10 - 20;
            labelsAbove = false;
            if (free >= min)
            {
                float w = Mathf.Min(max, free);
                return new Rect(10 + (free - w) / 2, 8, w, height);
            }
            float width = Mathf.Max(0, Mathf.Min(max, screenW - 20));
            if (screenH - panelBottom >= 74)
            {
                labelsAbove = true;
                return new Rect((screenW - width) / 2, screenH - height - 22, width, height);
            }
            return new Rect((screenW - width) / 2, 8, width, height);
        }

        void Styles()
        {
            if (label != null) return;
            white = Texture2D.whiteTexture;
            label = new GUIStyle(GUI.skin.label) { alignment = TextAnchor.MiddleCenter, fontStyle = FontStyle.Bold, fontSize = 14 };
            label.normal.textColor = Color.white;
            small = new GUIStyle(label) { fontStyle = FontStyle.Normal, fontSize = 11 };
            tickLabel = new GUIStyle(label) { fontSize = 13, richText = true };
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
