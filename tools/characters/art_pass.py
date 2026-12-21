"""Hand-painted Dusk Expedition palette and detail plates, in voxel coordinates.

No rig, pivot, socket, hitbox, animation, or item definition lives here. The
source model's voxel size stays unchanged, and the larger forms retain their
attachment points. Front is +z, except the held shield whose face is +y.
"""
DUSK = {
    's':'#dca580', 'S':'#ad6d57', 'h':'#3d2a32', 'e':'#212431',
    't':'#35646f', 'T':'#233745', 'l':'#80583f', 'L':'#47363a',
    'p':'#56616a', 'P':'#373b49', 'f':'#866a56', 'F':'#504753',
    'b':'#925639', 'B':'#332b35', 'i':'#758794', 'I':'#414353',
    'm':'#adc2cd', 'M':'#dde4dc', 'g':'#d8a764', 'w':'#a06a45',
    'W':'#64443c', 'c':'#647b52', 'C':'#3b534d', 'k':'#d7b48a',
    'r':'#ff9e51', 'q':'#7f5041', 'u':'#ece0ba',
    '1':'#f4c291', '2':'#cc886e', '3':'#713f50',  # face light, cheek, scar
    '4':'#538c90', '5':'#18313e', '6':'#aa7354',  # cloth stitch, fold, bronze
    '7':'#abc284', '8':'#485f53', '9':'#233f3d',  # moss lights, hide, deep moss
    'A':'#e6c581', 'D':'#996457', 'E':'#602d35',  # horn tip, horn root, mouth
    'G':'#705265', 'H':'#98785a', 'J':'#546c82',  # leather crease, wrapped edge, fuller
    'K':'#7b5742', 'N':'#c78e5d', 'O':'#e7ce87',  # wood seam, grain, rivet
    'Q':'#a05256', 'R':'#446d61', 'U':'#c0d5bd',  # painted shield, patina, steel glint
    'V':'#332c3c', 'X':'#572f43', 'Y':'#84738a',  # hair depths, creature bruising, iron shade
    'Z':'#f3eabc',                               # eye core
}


def plate(m, axis, fixed, rows):
    """Paint a full face from top down, using spaces for 'keep existing'."""
    layout = {
        'z': lambda col, up: (col, up, fixed),
        'x': lambda col, up: (fixed, up, col),
        'y': lambda col, up: (col, fixed, up),
    }[axis]
    for row, chars in enumerate(rows):
        for col, ch in enumerate(chars):
            if ch != ' ':
                x, y, z = layout(col, len(rows) - row - 1)
                m.grid[y][z][x] = ch


def is_surface(m, x, y, z):
    for a, b, c in ((x-1,y,z),(x+1,y,z),(x,y-1,z),(x,y+1,z),(x,y,z-1),(x,y,z+1)):
        if not (0 <= a < m.w and 0 <= b < m.h and 0 <= c < m.d) or m.grid[b][c][a] == '.':
            return True
    return False


def finish(model):
    """Small, bounded material accents; keep hand-painted markings dominant."""
    alternatives = {'t':'4','p':'Y','W':'K','w':'N','i':'J','c':'8','C':'9','f':'H','b':'6','q':'D','h':'V'}
    for y, layer in enumerate(model.grid):
        for z, row in enumerate(layer):
            for x, ch in enumerate(row):
                # Mirrored model pairs receive mirrored, stable detail.
                u = model.w - 1 - x if model.id.endswith('_l') else x
                if ch in alternatives and (u*19 + y*17 + z*13 + u*z*3) % 17 in (2, 5, 12) and is_surface(model,x,y,z):
                    row[x] = alternatives[ch]


