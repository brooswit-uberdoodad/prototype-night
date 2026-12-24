// World-aligned voxel material detail; the town palette carries its material
// family without extra meshes, texture memory, or a changed collision catalog.
// Towers keep the original mortar treatment.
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
            #include "PrototypeNightDaylight.cginc"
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

            // Palette channels are multiplied together by the mesh's face
            // lighting and damage tone, so ratios (not absolute brightness)
            // distinguish the town's materials. Avoid per-chunk stochastic
            // patterns; stone courses and timber grain meet at shared seams.
            float3 townCraft(float2 uv, float3 normal, float3 color)
            {
                float peak = max(color.r, max(color.g, color.b));
                float3 hue = color / max(peak, .001);
                float saturation = 1 - min(hue.r, min(hue.g, hue.b));
                float onTop = step(.55, abs(normal.y));
                float cool = step(hue.r + .07, hue.b);
                float cloth = max(step(.44, saturation) * step(hue.g, hue.r*.58),
                                  cool * step(.40, saturation));
                float wood = (1-cool) * step(.30, saturation) * (1-cloth);
                float plaster = (1-wood) * (1-cloth) * step(saturation, .115);
                float stone = (1-wood) * (1-cloth) * (1-plaster);

                // Ember: broad staggered ashlar, Tide: narrower blue-grey
                // split-slate courses. Roads stay flatter and finer.
                float2 stoneScale = lerp(float2(2.0, 3.0), float2(3.0, 5.0), cool);
                stoneScale = lerp(stoneScale, float2(3,3), onTop);
                float2 timberScale = lerp(float2(3, .75), float2(4, .65), onTop);
                float2 scale = lerp(stoneScale, timberScale, wood);
                float2 tile = uv*scale;
                // Preserve derivatives before the row step, so the brick
                // conjunction doesn't shimmer at mid-distance.
                float2 px = max(fwidth(tile), .001);
                tile.x += .5*fmod(abs(floor(tile.y)),2)*(1-wood);
                tile.y += .37*floor(tile.x)*wood;
                float2 cell = floor(tile), f = frac(tile);
                float2 edge = min(f,1-f);
                float seam = min(smoothstep(.025,.025+px.x,edge.x),
                                 smoothstep(.033,.033+px.y,edge.y));
                float close = 1 - saturate(max(px.x,px.y)*3.5);
                float2 pixel = floor(uv*12);
                float chips = stoneHash(pixel+float2(8,3));
                float grain = stoneHash(floor(uv*float2(25,4))) - .5;
                float relief = (smoothstep(.035,.10,f.y)-smoothstep(.10,.20,f.y))*stone;
                float faceShade = .88+.21*stoneHash(cell)+close*(.09*(chips-.5)*stone+.15*grain*wood+.12*relief);
                float3 mortar = color * lerp(float3(.47,.44,.42),float3(.43,.50,.57),cool);
                float3 dressed = lerp(color*faceShade, lerp(mortar,color*faceShade,seam), close);

                // Plaster gets chalky mottling instead of false brick joints;
                // painted cloth has a woven stripe, not wood grain.
                float speck = stoneHash(floor(uv*float2(9,9)));
                float3 lime = color*(.95+.09*speck*close);
                float stripe = step(.72,frac(uv.y*6.0));
                float3 clothColor = color*(.91+close*(.08*stripe+.06*(chips-.5)));
                float3 finish = lerp(lerp(dressed,lime,plaster),clothColor,cloth);
                return PNLightTint(finish*PNLight(normal,float3(-.45,.75,.35),.64,.42));
            }

            fixed4 frag(v2f i) : SV_Target
            {
                float3 normal = normalize(i.normal);
                float3 a = abs(normal);
                float2 coord = a.y > .55 ? i.world.xz : (a.x > a.z ? i.world.zy : i.world.xy);
                if (_ByColour > .5)
                {
                    float3 craft = townCraft(coord, normal, i.color.rgb);
                    float townHaze = _StaticVoidView > 0 ? StaticVoidHaze(i.world) :
                        saturate(distance(i.world,_WorldSpaceCameraPos)/_FogEnd)*.65;
                    return fixed4(lerp(craft,PNFog(_Fog.rgb),townHaze),1);
                }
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
                float lit = PNLight(normal,float3(-.45,.75,.35),.58,.46);
                float3 stone = i.color.rgb * (shade + topRim*.12*nearEnough) * lit;
                float3 grout = i.color.rgb * float3(.47,.52,.62) * lit;
                float3 finalColor = lerp(stone, lerp(grout,stone,edge), nearEnough);
                float distanceToEye = distance(i.world,_WorldSpaceCameraPos);
                float haze = _StaticVoidView > 0 ? StaticVoidHaze(i.world) : saturate(distanceToEye/_FogEnd)*.65;
                return fixed4(lerp(PNLightTint(finalColor),PNFog(_Fog.rgb),haze),1);
            }
            ENDCG
        }
    }
}
