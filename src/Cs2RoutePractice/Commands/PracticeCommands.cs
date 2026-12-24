using System.Globalization;
using CounterStrikeSharp.API;
using CounterStrikeSharp.API.Core;
using CounterStrikeSharp.API.Modules.Commands;
using CounterStrikeSharp.API.Modules.Utils;
using Cs2RoutePractice.Models;
using Cs2RoutePractice.Services;

namespace Cs2RoutePractice.Commands;

public sealed class PracticeCommands
{
    private readonly StorageService _storage;
    private readonly ScenarioRunner _runner;
    private readonly BotDirector _botDirector;
    private readonly RouteRenderer _renderer;

    public PracticeCommands(StorageService storage, ScenarioRunner runner, BotDirector botDirector, RouteRenderer renderer)
    {
        _storage = storage;
        _runner = runner;
        _botDirector = botDirector;
        _renderer = renderer;
    }

    public void Register(BasePlugin plugin)
    {
        plugin.AddCommand("css_rp", "CS2 跑图练习主指令", OnRoutePracticeCommand);
        plugin.AddCommand("css_prac", "CS2 跑图练习快捷指令", OnRoutePracticeCommand);
    }

    private void OnRoutePracticeCommand(CCSPlayerController? player, CommandInfo cmd)
    {
        if (player == null || !player.IsValid || player.IsBot)
        {
            cmd.ReplyToCommand("[Cs2RoutePractice] 请在游戏客户端内使用 !rp 指令。");
            return;
        }

        string mapName = Server.MapName;
        if (cmd.ArgCount < 2)
        {
            PrintHelp(player);
            return;
        }

        string sub = cmd.GetArg(1).Trim().ToLowerInvariant();
        switch (sub)
        {
            case "help" or "h":
                PrintHelp(player);
                break;

            case "list" or "ls":
                HandleList(player, mapName);
                break;

            case "start" or "run" or "load":
                HandleStart(player, mapName, cmd);
                break;

            case "restart" or "r":
                _runner.RestartScenario(player);
                break;

            case "stop":
                _runner.StopScenario();
                HudPresenter.Chat(player, "已停止当前跑图练习并清空指引。");
                break;

            case "next" or "n":
                _runner.NextStep(player);
                break;

            case "prev" or "back":
                _runner.PreviousStep(player);
                break;

            case "tp":
                _runner.TeleportToCurrentStep(player);
                break;

            case "loop":
                _runner.LoopLineupMode = !_runner.LoopLineupMode;
                HudPresenter.Chat(player, $"道具单点循环练习模式：{(_runner.LoopLineupMode ? "\x04已开启\x01" : "\x02已关闭\x01")}");
                break;

            case "pos":
                HandlePrintPos(player);
                break;

            // ---- In-game Scenario Editor ----
            case "new":
                HandleNewDraft(player, mapName, cmd);
                break;

            case "wp":
                HandleWaypointEdit(player, cmd);
                break;

            case "path":
                HandlePathEdit(player, cmd);
                break;

            case "nade":
                HandleNadeEdit(player, cmd);
                break;

            case "combat":
                HandleCombatEdit(player, cmd);
                break;

            case "save":
                HandleSaveDraft(player);
                break;

            // ---- Bot Recording / Replay / Binding ----
            case "bot":
                HandleBotCommand(player, mapName, cmd);
                break;

            default:
                HudPresenter.Chat(player, $"未知子指令 '{sub}'，输入 !rp help 查看帮助。");
                break;
        }
    }

    private void HandleList(CCSPlayerController player, string mapName)
    {
        var scenarios = _storage.LoadScenariosForMap(mapName);
        if (scenarios.Count == 0)
        {
            HudPresenter.Chat(player, $"当前地图 ({mapName}) 暂无剧本。可用 !rp new <id> <名称> 创建新剧本。");
            return;
        }

        HudPresenter.Chat(player, $"当前地图 ({mapName}) 可用剧本（共 {scenarios.Count} 个）：");
        for (int i = 0; i < scenarios.Count; i++)
        {
            var s = scenarios[i];
            HudPresenter.Chat(player, $"  {i + 1}. \x06{s.Id}\x01 — {s.Name}（{s.Steps.Count} 步）");
        }
        HudPresenter.Chat(player, "输入 \x05!rp start <剧本id>\x01 开始练习（不填默认启动第 1 个）。");
    }

