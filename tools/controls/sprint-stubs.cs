// Just enough of Unity, and of the game's screens, for sprint-check.cs to run
// the real PrototypeNightEncounter, StaticVoidRoomSession and
// StaticVoidFirstPerson, frame by frame, without a scene.
using System;
using System.Collections.Generic;

namespace UnityEngine
{
    public class Object
    {
        public string name = "Player";
        public static void Destroy(object o) { }
        public static T FindAnyObjectByType<T>() where T : class => null;
    }
    public class Component : Object
    {
        public Transform transform = new Transform();
        public GameObject gameObject => new GameObject();
        public T GetComponent<T>() where T : new() => new T();
        public bool TryGetComponent<T>(out T found) { found = default; return false; }
    }
    public class MonoBehaviour : Component { }
    public class GameObject : Object
    {
        public Transform transform = new Transform();
        public bool activeSelf = true;
        public static GameObject CreatePrimitive(PrimitiveType p) => new GameObject();
        public T AddComponent<T>() where T : new() { var made = new T(); Added = made; return made; }
        public T GetComponent<T>() where T : new() => new T();
        public void SetActive(bool on) { activeSelf = on; }
        public static object Added;
    }
    public class Transform
    {
        public Vector3 forward = new Vector3(0, 0, 1), right = new Vector3(1, 0, 0), up = new Vector3(0, 1, 0), localEulerAngles, position, localScale;
        public Quaternion localRotation;
        public int childCount;
        public GameObject gameObject => new GameObject();
        public void Rotate(float x, float y, float z, Space s) { }
        public void SetParent(Transform t, bool b) { }
        public Vector3 TransformPoint(Vector3 v) => v;
        public Vector3 InverseTransformDirection(Vector3 v) => v;
        public Vector3 InverseTransformPoint(Vector3 v) => v;
    }
    // The view never turns here, and there is no wall for it to lean away from.
    public struct Quaternion
    {
        public static Quaternion Euler(float x, float y, float z) => default(Quaternion);
        public static Quaternion operator *(Quaternion a, Quaternion b) => a;
    }
    public class Camera : Component { public static Camera main; }
    public enum PrimitiveType { Capsule }
    public enum Space { World }
    public class Collider { public bool enabled; }
    public class CharacterController
    {
        public float height, radius, stepOffset;
        public Vector3 center;
        public bool isGrounded = true;
        public void Move(Vector3 v) { }
    }
    public class Material { }
    public class MaterialPropertyBlock { public void SetColor(string name, Color value) { } }
    public class MeshRenderer { public Material sharedMaterial; public void SetPropertyBlock(MaterialPropertyBlock b) { } }
    public static class Resources { public static T Load<T>(string s) => default(T); }
    public struct Color { public Color(float r, float g, float b, float a = 1) { } }
    public struct Vector2 { public float x, y; public Vector2(float x, float y) { this.x = x; this.y = y; } }
    public struct Vector3
    {
        public static Vector3 up = new Vector3(0, 1, 0), zero, forward = new Vector3(0, 0, 1);
        public float x, y, z;
        public Vector3(float x, float y, float z) { this.x = x; this.y = y; this.z = z; }
        public float sqrMagnitude => x * x + y * y + z * z;
        public Vector3 normalized { get { var v = this; v.Normalize(); return v; } }
        public void Normalize() { var m = (float)Math.Sqrt(sqrMagnitude); if (m > 0) { x /= m; y /= m; z /= m; } }
        public static Vector3 operator +(Vector3 a, Vector3 b) => new Vector3(a.x + b.x, a.y + b.y, a.z + b.z);
        public static Vector3 operator *(Vector3 v, float f) => new Vector3(v.x * f, v.y * f, v.z * f);
        public static Vector3 operator /(Vector3 v, float f) => new Vector3(v.x / f, v.y / f, v.z / f);
        public static float Angle(Vector3 a, Vector3 b)
        {
            var m = Math.Sqrt(a.sqrMagnitude * b.sqrMagnitude);
            return m < 1e-12 ? 0 : (float)(Math.Acos(Math.Max(-1, Math.Min(1, (a.x * b.x + a.y * b.y + a.z * b.z) / m))) * 180 / Math.PI);
        }
    }
    public static class Time { public static float time, unscaledTime, deltaTime; public static double realtimeSinceStartupAsDouble => unscaledTime; }
    public enum KeyCode { None, Space, LeftControl, LeftShift, RightShift, Mouse0, Mouse1, B, C, H, K, L, N, R, T, Y }
    public static class Input
    {
        public static float vertical;
        public static readonly HashSet<KeyCode> held = new HashSet<KeyCode>(), down = new HashSet<KeyCode>();
        public static float GetAxisRaw(string axis) => axis == "Vertical" ? vertical : 0;
        public static float GetAxis(string axis) => 0;
        public static bool GetKey(KeyCode key) => held.Contains(key);
        public static bool GetKeyDown(KeyCode key) => down.Contains(key);
    }
    public static class Mathf
    {
        public static int Abs(int n) => Math.Abs(n);
        public static float Abs(float n) => Math.Abs(n);
        public static float Max(float a, float b) => Math.Max(a, b);
        public static float Max(float a, float b, float c) => Math.Max(a, Math.Max(b, c));
        public static float Min(float a, float b) => Math.Min(a, b);
        public static int RoundToInt(float v) => (int)Math.Round(v);
        public static float Clamp(float v, float a, float b) => Math.Max(a, Math.Min(b, v));
        public static float Clamp01(float v) => Clamp(v, 0, 1);
        public static float Exp(float v) => (float)Math.Exp(v);
        public static float MoveTowards(float a, float b, float d) => Math.Abs(b - a) <= d ? b : a + Math.Sign(b - a) * d;
    }
    // Hands over the frame the check made, in place of reading it from text.
    public static class JsonUtility { public static object Next; public static T FromJson<T>(string s) => (T)Next; }
    public static class Application { public static string absoluteURL; }
    public enum FontStyle { Bold }
    public enum TextAnchor { MiddleCenter }
    public class Texture2D { public static Texture2D whiteTexture; }
    public class RectOffset { public RectOffset(int l, int r, int t, int b) { } }
    public class GUIStyleState { public Color textColor; public Texture2D background; }
    public class GUIContent { public static GUIContent none; public GUIContent(string s) { } }
    public class GUIStyle
    {
        public int fontSize; public bool wordWrap, richText; public FontStyle fontStyle; public TextAnchor alignment;
        public GUIStyleState normal = new GUIStyleState(); public RectOffset border;
        public GUIStyle() { }
        public GUIStyle(GUIStyle from) { }
        public float CalcHeight(GUIContent c, float width) => 0;
    }
    public class GUISkin { public GUIStyle label = new GUIStyle(), box = new GUIStyle(); }
    public struct Rect { public Rect(float x, float y, float w, float h) { } }
    public static class Screen { public static int width = 1280, height = 720; }
    public static class GUI
    {
        public static GUISkin skin = new GUISkin(); public static Color color; public static int depth;
        public static void Box(Rect r, GUIContent c, GUIStyle s) { }
        public static void Label(Rect r, string text, GUIStyle s) { }
    }
}

