// Shared by both meshes, after the far mesh has morphed to its next LOD.
// Paint in world space so a material cue does not re-start on chunk edges.
#ifndef PROTOTYPE_NIGHT_COAST
#define PROTOTYPE_NIGHT_COAST

float3 PrototypeNightCoast(float3 color, float3 world, float3 normal, float distanceToEye)
{
    // Dark, cool sand at the waterline, fading to warm dry sand inland.
    // Restrict this to sand colors so shallow water and grassy banks keep their hues.
    float sand = smoothstep(0.42, 0.65, color.r) * smoothstep(0.03, 0.17, color.r - color.b);
    float wet = 1 - smoothstep(0.10, 1.55, world.y);
    float3 sandTint = lerp(float3(1.06, 1.02, 0.94), float3(0.65, 0.73, 0.81), wet * 0.85);
    color *= lerp(float3(1, 1, 1), sandTint, sand);

    // Broken strata on exposed hillsides. A broad, oblique fold interrupts the
    // bands so two coast seeds don't look like the same layer cake.
    float steep = smoothstep(0.10, 0.47, 1 - saturate(normal.y));
    float highland = smoothstep(16, 38, world.y);
    float fold = abs(frac(dot(world.xz, float2(0.021, -0.032))) - 0.5);
    float bed = abs(frac(world.y * 0.18 + fold * 0.74) - 0.5);
    float seams = 1 - smoothstep(0.035, 0.18, bed);
    float strata = steep * highland * (1 - smoothstep(105, 245, distanceToEye));
    color *= 1 - 0.17 * seams * strata;

    // Snow stays bright on crowns; the steeper shaded faces read as blue slate
    // instead of a flat white wall. Tint only the nearly white biome colors.
    float snow = smoothstep(0.73, 0.91, min(color.r, min(color.g, color.b)));
    float exposed = snow * steep * 0.58;
    return lerp(color, color * float3(0.64, 0.77, 0.94), exposed);
}

#endif
