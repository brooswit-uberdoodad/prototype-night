"""How each throwable, device and artifact looks: one drawing apiece, no two the same.

A drawing is the item seen from the front, top row first, one letter a voxel
(usables.py, INK). The line above it is its item id, how many voxels deep it is
at its thickest, and then:
  m        drawn as the left half with the middle column, mirrored
  t:XYZ    these letters are one voxel deep wherever they stand (blades, strings)
  d:XYZ    these are as deep as the item is, right up to their edge (blocks, hafts)
Everything else is rounded: one voxel at the rim, thicker toward the middle.
"""

SHAPES = """
# throwing_knife 3 m t:mM
.m
Mm
Mm
Mm
Mm
Mm
gG
.l
.L
.l
.g

# fan_of_knives 3 t:mM
m....m....m
Mm...m...mM
.Mm..m..mM.
..Mm.m.mM..
..gg.g.gg..
...lglgl...
....LgL....
....lll....
.....g.....

# homeward_kris 3 t:mMt
..m...
.mM...
.Mm...
..mM..
..Mm..
.mM...
.Mm...
gtttg.
..G...
..l...
..L...
..t...

# rime_shiv 3 t:bfB
...f.
..bf.
..bb.
.fbb.
.bbB.
.bbf.
..Bb.
.iIi.
..L..
..l..
..i..

# changeling_dagger 3 m t:mvV
.m
Mm
mm
Mm
gV
.l
gv
vv
Vv
vv
.v

# hunters_mark 3 m t:mMr
...m
..Mm
..rm
..Mm
..rm
..Mm
g.Gg
.gGr
...l
...l
..uu
..nu

# skipping_knife 3 t:mMa
......mm
....mmM.
..mmMa..
.mMaa...
gGa.....
.Lg.....
lL......
g.......

# red_thimble 3 m t:rRm
..m
..m
..m
.rR
rRr
rrR
RrR
ggG
.gg

# reed_dart 3 m t:mMnu
..m
..m
..x
..x
..x
..w
..x
.nx
nnx
n.x

# briar_thorn 3 t:nN
..r...
..n...
.nn...
.nN...
.nNn..
..Nnn.
.nnN..
nn.N..
...Nn.
..nN..
..NN..

# drowse_dart 3 m t:mvV
..m
..m
.zz
zVv
zvV
.zz
..w
..w
.vw
vvw
v.V

# hush_dart 3 m t:mk
...m
...i
...i
.kki
kfki
.kki
...w
...w
.k.w
kkkw
k..w

# lantern_dart 3 m t:m
..m
..i
.gg
gyo
gyy
goy
.gg
..w
..w
.uw
u.w

# long_needle 1 m t:mMiI
.m
.m
.m
.m
.m
.m
.m
.m
.M
.M
.i
.I
iI
i.
iI

# kind_dart 3 m t:mru
..m
..a
rr.
rrr
.rr
..r
..w
..w
.uw
uuw
u.u

# wasp_dart 3 m t:mz
...m
...k
...y
..ky
..yy
zzkk
zzzy
zz.k
...y
..kk
..k.
.k..

# throwing_axe 3 t:mM d:wW
.mm..w..
mMiiiw..
MmiiIW..
mMiiiwi.
.mm..W..
.....w..
.....W..
.....l..
.....L..
.....l..

# splitting_axe 5 t:mM d:wW
.mmm.w...
mMiiiwiI.
MmiiIWiiI
mMiiiwiiI
MmiiIWiiI
mMiiiwiI.
.mmm.W...
.....w...
.....l...
.....L...
.....l...
.....g...

# hook_axe 3 t:mM d:wW
.....wii..
.mmiiwIii.
mMiiIW..ii
.mMiiw...i
..mm.W..ii
.....w....
.....x....
....xWx...
.....x....
.....l....
.....l....

# shield_biter 3 t:mM d:wW
mm...w....
.mMiiwiiIi
mMiiiWiiIi
.mMiiwiii.
mMiiiW....
.mMiiw....
mm...W....
.....w....
.....r....
.....l....
.....L....

# cinder_axe 3 t:oy d:kK
.oy..k..
oyKKkk..
yoKokK..
oyKKok..
.oyKkK..
..o..k..
.....K..
.....k..
....rk..
.....R..

# gale_axe 3 t:fbt d:wW
fff.....
.bfff.w.
...bttwa
.fbtttWa
bffttTw.
...bt.W.
..ff..w.
......W.
......w.
......t.

# moon_axe 3 t:am d:vV
..aaa...
.am..av.
am....va
am....Va
am....v.
.am..aV.
..aaa.v.
......V.
......v.
......a.

# rootbound_axe 3 t:mM d:wW
.nn..w..
.mmniw.n
mMiiiWn.
MmnniwN.
mMiinW..
.mm.nw..
....nWn.
....Nw..
.....Wn.
....nw..
...N..N.

# ember_pot 7 m
...xx
...xo
..KKK
.KkkK
KKKKK
KoKKo
KKoKo
.KKoK
..kkk

# wildfire_lantern 5 m d:gG
...gg
..g..
...gg
.gggg
.gzoo
.gooy
.goyy
.gooy
.gzoo
.gGGG
gGGGG

# winter_flask 5 m
..ww
..WW
..zz
..zb
.zbb
zbfb
bbbf
bfbb
bbfb
.BbB

# fog_orb 7 m
..aaa
.afFf
affff
aFffF
gGgGg
afFff
.fffF
..Fff

# thunder_bell 7 m
...gg
...g.
...gg
..ggG
.ggyG
.gyyg
.gggy
.gGyy
gGGGG
....I
....I

# jar_of_wind 5 m
..xxx
..WWW
..zzz
.zffz
zftzz
zztff
zzzft
zfftt
zTttz
.zzzz

# gathering_star 5 m t:v
.....v
.....v
....vV
...vVa
vvvVaa
.vVaay
..vVaa
..vVVa
.vV.vV
.v....

# clinging_ember 5 m
r...r
.r.rR
..rRo
rrRoy
..Royy
rrRoy
..rRo
.r.rR
r...r

# hopping_pot 7 m d:i
....x
...kk
..kKK
.kKKo
kKKoK
kgggg
.kKKo
..kKK
.i.kk
i.i..
.i...
i.i..

# scatter_pod 5 m
.....n
....nN
..n.nn
.nyn.N
.nynny
..n.ny
.nn.nn
nyn..n
nynnnN
.n..nN
.....w

# mercy_censer 5 m t:x
....x
...x.
...x.
..x..
..aaa
.aAyA
aaaaa
rAyAr
rraaa
.rrAr
..raa

# dull_glass 5 m
..Ka.
.Kzz
KzZz
KzzZ
KZzz
KzZz
.Kzz
..KK
...K
..Ka

# watch_candle 5 m d:uU
....y
...oy
....o
....k
..uuu
..uUu
.uuuu
..uuU
..uUu
..uuu
gGGGG
.gggg

# singing_top 7 m
.....w
.....W
..rrrr
.ryyyy
rrrrrr
nyynny
.nnnnn
..rrrr
...www
....WW
.....I

# snapper 3 m d:iI
i.i.i.
iiiiii
iI....
i...KK
iI..Kg
i...KK
iI....
iiIiIi
.i.i.i

# snare_vine 3 d:n
..nnnnn...
.nN...nn..
nN.r...Nn.
n.......nn
nN......Nn
.nn...rnN.
..nnnnnn..
.N..n.....
n...nn....
....Nn....

# ember_rune 3 m d:Kq
..qqqq
.qKKKK
qKoKKo
qKKoKo
qKKKoo
qoooyy
qKKKoo
qKKoKo
.qKKKo
..qqqq

# rime_rune 3 m d:Kq
.qqqqq
qKKKbb
qKbKKb
qKKbKb
qbKKbf
qKbbff
qbKKbf
qKKbKb
qKbKKb
qqqqqb

# spring_plate 5 m d:wWiI
wwwwww
WiWWWW
wwwwww
..I...
...III
.III..
...III
.III..
wwwwww
WWiWWW

# leaping_plate 5 m d:wWnN
...nnn
..nyyy
wwwnnn
WgWWWW
wwwwww
.I.I..
I.I.II
.I.I..
wwwwww
WWgWWW

# chime_thread 3 t:xg
w.........w
Wxxx...xxxW
w..gxxxg..w
W..g.g.g..W
w.gGg.gGg.w
W...gGg...W
w....G....w
W.........W

# fog_pod 5 m
....N
...nn
..nNn
.nfff
nnFff
nfffF
nNfFf
.nnff
..nNn
f..nn
.f..f

# bramble_seed 5 m
N....N
.N..NN
..NwwW
NNwWww
.wwwNw
NwWwww
.wwNwW
NNWwww
..NwWw
.N..NN
N....N

# tar_slick 5 m
..xxx
..kkk
...kK
..kkk
.kkKk
kkkkk
kgggg
kkKkk
.kkkk
.k..k
kk..k

# sleeping_bell 5 m d:K
....g
..ggg
.gGgg
.gggG
.gGkk
ggggg
.gGgg
....I
KKKKK
qKqKK

# tell_tale_rune 3 m d:Kq
...qqq
..qKKK
.qKKyy
qKyyKK
qyKKkk
qyKKkr
qKyyKK
.qKKyy
.qKKKK
..qqqq

# stinger_post 5 m d:wW
....m
..k.i
.kkki
yyyyy
kkkky
.yyyy
..k.w
....W
....w
...wW
..w.w
.W..W

# shelter_stone 5 m d:Kq
....q
...qK
..qKK
.qKtt
.KtKK
qKtKt
KKtKt
qKtKK
KKKtt
qKKKt
KqKqK

# phoenix_feather 3 t:royR
......yo.
.....yoo.
...yyoor.
..yooorr.
..ooyrr..
.yorooRr.
.ooyrrR..
.oryrR...
..ryRr...
...yR....
...gG....
....g....
.....g...

# last_candle 3 m t:g
....g
...g.
..g..
.g...
g...y
.g..o
..g.k
..guu
...uU
...uu
..ggg
...rr

# glass_heart 5 m
...g.
..g..
.g...
.zz.g
zfzzg
zfzzz
zzzbz
.zzzb
..zbz
...zz
....z

# moss_belt 3 d:lL
...ggggg.....
...gNnNg.....
lllgn.nglllll
LnLgN.NgLLnLL
nlngn.nglnnnl
.n.gNnNg..n..
.N.ggggg..N..

# red_garnet_ring 3 m d:gG
..rr
.rRr
.grr
..gg
.gG.
gG..
g...
gG..
.gGg
..gg

# menders_gloves 5
.l.l.l...
.l.l.l...
.lululu..
.llllll.l
.lrrlrl.l
.lrrrrlll
.llrrrll.
..llrll..
..uuuuu..
..lllll..
..uuuuu..

# ironbark_sash 5 d:wW
wWw..WwW..wWw
WwWwWwwwWwWwW
wWwlWwWwWlwWw
WwWwWwwwWwWwW
wWw..WwW..WwW
......x......
.....xxx.....
.....x.x.....

# sand_locket 5 m t:g
...g
..g.
.g..
gg.g
ggGG
.zxx
..zx
...x
..zx
.zxx
gxxx
ggGG

# clear_water_ring 3 m d:aA
....b
...bb
..bbf
..bfb
..Bbb
..aaa
.aA..
aA...
a....
aA...
.aAaa
..aaa

# thorn_girdle 3 d:lL
.u...u.u...u.
.uu.uu.uu.uu.
lllllgggllllL
LlLlLg.gLlLlL
lllllgggllllL
.uu.uu.uu.uu.
.u...u.u...u.

# storm_medal 3 m
.BBBB
..BBB
...BB
...gg
..gyy
.gByB
gByyy
gBByy
gBByB
.gyBB
..ggg

# hoarfrost_ring 3 m d:aA
b....
bb..b
.fb.b
..bfb
.aaff
aA.aa
a....
A....
a....
aA...
.aaAa
b.baa

# cutpurse_ring 3 m d:kK
..kkk
.kVvV
.kvkv
.kkVk
..kkk
.k...
k....
K....
k....
.k...
..Kkk

# fencers_gloves 3
..u.u.u..
..u.u.u..
.uuuuuu..
.uuuuuu.u
.uuauuuuu
.uuuauuu.
..uuuau..
..rrrrr..
.aarrraa.
.arrrrra.
aarrrrraa

# boar_grips 5
.u.....u.
uu.....uu
u.llllll.
.lwlwlwl.
.lwlwlwl.
.lllllll.
.lLLLLLll
..lllll.l
..iIiIi..
..iIiIi..

# grudge_coin 3 m t:x
..x..
..x..
.x...
..GGG
.Gggg
Ggrgr
GgggR
Ggggg
Gggrr
.Grgg
..GGG

# first_bite_ring 3 m d:gG
.u...
.uu.u
..u.u
.gggg
gG.u.
g....
G....
g....
gG.u.
.ggGg
...gg

# fletchers_tab 3
...lll...
..lllll..
.llLlLll.
.llLlLll.
.llLlLll.
.llllgll.
..lllll..
...l.l...
..ll.x...
.x...x...
.nn..nn..

# jugglers_gloves 3
.r..y..n.
r.r...n.n
.r.b.b.n.
.b.b.b.b.
.b.b.b.b.
.bbbbbbb.
bbbyybbb.
.bbyybbb.
..bbbbb..
..yryry..
..ryryr..

# tinkers_bandolier 3 d:lL
llL.......
gillL.....
.Lgill....
..KLgil...
..KKLgill.
...KoLgilL
....KKLgil
......Kllg
.......KlL
........gG

# echo_ring 3 m d:vV
...v
..v.
.v.v
.vv.
..aa
.aA.
aA..
a...
aA..
.aAa
...a

# duelists_knot 3 t:aA
..r...r..
.r.r.r.r.
.r..r..r.
..rr.rr..
.r..r..r.
..rrrrr..
....r....
m...R...m
.m.r.r.m.
..mr.rm..
..gmRmg..
.g..r..g.

# rams_horn_ring 3 m d:gG
.uuu.
uU.uu
u.u.U
uU.uu
.uu.g
.gG..
gG...
g....
gG...
.gGgg
...gG

# falcon_eye 5 m t:g
.g....
..g...
...gg.
....ww
..wwww
wwWggg
.wgyyk
..wgyk
...wgg
.w..ww
..w..W

# spark_ring 3 d:iI
.....y..
...yy...
..yyyy..
....yy..
...y....
..iiiI..
.iI..iI.
.i....i.
.I....I.
.iI..iI.
..IiiI..

# kite_belt 3 d:lL
......b......
.....bfb.....
....bffrb....
lllbffrrrblll
LLLLbfrrbLLLL
lllllbrblllll
......b......
.......x.....
......rx.....
.......xb....

# cat_charm 3 m t:x
..x..
.x...
k..x.
kk..k
kkkkk
kykkk
kkkku
.kkkk
..rry
.kkkk
.kkkk

# swift_ring 3 d:aA
t........
tt.......
Ttta.....
.TttaaA..
..TaA..aA
...a....a
...A....A
...a....a
...aA..aA
....aAAa.

# couriers_sash 3
rrr.......
.rRr......
..rRr.....
...rRr....
...lllll..
..lLLLLLl.
..llgglll.
..lllllll.
....rRr...
.....rRr..
......ryy.

# climbers_gloves 3 t:iI
.i.i.i...
.iiiii...
.x.x.x...
.x.x.x...
.xXxXxx..
.xXXXXx.x
.xxXXxxxx
.xXXXxx..
..kkkkk..
..xxxxx..

# grasshopper_charm 3 t:gx
....g....
...g.g...
....g....
.n.....n.
..nn.nn..
n.nnynn..
.nnnnnnn.
..NnnnN.n
.n.nnn.n.
n..NnN..n
....n....

# eel_belt 5 d:B
.BBB......BB.
BBtBB....BBtB
Bt.BBB..BBt.B
Bt..BtBBBt..B
BB...BttB..BB
.BB......yBB.
..BB....BBB..
...BBggBB....
.....gg......

# anchor_gauntlets 5
.i.i.i...
.iiiii...
.iIiIi...
.iiiiii.i
.iigiii.i
.igggiiii
.iigiii..
.gigig...
.igggi...
iiIIIii..
iiiiiii..

# captains_pin 3 m
....y
...gy
.g.gg
.gggy
gGggg
.gBBB
..BaB
...BB
..r.B
..rr.
..r.r

# oath_knot 3 t:u
.xx...rr.
x..x.r..r
x...x...r
x..r.x..r
.xr...xr.
.rx...rx.
r..x.r..x
r...x...x
.rr.g.xx.
...ggg...
...x.r...

# shared_cup_ring 3 m d:gG
grrrg
.grrr
..ggg
...gG
..ggg
.gG..
gG...
g....
gG...
.gGgg
...gG

# quarry_gloves 5
.K.K.K...
.K.K.K...
.qKqKq...
.KqKqKK.K
.qKKKqK.K
.KKqKKKKq
.KqKqKKK.
..lllll..
..KqKqK..
..lllll..

# peddlers_belt 5 d:l
lllllllllllll
LgLLgLLLLgLgL
lllllllllllll
.w..W...w..i.
.zz.rrr.l.iii
zrz.rRr.lliyi
zrz.rrr.lliii
zzz......l...

# lamplighters_ring 5 m d:kK
...k
..kk
.kyy
.kyo
.koy
.kyy
..kk
.kK.
kK..
k...
kK..
.kKk

# quiet_bell 3 m t:x
..x..
.x..x
.x...
..aaa
..aAa
.aaaA
.aaaa
aAAAA
.vvvv
...vV
..v.v
.v...

# second_wind_belt 3 d:lL
..fff...bbb..
.f...f.b...b.
.f.ff...bb.b.
..f.......b..
lllllgggllllL
LLLLLg.gLLLLL
lllllgggllllL
.t.t.t.t.t.t.

# beachcombers_gloves 3
.x.x.x...
.x.x.x...
.xxxxxx..
.xttxxx.x
.xtTtxxxx
.xxtTtx..
..xxtxx..
..uUuUu..
..xxxxx..
.b.b.b.b.
"""


def drawings():
    """Each drawing as {id: (rows, deep, thin letters, block letters)}."""
    out = {}
    for block in SHAPES.strip().split('\n\n'):
        head, *rows = block.split('\n')
        _, item, deep, *flags = head.split()
        assert item not in out, f'{item} is drawn twice'
        if 'm' in flags:
            w = max(map(len, rows))
            rows = [r.rjust(w, '.') for r in rows]
            rows = [r + r[-2::-1] for r in rows]
        w = max(map(len, rows))
        rows = [r.ljust(w, '.') for r in rows]
        letters = {f[0]: f[2:] for f in flags if ':' in f}
        out[item] = (rows, int(deep), letters.get('t', ''), letters.get('d', ''))
    return out
