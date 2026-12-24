using CounterStrikeSharp.API;
using CounterStrikeSharp.API.Core;
using CounterStrikeSharp.API.Modules.Utils;
using Cs2RoutePractice.Models;

namespace Cs2RoutePractice.Services;

public sealed class ScenarioRunner
{
    private readonly BasePlugin _plugin;
    private readonly StorageService _storage;
    private readonly RouteRenderer _renderer;
    private readonly BotDirector _botDirector;

    private PracticeScenario? _activeScenario;
    private int _ownerSlot = -1;
    private int _currentStepIndex = -1;
    private bool _arrivedAtStep;
    private AimVisualState _lastAimState = AimVisualState.None;
    private int _tickCounter;
    private bool _stepAdvancing;
    private bool _loopLineupMode;
    private string? _lastExtraStatus;
    private float _extraStatusExpireTime;

    // Draft scenario used by in-game editor commands (!rp new / wp add / nade add / save)
    public PracticeScenario? DraftScenario { get; set; }

    public PracticeScenario? ActiveScenario => _activeScenario;
    public int CurrentStepIndex => _currentStepIndex;
    public bool IsRunning => _activeScenario != null && _ownerSlot >= 0;
    public bool LoopLineupMode
    {
        get => _loopLineupMode;
        set => _loopLineupMode = value;
    }

    public ScenarioRunner(BasePlugin plugin, StorageService storage, RouteRenderer renderer, BotDirector botDirector)
    {
        _plugin = plugin;
        _storage = storage;
        _renderer = renderer;
        _botDirector = botDirector;
    }

    public void StartScenario(CCSPlayerController player, PracticeScenario scenario)
    {
        StopScenario(clearHud: false);

        _activeScenario = scenario;
        _ownerSlot = player.Slot;
        _currentStepIndex = 0;
        _arrivedAtStep = false;
        _lastAimState = AimVisualState.None;
        _stepAdvancing = false;

        // Configure server practice cvars
        Server.ExecuteCommand("sv_cheats 1");
        Server.ExecuteCommand(scenario.InfiniteAmmo ? "sv_infinite_ammo 2" : "sv_infinite_ammo 0");
        Server.ExecuteCommand("mp_ignore_round_win_conditions 1");
        Server.ExecuteCommand("sv_grenade_trajectory_prac_pipreview 1");

        // Ensure player is on the scenario team and alive
        var targetTeam = scenario.PlayerTeam.Equals("CT", StringComparison.OrdinalIgnoreCase)
            ? CsTeam.CounterTerrorist
            : CsTeam.Terrorist;

        if (player.Team != targetTeam)
        {
            player.ChangeTeam(targetTeam);
        }
        if (!player.PawnIsAlive)
        {
            player.Respawn();
        }

        // Wait 1 frame so respawn settles cleanly, then teleport & equip
        Server.NextFrame(() =>
        {
            if (player is not { IsValid: true }) return;
            var pawn = player.PlayerPawn.Value;
            if (pawn != null && pawn.IsValid)
            {
                pawn.Teleport(scenario.StartPosition.ToVector(), scenario.StartAngles.ToQAngle(), Vector.Zero);
                pawn.Health = 100;
                Utilities.SetStateChanged(pawn, "CBaseEntity", "m_iHealth");
            }

            EquipLoadout(player, scenario.Loadout);
            _botDirector.ResetAllBots();

            HudPresenter.Chat(player, $"已启动剧本：\x06{scenario.Name}\x01（共 {scenario.Steps.Count} 步）。输入 \x05!rp next\x01 跳步，\x05!rp restart\x01 重开。");

            if (scenario.Steps.Count > 0)
            {
                ActivateStep(player, 0);
            }
            else
            {
                HudPresenter.Chat(player, "该剧本暂无步骤，请使用 !rp wp add 或 !rp nade add 添加步骤。");
            }
        });
    }

    public void RestartScenario(CCSPlayerController player)
    {
        if (_activeScenario == null)
        {
            HudPresenter.Chat(player, "当前没有正在运行的剧本。请先输入 !rp list 或 !rp start。");
            return;
        }
        StartScenario(player, _activeScenario);
    }

    public void StopScenario(bool clearHud = true)
    {
        var owner = _ownerSlot >= 0 ? Utilities.GetPlayerFromSlot(_ownerSlot) : null;
        _activeScenario = null;
        _ownerSlot = -1;
        _currentStepIndex = -1;
        _arrivedAtStep = false;
        _lastAimState = AimVisualState.None;
        _stepAdvancing = false;
        _renderer.ClearAll();
        _botDirector.ResetAllBots();

        if (clearHud && owner is { IsValid: true, IsBot: false })
        {
            owner.PrintToCenterHtml("");
        }
    }

