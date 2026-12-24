// Prototype Night distant land: keep Static Void’s LOD/morph, add shared coastal paint.
Shader "Prototype Night/Distant Land"
{
    Properties
    {
        _Sun ("Sun direction", Vector) = (-0.45, 0.75, 0.35, 0)
        _Ambient ("Ambient", Range(0, 1)) = 0.42
        _Fog ("Distance colour", Color) = (0.62, 0.72, 0.82, 1)
    }
    SubShader
    {
        Tags { "RenderType"="Opaque" "Queue"="Geometry+1" }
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

            struct appdata { float4 vertex : POSITION; float3 normal : NORMAL; fixed4 color : COLOR; float4 coarse : TEXCOORD0; float4 tint : TEXCOORD1; };
            struct v2f { float4 pos : SV_POSITION; float3 world : TEXCOORD0; float3 normal : TEXCOORD1; float3 color : TEXCOORD2; };
            float4 _Sun, _Fog;
            float _Ambient;

            v2f vert(appdata v)
            {
                v2f o;
                float3 color = v.color.rgb;
                StaticVoidBend(v.vertex, v.normal, color, v.coarse, v.tint);
                o.pos = UnityObjectToClipPos(v.vertex);
                o.world = mul(unity_ObjectToWorld, v.vertex).xyz;
                o.normal = UnityObjectToWorldNormal(v.normal);
                o.color = color;
                return o;
            }

            fixed4 frag(v2f i) : SV_Target
            {
                float3 normal = normalize(i.normal);
                float light = PNLight(normal,_Sun.xyz,_Ambient,1-_Ambient);
                float3 paint = PrototypeNightCoast(i.color, i.world, normal, distance(i.world, _WorldSpaceCameraPos));
                return fixed4(lerp(PNLightTint(paint * light * 1.25), PNFog(_Fog.rgb), StaticVoidHaze(i.world)), 1);
            }
            ENDCG
        }
    }
}
