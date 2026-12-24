using BotControllerApi;
using CounterStrikeSharp.API;
using CounterStrikeSharp.API.Core;
using CounterStrikeSharp.API.Core.Capabilities;
using CounterStrikeSharp.API.Modules.Timers;
using CounterStrikeSharp.API.Modules.Utils;
using Cs2RoutePractice.Models;
using Timer = CounterStrikeSharp.API.Modules.Timers.Timer;

namespace Cs2RoutePractice.Services;

public sealed class ActiveRecordingSession
{
    public int PlayerSlot { get; init; }
    public string ClipName { get; init; } = "";
    public string MapName { get; init; } = "";
}

internal sealed class PendingAiRelease
{
    public int Slot { get; init; }
    public string? Weapon { get; init; }
    public float Skill { get; init; }
    public float ReactionTime { get; init; }
    public long LockToken { get; init; }
    public string? Announcement { get; init; }
}

public sealed class BotDirector
{
    private static readonly PluginCapability<IBotControllerApi> BotApiCap = new("botcontroller:api");

    private readonly BasePlugin _plugin;
    private readonly StorageService _storage;

    private readonly Dictionary<string, int> _tagToSlot = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<int, List<long>> _lockTokens = new();
    private readonly Dictionary<int, List<long>> _viewTokens = new();
    private readonly Dictionary<int, List<long>> _injectTokens = new();
    private readonly List<Timer> _scheduledTimers = new();
    private readonly List<PendingAiRelease> _pendingReleases = new();
    private readonly Dictionary<int, ActiveRecordingSession> _recordingSessions = new();

    public BotDirector(BasePlugin plugin, StorageService storage)
    {
        _plugin = plugin;
        _storage = storage;
    }

    public IBotControllerApi? TryGetApi()
    {
        try
        {
            return BotApiCap.Get();
        }
        catch
        {
            return null;
        }
    }

    public bool IsApiAvailable => TryGetApi() != null;

    public ActiveRecordingSession? GetRecordingSession(int playerSlot) =>
        _recordingSessions.TryGetValue(playerSlot, out var s) ? s : null;

    public int GetRecordedTicks(int playerSlot)
    {
        var api = TryGetApi();
        return api != null && api.IsRecording(playerSlot) ? api.RecordedTickCount(playerSlot) : 0;
    }

    public (bool ok, string message) StartRecording(CCSPlayerController player, string clipName, string mapName)
    {
        var api = TryGetApi();
        if (api == null)
            return (false, "未检测到 BotController 插件（请确认 BotController MM 和 CSS-API 已加载）。");

        if (_recordingSessions.ContainsKey(player.Slot))
            return (false, "你当前已经在录制中，请先输入 !rp bot stop 结束当前录制。");

        string safeName = StorageService.SanitizeName(clipName);
        if (!api.StartRecord(player.Slot))
            return (false, "BotController 启动录制失败，请确认你当前处于存活状态。");

        _recordingSessions[player.Slot] = new ActiveRecordingSession
        {
            PlayerSlot = player.Slot,
            ClipName = safeName,
            MapName = mapName
        };

        return (true, $"开始录制 Bot 动作「{safeName}」！现在正常走位、开枪或丢道具，完成后输入 !rp bot stop 保存。");
    }

    public (bool ok, string message) StopRecording(CCSPlayerController player)
    {
        if (!_recordingSessions.TryGetValue(player.Slot, out var session))
            return (false, "你当前没有正在进行的 Bot 录制。");

        _recordingSessions.Remove(player.Slot);
        var api = TryGetApi();
        if (api == null)
            return (false, "BotController API 不可用，无法保存录制。");

        api.StopRecord(player.Slot);
        var clip = api.GetClip(player.Slot);
        if (clip == null || clip.Ticks.Length == 0)
            return (false, "未采集到有效动作帧，请重试录制。");

        _storage.SaveBotClip(session.MapName, session.ClipName, clip);
        float duration = clip.Ticks.Length / 64f;
        return (true, $"已保存 Bot 动作「{session.ClipName}」（{clip.Ticks.Length} 帧 / {duration:F1} 秒）。输入 !rp bot play {session.ClipName} 可立即试播！");
    }

