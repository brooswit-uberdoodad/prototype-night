"""Offline before/after preview of the spawn view for review: renders the chunk
window from window.cjs the way the game draws it, with numpy, not Unity.
  python3 tools/wayfinding-preview/render.py WINDOW.json OUT_DIR
Writes spawn-before.png / spawn-after.png (the heading a new host starts with,
east) and keep-before.png / keep-after.png (the same spawn turned to the keep),
then goals-WxH-{keep,left,right}.png at 1280x720 and 1024x576 with the open
Playtester Goals panel drawn where PlaytestGoals puts it (a stand-in box, not
its contents): the keep tick in the strip, and pinned to each side.
Before: the engine's flat unlit floor and no tile pieces (only their colliders).
After: Prototype Night/Ground lighting, cell lines and distance fade, the tile
pieces, and the compass strip with the keep tick (goal tracked, not yet met).
It mirrors the shaders and PrototypeNightCompass.cs; Unity's own output can differ
in detail (fonts, anti-aliasing)."""
import json, math, sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.abspath(__file__))
SIZE, W, H, VFOV, EYE = 32, 960, 540, 60.0, 1.6
BG = np.array([0.08, 0.04, 0.10])
FLOOR = np.array([0.32, 0.36, 0.42])
SUN = np.array([-0.45, 0.75, 0.35]); SUN /= np.linalg.norm(SUN)
AMBIENT, GRID, GRID_FADE, FOG_END = 0.42, 0.16, 28.0, 110.0

def load(path):
    window = json.load(open(path))
    tiles = json.load(open(os.path.join(ROOT, '../../Assets/Resources/PrototypeNightTiles.json')))
    return window, {d['id']: d for d in tiles['definitions']}

def height(window, x, z):
    for c in window['chunks']:
        lx, lz = x - c['cx'] * SIZE, z - c['cz'] * SIZE
        if 0 <= lx <= SIZE and 0 <= lz <= SIZE:
            return c['heights'][lz * (SIZE + 1) + lx]
    return 0.0