    private void HandleStart(CCSPlayerController player, string mapName, CommandInfo cmd)
    {
        var scenarios = _storage.LoadScenariosForMap(mapName);
        if (scenarios.Count == 0)
        {
            HudPresenter.Chat(player, $"当前地图 ({mapName}) 暂无可用剧本，请先使用 !rp new 创建。");
            return;
        }

        PracticeScenario? chosen;
        if (cmd.ArgCount >= 3)
        {
            string key = cmd.GetArg(2).Trim();
            chosen = scenarios.FirstOrDefault(s => s.Id.Equals(key, StringComparison.OrdinalIgnoreCase))
                ?? (int.TryParse(key, out int idx) && idx >= 1 && idx <= scenarios.Count ? scenarios[idx - 1] : null);
            if (chosen == null)
            {
                HudPresenter.Chat(player, $"找不到剧本 '{key}'，请输入 !rp list 查看可用列表。");
                return;
            }
        }
        else
        {
            chosen = scenarios[0];
        }

        _runner.StartScenario(player, chosen);
    }

    private void HandlePrintPos(CCSPlayerController player)
    {
        var pawn = player.PlayerPawn.Value;
        if (pawn is not { IsValid: true }) return;
        var pos = pawn.AbsOrigin ?? Vector.Zero;
        var ang = pawn.EyeAngles;
        HudPresenter.Chat(player, $"当前坐标: ({pos.X:F1}, {pos.Y:F1}, {pos.Z:F1}) | 视角 Pitch={ang.X:F2}, Yaw={ang.Y:F2}");
    }

    private void HandleNewDraft(CCSPlayerController player, string mapName, CommandInfo cmd)
    {
        var pawn = player.PlayerPawn.Value;
        if (pawn is not { IsValid: true }) return;

        string id = cmd.ArgCount >= 3 ? StorageService.SanitizeName(cmd.GetArg(2)) : $"custom_{DateTime.Now:HHmmss}";
        string name = cmd.ArgCount >= 4 ? JoinArgs(cmd, 3) : id;

        _runner.DraftScenario = new PracticeScenario
        {
            Id = id,
            Name = name,
            Map = mapName,
            PlayerTeam = player.Team == CsTeam.CounterTerrorist ? "CT" : "T",
            StartPosition = Vec3.From(pawn.AbsOrigin ?? Vector.Zero),
            StartAngles = Angles2.From(pawn.EyeAngles),
            Steps = new List<PracticeStep>()
        };

        _renderer.ClearAll();
        HudPresenter.Chat(player, $"\x04已创建草稿剧本「{name}」（id: {id}）\x01，起点已设为当前脚下。");
        HudPresenter.Chat(player, "接下来移动并输入：!rp wp add [标题] / !rp nade add smoke jump 警家烟 / !rp bot bind <片段名> / !rp save");
    }

    private void HandleWaypointEdit(CCSPlayerController player, CommandInfo cmd)
    {
        var draft = EnsureDraft(player);
        if (draft == null) return;

        string op = cmd.ArgCount >= 3 ? cmd.GetArg(2).ToLowerInvariant() : "add";
        if (op == "undo" || op == "pop")
        {
            if (draft.Steps.Count > 0)
            {
                var removed = draft.Steps[^1];
                draft.Steps.RemoveAt(draft.Steps.Count - 1);
                _renderer.RenderScenarioRoute(draft, Math.Max(0, draft.Steps.Count - 1));
                HudPresenter.Chat(player, $"已撤销最后一步：{removed.Title}");
            }
            return;
        }

        var pawn = player.PlayerPawn.Value;
        if (pawn is not { IsValid: true }) return;

        string title = cmd.ArgCount >= 4 ? JoinArgs(cmd, 3) : $"路点 {draft.Steps.Count + 1}";
        draft.Steps.Add(new PracticeStep
        {
            Id = $"step_{draft.Steps.Count + 1}",
            Type = "move",
            Title = title,
            Hint = "沿指引线移动至目标光圈",
            Position = Vec3.From(pawn.AbsOrigin ?? Vector.Zero),
            TriggerRadius = 52f
        });

        _renderer.RenderScenarioRoute(draft, draft.Steps.Count - 1);
        HudPresenter.Chat(player, $"\x04已添加移动路点 #{draft.Steps.Count}\x01：{title}");
    }

