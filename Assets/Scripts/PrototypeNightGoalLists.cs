using System.Reflection;
using StaticVoid;
using UnityEngine;

namespace PrototypeNight
{
    // Which playtester goal list the engine's Goals panel (G) shows. Tower stays
    // the default; while the panel is open, a row of buttons under it switches to
    // another milestone's list (Combat, Movement with jump, crouch, mantle and
    // climbing, Ledges round and in the lodge, Landscape from the beach to the snow, the
    // rival Towns, or Riding catapults and beasts), and the choice is kept on this device.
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
        };
        const string Choice = "PrototypeNight.GoalList";

        // PlaytestGoals keeps whether its panel is open private (PrototypeNightPointerLock
        // reads it the same way). Without it the row only shows nothing.
        static readonly FieldInfo OpenField =
            typeof(PlaytestGoals).GetField("open", BindingFlags.Instance | BindingFlags.NonPublic);

        PlaytestGoals panel;
        int current, wanted = -1;
        GUIStyle button;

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

        void OnGUI()
        {
            if (!Open) return;
            // Small enough for all the names to fit in the panel's width.
            button ??= new GUIStyle(GUI.skin.button) { fontSize = 11, margin = new RectOffset(2, 2, 0, 0) };
            // Just under the engine's open panel: min(420, W - 20) wide, min(560, H - 20) tall, from (W - w - 10, 10).
            float w = Mathf.Min(420, Screen.width - 20), h = Mathf.Min(560, Screen.height - 20);
            float y = Mathf.Min(10 + h + 4, Screen.height - 28);
            GUILayout.BeginArea(new Rect(Screen.width - w - 10, y, w, 24));
            GUILayout.BeginHorizontal();
            for (int i = 0; i < Lists.Length; i++)
                if (GUILayout.Toggle(i == current, Lists[i].name, button) && i != current) wanted = i;
            GUILayout.EndHorizontal();
            GUILayout.EndArea();
        }
    }
}