    public (bool ok, string message) PreviewClipOnBot(string mapName, string clipName, string teamName = "CT", bool loop = false)
    {
        var saved = _storage.LoadBotClip(mapName, clipName);
        if (saved == null)
            return (false, $"找不到录制片段「{clipName}」。输入 !rp bot list 查看已保存片段。");

        var ev = new BotEventSpec
        {
            BotTag = "preview_bot",
            Team = teamName,
            Action = "replay",
            ClipName = clipName,
            Loop = loop,
            ReleaseToAiAfterReplay = false
        };
        ExecuteEventNow(ev, mapName, null);
        return (true, $"正在由 {teamName} Bot 回放动作「{clipName}」（{saved.Ticks.Length / 64f:F1} 秒）。");
    }

    public void ScheduleEvents(IEnumerable<BotEventSpec> events, string mapName, CCSPlayerController? ownerPlayer)
    {
        foreach (var ev in events)
        {
            if (ev.DelaySeconds <= 0.01f)
            {
                ExecuteEventNow(ev, mapName, ownerPlayer);
            }
            else
            {
                var captured = ev;
                var timer = _plugin.AddTimer(ev.DelaySeconds, () => ExecuteEventNow(captured, mapName, ownerPlayer));
                _scheduledTimers.Add(timer);
            }
        }
    }

    public void ExecuteEventNow(BotEventSpec ev, string mapName, CCSPlayerController? ownerPlayer)
    {
        if (ev.Action.Equals("clear", StringComparison.OrdinalIgnoreCase))
        {
            ResetAllBots();
            return;
        }

        var api = TryGetApi();
        var bot = FindOrAssignBot(ev.BotTag, ParseTeam(ev.Team));
        if (bot == null)
        {
            if (ownerPlayer != null)
                HudPresenter.Chat(ownerPlayer, $"正在补充 {ev.Team} Bot，请稍候或确保服务器已添加 Bot（bot_add_ct / bot_add_t）。");

            // Add a bot and retry shortly
            Server.ExecuteCommand(ParseTeam(ev.Team) == CsTeam.CounterTerrorist ? "bot_add_ct" : "bot_add_t");
            var retry = _plugin.AddTimer(0.6f, () =>
            {
                var added = FindOrAssignBot(ev.BotTag, ParseTeam(ev.Team));
                if (added != null) RunBotAction(added, ev, mapName, ownerPlayer, TryGetApi());
            });
            _scheduledTimers.Add(retry);
            return;
        }

        RunBotAction(bot, ev, mapName, ownerPlayer, api);
    }

    private void RunBotAction(CCSPlayerController bot, BotEventSpec ev, string mapName, CCSPlayerController? ownerPlayer, IBotControllerApi? api)
    {
        if (bot is not { IsValid: true }) return;

        if (!bot.PawnIsAlive)
        {
            bot.Respawn();
        }

        var pawn = bot.PlayerPawn.Value;
        if (pawn == null || !pawn.IsValid) return;

        // Release any previous locks/controls on this slot before starting a new action
        ReleaseSlotControls(bot.Slot, api);

        if (!string.IsNullOrWhiteSpace(ev.Announcement) && ownerPlayer != null)
        {
            HudPresenter.Chat(ownerPlayer, ev.Announcement);
        }

        string action = ev.Action.ToLowerInvariant();
        switch (action)
        {
            case "replay":
                HandleReplay(bot, pawn, ev, mapName, ownerPlayer, api);
                break;

            case "hold_and_shoot":
                HandleHoldAndShoot(bot, pawn, ev, api);
                break;

            case "throw_nade":
                HandleThrowNade(bot, pawn, ev, api);
                break;

            case "combat_ai":
                HandleCombatAi(bot, pawn, ev, api);
                break;
        }
    }

