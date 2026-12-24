using System.Reflection;
using StaticVoid;
using UnityEngine;

namespace PrototypeNight
{
    // Which playtester goal list the engine's Goals panel (G) shows. Tower stays
    // the default; while the panel is open, a row of buttons under it switches to
    // another milestone's list (Combat, Movement with jump, crouch, mantle and
    // climbing, Ledges round and in the lodge, Landscape from the beach to the snow,
    // the rival Towns, Riding catapults and beasts, or Items with the kits and quick
    // slots), and the choice is kept on this device.
    // Each list keeps its own progress: the engine saves a run per milestone and
    // version, so switching away and back loses nothing.
    public sealed class PrototypeNightGoalLists : MonoBehaviour
    {
        // Name on the button, and the Resources goal list it loads. The first is the default.
        public static readonly (string name, string resource)[] Lists =
        {
            ("Tower", "PlaytestGoals"),
            ("Combat", "PlaytestGoalsCombat"),
            ("Movement", "PlaytestGoalsMovement"),
            ("Ledges", "PlaytestGoalsLedges"),
            ("Landscape", "PlaytestGoalsLandscape"),
            ("Towns", "PlaytestGoalsTowns"),
            ("Riding", "PlaytestGoalsRiding"),
            ("Items", "PlaytestGoalsItems"),
        };
        const string Choice = "PrototypeNight.GoalList";

        // PlaytestGoals keeps whether its panel is open private (PrototypeNightPointerLock
        // reads it the same way). Without it the row only shows nothing.
        static readonly FieldInfo OpenField =
            typeof(PlaytestGoals).GetField("open", BindingFlags.Instance | BindingFlags.NonPublic);

        PlaytestGoals panel;
        int current, wanted = -1;

        /// The list chosen on this device, or the default for an unknown name.
        public static int Chosen(string stored)
        {
            for (int i = 0; i < Lists.Length; i++) if (Lists[i].resource == stored) return i;
            return 0;
        }

        public static PrototypeNightGoalLists Install()
        {
            var existing = FindAnyObjectByType<PrototypeNightGoalLists>();
            if (existing != null) return existing;
            var go = new GameObject("Prototype Night Goal Lists");
            DontDestroyOnLoad(go);
            var lists = go.AddComponent<PrototypeNightGoalLists>();
            lists.current = Chosen(PlayerPrefs.GetString(Choice, ""));
            lists.panel = PlaytestGoals.Install(lists.Asset(lists.current));
            return lists;
        }

        // The default list is the panel's own resource; the others are passed in.
        TextAsset Asset(int i) => i == 0 ? null : Resources.Load<TextAsset>(Lists[i].resource);

        bool Open => panel != null && OpenField != null && (bool)OpenField.GetValue(panel);

        void Update()
        {
            if (wanted < 0 || wanted == current) { wanted = -1; return; }
            // The panel reads its list once, so the old one goes and a new one comes, left open.
            current = wanted;
            wanted = -1;
            PlayerPrefs.SetString(Choice, Lists[current].resource);
            PlayerPrefs.Save();
            if (panel != null) DestroyImmediate(panel.gameObject);
            panel = PlaytestGoals.Install(Asset(current));
            OpenField?.SetValue(panel, true);
        }

        const float Gap = 4, Row = 24;

        /// Where each list's button goes, for buttons of these widths: in rows under
        /// the engine's open panel, as many as they take; on a screen too low for
        /// that, in a column beside the panel; null when neither has room.
        public static Rect[] Places(float screenWidth, float screenHeight, float[] widths)
        {
            // The engine's panel: min(420, W - 20) wide, min(560, H - 20) tall, from (W - w - 10, 10).
            float w = Mathf.Min(420, screenWidth - 20), left = screenWidth - w - 10;
            var places = new Rect[widths.Length];
            float x = left, y = 10 + Mathf.Min(560, screenHeight - 20) + Gap, widest = 0;
            for (int i = 0; i < widths.Length; i++)
            {
                float wide = Mathf.Min(widths[i], w);
                if (x > left && x + wide > left + w) { x = left; y += Row + Gap; }
                places[i] = new Rect(x, y, wide, Row);
                x += wide + Gap;
                widest = Mathf.Max(widest, wide);
            }
            if (y + Row <= screenHeight) return places;
            if (left - Gap - widest < 0 || 10 + widths.Length * (Row + Gap) > screenHeight) return null;
            for (int i = 0; i < widths.Length; i++)
                places[i] = new Rect(left - Gap - widest, 10 + i * (Row + Gap), widest, Row);
            return places;
        }

        void OnGUI()
        {
            if (!Open) return;
            var widths = new float[Lists.Length];
            for (int i = 0; i < Lists.Length; i++) widths[i] = Mathf.Ceil(GUI.skin.button.CalcSize(new GUIContent(Lists[i].name)).x);
            var places = Places(Screen.width, Screen.height, widths);
            if (places == null)
            {
                // Small both ways: one button, over the panel's bottom edge, goes through the lists in turn.
                int next = (current + 1) % Lists.Length;
                float w = Mathf.Min(420, Screen.width - 20);
                if (GUI.Button(new Rect(Screen.width - w - 10, Screen.height - Row, w, Row), "Goal list: " + Lists[current].name + ". Next: " + Lists[next].name))
                    wanted = next;
                return;
            }
            for (int i = 0; i < Lists.Length; i++)
                if (GUI.Toggle(places[i], i == current, Lists[i].name, GUI.skin.button) && i != current) wanted = i;
        }
    }
}
