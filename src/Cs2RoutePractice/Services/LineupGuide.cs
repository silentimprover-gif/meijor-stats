using System.Drawing;
using CounterStrikeSharp.API.Core;
using CounterStrikeSharp.API.Modules.Utils;
using Cs2RoutePractice.Models;

namespace Cs2RoutePractice.Services;

public enum AimVisualState
{
    None,
    Far,
    Near,
    Aligned
}

public sealed class LineupFeedback
{
    public bool IsInStandSpot { get; init; }
    public float DistanceToSpot { get; init; }
    public float PitchDelta { get; init; }
    public float YawDelta { get; init; }
    public float TotalAngleError { get; init; }
    public bool IsAligned { get; init; }
    public string DirectionHint { get; init; } = "";
    public AimVisualState VisualState { get; init; }

    public Color GetReticleColor() => VisualState switch
    {
        AimVisualState.Aligned => Color.FromArgb(255, 0, 255, 110),
        AimVisualState.Near => Color.FromArgb(255, 255, 215, 0),
        _ => Color.FromArgb(255, 255, 80, 60)
    };
}

public static class LineupGuide
{
    public static LineupFeedback Evaluate(CCSPlayerPawn pawn, PracticeStep step)
    {
        var origin = pawn.AbsOrigin ?? Vector.Zero;
        float dist2D = step.Position.Distance2D(origin);
        bool inSpot = dist2D <= MathF.Max(step.TriggerRadius, 18f);

        if (step.Lineup == null)
        {
            return new LineupFeedback
            {
                IsInStandSpot = inSpot,
                DistanceToSpot = dist2D,
                VisualState = AimVisualState.None
            };
        }

        var eye = pawn.EyeAngles;
        float dPitch = step.Lineup.AimAngles.Pitch - eye.X;
        float dYaw = NormalizeAngle(step.Lineup.AimAngles.Yaw - eye.Y);
        float totalErr = MathF.Sqrt(dPitch * dPitch + dYaw * dYaw);
        float tol = MathF.Max(step.Lineup.AngleTolerance, 0.8f);
        bool aligned = totalErr <= tol;

        AimVisualState visual = aligned
            ? AimVisualState.Aligned
            : (totalErr <= 8.0f ? AimVisualState.Near : AimVisualState.Far);

        string hint;
        if (aligned)
        {
            hint = $"✓ 准星已对齐！执行【{step.Lineup.GetThrowDisplayName()}】";
        }
        else
        {
            var parts = new List<string>();
            if (MathF.Abs(dYaw) > 0.6f)
            {
                // Source Engine: increasing Yaw turns LEFT, decreasing Yaw turns RIGHT
                parts.Add(dYaw > 0 ? $"← 向左 {MathF.Abs(dYaw):F1}°" : $"→ 向右 {MathF.Abs(dYaw):F1}°");
            }
            if (MathF.Abs(dPitch) > 0.6f)
            {
                // Source Engine: negative Pitch is UP, positive Pitch is DOWN
                parts.Add(dPitch < 0 ? $"↑ 向上 {MathF.Abs(dPitch):F1}°" : $"↓ 向下 {MathF.Abs(dPitch):F1}°");
            }
            hint = parts.Count > 0 ? $"微调准星：{string.Join("  ", parts)}" : "微调准星对准靶心";
        }

        return new LineupFeedback
        {
            IsInStandSpot = inSpot,
            DistanceToSpot = dist2D,
            PitchDelta = dPitch,
            YawDelta = dYaw,
            TotalAngleError = totalErr,
            IsAligned = aligned,
            DirectionHint = hint,
            VisualState = visual
        };
    }

    public static float NormalizeAngle(float angle)
    {
        while (angle > 180f) angle -= 360f;
        while (angle < -180f) angle += 360f;
        return angle;
    }
}
