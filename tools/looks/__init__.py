"""The looks of the towns that joined Emberhold and Tidewatch, one file each.

Everything about how such a faction looks is in its own file: colours, the
pieces that give its people their silhouette, its town's blocks, beds and
banners. What it does (names, prices, health) is server/world.json's.

A faction file holds:
  CUT       'ember' or 'tide': whose sculpt its pieces start from
  COAT, WORKER_HEAD, WORKER_LEGS, FOLK, CREW, MILITIA, GUARD, MOUNT, CALLED, RAISED
            what each sculpt's colour letters mean here (the letters are those of
            tools/characters: factions.py, workers.py, folk.py, build.py, defenders.py,
            riders.py, called.py, raised.py)
  finish(m) its own touches on a finished model: m.id without the faction's
            name says which. It may carve, add and grow() but never moves a joint.
  TILES, INKS, bed(b), banner(b)
            its town's painted blocks, its bed and its banner, for tiles.py

After a change: python3 tools/characters/build.py and
python3 tools/looks/tiles.py. Both take --check.
"""
from importlib import import_module

ADDED = {name: import_module(f'{__name__}.{name}') for name in ('briar', 'dusk')}


def cut(faction):
    """Whose sculpt a faction's pieces are cut from: its own, for the first two."""
    return ADDED[faction].CUT if faction in ADDED else faction


def dyes(letters):
    """What a sculpt's colours are in each added faction, by its name."""
    return {name: dict(getattr(look, letters)) for name, look in ADDED.items()}


def finish(m):
    """An added faction's own touches on a model. Others' are left as they are."""
    name, _, piece = m.id.partition('_')
    if name in ADDED:
        ADDED[name].finish(m, piece)
    return m