    private void HandleReplay(CCSPlayerController bot, CCSPlayerPawn pawn, BotEventSpec ev, string mapName, CCSPlayerController? ownerPlayer, IBotControllerApi? api)
    {
        if (api == null || string.IsNullOrWhiteSpace(ev.ClipName))
        {
            if (ownerPlayer != null)
                HudPresenter.Chat(ownerPlayer, $"无法回放 Bot 动作「{ev.ClipName}」：BotController API 未就绪或片段名为空。");
            return;
        }

        var saved = _storage.LoadBotClip(mapName, ev.ClipName);
        if (saved == null)
        {
            if (ownerPlayer != null)
                HudPresenter.Chat(ownerPlayer, $"提示：尚未录制 Bot 动作「{ev.ClipName}」，可用 !rp bot rec {ev.ClipName} 录制。");
            return;
        }

        // Keep bot_stop 0 so BotController's replay ticks drive physics cleanly
        Server.ExecuteCommand("bot_stop 0");
        Server.ExecuteCommand("bot_dont_shoot 0");

        if (saved.StartPosition != null)
        {
            var startAngles = saved.StartAngles?.ToQAngle() ?? QAngle.Zero;
            pawn.Teleport(saved.StartPosition.ToVector(), startAngles, Vector.Zero);
        }

        if (!string.IsNullOrWhiteSpace(ev.Weapon))
        {
            GiveWeapon(bot, ev.Weapon);
        }

        // Automatically grant any weapons/grenades referenced during the recorded clip so weapon switches & nade throws never fail
        var neededWeapons = saved.Ticks
            .Select(t => t.WeaponDefIndex)
            .Distinct()
            .Select(GetWeaponNameFromDefIndex)
            .Where(name => !string.IsNullOrEmpty(name))
            .Distinct(StringComparer.OrdinalIgnoreCase);
        foreach (var weaponName in neededWeapons)
        {
            GiveWeapon(bot, weaponName!);
        }

        long lockToken = api.AcquireLock(bot.Slot, LockKind.All);
        TrackToken(_lockTokens, bot.Slot, lockToken);

        api.SetReplayPawn(bot.Slot, pawn.Handle);
        if (!api.LoadReplay(bot.Slot, saved.ToRecordingClip()))
        {
            if (ownerPlayer != null)
                HudPresenter.Chat(ownerPlayer, $"加载 Bot 回放片段「{ev.ClipName}」失败。");
            return;
        }

        api.StartReplay(bot.Slot, ev.Loop);

        if (ev.ReleaseToAiAfterReplay && !ev.Loop)
        {
            _pendingReleases.Add(new PendingAiRelease
            {
                Slot = bot.Slot,
                Weapon = ev.Weapon,
                Skill = ev.BotSkill,
                ReactionTime = ev.BotReactionTime,
                LockToken = lockToken
            });
        }
    }

    private void HandleHoldAndShoot(CCSPlayerController bot, CCSPlayerPawn pawn, BotEventSpec ev, IBotControllerApi? api)
    {
        if (ev.SpawnPosition != null)
        {
            var ang = ev.SpawnAngles?.ToQAngle() ?? QAngle.Zero;
            pawn.Teleport(ev.SpawnPosition.ToVector(), ang, Vector.Zero);
        }

        string weapon = string.IsNullOrWhiteSpace(ev.Weapon) ? "weapon_m4a1_silencer" : ev.Weapon;
        GiveWeapon(bot, weapon);

        if (api == null) return;

        Server.ExecuteCommand("bot_stop 0");
        long lockToken = api.AcquireLock(bot.Slot, LockKind.All);
        TrackToken(_lockTokens, bot.Slot, lockToken);

        int defIdx = GetWeaponDefIndex(weapon);
        if (defIdx > 0) api.SwitchBotWeapon(bot.Slot, defIdx);

        if (ev.LookAtPosition != null)
        {
            long viewToken = api.StartLookAt(bot.Slot, ev.LookAtPosition.X, ev.LookAtPosition.Y, ev.LookAtPosition.Z);
            TrackToken(_viewTokens, bot.Slot, viewToken);
        }
        else if (ev.SpawnAngles != null)
        {
            long viewToken = api.StartViewControl(bot.Slot, ev.SpawnAngles.Pitch, ev.SpawnAngles.Yaw);
            TrackToken(_viewTokens, bot.Slot, viewToken);
        }

        int fireMs = Math.Clamp(ev.FireDurationMs, 100, 5000);
        var fireTimer = _plugin.AddTimer(0.25f, () =>
        {
            var currentApi = TryGetApi();
            if (currentApi == null) return;
            long inj = currentApi.InjectUsercmd(bot.Slot, (ulong)PlayerButtons.Attack, fireMs);
            TrackToken(_injectTokens, bot.Slot, inj);
        });
        _scheduledTimers.Add(fireTimer);
    }

