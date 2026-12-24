#!/usr/bin/env python3
"""Writes the town tiles of the factions in this folder into the game's tile set.

    python3 tools/looks/tiles.py          # rewrite their definitions
    python3 tools/looks/tiles.py --check  # fail if one is stale

Only their own ids: every other definition in the file stays as it is. Each is
the shape of one of Emberhold's in the faction's own colours, but for its bed
and banner, which are its own boxes. Which stands for which is each town's
`paint` in server/world.json.
"""
import json
import sys
from pathlib import Path

sys.path.insert(1, str(Path(__file__).resolve().parents[1]))
from looks import ADDED

OUT = Path(__file__).resolve().parents[2] / 'Assets/Resources/PrototypeNightTiles.json'
WORLD = OUT.parents[2] / 'server/world.json'
PAINTED = {700: 'stone', 701: 'wall', 702: 'floor', 703: 'ramp', 704: 'stone', 706: 'timber', 707: 'road'}


def ink(colour):
    return int(colour[1:], 16)


def boxes(look, draw):
    """What draw() puts up, checked: inside its cell, and no two faces in one place, which would flicker."""
    made, spans = [], []

    def b(x0, x1, y0, y1, z0, z1, name):
        assert -32 <= x0 < x1 <= 32 and -32 <= z0 < z1 <= 32 and 0 <= y0 < y1 <= 64, (look.__name__, draw.__name__, x0, x1, y0, y1, z0, z1)
        made.append({'width': (x1 - x0) / 64, 'depth': (z1 - z0) / 64, 'base': y0 / 64, 'height': (y1 - y0) / 64,
                     'x': (x0 + x1) / 128, 'z': (z0 + z1) / 128, 'rgb': ink(look.INKS[name])})
        spans.append(((x0, x1), (y0, y1), (z0, z1), name))
    draw(b)
    for i, one in enumerate(spans):
        for other in spans[:i]:
            for axis in range(3):
                across = [k for k in range(3) if k != axis]
                if one[3] != other[3] and set(one[axis]) & set(other[axis]) and any(one[axis][s] == other[axis][s] for s in (0, 1)) \
                        and all(max(one[k][0], other[k][0]) < min(one[k][1], other[k][1]) for k in across):
                    raise SystemExit(f'{look.__name__} {draw.__name__}: {one} and {other} share a face')
    return made


def definitions():
    towns = {t['name']: t for t in json.loads(WORLD.read_text())['towns']['towns']}
    for name, look in ADDED.items():
        for shape, i in towns[name]['paint'].items():
            shape = int(shape)
            made = {'id': i, 'halfX': 0, 'halfZ': 0, 'solidHeight': 0, 'boxes': []}
            if shape in (714, 716):
                made['boxes'] = boxes(look, look.bed if shape == 714 else look.banner)
                made.update(shape='block', height=1, rgb=ink(look.INKS['cloth']))
            elif shape == 880:
                made.update(shape='block', height=1, rgb=ink(look.TILES['stone']), capRgb=ink(look.TILES['floor']))
            elif shape in (702, 707):
                made.update(shape='floor', rgb=ink(look.TILES[PAINTED[shape]]))
            elif shape == 703:
                made.update(shape='ramp', rgb=ink(look.TILES['ramp']))
            else:
                made.update(shape='block', height=1, rgb=ink(look.TILES[PAINTED[shape]]))
                if shape == 704:
                    made.update(climb=['s'], climbRgb=ink(look.TILES['rungs']))
            yield made


def main():
    text = OUT.read_text()
    lines = text.splitlines()
    own = {d['id']: '    ' + json.dumps(d, separators=(',', ':')) for d in definitions()}
    head, tail = lines.index('  "definitions": ['), lines.index('  ]')
    kept = {}
    for line in lines[head + 1:tail]:
        line = line.rstrip(',')
        kept[json.loads(line)['id']] = line
    body = [own.get(i, line) for i, line in kept.items()] + [own[i] for i in sorted(own) if i not in kept]
    made = '\n'.join(lines[:head + 1] + [line + ',' for line in body[:-1]] + body[-1:] + lines[tail:]) + '\n'
    if '--check' in sys.argv:
        if made != text:
            sys.exit(f'{OUT} is stale: run python3 tools/looks/tiles.py')
        print(f'PASS {len(own)} town tiles of {len(ADDED)} factions are up to date')
        return
    OUT.write_text(made)
    print(f'wrote {len(own)} town tiles')


if __name__ == '__main__':
    main()
