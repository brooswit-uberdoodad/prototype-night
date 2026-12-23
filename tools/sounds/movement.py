#!/usr/bin/env python3
"""Makes the authored movement foley clips in Assets/Resources/MovementSounds.

Everything here is made of noise and sine waves by this script: no recording and
no sample is in it. This deterministic recipe is the source of the polished clips; regenerate
with this script when changing them. Python alone, no packages.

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


def grit(rng, seconds, count, start, span, low=900, high=5300):
    """Tiny, irregular grains in an impact or cloth scrape, not a white-noise hiss."""
    samples = [0.] * int(seconds * RATE)
    for _ in range(count):
        offset = int((start + rng.random() * span) * RATE)
        length = int(rng.uniform(.002, .012) * RATE)
        strength = rng.uniform(.15, 1.0)
        for j in range(min(length, len(samples)-offset)):
            samples[offset+j] += rng.uniform(-1,1)*strength*math.sin(math.pi*j/length)**2
    return band(samples, low, high)


def pad(rng, seconds, start, weight, strength):
    """Heel or palm: broad leather slap, rounded body resonance, tiny surface grit."""
    low = scaled(shaped(band(noise(rng, seconds), 90, 480), .003, .023*weight, start), strength*.52)
    slap = scaled(shaped(band(noise(rng, seconds), 380, 2400), .0012, .014*weight, start), strength*.82)
    body = scaled(thump(seconds, 135 / weight, .42, .025*weight, start), strength*.28)
    grain = scaled(grit(rng,seconds,10,start+.003,.043*weight), strength*.22)
    return mixed(low, slap, body, grain)


def foot(rng, weight, seconds=.16):
    heel = pad(rng, seconds, 0, weight, .76)
    toe = pad(rng, seconds, rng.uniform(.037,.054), .74*weight, .29)
    edge = scaled(grit(rng,seconds,14,.006,.098), .22)
    return mixed(heel,toe,edge)


def landing(rng, weight, seconds):
    heel = pad(rng, seconds, 0, weight, .95)
    second = pad(rng, seconds, rng.uniform(.025,.046)*weight, weight*.90, .72)
    body = scaled(thump(seconds, 88 / math.sqrt(weight), .34, .043*weight), .60)
    cloth = scaled(shaped(band(noise(rng,seconds), 650, 3000), .018,.060*weight,.018), .22)
    grit_tail=scaled(grit(rng,seconds,18,.015,.11*weight), .24)
    return mixed(heel,second,body,cloth,grit_tail)


def takeoff(rng, seconds=.2):
    push=pad(rng,seconds,0,.75,.48)
    sole=scaled(shaped(band(noise(rng,seconds), 430,2300), .014,.03,.018), .38)
    cloth=scaled(shaped(band(noise(rng,seconds), 1200,3600), .021,.037,.031), .17)
    return mixed(push,sole,cloth,scaled(grit(rng,seconds,12,.011,.085),.19))


def clasp(rng, seconds=.2):
    first=pad(rng,seconds,0,.68,.8)
    second=pad(rng,seconds,rng.uniform(.029,.042),.60,.57)
    fingers=scaled(grit(rng, seconds, 10,.043,.075,900,4700),.24)
    cuff=scaled(shaped(band(noise(rng,seconds), 700,2700),.014,.039,.047),.21)
    return mixed(first,second,fingers,cuff)


def hold(rng, seconds=.13):
    return mixed(pad(rng,seconds,0,.55,.68),
                 scaled(grit(rng,seconds,7,.006,.065),.19),
                 scaled(shaped(band(noise(rng,seconds),1000,3300),.006,.025,.018),.20))


def humph(rng, pitch, seconds=.3):
    """A brief breath under load; rounded glottal pulse and soft aspirated release."""
    voice=[]; phase=0.
    for i in range(int(seconds*RATE)):
        t=i/RATE
        phase+=2*math.pi*pitch*(1.03-.37*t/seconds+.024*math.sin(t*39))/RATE
        # Mostly fundamental and second harmonic, with rounded harmonics.
        v=sum(math.sin(h*phase + h*.2)/h**1.6 for h in range(1,8))
        voice.append(v)
    throat=mixed(scaled(ring(voice,360,150),.75), scaled(ring(voice,870,210),.24),
                 scaled(ring(voice,1600,370),.07))
    airy=scaled(shaped(band(noise(rng,seconds),500,2300),.025,.049,.033),.32)
    cloth=scaled(shaped(band(noise(rng,seconds),920,3500),.009,.037,.01),.10)
    return mixed(shaped(throat,.028,.058,.013),airy,cloth)


def scrape(rng, seconds=2.0, join=.25):
    """A constant, gritty leather/stone rub, with irregular fine scratches."""
    whole=seconds+join
    rough=scaled(band(noise(rng,whole),260,1600),.74)
    fine=scaled(band(noise(rng,whole),1800,5200),.24)
    slow=scaled(band(noise(rng,whole),2,11),1)
    tiny=scaled(grit(rng,whole,110,.01,whole-.03,1400,5100),.18)
    made=[a*(.84+.16*b)+c+d for a,b,c,d in zip(rough,slow,fine,tiny)]
    n,j=int(seconds*RATE),int(join*RATE)
    return [made[i]*math.sin(math.pi/2*i/j)+made[n+i]*math.cos(math.pi/2*i/j)
            if i<j else made[i] for i in range(n)]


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
    yield 'slide', scrape(rng('slide')), .32, False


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