def sculpt_silhouettes(by_id):
    # The same voxel grid can describe cheekbones, taper and layered armor
    # rather than starting from a soft repaint of rectangular blocks.
    head = by_id['head']
    for y, width in enumerate((3, 5, 5, 7, 7, 7, 5)):
        x0 = (head.w - width) // 2
        for z in range(head.d):
            for x in range(head.w):
                shoulder = abs(x - 3)
                if not x0 <= x < head.w - x0 or (
                    z in (0, 6) and shoulder >= (2 if y in (0, 6) else 3)
                ):
                    head.grid[y][z][x] = '.'
    # Recess the eyes beneath the brows; the nose and the back-swept hair
    # project from different depth planes instead of sharing a painted face.
    for x in (1, 5):
        head.grid[3][6][x] = '.'
        head.grid[3][5][x] = 'e'
        head.grid[2][6][x] = '2'
        head.grid[4][6][x] = 'h'
    head.grid[2][6][3] = '1'
    head.grid[1][6][3] = '3'
    head.grid[5][6][5] = '.'
    head.grid[6][1][1] = 'V'

    # Narrow the waist and break the long coat into faceted surfaces; keep
    # the shoulder centers and belt under the original arm and hip pivots.
    coat = by_id['torso']
    for y in range(coat.h):
        for z in range(coat.d):
            for x in range(coat.w):
                if (y < 4 and x in (0, 8)) or (x in (0, 8) and z in (0, 4)) or (
                    y == 8 and x in (1, 7) and z in (0, 4)
                ):
                    coat.grid[y][z][x] = '.'
    coat.fill('J', x0=1, x1=2, y0=6, y1=7, z0=4)
    coat.fill('J', x0=6, x1=7, y0=6, y1=7, z0=4)
    coat.fill('6', x0=2, x1=2, y0=6, y1=6, z0=4)
    coat.fill('6', x0=6, x1=6, y0=6, y1=6, z0=4)

    # Mossback: a low, forward animal skull, separate jaw and a broken
    # shale crown. Existing neck pivot stays at [4, 0, 4].
    skull = by_id['creature_head']
    skull.d = 10
    skull.h = 8
    skull.grid = [[['.'] * skull.w for _ in range(skull.d)] for _ in range(skull.h)]
    skull.fill('9', x0=2, x1=5, y0=0, y1=1, z0=2, z1=7)
    skull.fill('8', x0=1, x1=6, y0=2, y1=4, z0=1, z1=6)
    skull.fill('c', x0=1, x1=6, y0=4, y1=5, z0=2, z1=5)
    skull.fill('c', x0=2, x1=5, y0=5, y1=6, z0=2, z1=4)
    skull.fill('C', x0=2, x1=5, y0=2, y1=3, z0=6, z1=8)
    skull.fill('8', x0=3, x1=4, y0=3, y1=3, z0=9, z1=9)
    skull.fill('E', x0=2, x1=5, y0=1, y1=1, z0=6, z1=7)
    skull.fill('9', x0=3, x1=4, y0=0, y1=0, z0=7, z1=8)
    skull.fill('A', x0=2, x1=2, y0=1, y1=1, z0=7, z1=8)
    skull.fill('k', x0=5, x1=5, y0=1, y1=1, z0=7, z1=7)
    for x in (1, 6):
        skull.grid[3][6][x] = 'r'
        skull.grid[4][6][x] = 'J'
        skull.grid[4][7][x] = 'I'
        skull.grid[3][7][x] = '9'
        skull.grid[5][5][x] = 'J'
    skull.grid[6][3][2] = 'J'
    skull.grid[7][3][2] = 'U'
    skull.grid[6][3][5] = '7'
    skull.grid[6][4][4] = '7'
    skull.grid[3][9][3] = '9'

    # Layer dark stone across the shoulders rather than repeating the
    # mottled skin over one uninterrupted rectangular torso.
    stone = by_id['creature_torso']
    for y in range(stone.h):
        for z in range(stone.d):
            for x in range(stone.w):
                if (y < 4 and x in (0, 10)) or (x in (0, 10) and z in (0, 5)):
                    stone.grid[y][z][x] = '.'
    for x0, x1, y, z in ((1, 3, 7, 5), (7, 9, 7, 5), (2, 4, 6, 5), (6, 8, 6, 5)):
        stone.fill('J', x0=x0, x1=x1, y0=y, y1=y, z0=z, z1=z)
        stone.grid[y][z][x0] = 'I'
    stone.fill('7', x0=4, x1=5, y0=8, y1=8, z0=1, z1=2)
    stone.grid[7][0][5] = 'U'