    private void HandleThrowNade(CCSPlayerController bot, CCSPlayerPawn pawn, BotEventSpec ev, IBotControllerApi? api)
    {
        if (ev.SpawnPosition != null)
        {
            var ang = ev.SpawnAngles?.ToQAngle() ?? QAngle.Zero;
            pawn.Teleport(ev.SpawnPosition.ToVector(), ang, Vector.Zero);
        }

        string nadeWeapon = string.IsNullOrWhiteSpace(ev.Weapon) ? "weapon_incgrenade" : ev.Weapon;
        GiveWeapon(bot, nadeWeapon);

        if (api == null) return;

        Server.ExecuteCommand("bot_stop 0");
        long lockToken = api.AcquireLock(bot.Slot, LockKind.All);
        TrackToken(_lockTokens, bot.Slot, lockToken);

        int defIdx = GetWeaponDefIndex(nadeWeapon);
        if (defIdx > 0) api.SwitchBotWeapon(bot.Slot, defIdx);

        if (ev.LookAtPosition != null)
        {
            long viewToken = api.StartLookAt(bot.Slot, ev.LookAtPosition.X, ev.LookAtPosition.Y, ev.LookAtPosition.Z);
            TrackToken(_viewTokens, bot.Slot, viewToken);
        }
        else if (ev.SpawnAngles != null)
        {
            long viewToken = api.StartViewControl(bot.Slot, ev.SpawnAngles.Pitch, ev.SpawnAngles.Yaw);
            TrackToken(_viewTokens, bot.Slot, viewToken);
        }

        // Wait briefly for grenade draw animation, pull pin, then release
        var throwTimer = _plugin.AddTimer(0.45f, () =>
        {
            var currentApi = TryGetApi();
            if (currentApi == null) return;
            long inj = currentApi.InjectUsercmd(bot.Slot, (ulong)PlayerButtons.Attack, 180);
            TrackToken(_injectTokens, bot.Slot, inj);
        });
        _scheduledTimers.Add(throwTimer);
    }

    private void HandleCombatAi(CCSPlayerController bot, CCSPlayerPawn pawn, BotEventSpec ev, IBotControllerApi? api)
    {
        if (ev.SpawnPosition != null)
        {
            var ang = ev.SpawnAngles?.ToQAngle() ?? QAngle.Zero;
            pawn.Teleport(ev.SpawnPosition.ToVector(), ang, Vector.Zero);
        }

        string weapon = string.IsNullOrWhiteSpace(ev.Weapon) ? "weapon_m4a1_silencer" : ev.Weapon;
        bot.RemoveWeapons();
        bot.GiveNamedItem("weapon_knife");
        bot.GiveNamedItem(weapon);
        bot.GiveNamedItem("item_assaultsuit");

        Server.ExecuteCommand("bot_stop 0");
        Server.ExecuteCommand("bot_dont_shoot 0");

        if (api != null)
        {
            api.Unlock(bot.Slot, LockKind.All);
            api.Unlock(bot.Slot, LockKind.Aim);
            ApplyBotProfile(api, bot.Slot, ev.BotSkill, ev.BotReactionTime);
        }
    }