namespace StaticVoid
{
    // Open, flat ground.
    public class StreamedWorld : UnityEngine.MonoBehaviour
    {
        public void ApplyWindow(string frame) { }
        public void ApplyTowns(StaticVoidTownsFrame frame) { }
        public void ClearWorld(string reason) { }
        public bool TryHeight(int x, int z, out float height) { height = 0; return true; }
        public bool TryGround(double x, double z, out float height) { height = 0; return true; }
        public WalkColumn Column(int x, int z) => null;
        public bool TryFeet(double x, double z, double y, out float height) { height = 0; return true; }
        public bool IsSolid(int x, int z) => false;
        public double WallHeight(int x, int z) => 0;
        public bool HasSlopes => false;
        public WalkGrade Slope(int x, int z) => default(WalkGrade);
    }
    // What the game told the goals, for ride-check.cs.
    public static class PlaytestEvents
    {
        public static readonly System.Collections.Generic.List<string> Told = new System.Collections.Generic.List<string>();
        public static void Raise(string name, params (string key, object value)[] fields)
        {
            foreach (var f in fields) name += " " + f.key + "=" + f.value;
            Told.Add(name);
        }
    }
    public class ItemNames { public string Name(string id) => id; }
    public class StaticVoidInventory { public ItemNames catalog = new ItemNames(); public UnityEngine.KeyCode KeyFor(string action) => UnityEngine.KeyCode.None; public StaticVoidQuickBar bar; public static string QuickAction(int slot) => ""; }
    public class StaticVoidQuickBar { public static System.Func<bool> Blocked; public static event System.Action<int, StaticVoidItemState> Pressed { add { } remove { } } public float Height => 0; }
    public class StaticVoidTrading : UnityEngine.MonoBehaviour { public UnityEngine.KeyCode key; public System.Func<uint> nextSequence; }
}

namespace PrototypeNight
{
    public static class PrototypeNightPointerLock { public static bool Captured = true, PanelOpen, InPlay = true; }
}
