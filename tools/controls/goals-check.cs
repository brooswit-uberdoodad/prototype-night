// The goal lists under the real Goals panel, picked the way a tester picks
// them: the check opens the panel, clicks the buttons it finds and looks at
// what is saved. Run by goals-check.sh.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using PrototypeNight;
using StaticVoid;
using UnityEngine;

namespace UnityEngine
{
    [AttributeUsage(AttributeTargets.Field)] public sealed class SerializeField : Attribute { }
    public class Object
    {
        public static readonly List<object> Alive = new List<object>();
        public static T FindAnyObjectByType<T>() where T : class => Alive.OfType<T>().FirstOrDefault();
        public static void DontDestroyOnLoad(object o) { }
        public static void DestroyImmediate(GameObject o) { foreach (var made in o.made) { Call(made, "OnDisable"); Alive.Remove(made); } }
        public static void Call(object o, string method) =>
            o.GetType().GetMethod(method, BindingFlags.Instance | BindingFlags.NonPublic)?.Invoke(o, null);
    }
    public class MonoBehaviour : Object { public GameObject gameObject; public bool enabled = true; }
    public class GameObject : Object
    {
        public readonly List<MonoBehaviour> made = new List<MonoBehaviour>();
        bool on = true;
        public GameObject(string name) { }
        public T AddComponent<T>() where T : MonoBehaviour, new()
        {
            var part = new T { gameObject = this };
            made.Add(part); Alive.Add(part);
            if (on) { Call(part, "Awake"); Call(part, "OnEnable"); }
            return part;
        }
        public void SetActive(bool to)
        {
            if (to && !on) foreach (var part in made) { Call(part, "Awake"); Call(part, "OnEnable"); }
            on = to;
        }
    }
    public class TextAsset { public string text; }
    public static class Resources
    {
        public static string Folder;
        public static T Load<T>(string name) where T : class
        {
            var file = Path.Combine(Folder, name + ".json");
            return File.Exists(file) ? new TextAsset { text = File.ReadAllText(file) } as T : null;
        }
    }
    public static class PlayerPrefs
    {
        public static readonly Dictionary<string, string> Saved = new Dictionary<string, string>();
        public static string GetString(string key, string none) => Saved.TryGetValue(key, out var s) ? s : none;
        public static void SetString(string key, string value) { Saved[key] = value; }
        public static void Save() { }
    }
    // Public fields, lists and arrays to JSON text and back, as Unity's does it.
    public static class JsonUtility
    {
        static string text; static int at;
        public static T FromJson<T>(string s) { text = s; at = 0; return (T)Read(typeof(T)); }
        public static string ToJson(object o)
        {
            if (o == null) return "null";
            if (o is string s) return "\"" + s.Replace("\\", "\\\\").Replace("\"", "\\\"").Replace("\n", "\\n") + "\"";
            if (o is bool b) return b ? "true" : "false";
            if (o is int) return o.ToString();
            if (o is System.Collections.IEnumerable many) return "[" + string.Join(",", many.Cast<object>().Select(ToJson)) + "]";
            return "{" + string.Join(",", o.GetType().GetFields(BindingFlags.Public | BindingFlags.Instance).Select(f => ToJson(f.Name) + ":" + ToJson(f.GetValue(o)))) + "}";
        }
        static char Next() { while (char.IsWhiteSpace(text[at])) at++; return text[at]; }
        static bool More(char end) { if (Next() == ',') at++; if (Next() != end) return true; at++; return false; }
        static object Read(Type type)
        {
            char c = Next();
            if (c == '{')
            {
                at++;
                var made = type == null ? null : Activator.CreateInstance(type);
                while (More('}'))
                {
                    var field = type?.GetField((string)Read(typeof(string))); Next(); at++;
                    var value = Read(field?.FieldType);
                    if (value != null) field?.SetValue(made, value);
                }
                return made;
            }
            if (c == '[')
            {
                at++;
                var of = type == null ? null : type.IsArray ? type.GetElementType() : type.GetGenericArguments()[0];
                var list = (System.Collections.IList)Activator.CreateInstance(typeof(List<>).MakeGenericType(of ?? typeof(object)));
                while (More(']')) { var value = Read(of); if (of != null) list.Add(value); }
                if (type == null || !type.IsArray) return list;
                var array = Array.CreateInstance(of, list.Count); list.CopyTo(array, 0); return array;
            }
            if (c == '"')
            {
                var made = new System.Text.StringBuilder();
                for (at++; text[at] != '"'; at++)
                    if (text[at] != '\\') made.Append(text[at]);
                    else if (text[++at] == 'n') made.Append('\n');
                    else if (text[at] == 'u') { made.Append((char)Convert.ToInt32(text.Substring(at + 1, 4), 16)); at += 4; }
                    else made.Append(text[at]);
                at++; return made.ToString();
            }
            int from = at; while (at < text.Length && ",]} \r\n".IndexOf(text[at]) < 0) at++;
            var word = text.Substring(from, at - from);
            return word == "null" ? null : word == "true" || word == "false" ? word == "true" : type == typeof(int) ? int.Parse(word) : (object)null;
        }
    }
    public static class Application { public static string version = "check", buildGUID = "one", persistentDataPath = "."; }
    public static class Debug { public static void Log(string s) { } public static void LogWarning(string s) { throw new Exception(s); } }
    public enum KeyCode { None, G }
    public enum EventType { Repaint, KeyDown }
    public class Event { public static Event current = new Event(); public EventType type; public KeyCode keyCode; public void Use() { type = EventType.Repaint; } }
    public static class Mathf
    {
        public static float Min(float a, float b) => Math.Min(a, b);
        public static float Max(float a, float b) => Math.Max(a, b);
        public static float Ceil(float v) => (float)Math.Ceiling(v);
    }
    public struct Vector2 { public float x, y; }
    public struct Rect
    {
        public float x, y, width, height;
        public Rect(float x, float y, float w, float h) { this.x = x; this.y = y; width = w; height = h; }
        public float xMax => x + width;
        public float yMax => y + height;
        public bool Overlaps(Rect o) => x < o.xMax && o.x < xMax && y < o.yMax && o.y < yMax;
    }
    public class GUIContent { public string text; public GUIContent(string s) { text = s; } }
    // About as wide as Unity's own button: seven pixels a letter and its padding.
    public class GUIStyle { public Vector2 CalcSize(GUIContent c) => new Vector2 { x = c.text.Length * 7.4f + 12, y = 21 }; }
    public class GUISkin { public GUIStyle button = new GUIStyle(), box = new GUIStyle(); }
    public static class Screen { public static int width = 1280, height = 720; }
    public static class GUIUtility { public static int keyboardControl; public static string systemCopyBuffer; }
    // What was drawn this frame, and the one label the check clicks.
    public static class GUI
    {
        public static GUISkin skin = new GUISkin();
        public static string Click;
        public static readonly Dictionary<string, Rect> Placed = new Dictionary<string, Rect>();
        public static readonly HashSet<string> Texts = new HashSet<string>(), On = new HashSet<string>();
        public static bool Pressed(string text) { Texts.Add(text); if (Click != text) return false; Click = null; return true; }
        public static bool Button(Rect r, string text) { Placed[text] = r; return Pressed(text); }
        public static bool Toggle(Rect r, bool on, string text, GUIStyle s) { Placed[text] = r; if (on) On.Add(text); return Pressed(text) ? !on : on; }
    }
    public sealed class GUILayoutOption { }
    public static class GUILayout
    {
        public static Rect Area;
        public static GUILayoutOption Width(float w) => null;
        public static void BeginArea(Rect r, GUIStyle s) { Area = r; }
        public static void EndArea() { }
        public static void BeginHorizontal() { }
        public static void EndHorizontal() { }
        public static void Label(string text, params GUILayoutOption[] o) { GUI.Texts.Add(text); }
        public static bool Button(string text, params GUILayoutOption[] o) => GUI.Pressed(text);
        public static string TextField(string text, int most) => text;
        public static Vector2 BeginScrollView(Vector2 at) => at;
        public static void EndScrollView() { }
    }
}

