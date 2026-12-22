#!/usr/bin/env python3
"""Makes the placeholder movement clips in Assets/Resources/MovementSounds.

Everything here is made of noise and sine waves by this script: no recording and
no sample is in it. Polished clips simply replace the files; then don't run this
again, it writes over them. Python alone, no packages.

  python3 tools/sounds/movement.py [FOLDER]
"""
import math
import random
import struct
import sys
import wave
from pathlib import Path

RATE = 22050
HOME = Path(__file__).resolve().parents[2] / 'Assets/Resources/MovementSounds'


def noise(rng, seconds):
    return [rng.uniform(-1, 1) for _ in range(int(seconds * RATE))]


def band(samples, low, high):
    """What of it lies between two frequencies, by a one-pole filter each, twice."""
    for _ in range(2):
        a, b = 1 - math.exp(-2 * math.pi * high / RATE), 1 - math.exp(-2 * math.pi * low / RATE)
        up = down = 0.0
        out = []
        for s in samples:
            up += a * (s - up)
            down += b * (up - down)
            out.append(up - down)
        samples = out
    return samples


def ring(samples, pitch, width):
    """A resonance at a pitch, as wide as that: a mouth, or a hollow."""
    r = math.exp(-math.pi * width / RATE)
    b, c = 2 * r * math.cos(2 * math.pi * pitch / RATE), -r * r
    one = two = 0.0
    out = []
    for s in samples:
        one, two = (1 - r) * s + b * one + c * two, one
        out.append(one)
    return out


def shaped(samples, rise, fall, start=0.0):
    """From silence up in rise seconds, then dying away, a third of it left each fall."""
    out = []
    for i, s in enumerate(samples):
        t = i / RATE - start
        out.append(0.0 if t < 0 else s * min(1.0, t / rise) * math.exp(-max(0.0, t - rise) / fall))
    return out


def thump(seconds, pitch, drop, fall, start=0.0):
    """A low knock whose pitch falls by drop of itself."""
    out, turn = [], 0.0
    for i in range(int(seconds * RATE)):
        t = max(0.0, i / RATE - start)
        turn += 2 * math.pi * pitch * (1 - drop * (1 - math.exp(-t / fall))) / RATE if i / RATE >= start else 0
        out.append(math.sin(turn))
    return shaped(out, .003, fall, start)


def scaled(samples, peak):
    most = max(abs(s) for s in samples) or 1
    return [s * peak / most for s in samples]


def mixed(*parts):
    return [sum(p[i] if i < len(p) else 0.0 for p in parts) for i in range(max(map(len, parts)))]


def foot(rng, weight, seconds=.16):
    sole = scaled(shaped(band(noise(rng, seconds), 180, 1100), .002, .024), .8)
    grit = scaled(shaped(band(noise(rng, seconds), 1500, 4200), .004, .018, .012), .16)
    return mixed(scaled(thump(seconds, 170 * weight, .35, .022), .55), sole, grit)


def landing(rng, weight, seconds):
    body = scaled(thump(seconds, 150 / weight, .45, .05 * weight), .8)
    feet = scaled(shaped(band(noise(rng, seconds), 160, 1000), .002, .035 * weight), .9)
    second = scaled(shaped(band(noise(rng, seconds), 250, 1600), .003, .03, .045), .4)
    cloth = scaled(shaped(band(noise(rng, seconds), 900, 3000), .02, .05 * weight, .02), .2)
    return mixed(body, feet, second, cloth)


def takeoff(rng, seconds=.2):
    push = scaled(shaped(band(noise(rng, seconds), 200, 1300), .003, .025), .7)
    cloth = scaled(shaped(band(noise(rng, seconds), 700, 2600), .05, .045, .02), .35)
    return mixed(push, cloth, scaled(thump(seconds, 120, .3, .02), .35))


