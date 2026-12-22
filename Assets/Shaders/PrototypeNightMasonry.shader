// Pixel-scaled mortar and worn stone for generated cubes. With By colour on (the
// towns' blocks), a block's own colour says what it is made of: a strong colour
// is timber, laid in boards; a faint one is dressed stone or cobbles; next to
// none is plaster, cloth or metal, left plain. The
// lithic pattern follows world position, so adjacent chunks agree at seams.
Shader "Prototype Night/Masonry"
{
    Properties
    {
        _Fog ("Distance colour", Color) = (0.08, 0.04, 0.10, 1)
        _FogEnd ("Distance fade by", Float) = 110
        [Toggle] _ByColour ("By colour", Float) = 0
    }
    SubShader
    {
        Tags { "RenderType"="Opaque" "Queue"="Geometry" }
        Pass
        {
            CGPROGRAM
            #pragma target 3.0
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"
            #include "Packages/com.brooswit.staticvoid/Runtime/StaticVoidLand.cginc"
            struct appdata { float4 vertex : POSITION; float3 normal : NORMAL; fixed4 color : COLOR; };
            struct v2f { float4 pos : SV_POSITION; float3 world : TEXCOORD0; float3 normal : TEXCOORD1; fixed4 color : COLOR; };
            float4 _Fog;
            float _FogEnd, _ByColour;

            v2f vert(appdata v)
            {
                v2f o;
                o.pos = UnityObjectToClipPos(v.vertex);
                o.world = mul(unity_ObjectToWorld, v.vertex).xyz;
                o.normal = UnityObjectToWorldNormal(v.normal);
                o.color = v.color;
                return o;
            }

            float stoneHash(float2 cell)
            {
                return frac(dot(frac(cell * float2(.1719,.1379)), float2(11.279, 23.671)));
            }

            fixed4 frag(v2f i) : SV_Target
            {
                float3 normal = normalize(i.normal);
                float3 a = abs(normal);
                float2 coord = a.y > .55 ? i.world.xz : (a.x > a.z ? i.world.zy : i.world.xy);
                // Quarter-cube courses, with longer overlapping bricks on walls.
                float strong = max(i.color.r, max(i.color.g, i.color.b));
                float dye = (strong - min(i.color.r, min(i.color.g, i.color.b))) / max(strong, .001);
                float boards = _ByColour * step(.3, dye), plain = _ByColour * step(dye, .1);
                float2 size = lerp(a.y > .55 ? float2(2,2) : float2(2,4), float2(.5,4), boards);
                float2 course = coord * size;
                course.x += lerp(.5 * fmod(abs(floor(course.y)), 2), .37 * floor(course.y), boards);
                float2 footprint = max(lerp(fwidth(course), fwidth(coord) * size, _ByColour), .001);
                float2 brick = floor(course);
                float2 inBrick = frac(course);
                float2 border = min(inBrick, 1-inBrick);
                float edge = min(smoothstep(.018, .018+footprint.x, border.x),
                                 smoothstep(.028, .028+footprint.y, border.y));
                edge = max(edge, plain);
                // Grain runs along a board.
                float grain = stoneHash(floor(coord*lerp(float2(16,16), float2(3,24), boards)+float2(.25,.75))) - .5;
                float nearEnough = 1-saturate(max(footprint.x,footprint.y)*4);
                float shade = .93 + .18*stoneHash(brick)*(1-plain) + .09*plain + grain*.12*nearEnough;
                float topRim = (smoothstep(.045,.08,inBrick.y)-smoothstep(.08,.14,inBrick.y)) * (1-plain);
                float lit = .58 + .46*saturate(dot(normal,normalize(float3(-.45,.75,.35))));
                float3 stone = i.color.rgb * (shade + topRim*.12*nearEnough) * lit;
                float3 grout = i.color.rgb * float3(.47,.52,.62) * lit;
                float3 finalColor = lerp(stone, lerp(grout,stone,edge), nearEnough);
                float distanceToEye = distance(i.world,_WorldSpaceCameraPos);
                float haze = _StaticVoidView > 0 ? StaticVoidHaze(i.world) : saturate(distanceToEye/_FogEnd)*.65;
                return fixed4(lerp(finalColor,_Fog.rgb,haze),1);
            }
            ENDCG
        }
    }
}