    public void OnTick()
    {
        if (_pendingReleases.Count == 0) return;

        var api = TryGetApi();
        if (api == null) return;

        for (int i = _pendingReleases.Count - 1; i >= 0; i--)
        {
            var item = _pendingReleases[i];
            if (!api.IsReplaying(item.Slot))
            {
                if (item.LockToken > 0) api.ReleaseLock(item.Slot, item.LockToken);
                api.Unlock(item.Slot, LockKind.All);
                api.Unlock(item.Slot, LockKind.Aim);
                ApplyBotProfile(api, item.Slot, item.Skill, item.ReactionTime);

                if (!string.IsNullOrWhiteSpace(item.Weapon))
                {
                    int def = GetWeaponDefIndex(item.Weapon);
                    if (def > 0) api.SwitchBotWeapon(item.Slot, def);
                }

                Server.ExecuteCommand("bot_stop 0");
                Server.ExecuteCommand("bot_dont_shoot 0");
                _pendingReleases.RemoveAt(i);
            }
        }
    }

    public void ResetAllBots()
    {
        foreach (var timer in _scheduledTimers)
        {
            timer.Kill();
        }
        _scheduledTimers.Clear();
        _pendingReleases.Clear();

        var api = TryGetApi();
        if (api != null)
        {
            foreach (var bot in Utilities.GetPlayers().Where(p => p is { IsValid: true, IsBot: true }))
            {
                ReleaseSlotControls(bot.Slot, api);
                api.StopReplay(bot.Slot);
                // Freeze idle bots in place until triggered by a scenario step
                long tok = api.AcquireLock(bot.Slot, LockKind.All);
                TrackToken(_lockTokens, bot.Slot, tok);
            }
        }

        _tagToSlot.Clear();
    }

    public void OnPlayerDisconnect(int slot)
    {
        _recordingSessions.Remove(slot);
        var api = TryGetApi();
        ReleaseSlotControls(slot, api);
    }

    public void CleanupAll()
    {
        foreach (var timer in _scheduledTimers) timer.Kill();
        _scheduledTimers.Clear();
        _pendingReleases.Clear();
        _recordingSessions.Clear();

        var api = TryGetApi();
        if (api != null)
        {
            foreach (var slot in _lockTokens.Keys.ToList())
                ReleaseSlotControls(slot, api);
        }
        _tagToSlot.Clear();
    }

    private void ReleaseSlotControls(int slot, IBotControllerApi? api)
    {
        if (api != null)
        {
            api.StopReplay(slot);

            if (_injectTokens.TryGetValue(slot, out var injs))
            {
                foreach (var t in injs)
                    if (t > 0) api.CancelUsercmdInjection(slot, t);
            }
            if (_viewTokens.TryGetValue(slot, out var views))
            {
                foreach (var t in views)
                    if (t > 0) api.StopViewControl(slot, t);
            }
            if (_lockTokens.TryGetValue(slot, out var locks))
            {
                foreach (var t in locks)
                    if (t > 0) api.ReleaseLock(slot, t);
            }
        }

        _injectTokens.Remove(slot);
        _viewTokens.Remove(slot);
        _lockTokens.Remove(slot);
    }

    private CCSPlayerController? FindOrAssignBot(string tag, CsTeam team)
    {
        if (_tagToSlot.TryGetValue(tag, out int existingSlot))
        {
            var existing = Utilities.GetPlayerFromSlot(existingSlot);
            if (existing is { IsValid: true, IsBot: true } && existing.Team == team)
                return existing;
        }

        var usedSlots = _tagToSlot.Values.ToHashSet();
        var candidate = Utilities.GetPlayers()
            .FirstOrDefault(p => p is { IsValid: true, IsBot: true } && p.Team == team && !usedSlots.Contains(p.Slot));

        candidate ??= Utilities.GetPlayers()
            .FirstOrDefault(p => p is { IsValid: true, IsBot: true } && p.Team == team);

        if (candidate != null)
        {
            _tagToSlot[tag] = candidate.Slot;
        }

        return candidate;
    }

