using System.Drawing;
using CounterStrikeSharp.API;
using CounterStrikeSharp.API.Core;
using CounterStrikeSharp.API.Modules.Utils;
using Cs2RoutePractice.Models;

namespace Cs2RoutePractice.Services;

public sealed class RouteRenderer
{
    private readonly List<CBeam> _routeBeams = new();
    private readonly List<CBeam> _aimBeams = new();

    public void ClearAll()
    {
        ClearBeams(_routeBeams);
        ClearBeams(_aimBeams);
    }

    public void ClearRoute() => ClearBeams(_routeBeams);

    public void ClearAimTarget() => ClearBeams(_aimBeams);

    public void RenderScenarioRoute(PracticeScenario scenario, int currentStepIndex)
    {
        ClearRoute();
        if (scenario.Steps.Count == 0) return;

        Vec3 prevAnchor = scenario.StartPosition;

        for (int i = 0; i < scenario.Steps.Count; i++)
        {
            var step = scenario.Steps[i];
            bool isPast = i < currentStepIndex;
            bool isCurrent = i == currentStepIndex;

            Color pathColor = isPast
                ? Color.FromArgb(140, 120, 120, 120)     // Gray: completed
                : isCurrent
                    ? Color.FromArgb(255, 0, 255, 128)   // Bright Green: active path
                    : Color.FromArgb(180, 70, 160, 255); // Soft Blue: upcoming path

            float lineWidth = isCurrent ? 3.0f : 1.6f;

            // Build waypoint chain from prevAnchor -> PathPoints -> step.Position
            var points = new List<Vector> { Raise(prevAnchor.ToVector(), 12f) };
            foreach (var p in step.PathPoints)
                points.Add(Raise(p.ToVector(), 12f));
            points.Add(Raise(step.Position.ToVector(), 12f));

            for (int p = 0; p < points.Count - 1; p++)
            {
                DrawSegmentWithChevron(_routeBeams, points[p], points[p + 1], pathColor, lineWidth, drawArrow: isCurrent || !isPast);
            }

            // Draw checkpoint / stand circle
            Color ringColor = isPast
                ? Color.FromArgb(120, 100, 100, 100)
                : isCurrent
                    ? (step.Type.Equals("lineup", StringComparison.OrdinalIgnoreCase)
                        ? Color.FromArgb(255, 255, 200, 0)  // Gold: lineup stand spot
                        : Color.FromArgb(255, 0, 255, 128)) // Green: active move/combat checkpoint
                    : Color.FromArgb(170, 80, 170, 255);

            float radius = Math.Clamp(step.TriggerRadius, 18f, 72f);
            DrawCircle(_routeBeams, step.Position.ToVector(), radius, ringColor, segments: isCurrent ? 20 : 12, width: isCurrent ? 2.8f : 1.5f, zOffset: 8f);

            // Vertical beacon pillar on active checkpoint so player spots it from afar
            if (isCurrent)
            {
                var basePos = Raise(step.Position.ToVector(), 8f);
                var topPos = Raise(step.Position.ToVector(), 96f);
                SpawnBeam(_routeBeams, basePos, topPos, ringColor, 2.0f);
            }

            prevAnchor = step.Position;
        }
    }

    public void RenderAimReticle(Vector standOrigin, Angles2 aimAngles, Color color, bool drawRayFromEye = true)
    {
        ClearAimTarget();

        // Standard CS2 standing eye height is ~64 units above origin
        var eyeOrigin = new Vector(standOrigin.X, standOrigin.Y, standOrigin.Z + 64f);
        AnglesToBasis(aimAngles.Pitch, aimAngles.Yaw, out var forward, out var right, out var up);

        float targetDist = 260f;
        var center = eyeOrigin + forward * targetDist;

        // Draw crisp crosshair + diamond around the exact aim direction
        float outerSize = 14f;
        float innerGap = 3.5f;

        // Horizontal ticks
        SpawnBeam(_aimBeams, center - right * outerSize, center - right * innerGap, color, 2.0f);
        SpawnBeam(_aimBeams, center + right * innerGap, center + right * outerSize, color, 2.0f);
        // Vertical ticks
        SpawnBeam(_aimBeams, center - up * outerSize, center - up * innerGap, color, 2.0f);
        SpawnBeam(_aimBeams, center + up * innerGap, center + up * outerSize, color, 2.0f);

        // Diamond frame
        var top = center + up * (outerSize * 0.85f);
        var bottom = center - up * (outerSize * 0.85f);
        var left = center - right * (outerSize * 0.85f);
        var rightPt = center + right * (outerSize * 0.85f);
        SpawnBeam(_aimBeams, top, rightPt, color, 1.4f);
        SpawnBeam(_aimBeams, rightPt, bottom, color, 1.4f);
        SpawnBeam(_aimBeams, bottom, left, color, 1.4f);
        SpawnBeam(_aimBeams, left, top, color, 1.4f);

        // Subtle sight-line from stand eye position toward reticle
        if (drawRayFromEye)
        {
            var rayStart = eyeOrigin + forward * 36f;
            var rayEnd = eyeOrigin + forward * (targetDist - 18f);
            SpawnBeam(_aimBeams, rayStart, rayEnd, Color.FromArgb(140, color.R, color.G, color.B), 0.9f);
        }
    }