def clasp(rng, seconds=.2):
    """One palm on stone, the other just after, and the fingers closing."""
    def palm(start, peak):
        slap = scaled(shaped(band(noise(rng, seconds), 500, 2400), .0015, .014, start), peak)
        return mixed(slap, scaled(thump(seconds, 190, .3, .018, start), peak * .6))
    grip = scaled(shaped(band(noise(rng, seconds), 1200, 3600), .02, .03, .05), .16)
    return mixed(palm(0, .8), palm(.034, .6), grip)


def hold(rng, seconds=.13):
    pat = scaled(shaped(band(noise(rng, seconds), 300, 1500), .002, .016), .7)
    rub = scaled(shaped(band(noise(rng, seconds), 1200, 3000), .018, .025, .01), .22)
    return mixed(pat, rub, scaled(thump(seconds, 160, .3, .016), .4))


def humph(rng, pitch, seconds=.3):
    """A short breath out with the mouth nearly shut: a buzz that falls in pitch, let
    through three resonances, with air in it."""
    voice, turn = [], 0.0
    for i in range(int(seconds * RATE)):
        t = i / RATE / seconds
        turn += pitch * (1.12 - .38 * t) * (1 + .012 * rng.uniform(-1, 1)) / RATE
        voice.append(2 * (turn % 1) - 1)
    voice = band(voice, 60, 2500)
    mouth = mixed(scaled(ring(voice, 430, 130), 1), scaled(ring(voice, 920, 160), .6), scaled(ring(voice, 2150, 260), .15))
    air = scaled(shaped(band(noise(rng, seconds), 500, 2200), .03, .05, .02), .16)
    return mixed(shaped(mouth, .022, .075), air)


def scrape(rng, seconds=2.0, join=.25):
    """Cloth and soles down a wall, uneven, and as it began where it ends."""
    whole = seconds + join
    rough = band(noise(rng, whole), 260, 1500)
    slow = scaled(band(noise(rng, whole), 2, 9), 1)
    rubbed = [r * (.75 + .25 * s) for r, s in zip(rough, slow)]
    fine = [f * .25 for f in band(noise(rng, whole), 1800, 4200)]
    made, n, j = mixed(rubbed, fine), int(seconds * RATE), int(join * RATE)
    # Equal power, since the two ends have nothing to do with each other.
    return [made[i] * math.sin(math.pi / 2 * i / j) + made[n + i] * math.cos(math.pi / 2 * i / j) if i < j else made[i] for i in range(n)]


def clips():
    def rng(name):
        return random.Random('movement ' + name)
    for i, weight in enumerate((1, .92, 1.08, .97), 1):
        yield f'step_{i}', foot(rng(f'step {i}'), weight), .6, True
    for i in (1, 2, 3):
        yield f'climb_{i}', hold(rng(f'climb {i}')), .55, True
    for i in (1, 2):
        yield f'jump_{i}', takeoff(rng(f'jump {i}')), .55, True
        yield f'land_{i}', landing(rng(f'land {i}'), .9 + .1 * i, .3), .8, True
        yield f'catch_{i}', clasp(rng(f'catch {i}')), .7, True
        yield f'mantle_{i}', humph(rng(f'mantle {i}'), 104 + 10 * i), .6, True
    yield 'land_heavy', landing(rng('land heavy'), 1.45, .5), .9, True
    yield 'slide', scrape(rng('slide')), .5, False


def write(path, samples, peak, ends):
    samples = scaled(samples, peak)
    if ends:  # No click where it stops.
        last = int(.012 * RATE)
        for i in range(last):
            samples[-1 - i] *= i / last
    with wave.open(str(path), 'wb') as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(RATE)
        out.writeframes(struct.pack(f'<{len(samples)}h', *(round(s * 32767) for s in samples)))


if __name__ == '__main__':
    folder = Path(sys.argv[1]) if len(sys.argv) > 1 else HOME
    folder.mkdir(parents=True, exist_ok=True)
    for name, samples, peak, ends in clips():
        write(folder / f'{name}.wav', samples, peak, ends)
        print(f'{name}.wav {len(samples) / RATE:.2f} s')