    private static void GiveWeapon(CCSPlayerController bot, string weaponName)
    {
        if (bot is not { IsValid: true }) return;
        bot.GiveNamedItem(weaponName);
    }

    private static void ApplyBotProfile(IBotControllerApi api, int slot, float skill, float reactionTime)
    {
        var patch = new BotProfilePatch
        {
            Fields = BotProfileFields.Skill | BotProfileFields.ReactionTime,
            Skill = Math.Clamp(skill, 0.05f, 1.0f),
            ReactionTime = Math.Clamp(reactionTime, 0.05f, 1.5f)
        };
        api.SetBotProfile(slot, in patch);
    }

    private static void TrackToken(Dictionary<int, List<long>> map, int slot, long token)
    {
        if (token <= 0) return;
        if (!map.TryGetValue(slot, out var list))
        {
            list = new List<long>();
            map[slot] = list;
        }
        list.Add(token);
    }

    private static CsTeam ParseTeam(string team) =>
        team.Trim().Equals("T", StringComparison.OrdinalIgnoreCase) ? CsTeam.Terrorist : CsTeam.CounterTerrorist;

    public static int GetWeaponDefIndex(string weaponName) => weaponName.ToLowerInvariant() switch
    {
        "weapon_deagle" => 1,
        "weapon_elite" => 2,
        "weapon_fiveseven" => 3,
        "weapon_glock" => 4,
        "weapon_ak47" => 7,
        "weapon_aug" => 8,
        "weapon_awp" => 9,
        "weapon_famas" => 10,
        "weapon_galilar" => 13,
        "weapon_m4a1" => 16,
        "weapon_mac10" => 17,
        "weapon_p90" => 19,
        "weapon_mp5sd" => 23,
        "weapon_ump45" => 24,
        "weapon_xm1014" => 25,
        "weapon_mag7" => 27,
        "weapon_tec9" => 30,
        "weapon_hkp2000" => 32,
        "weapon_mp7" => 33,
        "weapon_mp9" => 34,
        "weapon_p250" => 36,
        "weapon_sg556" => 39,
        "weapon_ssg08" => 40,
        "weapon_flashbang" => 43,
        "weapon_hegrenade" => 44,
        "weapon_smokegrenade" => 45,
        "weapon_molotov" => 46,
        "weapon_decoy" => 47,
        "weapon_incgrenade" => 48,
        "weapon_m4a1_silencer" => 60,
        "weapon_usp_silencer" => 61,
        "weapon_cz75a" => 63,
        _ => -1
    };

    public static string? GetWeaponNameFromDefIndex(int defIndex) => defIndex switch
    {
        1 => "weapon_deagle",
        2 => "weapon_elite",
        3 => "weapon_fiveseven",
        4 => "weapon_glock",
        7 => "weapon_ak47",
        8 => "weapon_aug",
        9 => "weapon_awp",
        10 => "weapon_famas",
        13 => "weapon_galilar",
        16 => "weapon_m4a1",
        17 => "weapon_mac10",
        19 => "weapon_p90",
        23 => "weapon_mp5sd",
        24 => "weapon_ump45",
        25 => "weapon_xm1014",
        27 => "weapon_mag7",
        30 => "weapon_tec9",
        32 => "weapon_hkp2000",
        33 => "weapon_mp7",
        34 => "weapon_mp9",
        36 => "weapon_p250",
        39 => "weapon_sg556",
        40 => "weapon_ssg08",
        43 => "weapon_flashbang",
        44 => "weapon_hegrenade",
        45 => "weapon_smokegrenade",
        46 => "weapon_molotov",
        47 => "weapon_decoy",
        48 => "weapon_incgrenade",
        60 => "weapon_m4a1_silencer",
        61 => "weapon_usp_silencer",
        63 => "weapon_cz75a",
        _ => null
    };
}
