# Sizes the diagrams for the background so every line comes out at Figma width 5, the EU 664 canvas
# units wide, and lays them out on its two rings (both radius 2000, as the team set them up): the 12
# biggest on the right ring, 30 degrees apart, the rest plus a second Iceland on the left one, 20
# degrees apart. Each ring is ordered so neighbours keep the most room while they spin (a diagram
# sweeps a circle of its half-diagonal), with the two Icelands apart. Prints the two Seat arrays for
# src/shell/Background.tsx.
# Usage: python -I layout.py <dir of cropped SVGs with widths.json>
import sys, json, re, glob, os, math, random
d = sys.argv[1]
LINE, EU_WIDTH = 5, 664
BIG_COUNT, BIG_RADIUS, SMALL_RADIUS = 12, 2000, 2000
lw = json.load(open(f'{d}/widths.json'))
view = {}
for f in glob.glob(f'{d}/chamber-*.svg'):
    w, h = map(float, re.search(r'viewBox="\S+ \S+ (\S+) (\S+)"', open(f, encoding='utf8').read()).groups())
    view[os.path.basename(f)[8:-4]] = (w, h)
unit = EU_WIDTH / (view['eu'][0] * LINE / lw['eu'])           # canvas units per Figma unit at width 5
size = {s: (round(w * unit * LINE / lw[s]), round(h * unit * LINE / lw[s])) for s, (w, h) in view.items()}
r = {s: math.hypot(*v) / 2 for s, v in size.items()}

def gaps(ring, R):
    c = 2 * R * math.sin(math.pi / len(ring))
    return [c - r[a] - r[b] for a, b in zip(ring, ring[1:] + ring[:1])]

def arrange(items, R):
    # Largest, smallest, next largest, next smallest..., then swaps that keep the smallest gaps widest.
    rest, ring = sorted(items, key=r.get, reverse=True), []
    while rest:
        ring.append(rest.pop(0))
        if rest: ring.append(rest.pop())
    def score(x):
        ice = [k for k, v in enumerate(x) if v == 'iceland']
        if len(ice) == 2 and min(ice[1] - ice[0], len(x) - ice[1] + ice[0]) < len(x) // 3: return -1e9
        g = sorted(gaps(x, R))
        return g[0] * 1000 + sum(g[:3])
    rnd, best = random.Random(1), score(ring)
    for _ in range(20000):
        i, j = rnd.sample(range(len(ring)), 2)
        ring[i], ring[j] = ring[j], ring[i]
        s = score(ring)
        if s >= best: best = s
        else: ring[i], ring[j] = ring[j], ring[i]
    return ring

order = sorted(r, key=r.get, reverse=True)
rings = {'BIG': (arrange(order[:BIG_COUNT], BIG_RADIUS), BIG_RADIUS, 20),
         'SMALL': (arrange(order[BIG_COUNT:] + ['iceland'], SMALL_RADIUS), SMALL_RADIUS, 0)}
NAMES = {'eu': 'EU', 'uk': 'UK', 'czech-republic': 'Czech Republic'}
for name in ('SMALL', 'BIG'):
    ring, R, rot0 = rings[name]
    g = gaps(ring, R)
    print(f'// {name}: {len(ring)} on radius {R}, gaps between neighbours {round(min(g))}..{round(max(g))}')
    print(f'const {name}: Seat[] = [')
    for i, s in enumerate(ring):
        a = 2 * math.pi * i / len(ring)
        pos = [round(R * math.cos(a)), round(R * math.sin(a))]
        rot = (rot0 + 47 * i) % 360
        # Every fifth one turns the other way. The ring itself turns clockwise at 2 degrees a second,
        # so one turning back at 2 would stand still on screen: those turn at 5 (3 back on screen).
        ccw = i % 5 == 2
        speed = 5 if name == 'BIG' or i % 2 or ccw else 2
        label = NAMES.get(s, s.title())
        print(f"  {{ sprite: 'Chamber {s}', pos: [{pos[0]}, {pos[1]}], size: [{size[s][0]}, {size[s][1]}],"
              f"{f' rot: {rot},' if rot else ''} clockwise: {'false' if ccw else 'true'}, speed: {speed} }}, // {label}")
    print(']')