def refine(models, palette, Model):
    palette.update(DUSK)
    by_id = {m.id: m for m in models}

    # Adventurer: heavy wind-swept hair, expressive dark brow, cheek and chin.
    m = by_id['head']
    plate(m,'z',6,[
        'VhhhhVV','hhhhhsV','hhs1sss','ss1s1ss','se1s1es','S2s2s2S','SSsSsSS',
    ])
    plate(m,'x',0,['Vhhhhhh','Vhhhhhh','Vhhhhss','Vhhsss2','Vhhss2S','Vhh2sSS','VVhSSSS'])
    plate(m,'x',6,['Vhhhhhh','Vhhhhhh','VhhhhhV','Vhhhs2S','Vhhss2S','Vhh2sSS','VVhSSSS'])
    m.fill('V', y0=3, z0=0, z1=0, x0=1, x1=1).fill('V', y0=5, z0=0, z1=0, x0=5, x1=5)

    # Quilted coat, overlapping crossbody harness, brass clasp and belt keepers.
    m=by_id['torso']
    plate(m,'z',4,[
        'T4s1s4TTT','TttSst4TT','T4t65l4tT','T4t4l6ttT','Tt4L64t4T',
        'T4l6t4ttT','T6lTt44tT','L6LlgOL6L','LLLL6LLLL',
    ])
    plate(m,'z',0,[
        'TT44T44TT','T4tt4tt4T','Tttt4tt4T','T4tt4t4TT','Tt4ttt4TT',
        'T4tt4t4TT','Tt44tt4TT','L6LLLLL6L','LLLLLLLLL',
    ])

    # Sleeves, bracers, gloves, knees and wraps read separately during motion.
    for name in ('r','l'):
        for prefix, rows in {
            'upper_arm':['T4T','tt4','tTt','4tt','5T5'],
            'forearm':['5T5','L6L','b6b','LOl'],
            'hand':['lL6','ss2','S2S'],
            'thigh':['Pp4P','PppP','HpPG','PppP','PpJP','PPpP'],
            'shin':['PPpP','PpJP','pppP','PppP','L6LL','PPLP'],
            'foot':['fHHf','FFHF'],
            'boot_leather':['b6bb','bNHb','BBLB'],
            'boot_iron':['IiJiI','ImUiI','IIIII'],
        }.items():
            m=by_id[prefix+'_'+name]
            plate(m,'z',m.d-1,[row[::-1] if name=='l' else row for row in rows])
        m=by_id['boot_iron_'+name]
        m.fill('U',x0=1,x1=3,y0=2,y1=2,z0=4,z1=5)
        m.fill('J',x0=0,x1=0,y0=1,y1=1,z0=1,z1=4)
        m=by_id['boot_leather_'+name]
        m.fill('6',x0=1,x1=2,y0=2,y1=2,z0=2,z1=2)
        m.fill('L',x0=1,x1=2,y0=2,y1=2,z0=3,z1=3)

    # A mossback with amber eyes, chipped ivory tusks, and a shale spine.
    m=by_id['creature_head']
    plate(m,'z',7,[
        '9c8888c9','8C7cc7C8','9XC99CX9','8rZ99Zr8','8C7cC7C8','9CkEEkC9','9kEAAEk9',
    ])
    m.fill('D',x0=0,x1=0,y0=5,y1=5,z0=3,z1=4).fill('D',x0=7,x1=7,y0=5,y1=5,z0=3,z1=4)
    m.fill('A',x0=0,x1=0,y0=6,y1=6,z0=3,z1=3).fill('A',x0=7,x1=7,y0=6,y1=6,z0=4,z1=4)
    m=by_id['creature_torso']
    plate(m,'z',5,[
        '887c999c788','8c77C9C77c8','C7cC8C8Cc7C','c8C7cCc7C8c','C7C8c8c8C7C',
        '8cCC7C7CCc8','CC8C9X9C8CC','99X9C9C9X99','C999999999C',
    ])
    for y in range(2,8):
        for x in range(3,8):
            if (x+y)%3==0:
                m.fill('J' if x==5 else '9',x0=x,x1=x,y0=y,y1=y,z0=0,z1=0)
    for side in ('r','l'):
        for prefix, rows in {
            'creature_upper_arm':['8c78','c77C','8c8C','Cc7C','C8C9','9C89'],
            'creature_forearm':['8cc7','7cC8','C7c8','8C8C','9C99'],
            'creature_hand':['9C8C','C8C9','AkAk'],
            'creature_thigh':['8c7c8','Cc7cC','8cC78','9C8C9','9C9C9'],
            'creature_shin':['8cc7','7cC8','8c7C','9C89','C999'],
            'creature_foot':['C898C','AkAkA'],
        }.items():
            m=by_id[prefix+'_'+side]
            plate(m,'z',m.d-1,[row[::-1] if side=='l' else row for row in rows])

    # Forged and wrapped tools; highlights stay on the blade, never the grip.
    for name in ('sword','greatsword','knife','katana'):
        m=by_id[name]
        for y in range(m.h):
            for z in range(m.d):
                ch=m.grid[y][z][0]
                m.grid[y][z][0]={
                    'g': 'O' if z==m.d//2 else '6',
                    'W': 'L' if y%2 else 'G',
                    'L': 'V' if y%2 else 'u',
                    'm': 'J' if y in range(7,m.h-3) else 'm',
                    'M': 'U' if (y+z)%5==0 else 'M',
                }.get(ch,ch)
    for name in ('bow','longbow','handaxe','battleaxe','mace','quiver','shot_arrow'):
        m=by_id[name]
        for y,layer in enumerate(m.grid):
            for z,row in enumerate(layer):
                for x,ch in enumerate(row):
                    if ch in 'wWq' and (y+2*z+x)%4==0: row[x]='N' if ch=='w' else 'K'
                    elif ch in 'iI' and ((z+1)*3+y+x)%9==0: row[x]='J'
                    elif ch=='u' and name in ('quiver','shot_arrow') and (x+y+z)%3==0: row[x]='Q'
                    elif ch=='L' and (y+z+x)%3==0: row[x]='6'
        if name in ('bow','longbow'):
            for y in (0,1,m.h-2,m.h-1):
                for z,row in enumerate(m.grid[y]):
                    if row[0] in 'wWKN':
                        row[0]='O' if y in (0,m.h-1) else '6'
    m=by_id['shield']
    plate(m,'y',1,[
        'IIOIIII OI','INQqQqQqNI','IqQqOQqQqI','IQqOOOqQqI','IqOO6OOqQI','IQQ6O6QQQI',
        'IqQOOOqQqI','IQqOqOQqQI','IqQq6qQqQI','INQqQqQqNI','IIOIIII OI','IIIOIIOIII',
    ])
    for x,z in ((0,0),(9,0),(0,11),(9,11),(0,1),(9,1),(0,10),(9,10)):
        m.grid[1][z][x]='.'
    for y in (0,1):
        for z in (3,8):
            m.grid[y][z][0]='I'; m.grid[y][z][9]='I'

    # The game already has a head-slot helmet; give it a real worn model.
    head=by_id['head']
    helm=Model('helm_expedition',head.w,head.h,head.d,head.pivot.copy())
    helm.grid=[[row[:] for row in layer] for layer in head.grid]
    for y in range(4,7):
        for z in range(helm.d):
            for x in range(helm.w):
                if y>=5 or x in (0,6) or z==0:
                    helm.grid[y][z][x]='J' if (x+z)%3==0 else 'i'
    plate(helm,'z',6,['IiUmUiI','iUmOmUi','I6IOI6I','Ise1esI','Is2s2sI',' S2s2S ',' SSSSS '])
    helm.fill('I',x0=0,x1=0,y0=2,y1=4,z0=3,z1=6).fill('I',x0=6,x1=6,y0=2,y1=4,z0=3,z1=6)
    models.append(helm)
    sculpt_silhouettes(by_id)
    for m in models:
        finish(m)