def ground(window):
    """Triangles (n,3,3), engine tint per vertex (n,3,3), smoothed normals (n,3,3)."""
    tris, cols, norms = [], [], []
    for c in window['chunks']:
        h = np.array(c['heights'], dtype=float).reshape(SIZE + 1, SIZE + 1)  # [z, x]
        xs, zs = np.meshgrid(np.arange(SIZE + 1) + c['cx'] * SIZE, np.arange(SIZE + 1) + c['cz'] * SIZE)
        p = np.stack([xs, h, zs], -1)
        tint = np.array([.11, .32, .41]) + (np.array([.53, .72, .49]) - np.array([.11, .32, .41])) * np.clip(.48 + h * .15, 0, 1)[..., None]
        gz, gx = np.gradient(h)
        n = np.stack([-gx, np.ones_like(h), -gz], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
        for z in range(SIZE):
            for x in range(SIZE):
                a, b, cc, d = (z, x), (z + 1, x), (z + 1, x + 1), (z, x + 1)
                for t in ((a, b, cc), (a, cc, d)):
                    tris.append([p[v] for v in t]); cols.append([tint[v] for v in t]); norms.append([n[v] for v in t])
    return np.array(tris), np.array(cols), np.array(norms)

def boxes(window, defs):
    tris, cols = [], []
    for c in window['chunks']:
        for t in c['tiles']:
            d = defs[t['id']]
            y0 = c['heights'][(t['z'] - c['cz'] * SIZE) * (SIZE + 1) + (t['x'] - c['cx'] * SIZE)]
            turn = t['turns'] & 1
            for b in d.get('boxes') or []:
                w, dp = (b['depth'], b['width']) if turn else (b['width'], b['depth'])
                col = np.array([(b['rgb'] >> 16) & 255, (b['rgb'] >> 8) & 255, b['rgb'] & 255]) / 255.0
                at = np.array([t['x'], y0 + b['base'], t['z']], float)
                dx, dz, up = np.array([w / 2, 0, 0]), np.array([0, 0, dp / 2]), np.array([0, b['height'], 0])
                top = at + up
                A, B, C, D = top - dx - dz, top - dx + dz, top + dx + dz, top + dx - dz
                for quad, shade in (((A, B, C, D), 1), ((A, A - up, B - up, B), .62), ((B, B - up, C - up, C), .78),
                                    ((C, C - up, D - up, D), .88), ((D, D - up, A - up, A), .55)):
                    for tri in ((quad[0], quad[1], quad[2]), (quad[0], quad[2], quad[3])):
                        tris.append(tri); cols.append([col * shade] * 3)
    return np.array(tris).reshape(-1, 3, 3), np.array(cols).reshape(-1, 3, 3)

def camera(eye, yaw_deg):
    yaw = math.radians(yaw_deg)
    f = np.array([math.sin(yaw), 0, math.cos(yaw)]); r = np.array([math.cos(yaw), 0, -math.sin(yaw)]); u = np.array([0, 1, 0])
    return eye, r, u, f

def render(tris, attrs, cam, shade):
    """Z-buffered raster. attrs: list of (n,3,k) per-vertex arrays; shade(world, attrs) -> rgb for covered pixels."""
    eye, r, u, f = cam
    rel = tris - eye
    vx, vy, vz = rel @ r, rel @ u, rel @ f
    t = math.tan(math.radians(VFOV) / 2); aspect = W / H
    with np.errstate(divide='ignore', invalid='ignore'):
        sx = (vx / (vz * t * aspect) * .5 + .5) * W
        sy = (.5 - vy / (vz * t) * .5) * H
    img = np.tile(BG, (H, W, 1)).astype(float)
    depth = np.full((H, W), np.inf)
    keep = (vz > .05).all(1)
    for i in np.nonzero(keep)[0]:
        x0, x1 = int(max(0, math.floor(sx[i].min()))), int(min(W - 1, math.ceil(sx[i].max())))
        y0, y1 = int(max(0, math.floor(sy[i].min()))), int(min(H - 1, math.ceil(sy[i].max())))
        if x0 > x1 or y0 > y1: continue
        px, py = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5)
        (ax, bx, cx), (ay, by, cy) = sx[i], sy[i]
        area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
        if abs(area) < 1e-9: continue
        w0 = ((bx - px) * (cy - py) - (cx - px) * (by - py)) / area
        w1 = ((cx - px) * (ay - py) - (ax - px) * (cy - py)) / area
        w2 = 1 - w0 - w1
        inside = (w0 >= 0) & (w1 >= 0) & (w2 >= 0)
        if not inside.any(): continue
        iz = w0 / vz[i, 0] + w1 / vz[i, 1] + w2 / vz[i, 2]
        z = 1 / iz
        region = depth[y0:y1 + 1, x0:x1 + 1]
        hit = inside & (z < region)
        if not hit.any(): continue
        b = np.stack([w0 / vz[i, 0], w1 / vz[i, 1], w2 / vz[i, 2]], -1)[hit] * z[hit][:, None]
        world = b @ tris[i]
        vals = [b @ a[i] for a in attrs]
        region[hit] = z[hit]
        img[y0:y1 + 1, x0:x1 + 1][hit] = shade(world, vals, eye)
    return img

def ground_after(world, vals, eye):
    col, n = vals
    n = n / np.linalg.norm(n, axis=1, keepdims=True)
    light = AMBIENT + (1 - AMBIENT) * np.clip(n @ SUN, 0, 1)
    c = col * light[:, None] * 1.25
    dist = np.linalg.norm(world - eye, axis=1)
    # About one pixel wide, like the shader's fwidth lines.
    cell = np.abs(np.mod(world[:, [0, 2]] + .5, 1) - .5)
    line = (cell.min(1) < dist * math.tan(math.radians(VFOV) / 2) / H).astype(float)
    c *= (1 - GRID * line * np.clip(1 - dist / GRID_FADE, 0, 1))[:, None]
    return c + (BG - c) * (np.clip(dist / FOG_END, 0, 1) * .75)[:, None]

