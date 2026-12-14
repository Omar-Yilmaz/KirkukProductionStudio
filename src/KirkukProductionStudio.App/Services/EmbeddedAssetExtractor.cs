using System.IO;
using System.Reflection;

namespace KirkukProductionStudio.App.Services;

public static class EmbeddedAssetExtractor
{
    public static string EnsureAssetsExtracted()
    {
        var assembly = typeof(EmbeddedAssetExtractor).Assembly;
        string mvid = assembly.ManifestModule.ModuleVersionId.ToString("N")[..12];
        string appData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        string rootDir = Path.Combine(appData, "KirkukProductionStudio", "wwwroot_" + mvid);
        string stampPath = Path.Combine(rootDir, ".extracted");

        if (File.Exists(stampPath) && File.Exists(Path.Combine(rootDir, "index.html")))
        {
            return rootDir;
        }

        Directory.CreateDirectory(rootDir);
        const string prefix = "wwwroot";

        foreach (string resName in assembly.GetManifestResourceNames())
        {
            if (!resName.StartsWith(prefix, StringComparison.OrdinalIgnoreCase)) continue;
            string rel = resName.Length > prefix.Length ? resName[(prefix.Length + 1)..] : resName;
            string cleanRel = rel.Replace('/', Path.DirectorySeparatorChar).Replace('\\', Path.DirectorySeparatorChar);
            string destPath = Path.Combine(rootDir, cleanRel);
            string? destFolder = Path.GetDirectoryName(destPath);
            if (!string.IsNullOrEmpty(destFolder)) Directory.CreateDirectory(destFolder);

            using Stream? stream = assembly.GetManifestResourceStream(resName);
            if (stream == null) continue;
            using FileStream fs = File.Create(destPath);
            stream.CopyTo(fs);
        }

        File.WriteAllText(stampPath, mvid);
        return rootDir;
    }
}
