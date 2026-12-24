using StaticVoid;
using UnityEngine;
using UnityEngine.Rendering;

namespace PrototypeNight
{
    // Display only. The engine supplies a server microsecond timestamp on every join, and on quick-item replies.
    // The same clock drives the phase on desktop/web/other players, including across reconnects.
    public sealed class PrototypeNightDaylight : MonoBehaviour
    {
        readonly ServerClock clock = new ServerClock();
        StaticVoidRoomSession session;
        Camera world;
        Material sky;
        Light sun, moon;
        PrototypeNightDayCycle.Frame frame;
        public void Bind(Camera camera)
        {
            world = camera;
            if (world == null) return;
            sky = Resources.Load<Material>("PrototypeNightSky");
            if (sky != null)
            {
                var box = world.GetComponent<Skybox>() ?? world.gameObject.AddComponent<Skybox>();
                box.material = sky;
                world.clearFlags = CameraClearFlags.Skybox;
            }
            sun = MakeLight("Prototype Night sunlight");
            moon = MakeLight("Prototype Night moonlight");
            RenderSettings.ambientMode = AmbientMode.Flat;
            StaticVoidSessionMenu.SessionStarted += Started;
            Camera.onPreRender += CameraRendering;
            Update();
        }
        Light MakeLight(string label)
        {
            var light = new GameObject(label);
            light.transform.SetParent(transform, false);
            var result = light.AddComponent<Light>();
            result.type = LightType.Directional;
            result.shadows = LightShadows.None;
            return result;
        }
        void Started(StaticVoidRoomSession next, StreamedWorld unused)
        {
            if (session != null) session.UseAnswered -= Heard;
            session = next; clock.Forget();
            if (session != null)
            {
                session.UseAnswered += Heard;
                Heard(session.UseAnswer);
            }
        }
        void Heard(StaticVoidUseAnswer answer)
        {
            if (answer == null) { clock.Forget(); return; }
            clock.Hear(answer.now, session.UseAnsweredAt);
        }
        static Color ColorOf(PrototypeNightDayCycle.Rgb c) => new Color(c.r,c.g,c.b,1);
        void Update()
        {
            // Noon for an unconnected menu. The room's join timestamp replaces it as soon as received.
            frame = PrototypeNightDayCycle.At(clock.Known ? clock.At(Time.realtimeSinceStartupAsDouble) : 12 * 60 * 1e6);
            if (world != null) world.backgroundColor = ColorOf(frame.horizon);
            if (sun != null)
            {
                var direction = new Vector3(frame.x,frame.y,frame.z);
                sun.transform.rotation = Quaternion.LookRotation(-direction);
                moon.transform.rotation = Quaternion.LookRotation(direction);
                sun.intensity = frame.sun;
                moon.intensity = frame.moon;
                moon.color = new Color(.78f,.87f,1f,1f);
                sun.color = ColorOf(frame.tint);
                RenderSettings.ambientLight = ColorOf(frame.tint) * frame.ambient;
            }
        }
        void CameraRendering(Camera camera)
        {
            // The inventory's isolated thumbnail camera keeps the authored lighting.
            bool active = world != null && (camera == world || camera.transform.IsChildOf(world.transform));
            Shader.SetGlobalFloat("_PNDayEnabled", active ? 1 : 0);
            if (!active) return;
            Shader.SetGlobalColor("_PNHorizon",ColorOf(frame.horizon));
            Shader.SetGlobalColor("_PNZenith",ColorOf(frame.zenith));
            Shader.SetGlobalColor("_PNTint",ColorOf(frame.tint));
            Shader.SetGlobalVector("_PNSunDir",new Vector4(frame.x,frame.y,frame.z,0));
            Shader.SetGlobalVector("_PNLighting",new Vector4(frame.ambient,frame.sun,frame.moon,frame.stars));
        }
        void OnDestroy()
        {
            StaticVoidSessionMenu.SessionStarted -= Started;
            Camera.onPreRender -= CameraRendering;
            if (session != null) session.UseAnswered -= Heard;
            Shader.SetGlobalFloat("_PNDayEnabled",0);
        }
    }
}
