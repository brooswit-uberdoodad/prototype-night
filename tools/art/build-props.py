"""Build centered, unit-scale visual boxes for every non-cube landmark tile.
Gameplay uses PrototypeNightTiles.json, not these paint and mesh recipes.
"""
from pathlib import Path
import json
import sys

P = {
    'stone':'#737d89','joint':'#3d485a','dark':'#535e71','light':'#9ba7ad',
    'moss':'#566d54','leaf':'#465d55','leafshade':'#30454b','newleaf':'#779276',
    'trunk':'#65504c','bark':'#3c3540','wood':'#927256','wooddark':'#594443',
    'woodlight':'#bb956a','metal':'#7c8b99','bronze':'#b98757','rim':'#4a4555',
    'coal':'#603c49','flame':'#ed724b','amber':'#ffc26f','core':'#fff1ac',
    'canvas':'#a58a74','tentshade':'#756979','tentlight':'#d5b69a','thread':'#e4c79b',
    'brick':'#836879','brickshade':'#5b4e68','mortar':'#48465c',
    'signal':'#4e7481','signalshade':'#344d64','tilemarble':'#a4aaa0',
    # Ember's and Tide's dyes: the same colours as their people's coats (tools/characters/build.py).
    'ember':'#c24a2e','embershade':'#8a2c2a','emberlight':'#f08a4a',
    'tide':'#2f68cc','tideshade':'#25407f','tidelight':'#7fb2f2',
}
designs = []
def prop(id_, name):
    boxes=[]
    designs.append({'id':id_, 'name':name, 'boxes':boxes})
    def put(paint,w,d,y,h,x=0,z=0):
        assert min(w,d,h)>0
        boxes.append({'x':x,'z':z,'width':w,'depth':d,'base':y,'height':h,'rgb':int(P[paint][1:],16)})
    return put

def masonry(id_, tiers):
    put=prop(id_, 'quarried wall '+str(tiers))
    put('mortar',2.92,1.92,-1,tiers+0.48)
    for row in range(3*tiers+3):
        y=-1+row/3
        shift=.33 if row%2 else 0
        for n in range(6):
            x0=max(-1.49,-1.80+shift+n*.60)
            x1=min(1.49,-1.80+shift+n*.60+.565)
            if x1-x0>.075:
                put(('stone','brick','dark','light')[(row*5+n*7+tiers)%4],x1-x0,2.00,y+.023,.288,(x0+x1)/2)
    put('dark',3.22,2.20,tiers-.02,.13)
    put('stone',3.40,2.40,tiers+.11,.12)
    put('light',3.23,2.25,tiers+.23,.19)
    for x in (-1.1,.57): put('moss',.34,.09,tiers+.19,.16,x,1.15)

for i,h in ((101,1),(102,2),(103,3)): masonry(i,h)

put=prop(20,'crooked field pine')
put('bark',.42,.42,-1,3.06)
put('trunk',.18,.44,-.9,2.87,-.066)
put('wood',.05,.443,-.55,1.35,.08)
put('bark',.56,.51,-.97,.20,-.04,.02)
for n,(w,d,y,h,x,z) in enumerate([(1.82,1.64,1.77,.52,.03,0),(2.02,1.90,2.18,.40,0,.02),(1.58,1.57,2.58,.60,-.13,.10),(1.13,1.16,3.14,.47,.03,.08),(.52,.60,3.60,.39,.05,.12)]):
    put('leafshade' if n%3==0 else 'leaf',w,d,y,h,x,z)
    put('newleaf',w*.35,d*.68,y+h-.10,.13,x-w*.16,z+d*.09)
put('moss',.43,.48,2.52,.26,.70,.30)

put=prop(21,'wild berries')
put('bark',.15,.18,-1,.82)
for x,z,w,y,h in ((-.29,.05,.73,-.48,.54),(.25,-.17,.67,-.56,.67),(.02,.34,.72,-.38,.69),(-.08,-.04,.76,.10,.58)):
    put('leafshade',w,.71,y,h,x,z)
    put('leaf',w*.85,.66,y+.30,h*.42,x,z)
    put('newleaf',w*.56,.50,y+h-.10,.14,x-.04,z+.04)
for x,y,z in ((-.43,.16,.37),(.28,.11,.31),(.11,.42,.30),(-.27,.29,-.42)):
    put('brick',.10,.10,y,.10,x,z)
    put('flame',.05,.05,y+.03,.05,x-.02,z+.04)