    public void NextStep(CCSPlayerController player)
    {
        if (_activeScenario == null || _currentStepIndex < 0)
        {
            HudPresenter.Chat(player, "当前没有正在运行的剧本。");
            return;
        }
        AdvanceStep(player, manual: true);
    }

    public void PreviousStep(CCSPlayerController player)
    {
        if (_activeScenario == null || _currentStepIndex <= 0)
        {
            HudPresenter.Chat(player, "已经是第一步。");
            return;
        }
        ActivateStep(player, _currentStepIndex - 1);
    }

    public void TeleportToCurrentStep(CCSPlayerController player)
    {
        var step = GetCurrentStep();
        if (step == null) return;
        var pawn = player.PlayerPawn.Value;
        if (pawn is not { IsValid: true }) return;

        var ang = step.Lineup != null ? step.Lineup.AimAngles.ToQAngle() : pawn.EyeAngles;
        pawn.Teleport(step.Position.ToVector(), ang, Vector.Zero);
        HudPresenter.Chat(player, $"已传送到当前步骤：{step.Title}");
    }

    public void OnTick()
    {
        _tickCounter++;
        _botDirector.OnTick();

        // Check active bot recording HUD for any human player
        if (_tickCounter % 12 == 0)
        {
            foreach (var p in Utilities.GetPlayers().Where(p => p is { IsValid: true, IsBot: false }))
            {
                var rec = _botDirector.GetRecordingSession(p.Slot);
                if (rec != null)
                {
                    int ticks = _botDirector.GetRecordedTicks(p.Slot);
                    HudPresenter.ShowRecordingHud(p, rec.ClipName, ticks);
                }
            }
        }

        if (_activeScenario == null || _ownerSlot < 0 || _currentStepIndex < 0) return;

        var player = Utilities.GetPlayerFromSlot(_ownerSlot);
        if (player is not { IsValid: true })
        {
            StopScenario(clearHud: false);
            return;
        }

        // If owner is currently recording a bot clip, let recording HUD take precedence
        if (_botDirector.GetRecordingSession(player.Slot) != null) return;

        var step = GetCurrentStep();
        if (step == null)
        {
            if (_tickCounter % 20 == 0)
                HudPresenter.ShowCompletedHud(player, _activeScenario);
            return;
        }

        var pawn = player.PlayerPawn.Value;
        if (pawn is not { IsValid: true } || !player.PawnIsAlive) return;

        var origin = pawn.AbsOrigin ?? Vector.Zero;
        float dist2D = step.Position.Distance2D(origin);
        string stepType = step.Type.ToLowerInvariant();
        LineupFeedback? lineupFeedback = null;

        if (stepType == "move")
        {
            if (!_stepAdvancing && dist2D <= MathF.Max(step.TriggerRadius, 24f))
            {
                TriggerArrivalEvents(player, step);
                SetTransientStatus($"✓ 已到达：{step.Title}", 1.5f);
                AdvanceStep(player, manual: false);
                return;
            }
        }
        else if (stepType == "lineup")
        {
            lineupFeedback = LineupGuide.Evaluate(pawn, step);
            if (!_arrivedAtStep && lineupFeedback.IsInStandSpot)
            {
                _arrivedAtStep = true;
                TriggerArrivalEvents(player, step);
                if (step.Lineup != null)
                {
                    EnsureGrenade(player, step.Lineup.GetWeaponClassName());
                    HudPresenter.Chat(player, $"已站入投掷位！请将准星对准前方靶心并执行【{step.Lineup.GetThrowDisplayName()}】。");
                }
            }

            // Update 3D reticle color only when visual state transitions (Far <-> Near <-> Aligned)
            if (step.Lineup != null && lineupFeedback.VisualState != _lastAimState)
            {
                _lastAimState = lineupFeedback.VisualState;
                _renderer.RenderAimReticle(step.Position.ToVector(), step.Lineup.AimAngles, lineupFeedback.GetReticleColor());
            }
        }
        else if (stepType == "combat")
        {
            if (!_arrivedAtStep && dist2D <= MathF.Max(step.TriggerRadius, 36f))
            {
                _arrivedAtStep = true;
                TriggerArrivalEvents(player, step);
            }
        }

        // Refresh Center HTML HUD at ~5 Hz (every 12 ticks at 64 tick)
        if (_tickCounter % 12 == 0)
        {
            string? extra = Server.CurrentTime < _extraStatusExpireTime ? _lastExtraStatus : null;
            HudPresenter.ShowStepHud(player, _activeScenario, step, _currentStepIndex, _activeScenario.Steps.Count, dist2D, lineupFeedback, extra);
        }
    }

