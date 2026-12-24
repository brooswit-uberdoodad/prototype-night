#ifndef PROTOTYPE_NIGHT_DAYLIGHT
#define PROTOTYPE_NIGHT_DAYLIGHT
// Camera-scoped globals. Every existing material retains its original look when not in the world camera.
float _PNDayEnabled;
float4 _PNHorizon, _PNZenith, _PNTint, _PNSunDir, _PNLighting;
float3 PNFog(float3 original) { return lerp(original,_PNHorizon.rgb,_PNDayEnabled); }
float3 PNLightTint(float3 color) { return color * lerp(float3(1,1,1),_PNTint.rgb,_PNDayEnabled); }
float PNLight(float3 normal, float3 oldSun, float oldAmbient, float oldStrength)
{
    float prior = oldAmbient + oldStrength * saturate(dot(normal,normalize(oldSun)));
    // Opposite directional moonlight keeps night forms readable without changing gameplay sight.
    float dotSun = dot(normal,_PNSunDir.xyz);
    float dynamicLight = _PNLighting.x + _PNLighting.y * saturate(dotSun) + _PNLighting.z * saturate(-dotSun);
    return lerp(prior,dynamicLight,_PNDayEnabled);
}
float3 PNBakedLight(float3 color)
{
    // Landmark and character meshes have their face contrast baked in; preserve it rather than doubling shadows.
    float exposure = saturate(_PNLighting.x + _PNLighting.y * .8 + _PNLighting.z * .6);
    return PNLightTint(color) * lerp(1,exposure,_PNDayEnabled);
}
#endif