# A town's gold mine (server/world.json towns.gold.mine): a broken mound with a
# timbered mouth on every side, so whoever comes finds it open, and veins that
# catch the eye from the road.
put=prop(22,'gold mine')
put('joint',2.96,2.96,-1,2.30)
for y,w,d,x,z,col in ((-1,3,2.5,0,.1,'dark'),(-1,2.5,3,.1,0,'dark'),(.55,2.62,2.70,-.05,.04,'stone'),(1.24,2.70,2.40,.04,-.05,'dark'),(1.75,2.05,2.10,-.12,.08,'stone'),(2.22,1.30,1.45,.10,-.06,'light')):
    put(col,w,d,y,.72 if y>0 else 1.60,x,z)
for x,z,h in ((-1.18,1.16,.72),(1.20,-1.12,.86),(1.12,1.20,.46),(-1.16,-1.20,.58)): put('stone',.58,.60,-.99,1+h,x,z)
for side in (-1,1):
    for a,b in ((0,side),(side,0)):
        across=lambda n,t,y,h,off=0,out=1.44,col='wooddark': put(col,*((n,t) if a==0 else (t,n)),y,h,a*out+(off if a==0 else 0),b*out+(0 if a==0 else off))
        across(.92,.14,-1,1.98,col='bark')
        across(.17,.24,-1,2.10,-.52); across(.17,.24,-1,2.10,.52)
        across(1.40,.26,1.04,.20,col='wood')
        across(.16,.10,.10,.20,.92,1.49,'amber'); across(.11,.10,.62,.13,-.86,1.49,'flame'); across(.20,.12,-.16,.14,-.96,1.47,'amber')
put('moss',.62,.44,2.40,.12,-.52,.34)
for x,z,y in ((.42,.30,2.94),(-.18,-.46,2.90),(-.80,.62,2.42)): put('amber',.20,.18,y,.13,x,z)

put=prop(30,'wayfarer wreck')
put('bark',5.86,1.96,-1,.55)
for k in range(5):
    put('wooddark' if k%2 else 'wood',5.93-.18*k,.35,-.56,.20,z=-.78+.39*k)
for x in (-2.59,-1.43,.35,1.92):
    put('rim',.13,1.98,-.76,.48,x)
put('wooddark',.30,.30,-.37,3.31)
put('woodlight',.12,.12,.25,1.13,.03,.095)
put('tentshade',1.19,.12,1.82,.80,.56,.24)
put('canvas',.68,.13,1.84,.79,.39,.242)
put('thread',.48,.14,2.47,.12,.31,.24)

put=prop(40,'weathered marker')
put('dark',.96,.96,-1,.37)
put('stone',.70,.67,-.68,.96)
put('light',.61,.59,.22,.20)
put('signalshade',.40,.06,-.44,.51,z=.347)
put('bronze',.09,.08,-.31,.25,z=.386)
put('bronze',.23,.08,-.21,.08,z=.387)
put('moss',.25,.13,-.80,.12,-.27,.41)

put=prop(200,'keep pier')
put('joint',.98,.98,-1,4.32)
for y,w,d,col in ((-1,1,1,'dark'),(-.67,.98,.98,'stone'),(.05,1,1,'light'),(.78,1,1,'stone'),(1.49,.98,1,'dark'),(2.21,1,.98,'stone'),(2.91,1.16,1.16,'dark'),(3.10,1.20,1.20,'light')):
    put(col,w,d,y,.65 if y<2.9 else .24)
put('bronze',.24,.07,1.02,.41,z=.519)
put('signal',.12,.08,1.11,.22,z=.547)

put=prop(201,'keep wall')
put('joint',.95,.97,-1,3.50)
for row in range(7):
    y=-1+row*.493
    for side in (-1,1):
        put(('stone','dark','brickshade')[(row+side)%3],.45,.996,y+.026,.445,side*(.254 if row%2 else .229))
put('light',1,1,2.31,.18)
put('moss',.32,.042,-.59,.22,-.24,.49)

put=prop(202,'bronze brazier')
put('rim',.48,.48,-1,.23)
put('metal',.24,.22,-.78,1.08)
put('bronze',.40,.39,.18,.16)
put('rim',.68,.67,.33,.31)
put('bronze',.70,.70,.56,.11)
put('coal',.56,.54,.65,.13)
for x,z,h in ((-.16,.08,.16),(.17,.13,.18),(.04,-.13,.23)):
    put('flame',.18,.17,.71,h,x,z)
put('amber',.21,.21,.73,.24)
put('core',.12,.13,.79,.17)

put=prop(203,'iron-bound crate')
put('wooddark',.91,.91,-1,1.91)
for i in range(4):
    put('wood' if i%2 else 'woodlight',.205,.927,-.9,1.7,-.34+i*.226)
for y in (-.87,.56): put('rim',.95,.95,y,.16)
for x in (-.31,.31):
    put('bronze',.065,.045,-.82,.07,x,.48)
    put('bronze',.065,.045,.60,.07,x,.48)