    private void HandlePathEdit(CCSPlayerController player, CommandInfo cmd)
    {
        var draft = EnsureDraft(player);
        if (draft == null || draft.Steps.Count == 0)
        {
            HudPresenter.Chat(player, "请先添加至少一个步骤后再插入拐角点（或先 !rp wp add）。");
            return;
        }

        var pawn = player.PlayerPawn.Value;
        if (pawn is not { IsValid: true }) return;

        var last = draft.Steps[^1];
        last.PathPoints.Add(Vec3.From(pawn.AbsOrigin ?? Vector.Zero));
        _renderer.RenderScenarioRoute(draft, draft.Steps.Count - 1);
        HudPresenter.Chat(player, $"已向步骤「{last.Title}」追加路径拐角点（共 {last.PathPoints.Count} 个拐角）。");
    }

    private void HandleNadeEdit(CCSPlayerController player, CommandInfo cmd)
    {
        var draft = EnsureDraft(player);
        if (draft == null) return;

        var pawn = player.PlayerPawn.Value;
        if (pawn is not { IsValid: true }) return;

        // Usage: !rp nade add <smoke|flash|molotov|he> <left|right|both|jump|run|run_jump> <名称>
        int offset = cmd.ArgCount >= 3 && cmd.GetArg(2).Equals("add", StringComparison.OrdinalIgnoreCase) ? 3 : 2;
        string grenade = cmd.ArgCount > offset ? cmd.GetArg(offset) : "smoke";
        string throwType = cmd.ArgCount > offset + 1 ? cmd.GetArg(offset + 1) : "jump";
        string title = cmd.ArgCount > offset + 2 ? JoinArgs(cmd, offset + 2) : $"{grenade} 道具瞄点";

        var step = new PracticeStep
        {
            Id = $"step_{draft.Steps.Count + 1}",
            Type = "lineup",
            Title = title,
            Hint = "站入金色光圈，对准空中靶心并按提示投掷",
            Position = Vec3.From(pawn.AbsOrigin ?? Vector.Zero),
            TriggerRadius = 26f,
            Lineup = new LineupSpec
            {
                Grenade = grenade,
                ThrowType = throwType,
                AimAngles = Angles2.From(pawn.EyeAngles),
                AngleTolerance = 2.5f,
                TargetDescription = title
            }
        };

        draft.Steps.Add(step);
        _renderer.RenderScenarioRoute(draft, draft.Steps.Count - 1);
        _renderer.RenderAimReticle(step.Position.ToVector(), step.Lineup.AimAngles, System.Drawing.Color.FromArgb(255, 0, 255, 110));
        HudPresenter.Chat(player, $"\x04已录入道具瞄点 #{draft.Steps.Count}\x01：{title}（{step.Lineup.GetGrenadeDisplayName()} / {step.Lineup.GetThrowDisplayName()}，Pitch={step.Lineup.AimAngles.Pitch:F2}, Yaw={step.Lineup.AimAngles.Yaw:F2}）");
    }

    private void HandleCombatEdit(CCSPlayerController player, CommandInfo cmd)
    {
        var draft = EnsureDraft(player);
        if (draft == null) return;
        var pawn = player.PlayerPawn.Value;
        if (pawn is not { IsValid: true }) return;

        string title = cmd.ArgCount >= 3 ? JoinArgs(cmd, 2) : $"交火清点 {draft.Steps.Count + 1}";
        draft.Steps.Add(new PracticeStep
        {
            Id = $"step_{draft.Steps.Count + 1}",
            Type = "combat",
            Title = title,
            Hint = "推进并清除预设点位的敌方 Bot",
            Position = Vec3.From(pawn.AbsOrigin ?? Vector.Zero),
            TriggerRadius = 64f
        });
        _renderer.RenderScenarioRoute(draft, draft.Steps.Count - 1);
        HudPresenter.Chat(player, $"\x04已添加交火步骤 #{draft.Steps.Count}\x01：{title}（可继续用 !rp bot bind / !rp bot addai 绑定 Bot）。");
    }

    private void HandleSaveDraft(CCSPlayerController player)
    {
        if (_runner.DraftScenario == null)
        {
            HudPresenter.Chat(player, "当前没有正在编辑的草稿剧本（先用 !rp new <id> <名称> 创建，或 !rp bot bind 自动载入当前运行剧本）。");
            return;
        }

        string path = _storage.SaveScenario(_runner.DraftScenario);
        HudPresenter.Chat(player, $"\x04✓ 剧本「{_runner.DraftScenario.Name}」已保存！\x01输入 \x05!rp start {_runner.DraftScenario.Id}\x01 立即试跑。");
        Server.PrintToConsole($"[Cs2RoutePractice] Saved scenario to {path}");
    }

