using System.IO.Compression;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Serialization;
using BotControllerApi;
using Cs2RoutePractice.Models;

namespace Cs2RoutePractice.Services;

public sealed class SavedBotClip
{
    public int FormatVersion { get; set; } = 1;
    public string Name { get; set; } = "";
    public string Map { get; set; } = "";
    public int Tickrate { get; set; } = 64;
    public DateTime SavedAtUtc { get; set; } = DateTime.UtcNow;
    public Vec3? StartPosition { get; set; }
    public Angles2? StartAngles { get; set; }
    public ReplayTick[] Ticks { get; set; } = Array.Empty<ReplayTick>();
    public SubtickMove[] Subticks { get; set; } = Array.Empty<SubtickMove>();
    public ReplayCommandFrame[] Commands { get; set; } = Array.Empty<ReplayCommandFrame>();
    public byte[] InputHistory { get; set; } = Array.Empty<byte>();

    public RecordingClip ToRecordingClip() =>
        new(Ticks, Subticks, Commands, InputHistory ?? Array.Empty<byte>());
}

public sealed class StorageService
{
    private readonly string _dataRoot;

    private static readonly JsonSerializerOptions ScenarioJsonOptions = new()
    {
        WriteIndented = true,
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true,
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull
    };

    private static readonly JsonSerializerOptions ClipJsonOptions = new()
    {
        WriteIndented = false,
        IncludeFields = true,
        PropertyNameCaseInsensitive = true
    };

    public StorageService(string moduleDirectory)
    {
        _dataRoot = Path.Combine(moduleDirectory, "data");
        Directory.CreateDirectory(_dataRoot);
    }

    public string GetScenariosDir(string mapName)
    {
        var dir = Path.Combine(_dataRoot, "maps", SanitizeName(mapName), "scenarios");
        Directory.CreateDirectory(dir);
        return dir;
    }

    public string GetClipsDir(string mapName)
    {
        var dir = Path.Combine(_dataRoot, "maps", SanitizeName(mapName), "clips");
        Directory.CreateDirectory(dir);
        return dir;
    }

    public List<PracticeScenario> LoadScenariosForMap(string mapName)
    {
        var dir = GetScenariosDir(mapName);
        var list = new List<PracticeScenario>();
        foreach (var file in Directory.GetFiles(dir, "*.json").OrderBy(f => f, StringComparer.OrdinalIgnoreCase))
        {
            try
            {
                var json = File.ReadAllText(file);
                var scenario = JsonSerializer.Deserialize<PracticeScenario>(json, ScenarioJsonOptions);
                if (scenario != null)
                {
                    if (string.IsNullOrWhiteSpace(scenario.Id))
                        scenario.Id = Path.GetFileNameWithoutExtension(file);
                    list.Add(scenario);
                }
            }
            catch (Exception ex)
            {
                Console.WriteLine($"[Cs2RoutePractice] Failed to load scenario '{file}': {ex.Message}");
            }
        }
        return list;
    }

    public PracticeScenario? LoadScenario(string mapName, string scenarioId)
    {
        var path = Path.Combine(GetScenariosDir(mapName), $"{SanitizeName(scenarioId)}.json");
        if (!File.Exists(path)) return null;
        var json = File.ReadAllText(path);
        return JsonSerializer.Deserialize<PracticeScenario>(json, ScenarioJsonOptions);
    }

    public string SaveScenario(PracticeScenario scenario)
    {
        var map = string.IsNullOrWhiteSpace(scenario.Map) ? "de_inferno" : scenario.Map;
        var id = SanitizeName(string.IsNullOrWhiteSpace(scenario.Id) ? "custom" : scenario.Id);
        scenario.Id = id;
        var path = Path.Combine(GetScenariosDir(map), $"{id}.json");
        var json = JsonSerializer.Serialize(scenario, ScenarioJsonOptions);
        File.WriteAllText(path, json);
        return path;
    }

    public string SaveBotClip(string mapName, string clipName, RecordingClip clip, int tickrate = 64)
    {
        var safeName = SanitizeName(clipName);
        var path = Path.Combine(GetClipsDir(mapName), $"{safeName}.bcclip");

        Vec3? startPos = null;
        Angles2? startAngles = null;
        if (clip.Ticks.Length > 0)
        {
            var first = clip.Ticks[0].Pre;
            startPos = new Vec3(first.OriginX, first.OriginY, first.OriginZ);
            startAngles = new Angles2(first.Pitch, first.Yaw);
        }

        var saved = new SavedBotClip
        {
            FormatVersion = 1,
            Name = safeName,
            Map = mapName,
            Tickrate = tickrate,
            SavedAtUtc = DateTime.UtcNow,
            StartPosition = startPos,
            StartAngles = startAngles,
            Ticks = clip.Ticks,
            Subticks = clip.Subticks,
            Commands = clip.Commands,
            InputHistory = clip.InputHistory ?? Array.Empty<byte>()
        };

        var tmpPath = path + ".tmp";
        try
        {
            using (var fs = File.Create(tmpPath))
            using (var brotli = new BrotliStream(fs, CompressionLevel.Optimal))
            {
                JsonSerializer.Serialize(brotli, saved, ClipJsonOptions);
            }
            File.Move(tmpPath, path, overwrite: true);
        }
        finally
        {
            if (File.Exists(tmpPath)) File.Delete(tmpPath);
        }

        return path;
    }

    public SavedBotClip? LoadBotClip(string mapName, string clipName)
    {
        var path = Path.Combine(GetClipsDir(mapName), $"{SanitizeName(clipName)}.bcclip");
        if (!File.Exists(path)) return null;

        using var fs = File.OpenRead(path);
        using var brotli = new BrotliStream(fs, CompressionMode.Decompress);
        return JsonSerializer.Deserialize<SavedBotClip>(brotli, ClipJsonOptions);
    }

    public List<string> ListBotClips(string mapName)
    {
        var dir = GetClipsDir(mapName);
        return Directory.GetFiles(dir, "*.bcclip")
            .Select(f => Path.GetFileNameWithoutExtension(f) ?? "")
            .Where(n => !string.IsNullOrEmpty(n))
            .OrderBy(n => n, StringComparer.OrdinalIgnoreCase)
            .ToList();
    }

    public static string SanitizeName(string raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return "unnamed";
        var invalid = Path.GetInvalidFileNameChars();
        var cleaned = new string(raw.Trim().Select(c => invalid.Contains(c) || char.IsWhiteSpace(c) ? '_' : c).ToArray());
        return string.IsNullOrWhiteSpace(cleaned) ? "unnamed" : cleaned;
    }
}