put('light',.24,.045,.33,.19,0,.48)
put('signalshade',.066,.052,.39,.064,0,.508)

def tent(id_, name, cloth, shade, light):
    put=prop(id_, name)
    for i in range(6):
        put(cloth if i%2 else shade,3.0-i*.32,1.97-i*.18,-.99+i*.36,.40)
        put('thread',.06,1.99-i*.18,-.95+i*.36,.26,-.37)
        put(light,.06,1.99-i*.18,-.95+i*.36,.26,.63)
    put(light,1.40,.95,1.20,.74)
    put(shade,.53,.041,-.82,1.14,0,.989)
    put('thread',.062,.042,-.80,1.17,-.30,.989)
    put('wooddark',.11,.11,-.98,.48,-1.43,1.02)
    put('wooddark',.11,.11,-.98,.48,1.43,1.02)

tent(204,'stitched expedition tent','canvas','tentshade','tentlight')

put=prop(205,'camp fire')
put('dark',.82,.81,-1,.25)
put('stone',.16,.67,-.88,.18,-.31)
put('stone',.16,.67,-.88,.18,.31)
put('stone',.48,.14,-.87,.16,0,-.31)
put('light',.48,.14,-.87,.16,0,.31)
put('wooddark',.68,.17,-.73,.18)
put('wood',.17,.63,-.61,.15)
put('coal',.51,.49,-.51,.19)
for x,z,h in ((-.16,.06,.50),(.15,-.06,.62),(.04,.15,.76),(-.05,-.13,.67)):
    put('flame',.18,.17,-.36,h,x,z)
put('amber',.23,.21,-.30,.92)
put('core',.13,.12,-.32,.58)
put('amber',.10,.11,.48,.21,.03,.02)

# From before the towns, when Ember and Tide were camps (no world places these
# now): the expedition tent in each camp's dye, and a tall banner that
# shows over the tents from every side: ember's striped upright, tide's across, so
# they differ by more than colour.
def banner(id_, name, cloth, shade, light):
    put=prop(id_, name)
    put('stone',.44,.44,-1,1.09)
    put('wooddark',.13,.13,-.95,4.95)
    put('bronze',.20,.20,3.98,.14)
    for w,d in ((1.16,.10),(.10,1.16)):
        put('wood',w,d,3.72,.10)
        put(cloth,w*.86 if w>1 else .07,d*.86 if d>1 else .07,2.02,1.70)
        put(shade,w*.86 if w>1 else .075,d*.86 if d>1 else .075,1.86,.16)
        put(light,w*.87 if w>1 else .08,d*.87 if d>1 else .08,3.50,.13)
    return put

tent(206,'ember camp tent','ember','embershade','emberlight')
put=banner(207,'ember camp banner','ember','embershade','emberlight')
for a in (-.30,.30):
    put('core',.15,.10,2.02,1.48,a,0)
    put('core',.10,.15,2.02,1.48,0,a)
tent(208,'tide camp tent','tide','tideshade','tidelight')
put=banner(209,'tide camp banner','tide','tideshade','tidelight')
for y in (2.30,2.78):
    put('core',1.02,.10,y,.20)
    put('core',.10,1.02,y,.20)

# Resource deposits: visual overlays only. Keep the exact gameplay tiles,
# centered within one cell; the buried stem meets terrain even on slopes.
P.update({
    'slate':'#59636c','slateblue':'#788690','slatepale':'#b8bcbc',
    'slatedark':'#3e4754','lichen':'#71806b','orebase':'#493d3a',
    'orerust':'#9a5a3c','orecopper':'#bf8760','orebright':'#e4b68c',
    'gemdeep':'#2f687b','gemmid':'#49b0a5','gemface':'#82d9d1',
    'gemtip':'#c5eee1','berrybase':'#772744','berryripe':'#c13950',
    'berryshine':'#ec7180','leafgold':'#8ba05c','leafmid':'#526e3e',
    'leafdark':'#344d36',
})

put=prop(760,'stratified granite outcrop')
put('slatedark',1,1,-1,1.22)
# Asymmetric broken slabs, with pale fracture planes and lichen.
for paint,w,d,y,h,x,z in [
    ('slate',.86,.84,.18,.37,-.05,.03),
    ('slateblue',.70,.61,.49,.29,-.12,.02),
    ('slatepale',.53,.49,.76,.09,-.15,.03),
    ('slate',.46,.44,.85,.27,-.16,.02),
    ('slateblue',.29,.31,1.12,.08,-.18,.03),
    ('slateblue',.36,.44,.23,.34,.28,-.19),
    ('slatedark',.30,.36,.57,.11,.25,-.19),
    ('slatepale',.26,.29,.68,.12,.23,-.18),
    ('slate',.20,.32,.23,.20,.32,.25),
    ('lichen',.25,.04,.38,.15,-.17,.45),
    ('lichen',.14,.17,.71,.05,-.34,.21),
    ('slatepale',.25,.035,.48,.07,.08,.44),
    ('slatepale',.04,.26,.36,.08,-.47,.07),
]: put(paint,w,d,y,h,x,z)

