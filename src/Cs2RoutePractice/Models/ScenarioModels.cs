using System.Text.Json.Serialization;
using CounterStrikeSharp.API.Modules.Utils;

namespace Cs2RoutePractice.Models;

public sealed class Vec3
{
    public float X { get; set; }
    public float Y { get; set; }
    public float Z { get; set; }

    public Vec3() { }

    public Vec3(float x, float y, float z)
    {
        X = x;
        Y = y;
        Z = z;
    }

    public static Vec3 From(Vector v) => new(v.X, v.Y, v.Z);

    public Vector ToVector() => new(X, Y, Z);

    public float Distance2D(Vector other)
    {
        float dx = X - other.X;
        float dy = Y - other.Y;
        return MathF.Sqrt(dx * dx + dy * dy);
    }

    public float Distance3D(Vector other)
    {
        float dx = X - other.X;
        float dy = Y - other.Y;
        float dz = Z - other.Z;
        return MathF.Sqrt(dx * dx + dy * dy + dz * dz);
    }
}

public sealed class Angles2
{
    public float Pitch { get; set; }
    public float Yaw { get; set; }

    public Angles2() { }

    public Angles2(float pitch, float yaw)
    {
        Pitch = pitch;
        Yaw = yaw;
    }

    public static Angles2 From(QAngle a) => new(a.X, a.Y);

    public QAngle ToQAngle() => new(Pitch, Yaw, 0f);
}

public sealed class PracticeScenario
{
    public string Id { get; set; } = "default";
    public string Name { get; set; } = "未命名跑图剧本";
    public string Map { get; set; } = "de_inferno";
    public string Description { get; set; } = "";
    public string PlayerTeam { get; set; } = "T";
    public Vec3 StartPosition { get; set; } = new();
    public Angles2 StartAngles { get; set; } = new();
    public List<string> Loadout { get; set; } = new()
    {
        "weapon_ak47",
        "weapon_deagle",
        "weapon_smokegrenade",
        "weapon_flashbang",
        "weapon_molotov",
        "weapon_hegrenade"
    };
    public bool InfiniteAmmo { get; set; } = true;
    public bool PreventLethalDamage { get; set; } = true;
    public List<PracticeStep> Steps { get; set; } = new();
}

public sealed class PracticeStep
{
    public string Id { get; set; } = "step_1";
    public string Title { get; set; } = "移动到目标位置";
    public string Hint { get; set; } = "";

    /// <summary>
    /// move | lineup | combat
    /// </summary>
    public string Type { get; set; } = "move";

    public Vec3 Position { get; set; } = new();
    public float TriggerRadius { get; set; } = 52f;

    /// <summary>
    /// Optional intermediate path points drawn before reaching Position.
    /// </summary>
    public List<Vec3> PathPoints { get; set; } = new();

    public LineupSpec? Lineup { get; set; }
    public List<BotEventSpec> BotEvents { get; set; } = new();
}

public sealed class LineupSpec
{
    /// <summary>
    /// smoke | flash | molotov | incgrenade | he
    /// </summary>
    public string Grenade { get; set; } = "smoke";

    /// <summary>
    /// left | right | both | jump | run | run_jump
    /// </summary>
    public string ThrowType { get; set; } = "left";

    public Angles2 AimAngles { get; set; } = new();
    public float AngleTolerance { get; set; } = 2.5f;
    public string TargetDescription { get; set; } = "道具落点";

    public string GetWeaponClassName() => Grenade.ToLowerInvariant() switch
    {
        "smoke" or "smokegrenade" or "weapon_smokegrenade" => "weapon_smokegrenade",
        "flash" or "flashbang" or "weapon_flashbang" => "weapon_flashbang",
        "molotov" or "molly" or "weapon_molotov" => "weapon_molotov",
        "inc" or "incgrenade" or "weapon_incgrenade" => "weapon_incgrenade",
        "he" or "hegrenade" or "weapon_hegrenade" => "weapon_hegrenade",
        _ => "weapon_smokegrenade"
    };

    public string GetGrenadeDisplayName() => Grenade.ToLowerInvariant() switch
    {
        "smoke" or "smokegrenade" or "weapon_smokegrenade" => "烟雾弹",
        "flash" or "flashbang" or "weapon_flashbang" => "闪光弹",
        "molotov" or "molly" or "weapon_molotov" => "燃烧瓶",
        "inc" or "incgrenade" or "weapon_incgrenade" => "燃烧弹",
        "he" or "hegrenade" or "weapon_hegrenade" => "手雷",
        _ => Grenade
    };

    public string GetThrowDisplayName() => ThrowType.ToLowerInvariant() switch
    {
        "left" => "左键站投",
        "right" => "右键轻抛",
        "both" => "左右双键中投",
        "jump" => "左键跳投",
        "run" => "前跑投掷",
        "run_jump" => "跑动跳投",
        _ => ThrowType
    };
}

public sealed class BotEventSpec
{
    public string BotTag { get; set; } = "bot_1";
    public string Team { get; set; } = "CT";

    /// <summary>
    /// replay | hold_and_shoot | throw_nade | combat_ai | clear
    /// </summary>
    public string Action { get; set; } = "replay";

    /// <summary>
    /// When to fire this event: "on_enter" (when step becomes active) | "on_arrive" (when player reaches step spot)
    /// </summary>
    public string Trigger { get; set; } = "on_enter";

    public float DelaySeconds { get; set; } = 0f;
    public string? ClipName { get; set; }
    public bool Loop { get; set; } = false;
    public bool ReleaseToAiAfterReplay { get; set; } = false;

    public Vec3? SpawnPosition { get; set; }
    public Angles2? SpawnAngles { get; set; }
    public Vec3? LookAtPosition { get; set; }
    public string? Weapon { get; set; }
    public int FireDurationMs { get; set; } = 600;
    public float BotSkill { get; set; } = 0.55f;
    public float BotReactionTime { get; set; } = 0.40f;
    public string? Announcement { get; set; }
}