    public static void AnglesToBasis(float pitchDeg, float yawDeg, out Vector forward, out Vector right, out Vector up)
    {
        float pitch = pitchDeg * (MathF.PI / 180f);
        float yaw = yawDeg * (MathF.PI / 180f);

        float sp = MathF.Sin(pitch);
        float cp = MathF.Cos(pitch);
        float sy = MathF.Sin(yaw);
        float cy = MathF.Cos(yaw);

        forward = new Vector(cp * cy, cp * sy, -sp);
        right = new Vector(sy, -cy, 0f);
        up = new Vector(sp * cy, sp * sy, cp);
    }

    private static void DrawSegmentWithChevron(List<CBeam> bucket, Vector start, Vector end, Color color, float width, bool drawArrow)
    {
        SpawnBeam(bucket, start, end, color, width);
        if (!drawArrow) return;

        var delta = end - start;
        float len = MathF.Sqrt(delta.X * delta.X + delta.Y * delta.Y + delta.Z * delta.Z);
        if (len < 60f) return;

        var dir = new Vector(delta.X / len, delta.Y / len, delta.Z / len);
        var flatRight = new Vector(-dir.Y, dir.X, 0f);
        float flatLen = MathF.Sqrt(flatRight.X * flatRight.X + flatRight.Y * flatRight.Y);
        if (flatLen < 0.001f) return;
        flatRight = new Vector(flatRight.X / flatLen, flatRight.Y / flatLen, 0f);

        // Place chevron every ~180 units along the segment
        int count = Math.Clamp((int)(len / 180f), 1, 5);
        for (int i = 1; i <= count; i++)
        {
            float t = (float)i / (count + 1);
            var tip = start + delta * t;
            var leftWing = tip - dir * 20f - flatRight * 12f;
            var rightWing = tip - dir * 20f + flatRight * 12f;
            SpawnBeam(bucket, leftWing, tip, color, width * 0.9f);
            SpawnBeam(bucket, rightWing, tip, color, width * 0.9f);
        }
    }

    private static void DrawCircle(List<CBeam> bucket, Vector center, float radius, Color color, int segments, float width, float zOffset)
    {
        float step = (2f * MathF.PI) / segments;
        for (int i = 0; i < segments; i++)
        {
            float a1 = i * step;
            float a2 = (i + 1) * step;
            var p1 = new Vector(center.X + MathF.Cos(a1) * radius, center.Y + MathF.Sin(a1) * radius, center.Z + zOffset);
            var p2 = new Vector(center.X + MathF.Cos(a2) * radius, center.Y + MathF.Sin(a2) * radius, center.Z + zOffset);
            SpawnBeam(bucket, p1, p2, color, width);
        }
    }

    private static CBeam? SpawnBeam(List<CBeam> bucket, Vector start, Vector end, Color color, float width)
    {
        var beam = Utilities.CreateEntityByName<CBeam>("beam");
        if (beam == null) return null;

        beam.Render = color;
        beam.Width = width;
        beam.EndWidth = width;
        beam.Teleport(start, QAngle.Zero, Vector.Zero);
        beam.EndPos.X = end.X;
        beam.EndPos.Y = end.Y;
        beam.EndPos.Z = end.Z;
        beam.DispatchSpawn();
        Utilities.SetStateChanged(beam, "CBeam", "m_vecEndPos");

        bucket.Add(beam);
        return beam;
    }

    private static Vector Raise(Vector v, float z) => new(v.X, v.Y, v.Z + z);

    private static void ClearBeams(List<CBeam> bucket)
    {
        foreach (var beam in bucket)
        {
            if (beam is { IsValid: true })
            {
                beam.Remove();
            }
        }
        bucket.Clear();
    }
}
