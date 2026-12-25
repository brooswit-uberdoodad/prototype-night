Shader "Prototype Night/Sky"
{
    SubShader
    {
        Tags { "Queue"="Background" "RenderType"="Background" "PreviewType"="Skybox" }
        Cull Off ZWrite Off
        Pass
        {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma target 3.0
            #include "UnityCG.cginc"
            #include "PrototypeNightDaylight.cginc"
            struct v2f { float4 pos : SV_POSITION; float3 dir : TEXCOORD0; };
            v2f vert(float4 vertex : POSITION)
            {
                v2f o; o.pos = UnityObjectToClipPos(vertex); o.dir = vertex.xyz; return o;
            }
            float PNStarHash(float3 p) { return frac(sin(dot(p,float3(127.1,311.7,74.7)))*43758.5453); }
            fixed4 frag(v2f i) : SV_Target
            {
                float3 dir = normalize(i.dir);
                float elevation = saturate(dir.y);
                // Distant terrain fog exactly matches the horizon; no hard seam.
                float3 sky = lerp(_PNHorizon.rgb,_PNZenith.rgb,smoothstep(0,1,pow(elevation,.65)));
                float sunDot = dot(dir,_PNSunDir.xyz), moonDot = -sunDot;
                float sunVisibility = smoothstep(-.045,.06,_PNSunDir.y);
                float moonVisibility = smoothstep(-.045,.06,-_PNSunDir.y);
                float glow = pow(saturate(sunDot),14)*sunVisibility;
                sky += float3(.23,.12,.045) * glow * (1-saturate(_PNSunDir.y));
                float disc = smoothstep(.9992,.99955,sunDot)*sunVisibility;
                sky = lerp(sky,float3(1,.89,.66),disc);
                float moon = smoothstep(.9989,.99925,moonDot)*moonVisibility;
                sky = lerp(sky,float3(.73,.83,.98),moon*.88);
                // Fixed sparse stars in the sky's direction, not screen-space or per-frame random.
                float3 cluster = dir*155;
                float h = PNStarHash(floor(cluster));
                float star = step(.997,h)*(1-smoothstep(.10,.39,length(frac(cluster)-.5)));
                sky += star * _PNLighting.w * smoothstep(.04,.35,elevation) * .55;
                return fixed4(sky,1);
            }
            ENDCG
        }
    }
}