def boxes_after(world, vals, eye):
    dist = np.linalg.norm(world - eye, axis=1)
    return vals[0] + (BG - vals[0]) * (np.clip(dist / FOG_END, 0, 1) * .6)[:, None]

def layout(sw, sh):
    """PrototypeNightCompass.Layout: x, y, width, height, labels above."""
    panel_w, panel_bottom = min(420, sw - 20), 10 + min(560, sh - 20)
    free = sw - panel_w - 30
    if free >= 220:
        w = min(460, free)
        return 10 + (free - w) / 2, 8, w, 30, False
    w = max(0, min(460, sw - 20))
    if sh - panel_bottom >= 74:
        return (sw - w) / 2, sh - 52, w, 30, True
    return (sw - w) / 2, 8, w, 30, False

def goals_panel(im):
    """Stand-in for the open PlaytestGoals panel: its rect only."""
    over = Image.new('RGBA', im.size); d = ImageDraw.Draw(over)
    w, h = min(420, W - 20), min(560, H - 20)
    x0 = W - w - 10
    d.rectangle([x0, 10, x0 + w, 10 + h], fill=(40, 40, 48, 235), outline=(200, 200, 200, 255))
    try: f = ImageFont.truetype('DejaVuSans.ttf', 13)
    except OSError: f = ImageFont.load_default()
    d.text((x0 + 10, 22), 'Playtester goals (open panel stand-in)', font=f, fill='white')
    d.rectangle([x0 + w - 70, 16, x0 + w - 10, 36], outline='white'); d.text((x0 + w - 40, 26), 'Close', font=f, fill='white', anchor='mm')
    return Image.alpha_composite(im.convert('RGBA'), over).convert('RGB')

