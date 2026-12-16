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
            PlayerSettings.WebGL.compressionFormat = WebGLCompressionFormat.Disabled;
            PlayerSettings.stripEngineCode = false;
            BuildReport report;
            try
            {
                report = BuildPipeline.BuildPlayer(new BuildPlayerOptions
                {
                    scenes = new[] { "Assets/Scenes/PrototypeNight.unity" },
                    locationPathName = output,
                    target = BuildTarget.WebGL,
                    options = BuildOptions.None,
                    extraScriptingDefines = Argument("-prototypeNightChannel") == "staging"
                        ? new[] { "STATIC_VOID_BROWSER" }
                        : Argument("-prototypeNightChannel") == "private-solo"
                            ? new[] { "STATIC_VOID_DESKTOP_SOLO" }
                            : Argument("-prototypeNightChannel") == "private-lan"
                                ? new[] { "STATIC_VOID_DESKTOP_LAN" } : Array.Empty<string>()
                });
            }
            finally
            {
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