    public void OnGrenadeThrown(CCSPlayerController player, string weaponShortName)
    {
        if (!IsRunning || player.Slot != _ownerSlot || _activeScenario == null || _stepAdvancing) return;
        var step = GetCurrentStep();
        if (step == null || !step.Type.Equals("lineup", StringComparison.OrdinalIgnoreCase) || step.Lineup == null) return;

        var pawn = player.PlayerPawn.Value;
        if (pawn is not { IsValid: true }) return;

        var fb = LineupGuide.Evaluate(pawn, step);
        if (fb.DistanceToSpot > MathF.Max(step.TriggerRadius * 2.5f, 96f))
        {
            // Player threw far away from the lineup spot; ignore
            return;
        }

        // Match grenade type loosely (weaponShortName may be "smokegrenade", "weapon_smokegrenade", etc.)
        string expected = step.Lineup.GetWeaponClassName().Replace("weapon_", "", StringComparison.OrdinalIgnoreCase);
        string actual = weaponShortName.Replace("weapon_", "", StringComparison.OrdinalIgnoreCase);
        if (!actual.Contains(expected, StringComparison.OrdinalIgnoreCase) &&
            !expected.Contains(actual, StringComparison.OrdinalIgnoreCase))
        {
            HudPresenter.Chat(player, $"本步需要投掷【{step.Lineup.GetGrenadeDisplayName()}】，已自动重新发放。");
            EnsureGrenade(player, step.Lineup.GetWeaponClassName());
            return;
        }

        if (fb.IsAligned)
        {
            HudPresenter.Chat(player, $"\x04完美出手！\x01角度偏差仅 {fb.TotalAngleError:F1}°（{step.Lineup.TargetDescription}）。");
            SetTransientStatus($"✓ 完美投出：{step.Lineup.TargetDescription}（偏差 {fb.TotalAngleError:F1}°）", 2.2f);
        }
        else
        {
            HudPresenter.Chat(player, $"\x10已投出\x01（出手偏差 {fb.TotalAngleError:F1}°，建议 < {step.Lineup.AngleTolerance:F1}°）。");
            SetTransientStatus($"已投出（偏差 {fb.TotalAngleError:F1}°）", 2.2f);
        }

        if (_loopLineupMode)
        {
            HudPresenter.Chat(player, "循环练习模式已开启，已重新补充道具，可继续反复练此点位（输入 !rp next 前往一步）。");
            _plugin.AddTimer(0.6f, () =>
            {
                if (player is { IsValid: true }) EnsureGrenade(player, step.Lineup.GetWeaponClassName());
            });
            return;
        }

        _stepAdvancing = true;
        _plugin.AddTimer(1.2f, () =>
        {
            _stepAdvancing = false;
            if (IsRunning && player is { IsValid: true })
            {
                AdvanceStep(player, manual: false);
            }
        });
    }

    public void OnPlayerHurt(CCSPlayerController victim)
    {
        if (!IsRunning || _activeScenario == null || !_activeScenario.PreventLethalDamage) return;
        if (victim.Slot != _ownerSlot) return;

        var pawn = victim.PlayerPawn.Value;
        if (pawn is not { IsValid: true }) return;

        // Keep player alive during drills so Bots can shoot back without breaking flow
        if (pawn.Health < 35)
        {
            pawn.Health = 100;
            Utilities.SetStateChanged(pawn, "CBaseEntity", "m_iHealth");
            SetTransientStatus("⚠ 受到敌方 Bot 致命火力（练习保护已自动回血）", 2.0f);
        }
    }

    public void OnBotKilled(CCSPlayerController deadBot, CCSPlayerController? attacker)
    {
        if (!IsRunning || _activeScenario == null || _stepAdvancing) return;
        var step = GetCurrentStep();
        if (step == null || !step.Type.Equals("combat", StringComparison.OrdinalIgnoreCase)) return;

        var owner = Utilities.GetPlayerFromSlot(_ownerSlot);
        if (owner is not { IsValid: true }) return;

        // Check if any enemy bots tied to this combat step are still alive
        var enemyTeam = owner.Team == CsTeam.Terrorist ? CsTeam.CounterTerrorist : CsTeam.Terrorist;
        bool anyEnemyAlive = Utilities.GetPlayers()
            .Any(p => p is { IsValid: true, IsBot: true } && p.Team == enemyTeam && p.PawnIsAlive && p.Slot != deadBot.Slot);

        if (!anyEnemyAlive)
        {
            HudPresenter.Chat(owner, $"\x04已清除交火点位 Bot！\x01即将进入下一步。");
            _stepAdvancing = true;
            _plugin.AddTimer(1.0f, () =>
            {
                _stepAdvancing = false;
                if (IsRunning && owner is { IsValid: true })
                {
                    AdvanceStep(owner, manual: false);
                }
            });
        }
    }