def compass(img, heading, keep, eye):
    """PrototypeNightCompass.OnGUI, drawn with PIL."""
    im = Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).convert('RGBA')
    over = Image.new('RGBA', im.size); d = ImageDraw.Draw(over)
    try:
        bold = ImageFont.truetype('DejaVuSans-Bold.ttf', 14); small = ImageFont.truetype('DejaVuSans.ttf', 11)
        mid13 = ImageFont.truetype('DejaVuSans-Bold.ttf', 13)
    except OSError:
        bold = small = mid13 = ImageFont.load_default()
    x0, y0, width, hgt, above = layout(W, H)
    label_y = y0 - 13 if above else y0 + hgt + 21
    d.rectangle([x0, y0, x0 + width, y0 + hgt], fill=(0, 0, 0, 140))
    mid, half = x0 + width / 2, width / 2 - 14
    delta = lambda a, b: (b - a + 180) % 360 - 180
    for mark in range(0, 360, 15):
        dd = delta(heading, mark)
        if abs(dd) > 60: continue
        x = mid + dd / 60 * half
        if mark % 90 == 0: d.text((x, y0 + 11), 'NESW'[mark // 90], font=bold, fill='white', anchor='mm')
        else:
            big = mark % 45 == 0
            d.rectangle([x, y0 + (6 if big else 10), x, y0 + (16 if big else 16)], fill=(255, 255, 255, 153))
    d.rectangle([mid - 1, y0 + hgt - 7, mid + 1, y0 + hgt], fill='white')
    d.text((mid, y0 + hgt + 5), f'{round(heading) % 360}\u00b0', font=small, fill='white', anchor='mm')
    if keep:
        cxk, czk = (keep['minX'] + keep['maxX']) / 2, (keep['minZ'] + keep['maxZ']) / 2
        px, pz = round(eye[0]), round(eye[2])
        cells = max(keep['minX'] - px, px - keep['maxX'], keep['minZ'] - pz, pz - keep['maxZ'], 0)
        turn = delta(heading, math.degrees(math.atan2(cxk - eye[0], czk - eye[2])))
        text, amber, label = f"Keep {cells} {'cell' if cells == 1 else 'cells'}", (255, 189, 51, 255), (255, 204, 89, 255)
        if abs(turn) <= 60:
            x = mid + turn / 60 * half
            d.rectangle([x - 2, y0, x + 2, y0 + hgt], fill=amber)
            lx = min(max(x - 70, x0), max(x0, x0 + width - 140))
            d.text((lx + 70, label_y), text, font=mid13, fill=label, anchor='mm')
        elif turn > 0:
            d.rectangle([x0 + width - 4, y0, x0 + width, y0 + hgt], fill=amber)
            d.text((x0 + width, label_y), text + ' \u25b6', font=mid13, fill=label, anchor='rm')
        else:
            d.rectangle([x0, y0, x0 + 4, y0 + hgt], fill=amber)
            d.text((x0, label_y), '\u25c0 ' + text, font=mid13, fill=label, anchor='lm')
    return Image.alpha_composite(im, over).convert('RGB')

def main(path, out):
    window, defs = load(path)
    os.makedirs(out, exist_ok=True)
    keeps = [r for c in window['chunks'] for r in c['regions'] if r['name'] == 'keep' and r['kind'] == 'wfc']
    keep = keeps[0] if keeps else None
    eye = np.array([window['x'], height(window, window['x'], window['z']) + EYE, window['z']], float)
    gt, gc, gn = ground(window)
    bt, bc = boxes(window, defs)
    toward = 90.0
    if keep:
        toward = math.degrees(math.atan2((keep['minX'] + keep['maxX']) / 2 - eye[0], (keep['minZ'] + keep['maxZ']) / 2 - eye[2])) % 360
    for name, heading in (('spawn', 90.0), ('keep', toward)):
        cam = camera(eye, heading)
        before = render(gt, [], cam, lambda w, v, e: FLOOR)
        Image.fromarray((before * 255).astype(np.uint8)).save(os.path.join(out, name + '-before.png'))
        tris = np.concatenate([gt, bt]); kind = np.concatenate([np.zeros(len(gt)), np.ones(len(bt))])
        attrs = [np.concatenate([gc, bc]), np.concatenate([gn, np.tile([0, 1, 0], (len(bt), 3, 1))]), np.repeat(kind[:, None, None], 3, 1)]
        def shade(w, v, e):
            g = v[2][:, 0] < .5
            out_ = np.empty((len(w), 3)); out_[g] = ground_after(w[g], [v[0][g], v[1][g]], e); out_[~g] = boxes_after(w[~g], [v[0][~g]], e)
            return out_
        after = render(tris, attrs, cam, shade)
        compass(after, heading, keep, eye).save(os.path.join(out, name + '-after.png'))
        print(name, f'heading {heading:.0f}', 'keep', keep)
    # The open Goals panel at review sizes: keep in the strip, then pinned left and right.
    global W, H
    if keep:
        for W, H in ((1280, 720), (1024, 576)):
            views = {'keep': toward}
            for side, sign in (('left', -1), ('right', 1)):
                views[side] = (toward - sign * 110) % 360
            for side, heading in views.items():
                cam = camera(eye, heading)
                tris = np.concatenate([gt, bt]); kind = np.concatenate([np.zeros(len(gt)), np.ones(len(bt))])
                attrs = [np.concatenate([gc, bc]), np.concatenate([gn, np.tile([0, 1, 0], (len(bt), 3, 1))]), np.repeat(kind[:, None, None], 3, 1)]
                def shade(w, v, e):
                    g = v[2][:, 0] < .5
                    out_ = np.empty((len(w), 3)); out_[g] = ground_after(w[g], [v[0][g], v[1][g]], e); out_[~g] = boxes_after(w[~g], [v[0][~g]], e)
                    return out_
                img = compass(render(tris, attrs, cam, shade), heading, keep, eye)
                goals_panel(img).save(os.path.join(out, f'goals-{W}x{H}-{side}.png'))
                print(f'goals {W}x{H} {side}', layout(W, H))

if __name__ == '__main__':
    main(*sys.argv[1:3])
