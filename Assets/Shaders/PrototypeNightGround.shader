// The streamed ground, made readable: the engine's height tint lit by a fixed
// low sun (so slopes and hills show), faint cell lines near the player (so
// distance and steps read), and a fade into the scene's background colour with distance (so
// near and far separate). It needs no scene lights and draws nothing else.
// Where the engine draws distant land the fade follows its view distance, so
// this ground meets PrototypeNightDistant.mat, the same light and colours.
Shader "Prototype Night/Ground"
{
    Properties
    {
        _Sun ("Sun direction", Vector) = (-0.45, 0.75, 0.35, 0)
        _Ambient ("Ambient", Range(0, 1)) = 0.42
        _Grid ("Cell line strength", Range(0, 1)) = 0.16
        _GridFade ("Cell lines fade by", Float) = 28
        _Fog ("Distance colour", Color) = (0.08, 0.04, 0.10, 1)
        _FogEnd ("Distance fade by", Float) = 110
    }
    SubShader
    {
        Tags { "RenderType"="Opaque" "Queue"="Geometry" }
        Pass
        {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma target 3.0
            #include "UnityCG.cginc"
            #include "PrototypeNightDaylight.cginc"
            #include "Packages/com.brooswit.staticvoid/Runtime/StaticVoidLand.cginc"
            #include "PrototypeNightCoast.cginc"

            struct appdata { float4 vertex : POSITION; float3 normal : NORMAL; fixed4 color : COLOR; };
            struct v2f { float4 pos : SV_POSITION; float3 world : TEXCOORD0; float3 normal : TEXCOORD1; fixed4 color : COLOR; };
            float4 _Sun, _Fog;
            float _Ambient, _Grid, _GridFade, _FogEnd;

            v2f vert(appdata v)
            {
                v2f o;
                o.pos = UnityObjectToClipPos(v.vertex);
                o.world = mul(unity_ObjectToWorld, v.vertex).xyz;
                o.normal = UnityObjectToWorldNormal(v.normal);
                o.color = v.color;
                return o;
            }

            fixed4 frag(v2f i) : SV_Target
            {
                float3 normal = normalize(i.normal);
                float light = PNLight(normal,_Sun.xyz,_Ambient,1-_Ambient);
                float dist = distance(i.world, _WorldSpaceCameraPos);
                float3 paint = i.color.rgb;
                if (_StaticVoidView > 0) paint = PrototypeNightCoast(paint, i.world, normal, dist);
                float3 c = PNLightTint(paint * light * 1.25);
                // Tiles sit on whole cells; lines run between them, on the half cells.
                float2 cell = abs(frac(i.world.xz + 0.5) - 0.5) / fwidth(i.world.xz);
                float gridLine = 1 - saturate(min(cell.x, cell.y));
                c *= 1 - _Grid * gridLine * saturate(1 - dist / _GridFade);
                c = lerp(c, PNFog(_Fog.rgb), _StaticVoidView > 0 ? StaticVoidHaze(i.world) : saturate(dist / _FogEnd) * 0.75);
                return fixed4(c, 1);
            }
            ENDCG
        }
    }
}
