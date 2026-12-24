#!/usr/bin/env python3
"""The looks of usable items that aren't in the game yet, before they are.

    python3 tools/characters/usable_looks.py [--sheet OUT.png] [FILE.json ...]

Draws every entry of the files named (server/usables/*.json without any) with
the same code build.py uses, and fails when one has no model, is deeper than it
is wide or tall, or is another one in other colours. It writes nothing into the
game: build.py still gives models only to what PrototypeNightItems.json lists.
--sheet also draws them from the front onto one picture (Pillow required).
"""
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from build import Model
from usable_shapes import drawings
from usables import DRINKS, SCHOOLS, SHEETS, BOTTLES, usable_art


def wants(entry):
    """What an entry still lacks to be drawn, or None."""
    kind, name = entry['kind'], entry['id']
    if kind == 'potion':
        if entry['school'] not in BOTTLES: return f"no bottle for the school {entry['school']}"
        return None if name.removeprefix('potion_') in DRINKS else 'no drink in DRINKS'
    if kind == 'scroll':
        if entry['school'] not in SCHOOLS: return f"no colours for the school {entry['school']}"
        return None if entry['form'] in SHEETS else f"no sheet for the form {entry['form']}"
    return None if name in drawings() else 'no drawing in usable_shapes.py'


def sheet(out, models, tile=100, across=14):
    from PIL import Image, ImageDraw
    image = Image.new('RGB', (across * tile, -(-len(models) // across) * (tile + 14)), '#2a3038')
    draw = ImageDraw.Draw(image)
    for n, m in enumerate(models):
        left, top = n % across * tile, n // across * (tile + 14)
        size = max(1, min(7, 90 // m.h, 94 // m.w))
        for y in range(m.h):
            for x in range(m.w):
                z = next((z for z in range(m.d - 1, -1, -1) if m.grid[y][z][x] != '.'), None)
                if z is None: continue
                ink, light = m.dye[m.grid[y][z][x]], .72 + .28 * (z + 1) / m.d
                at = left + (tile - m.w * size) // 2 + x * size, top + 4 + (m.h - 1 - y) * size
                draw.rectangle([*at, at[0] + size - 1, at[1] + size - 1],
                               fill=tuple(int(int(ink[i:i + 2], 16) * light) for i in (1, 3, 5)))
        name = m.id.removeprefix('use_').removeprefix('potion_').removeprefix('scroll_')
        draw.text((left + 2, top + tile - 3), name[:16], fill='#dddddd')
    image.save(out)


def main(args):
    out = None
    if '--sheet' in args:
        at = args.index('--sheet')
        out, args = args[at + 1], args[:at] + args[at + 2:]
    files = args or sorted((HERE.parents[1] / 'server/usables').glob('*.json'))
    entries = [e for f in files for e in json.loads(Path(f).read_text(encoding='utf-8'))['items']]
    # The client's row names a scroll's form by its kind alone (tools/items/usables.mjs).
    items = [{**e, 'form': e['form']['kind']} if e['kind'] == 'scroll' else e for e in entries]
    wrong = [f"{e['id']}: {lack}" for e in items if (lack := wants(e))]
    models, _ = usable_art(Model, [e for e in items if not wants(e)])
    shapes = {}
    for m in models:
        name = m.id.removeprefix('use_')
        if m.d > min(m.w, m.h): wrong.append(f'{name}: deeper than it is wide or tall')
        shape = str([[[c != '.' for c in row] for row in layer] for layer in m.grid])
        if shape in shapes: wrong.append(f'{name}: {shapes[shape]} in other colours, give it a number in AGAIN (usables.py)')
        shapes.setdefault(shape, name)
    if out: sheet(out, models)
    for line in wrong: print('FAIL', line)
    if wrong: sys.exit(1)
    print(f'PASS looks of usable items: {len(models)} drawn, no two alike')


if __name__ == '__main__':
    main(sys.argv[1:])
