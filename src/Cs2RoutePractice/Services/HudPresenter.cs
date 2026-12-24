using CounterStrikeSharp.API.Core;
using CounterStrikeSharp.API.Modules.Utils;
using Cs2RoutePractice.Models;

namespace Cs2RoutePractice.Services;

public sealed class HudPresenter
{
    public const string ChatPrefix = $" \x04[跑图练习]\x01 ";

    public static void Chat(CCSPlayerController player, string message)
    {
        if (player is { IsValid: true, IsBot: false })
        {
            player.PrintToChat($"{ChatPrefix}{message}");
        }
    }

    public static void ShowStepHud(
        CCSPlayerController player,
        PracticeScenario scenario,
        PracticeStep step,
        int stepIndex,
        int totalSteps,
        float distanceToSpot,
        LineupFeedback? lineupFeedback = null,
        string? extraStatus = null)
    {
        if (player is not { IsValid: true, IsBot: false }) return;

        string typeBadge = step.Type.ToLowerInvariant() switch
        {
            "lineup" => "<font color='#FFD700'>[道具瞄点]</font>",
            "combat" => "<font color='#FF5555'>[交火清点]</font>",
            _ => "<font color='#00FF88'>[路线移动]</font>"
        };

        var lines = new List<string>
        {
            $"<font color='#66CCFF'><b>{Escape(scenario.Name)}</b></font>  <font color='#CCCCCC'>({stepIndex + 1}/{totalSteps})</font>",
            $"{typeBadge} <font color='#FFFFFF'><b>{Escape(step.Title)}</b></font>"
        };

        if (!string.IsNullOrWhiteSpace(step.Hint))
        {
            lines.Add($"<font color='#DDDDDD'>{Escape(step.Hint)}</font>");
        }

        if (lineupFeedback != null && step.Lineup != null)
        {
            if (!lineupFeedback.IsInStandSpot)
            {
                lines.Add($"<font color='#FFCC44'>请站入金色光圈内（距离 {distanceToSpot:F0} 单位）</font>");
            }
            else
            {
                string nadeName = step.Lineup.GetGrenadeDisplayName();
                string throwName = step.Lineup.GetThrowDisplayName();
                string color = lineupFeedback.IsAligned ? "#00FF88" : (lineupFeedback.TotalAngleError <= 8f ? "#FFD700" : "#FF7755");
                lines.Add($"<font color='#88DDFF'>道具：{Escape(nadeName)} | 投法：{Escape(throwName)}（{Escape(step.Lineup.TargetDescription)}）</font>");
                lines.Add($"<font color='{color}'><b>{Escape(lineupFeedback.DirectionHint)}</b></font>");
            }
        }
        else if (step.Type.Equals("move", StringComparison.OrdinalIgnoreCase))
        {
            lines.Add($"<font color='#00FF88'>沿绿色指引线前进 → 目标距离：{distanceToSpot:F0}</font>");
        }
        else if (step.Type.Equals("combat", StringComparison.OrdinalIgnoreCase))
        {
            lines.Add($"<font color='#FF8888'>清除敌方 Bot 或按 !rp next 跳过</font>");
        }

        if (!string.IsNullOrWhiteSpace(extraStatus))
        {
            lines.Add($"<font color='#AAAAFF'>{Escape(extraStatus)}</font>");
        }

        player.PrintToCenterHtml(string.Join("<br>", lines));
    }

    public static void ShowCompletedHud(CCSPlayerController player, PracticeScenario scenario)
    {
        if (player is not { IsValid: true, IsBot: false }) return;
        string html =
            $"<font color='#00FF88'><b>✓ 已完成跑图剧本：{Escape(scenario.Name)}</b></font><br>" +
            $"<font color='#FFFFFF'>输入 <b>!rp restart</b> 重新开始  |  <b>!rp list</b> 切换剧本</font>";
        player.PrintToCenterHtml(html);
    }

    public static void ShowRecordingHud(CCSPlayerController player, string clipName, int ticks)
    {
        if (player is not { IsValid: true, IsBot: false }) return;
        float sec = ticks / 64f;
        string html =
            $"<font color='#FF4444'><b>● 正在录制 Bot 动作：{Escape(clipName)}</b></font><br>" +
            $"<font color='#FFFFFF'>已录制：{sec:F1} 秒（{ticks} 帧）</font><br>" +
            $"<font color='#FFD700'>完成后输入 <b>!rp bot stop</b> 保存</font>";
        player.PrintToCenterHtml(html);
    }

    private static string Escape(string text) =>
        text.Replace("&", "&amp;").Replace("<", "&lt;").Replace(">", "&gt;");
}