put=prop(761,'rust-veined iron ore')
put('orebase',1,1,-1,1.24)
put('slatedark',.88,.87,.22,.44,.01,0)
put('orebase',.67,.74,.62,.34,.11,-.04)
put('slate',.48,.49,.95,.20,.13,-.04)
put('orerust',.29,.30,1.15,.13,.13,-.04)
# Rusty ore seams cross exposed dark host rock; chunky inclusions read at range.
for x,z,w,d,y,h in [
    (-.29,.41,.25,.10,.28,.16),(-.10,.43,.21,.10,.40,.15),
    (.08,.40,.20,.13,.52,.14),(.27,.33,.20,.11,.60,.20),
    (.40,-.17,.12,.28,.31,.17),(.43,.03,.10,.19,.48,.17),
    (-.39,-.24,.16,.23,.27,.19),(-.30,-.33,.22,.13,.48,.13),
    (.03,-.44,.25,.10,.39,.16),(.20,-.40,.20,.10,.56,.15),
    (.03,.09,.23,.22,.94,.16),
]:
    put('orerust',w,d,y,h,x,z)
    put('orecopper',w*.60,d*.68,y+h-.045,.075,x,z)
    put('orebright',w*.32,d*.38,y+h+.025,.035,x,z)

put=prop(762,'sea-glass crystal geode')
put('slatedark',1,1,-1,1.17)
put('slate',.91,.90,.15,.20)
put('gemdeep',.73,.73,.30,.12,-.02,.02)
# Four distinct tapered crystal points, broad bases and bright split facets.
for x,z,w,height in [(-.18,.06,.35,.68),(.23,-.16,.26,.50),(.05,.31,.23,.36),(-.30,-.28,.17,.26)]:
    y=.40
    put('gemdeep',w,w,y,height*.28,x,z)
    put('gemmid',w*.86,w*.86,y+height*.20,height*.48,x,z)
    put('gemface',w*.39,w*.88,y+height*.25,height*.40,x+w*.22,z)
    put('gemface',w*.65,w*.65,y+height*.62,height*.20,x,z)
    put('gemtip',w*.35,w*.35,y+height*.80,height*.20,x,z)
for x,z in ((-.39,.35),(.36,.25),(.32,-.36)):
    put('gemmid',.12,.12,.31,.10,x,z)

put=prop(763,'wild scarlet berry thicket')
put('leafdark',1,1,-1,1.09)
# Branches rise into individually readable foliage clusters.
for x,z,w,d,y,h in [
    (-.24,-.12,.43,.40,.06,.51),(.23,-.19,.46,.42,.09,.51),
    (-.19,.25,.48,.43,.14,.53),(.24,.25,.46,.42,.10,.45),
    (-.04,-.03,.48,.48,.31,.59),
]:
    put('bark',.07,.07,-.01,y+.25,x,z)
    put('leafdark',w,d,y,h*.61,x,z)
    put('leafmid',w*.85,d*.86,y+h*.24,h*.58,x,z)
    put('leafgold',w*.50,d*.60,y+h*.71,h*.29,x-.03,z+.01)
for x,z,y in [(-.32,.43,.40),(-.14,.44,.49),(.21,.44,.30),
              (.35,.34,.46),(.45,-.17,.32),(-.43,-.10,.30),
              (-.23,-.42,.45),(.12,-.42,.52),(.02,.18,.70),
              (-.18,.14,.59),(.14,-.02,.84)]:
    put('berrybase',.13,.13,y,.12,x,z)
    put('berryripe',.10,.10,y+.025,.105,x+.014,z+.014)
    put('berryshine',.045,.045,y+.095,.035,x+.025,z+.025)

out=Path(__file__).resolve().parents[2]/'Assets/Resources/PrototypeNightPropArt.json'
rendered='{\n  "props": [\n'+',\n'.join(
    '    '+json.dumps(d,separators=(',',':')) for d in designs)+'\n  ]\n}\n'
if '--check' in sys.argv:
    assert out.read_text()==rendered, 'regenerate the prop art'
else:
    out.write_text(rendered)
print(f'PASS {len(designs)} voxel landmark recipes, {sum(len(d["boxes"]) for d in designs)} boxes')