    private void HandleBotCommand(CCSPlayerController player, string mapName, CommandInfo cmd)
    {
        if (cmd.ArgCount < 3)
        {
            HudPresenter.Chat(player, "Bot 指令：!rp bot rec <名> | !rp bot stop | !rp bot play <名> [CT|T] | !rp bot list | !rp bot bind <名> [CT|T] [延迟秒] [ai] | !rp bot addshoot | !rp bot addai");
            return;
        }

        string action = cmd.GetArg(2).ToLowerInvariant();
        switch (action)
        {
            case "status":
                HudPresenter.Chat(player, $"BotController API 状态：{(_botDirector.IsApiAvailable ? "\x04已连接就绪\x01" : "\x02未连接\x01")}");
                break;

            case "rec" or "record":
                {
                    string clipName = cmd.ArgCount >= 4 ? cmd.GetArg(3) : $"clip_{DateTime.Now:HHmmss}";
                    var (ok, msg) = _botDirector.StartRecording(player, clipName, mapName);
                    HudPresenter.Chat(player, ok ? $"\x04{msg}\x01" : $"\x02{msg}\x01");
                    break;
                }

            case "stop":
                {
                    var (ok, msg) = _botDirector.StopRecording(player);
                    HudPresenter.Chat(player, ok ? $"\x04{msg}\x01" : $"\x02{msg}\x01");
                    break;
                }

            case "play" or "replay":
                {
                    if (cmd.ArgCount < 4)
                    {
                        HudPresenter.Chat(player, "用法：!rp bot play <片段名> [CT|T]");
                        return;
                    }
                    string clipName = cmd.GetArg(3);
                    string team = cmd.ArgCount >= 5 ? cmd.GetArg(4) : "CT";
                    var (ok, msg) = _botDirector.PreviewClipOnBot(mapName, clipName, team);
                    HudPresenter.Chat(player, ok ? $"\x04{msg}\x01" : $"\x02{msg}\x01");
                    break;
                }

            case "list" or "ls":
                {
                    var clips = _storage.ListBotClips(mapName);
                    if (clips.Count == 0)
                        HudPresenter.Chat(player, $"当前地图 ({mapName}) 暂无已录制的 Bot 动作，输入 !rp bot rec <名称> 开始录制。");
                    else
                        HudPresenter.Chat(player, $"已录制 Bot 动作 ({clips.Count})：{string.Join(", ", clips)}");
                    break;
                }

            case "bind":
                {
                    // Usage: !rp bot bind <clipName> [CT|T] [delaySec] [ai]
                    var draft = EnsureDraft(player);
                    if (draft == null || draft.Steps.Count == 0)
                    {
                        HudPresenter.Chat(player, "请先创建剧本并添加至少 1 个步骤（!rp wp add / !rp nade add / !rp combat）。");
                        return;
                    }
                    if (cmd.ArgCount < 4)
                    {
                        HudPresenter.Chat(player, "用法：!rp bot bind <片段名> [CT|T] [延迟秒] [ai]");
                        return;
                    }
                    string clipName = StorageService.SanitizeName(cmd.GetArg(3));
                    string team = cmd.ArgCount >= 5 ? cmd.GetArg(4).ToUpperInvariant() : "CT";
                    float delay = cmd.ArgCount >= 6 && float.TryParse(cmd.GetArg(5), CultureInfo.InvariantCulture, out float d) ? d : 0f;
                    bool releaseAi = cmd.ArgCount >= 7 && cmd.GetArg(6).Equals("ai", StringComparison.OrdinalIgnoreCase);

                    var lastStep = draft.Steps[^1];
                    lastStep.BotEvents.Add(new BotEventSpec
                    {
                        BotTag = $"bot_{lastStep.BotEvents.Count + 1}",
                        Team = team == "T" ? "T" : "CT",
                        Action = "replay",
                        Trigger = "on_enter",
                        DelaySeconds = delay,
                        ClipName = clipName,
                        ReleaseToAiAfterReplay = releaseAi,
                        Weapon = team == "T" ? "weapon_ak47" : "weapon_m4a1_silencer",
                        Announcement = $"⚠ {team} Bot 已触发动作「{clipName}」"
                    });
                    HudPresenter.Chat(player, $"\x04已绑定 Bot 回放「{clipName}」到步骤「{lastStep.Title}」\x01（完成后记得 !rp save）。");
                    break;
                }

            case "addshoot" or "addai" or "addnade":
                {
                    var draft = EnsureDraft(player);
                    if (draft == null || draft.Steps.Count == 0)
                    {
                        HudPresenter.Chat(player, "请先创建剧本并添加至少 1 个步骤。");
                        return;
                    }
                    var pawn = player.PlayerPawn.Value;
                    if (pawn is not { IsValid: true }) return;

                    string team = cmd.ArgCount >= 4 ? cmd.GetArg(3).ToUpperInvariant() : "CT";
                    string defaultWeapon = action == "addnade"
                        ? (team == "T" ? "weapon_molotov" : "weapon_incgrenade")
                        : (team == "T" ? "weapon_ak47" : "weapon_m4a1_silencer");
                    string weapon = cmd.ArgCount >= 5 ? cmd.GetArg(4) : defaultWeapon;

                    string mappedAction = action switch
                    {
                        "addshoot" => "hold_and_shoot",
                        "addnade" => "throw_nade",
                        _ => "combat_ai"
                    };

                    var lastStep = draft.Steps[^1];
                    lastStep.BotEvents.Add(new BotEventSpec
                    {
                        BotTag = $"bot_{lastStep.BotEvents.Count + 1}",
                        Team = team == "T" ? "T" : "CT",
                        Action = mappedAction,
                        Trigger = "on_enter",
                        SpawnPosition = Vec3.From(pawn.AbsOrigin ?? Vector.Zero),
                        SpawnAngles = Angles2.From(pawn.EyeAngles),
                        Weapon = weapon,
                        FireDurationMs = 900,
                        Announcement = $"⚠ {team} Bot 已就位（{mappedAction}）"
                    });
                    HudPresenter.Chat(player, $"\x04已将当前站位/朝向添加为 Bot 事件（{mappedAction}）\x01并绑定到步骤「{lastStep.Title}」（记得 !rp save）。");
                    break;
                }

            case "reset":
                _botDirector.ResetAllBots();
                HudPresenter.Chat(player, "已重置所有 Bot 状态。");
                break;

            default:
                HudPresenter.Chat(player, $"未知 bot 子指令 '{action}'。");
                break;
        }
    }