    private void ActivateStep(CCSPlayerController player, int stepIndex)
    {
        if (_activeScenario == null) return;

        _currentStepIndex = stepIndex;
        _arrivedAtStep = false;
        _lastAimState = AimVisualState.None;
        _stepAdvancing = false;

        var step = _activeScenario.Steps[stepIndex];
        _renderer.RenderScenarioRoute(_activeScenario, stepIndex);
        _renderer.ClearAimTarget();

        if (step.Type.Equals("lineup", StringComparison.OrdinalIgnoreCase) && step.Lineup != null)
        {
            EnsureGrenade(player, step.Lineup.GetWeaponClassName());
            _renderer.RenderAimReticle(step.Position.ToVector(), step.Lineup.AimAngles, System.Drawing.Color.FromArgb(255, 255, 80, 60));
            _lastAimState = AimVisualState.Far;
        }

        // Trigger on_enter Bot events
        var onEnterEvents = step.BotEvents
            .Where(e => string.IsNullOrWhiteSpace(e.Trigger) || e.Trigger.Equals("on_enter", StringComparison.OrdinalIgnoreCase))
            .ToList();
        if (onEnterEvents.Count > 0)
        {
            _botDirector.ScheduleEvents(onEnterEvents, _activeScenario.Map, player);
        }

        HudPresenter.Chat(player, $"步骤 {stepIndex + 1}/{_activeScenario.Steps.Count}：\x06{step.Title}\x01" +
            (string.IsNullOrWhiteSpace(step.Hint) ? "" : $" — {step.Hint}"));
    }

    private void TriggerArrivalEvents(CCSPlayerController player, PracticeStep step)
    {
        if (_activeScenario == null) return;
        var onArrive = step.BotEvents
            .Where(e => e.Trigger.Equals("on_arrive", StringComparison.OrdinalIgnoreCase))
            .ToList();
        if (onArrive.Count > 0)
        {
            _botDirector.ScheduleEvents(onArrive, _activeScenario.Map, player);
        }
    }

    private void AdvanceStep(CCSPlayerController player, bool manual)
    {
        if (_activeScenario == null) return;
        int next = _currentStepIndex + 1;
        if (next >= _activeScenario.Steps.Count)
        {
            _currentStepIndex = _activeScenario.Steps.Count;
            _renderer.ClearAll();
            HudPresenter.Chat(player, $"\x04✓ 恭喜完成整条跑图剧本「{_activeScenario.Name}」！\x01输入 \x05!rp restart\x01 可立刻再来一遍。");
            HudPresenter.ShowCompletedHud(player, _activeScenario);
            return;
        }

        if (manual)
        {
            HudPresenter.Chat(player, $"已跳至第 {next + 1} 步。");
        }
        ActivateStep(player, next);
    }

    private PracticeStep? GetCurrentStep()
    {
        if (_activeScenario == null || _currentStepIndex < 0 || _currentStepIndex >= _activeScenario.Steps.Count)
            return null;
        return _activeScenario.Steps[_currentStepIndex];
    }

    private void SetTransientStatus(string text, float durationSec)
    {
        _lastExtraStatus = text;
        _extraStatusExpireTime = Server.CurrentTime + durationSec;
    }

    private static void EquipLoadout(CCSPlayerController player, List<string> loadout)
    {
        if (player is not { IsValid: true }) return;
        player.RemoveWeapons();
        player.GiveNamedItem("weapon_knife");
        player.GiveNamedItem("item_assaultsuit");
        foreach (var item in loadout)
        {
            if (!string.IsNullOrWhiteSpace(item))
                player.GiveNamedItem(item);
        }
    }

    private static void EnsureGrenade(CCSPlayerController player, string grenadeWeapon)
    {
        if (player is not { IsValid: true }) return;
        var pawn = player.PlayerPawn.Value;
        if (pawn?.WeaponServices?.MyWeapons != null)
        {
            foreach (var handle in pawn.WeaponServices.MyWeapons)
            {
                var w = handle.Value;
                if (w is { IsValid: true } && w.DesignerName.Equals(grenadeWeapon, StringComparison.OrdinalIgnoreCase))
                {
                    return;
                }
            }
        }
        player.GiveNamedItem(grenadeWeapon);
    }
}
