using System;
using System.IO;
using UnityEditor;
using UnityEditor.Build.Reporting;

namespace PrototypeNight
{
    public static class EditorBuild
    {
        public static void BuildWeb()
        {
            var output = Argument("-prototypeNightOutput");
            if (string.IsNullOrWhiteSpace(output))
                throw new InvalidOperationException("Pass -prototypeNightOutput <mount-backed-output-directory>.");

            Directory.CreateDirectory(output);
            var priorStripEngineCode = PlayerSettings.stripEngineCode;
            var priorCompression = PlayerSettings.WebGL.compressionFormat;
            var priorVersion = PlayerSettings.bundleVersion;
            // Opt-in only: tools/private-version.mjs projects the verified manifest.
            var stamp = Environment.GetEnvironmentVariable("PROTOTYPE_NIGHT_PRIVATE_VERSION");
            if (stamp != null && (stamp.Length > 96 || !System.Text.RegularExpressions.Regex.IsMatch(
                stamp, @"\A(0|[1-9][0-9]*)(\.(0|[1-9][0-9]*)){2}(-main\.[1-9][0-9]*\.g[0-9a-f]{40})?\z")))
                throw new InvalidOperationException("Invalid private build version.");
            var defines = Argument("-prototypeNightChannel") == "staging"
                ? new[] { "STATIC_VOID_BROWSER" }
                : Argument("-prototypeNightChannel") == "private-solo"
                    ? new[] { "STATIC_VOID_DESKTOP_SOLO" }
                    : Argument("-prototypeNightChannel") == "private-lan"
                        ? new[] { "STATIC_VOID_DESKTOP_LAN" } : Array.Empty<string>();
            var layout = Argument("-prototypeNightLayout");
            if (layout != null)
            {
                if (layout != "split-gallery" || Argument("-prototypeNightChannel") != "private-lan")
                    throw new InvalidOperationException("Unknown or incompatible private dungeon layout.");
                defines = new[] { "STATIC_VOID_DESKTOP_LAN", "PROTOTYPE_NIGHT_ENCOUNTER_LOOP",
                    "PROTOTYPE_NIGHT_SPLIT_GALLERY", "STATIC_VOID_LAN_OBJECTIVE" };
            }
            BuildReport report;
            try
            {
                PlayerSettings.WebGL.compressionFormat = WebGLCompressionFormat.Disabled;
                PlayerSettings.stripEngineCode = false;
                if (stamp != null)
                {
                    PlayerSettings.bundleVersion = stamp;
                    if (PlayerSettings.bundleVersion != stamp)
                        throw new InvalidOperationException("Unity changed the requested version.");
                    Array.Resize(ref defines, defines.Length + 1);
                    defines[defines.Length - 1] = "PROTOTYPE_NIGHT_BUILD_LABEL";
                }
                report = BuildPipeline.BuildPlayer(new BuildPlayerOptions
                {
                    scenes = new[] { "Assets/Scenes/PrototypeNight.unity" },
                    locationPathName = output,
                    target = BuildTarget.WebGL,
                    options = BuildOptions.None,
                    extraScriptingDefines = defines
                });
            }
            finally
            {
                if (stamp != null) PlayerSettings.bundleVersion = priorVersion;
                PlayerSettings.stripEngineCode = priorStripEngineCode;
                PlayerSettings.WebGL.compressionFormat = priorCompression;
            }
            if (report.summary.result != BuildResult.Succeeded)
                throw new InvalidOperationException($"Web build failed: {report.summary.result}");
            Console.WriteLine($"Prototype Night Web build: {report.summary.totalSize} bytes");
        }

        private static string Argument(string name)
        {
            var args = Environment.GetCommandLineArgs();
            for (var i = 0; i + 1 < args.Length; i++)
                if (args[i] == name) return args[i + 1];
            return string.Empty;
        }
    }
}