    private PracticeScenario? EnsureDraft(CCSPlayerController player)
    {
        if (_runner.DraftScenario != null) return _runner.DraftScenario;
        if (_runner.ActiveScenario != null)
        {
            _runner.DraftScenario = _runner.ActiveScenario;
            HudPresenter.Chat(player, $"已自动载入当前运行剧本「{_runner.DraftScenario.Name}」进入编辑状态。");
            return _runner.DraftScenario;
        }
        HudPresenter.Chat(player, "请先输入 !rp new <id> <名称> 创建草稿剧本，或先 !rp start 启动一个剧本。");
        return null;
    }

    private static string JoinArgs(CommandInfo cmd, int startIndex)
    {
        var parts = new List<string>();
        for (int i = startIndex; i < cmd.ArgCount; i++)
            parts.Add(cmd.GetArg(i));
        return string.Join(" ", parts);
    }

    private static void PrintHelp(CCSPlayerController player)
    {
        HudPresenter.Chat(player, "===== CS2 跑图练习指令菜单 =====");
        HudPresenter.Chat(player, "\x05!rp list\x01 — 查看当前地图剧本 | \x05!rp start [id]\x01 — 启动剧本");
        HudPresenter.Chat(player, "\x05!rp restart\x01 — 重开 | \x05!rp next / prev\x01 — 切换步骤 | \x05!rp tp\x01 — 传送当前步 | \x05!rp loop\x01 — 单点道具循环");
        HudPresenter.Chat(player, "\x06[录制编辑]\x01 \x05!rp new <id> <名称>\x01 | \x05!rp wp add [标题]\x01 | \x05!rp path add\x01 | \x05!rp nade add <smoke|flash|molotov|he> <left|jump|...> <名>\x01 | \x05!rp save\x01");
        HudPresenter.Chat(player, "\x06[Bot 动作]\x01 \x05!rp bot rec <名>\x01 → 演一遍 → \x05!rp bot stop\x01 → \x05!rp bot play <名>\x01 | \x05!rp bot bind <名> [CT|T] [延迟] [ai]\x01 | \x05!rp bot addshoot / addnade / addai\x01");
    }
}