static class GoalsCheck
{
    static void Assert(bool ok, string what) { if (!ok) throw new Exception("FAIL " + what); }

    static PrototypeNightGoalLists lists;
    static PlaytestGoals Panel => UnityEngine.Object.FindAnyObjectByType<PlaytestGoals>();

    static void Frame(string click = null)
    {
        GUI.Click = click; GUI.Placed.Clear(); GUI.Texts.Clear(); GUI.On.Clear();
        UnityEngine.Object.Call(lists, "Update");
        UnityEngine.Object.Call(Panel, "OnGUI");
        UnityEngine.Object.Call(lists, "OnGUI");
        Assert(GUI.Click == null, "there is no \"" + click + "\" to click");
    }
    static void Pick(string name) { Frame(name); Frame(); Assert(Panel.Run != null && GUI.On.Contains(name) && GUI.On.Count == 1, name + " is the list picked"); }
    static void Reload()
    {
        foreach (var part in UnityEngine.Object.Alive.OfType<MonoBehaviour>().ToArray()) UnityEngine.Object.DestroyImmediate(part.gameObject);
        lists = PrototypeNightGoalLists.Install();
    }

    static void Main(string[] args)
    {
        Resources.Folder = args[0];
        Reload();
        Frame();
        Assert(GUI.Placed.Count == 1 && Panel.Run.List.milestone == "climbable-tower", "the panel starts closed, on the tower's list");
        Frame(GUI.Placed.Keys.Single());

        // Progress made on another list first, then on Items.
        Pick("Combat"); Frame("Start tracking");
        Assert(Panel.Run.State.tracking, "Combat is tracked");
        Pick("Items");
        Assert(Panel.Run.List.milestone == "items-and-kits" && !Panel.Run.State.tracking, "Items has a run of its own");
        foreach (var id in new[] { "quick-use", "quick-offhand", "quick-same-item", "quick-recharge", "quick-keys" })
            Assert(GUI.Texts.Contains("[ ] " + Panel.Run.List.goals.Single(g => g.id == id).title), id + " is on the panel");
        Frame("Start tracking");
        PlaytestEvents.Raise("items.pickedUp", ("item", "throwing_knife"));
        Panel.Run.Mark("quick-use", true, "it works"); Frame("Copy report");
        PlaytestEvents.Raise("items.dropped", ("item", "sword"));
        Assert(Panel.Run.Completed == 3, "three Items goals met: " + Panel.Run.Completed);

        // Away and back, and after the page is loaded again.
        Pick("Tower"); Assert(!Panel.Run.State.tracking && Panel.Run.Completed == 0, "Tower took nothing from Items");
        PlaytestEvents.Raise("items.equipped", ("item", "sword"), ("slot", "kit0.mainHand"));
        Pick("Items");
        Assert(Panel.Run.State.tracking && Panel.Run.Completed == 3 && Panel.Run.ResultOf("quick-use").note == "it works" && Panel.Run.ResultOf("equip").status == PlaytestRun.Pending,
            "Items kept its progress, and nothing was added to it while it was away");
        Pick("Combat"); Assert(Panel.Run.State.tracking, "Combat kept its progress"); Pick("Items");
        Reload(); Frame(); Frame(GUI.Placed.Keys.Single()); Frame();
        Assert(GUI.On.Single() == "Items" && Panel.Run.Completed == 3, "after a reload Items is still picked, with its progress");

        // Every list can be reached at any size, clear of the panel, the screen's edge and each other.
        int oneButton = 0;
        var names = PrototypeNightGoalLists.Lists.Select(l => l.name).ToArray();
        foreach (var size in new[] { (1920, 1080), (1280, 720), (1024, 600), (844, 390), (800, 600), (768, 1024), (430, 932), (390, 844), (360, 640), (320, 640), (280, 700), (500, 400), (320, 480) })
        {
            int w = size.Item1, h = size.Item2;
            Screen.width = w; Screen.height = h;
            Frame();
            var at = names.Where(GUI.Placed.ContainsKey).Select(n => GUI.Placed[n]).ToArray();
            if (at.Length == 0)
            {
                oneButton++;
                Assert(h < 640 && w < 540, w + "x" + h + " has room for the buttons");
                foreach (var _ in names) { Frame(GUI.Placed.Keys.Single()); Frame(); }
                Assert(Panel.Run.List.milestone == "items-and-kits" && Panel.Run.Completed == 3, "the one button goes round all the lists and back");
                var one = GUI.Placed.Values.Single(); Assert(one.x >= 0 && one.xMax <= w && one.yMax <= h, "it is on the screen");
                continue;
            }
            Assert(at.Length == names.Length, "every list has a button at " + w + "x" + h);
            for (int i = 0; i < at.Length; i++)
            {
                Assert(at[i].x >= 0 && at[i].y >= 0 && at[i].xMax <= w && at[i].yMax <= h, names[i] + " is off the screen at " + w + "x" + h);
                Assert(!at[i].Overlaps(GUILayout.Area), names[i] + " is over the panel at " + w + "x" + h);
                Assert(at[i].width >= GUI.skin.button.CalcSize(new GUIContent(names[i])).x, names[i] + " is cut short at " + w + "x" + h);
                for (int j = 0; j < i; j++) Assert(!at[i].Overlaps(at[j]), names[i] + " is over " + names[j] + " at " + w + "x" + h);
            }
            Pick("Tower"); Pick("Items"); Assert(Panel.Run.Completed == 3, "progress is kept at " + w + "x" + h);
        }
        Assert(oneButton == 2, "the smallest screens get one button: " + oneButton);
        Console.WriteLine("PASS goals: Items can be picked at 13 screen sizes, each list keeps its own progress away, back and after a reload");
    }
}
