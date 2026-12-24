// The tile pieces drawn by PrototypeNightLandmarks: their catalog colour with
// the per-face shading baked into the mesh, fading into the sky colour with
// distance like the ground. Both sides draw, so a thin piece never vanishes.
Shader "Prototype Night/Landmarks"
{
    Properties
    {
        _Fog ("Distance colour", Color) = (0.08, 0.04, 0.10, 1)
        _FogEnd ("Distance fade by", Float) = 110
    }
    SubShader
    {
        Tags { "RenderType"="Opaque" "Queue"="Geometry" }
        Cull Off
        Pass
        {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"
            #include "PrototypeNightDaylight.cginc"
            #include "Packages/com.brooswit.staticvoid/Runtime/StaticVoidLand.cginc"

            struct appdata { float4 vertex : POSITION; fixed4 color : COLOR; };
            struct v2f { float4 pos : SV_POSITION; float3 world : TEXCOORD0; fixed4 color : COLOR; };
            float4 _Fog;
            float _FogEnd;

            v2f vert(appdata v)
            {
                v2f o;
                o.pos = UnityObjectToClipPos(v.vertex);
                o.world = mul(unity_ObjectToWorld, v.vertex).xyz;
                o.color = v.color;
                return o;
            }

            fixed4 frag(v2f i) : SV_Target
            {
                float dist = distance(i.world, _WorldSpaceCameraPos);
                float haze = _StaticVoidView > 0 ? StaticVoidHaze(i.world) : saturate(dist / _FogEnd) * 0.6;
                return fixed4(lerp(PNBakedLight(i.color.rgb), PNFog(_Fog.rgb), haze), 1);
            }
            ENDCG
        }
    }
}
