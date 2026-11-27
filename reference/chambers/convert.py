# Cuts the team's Figma drawings into one black SVG per country, in Figma's own coordinates (crop.mjs
# then crops each to its ink). Two exports: group30.svg (Figma's "Group 30", the first set) and
# group31.svg ("Group 31": Lithuania and Estonia redrawn, and Cyprus, Ireland, Luxembourg, Malta and
# the Netherlands added; the rest of it repeats Group 30). A few slips in the drawings are evened out
# (the functions below say which). Each diagram's line width is written to widths.json.
# Usage: python -I convert.py <group30.svg> <group31.svg> <out dir>
import sys, json, re, math
src30, src31, out = sys.argv[1:4]
ELS = {f: re.findall(r'<(?:path|rect)[^>]*/>', open(p, encoding='utf8').read()) for f, p in ((30, src30), (31, src31))}

# country: (export, its elements in document order, the line width it's drawn at). Labels, the
# frames' backgrounds and Group 30's spare drawings (a ring that is no country, a rough Luxembourg,
# the old Lithuania and Estonia) are left out.
COUNTRIES = {
    'austria': (30, [58], 3), 'bulgaria': (30, [64], 2.1), 'czech-republic': (30, [65], 2.5),
    'denmark': (30, [53], 1.5), 'eu': (30, [56], 4), 'finland': (30, [66], 4), 'france': (30, [48, 49, 50], 4),
    'greece': (30, [52], 4), 'hungary': (30, [51], 5), 'italy': (30, [57], 4), 'latvia': (30, [61], 4),
    'poland': (30, [60], 4), 'portugal': (30, list(range(32, 40)), 5), 'romania': (30, [63], 2.05),
    'slovakia': (30, [55], 3), 'spain': (30, [59], 2), 'sweden': (30, [54], 4),
    'iceland': (31, [1, 2, 3, 4, 5], 5), 'luxembourg': (31, [6], 5), 'estonia': (31, [7], 5), 'uk': (31, [8], 5),
    'malta': (31, [9, 10, 11, 12], 5), 'germany': (31, [13], 5), 'netherlands': (31, [14, 15, 16, 17, 18], 5),
    'belgium': (31, list(range(19, 34)), 5), 'ireland': (31, list(range(34, 55)), 5),
    'cyprus': (31, list(range(55, 63)), 5), 'lithuania': (31, [63, 64, 65, 66, 67], 5), 'slovenia': (31, [69], 5),
}

def black(el):
    el = re.sub(r'fill="(?:white|#424242)"', 'fill="#000"', el)
    el = re.sub(r'stroke="(?:white|#424242)"', 'stroke="#000"', el)
    return re.sub(r' (?:fill|stroke)-opacity="[^"]*"', '', el)

def rects(bars):
    return '<path d="' + ''.join(f'M{x0:g} {y0:g}H{x1:g}V{y1:g}H{x0:g}Z' for x0, y0, x1, y1 in bars) + '" fill="#000"/>'

def r3(v): return round(v, 3)

def bars_bulgaria():
    # Figma: bars 1.87..2.7 thick with 1-unit gaps. Here: all 2.1 thick, 1-unit gaps, each block
    # (podium, 9 rows, 5 rows) centred where it was.
    cols = [(323, 362.725), (367.138, 406.861), (411.275, 451)]
    out_ = []
    for centre, n, cs in ((272.198, 2, cols[1:2]), (301.414, 9, cols), (328.041, 5, cols)):
        top = centre - (n * 2.1 + (n - 1)) / 2
        for i in range(n):
            y = top + i * 3.1
            out_ += [(x0, r3(y), x1, r3(y + 2.1)) for x0, x1 in cs]
    return rects(out_)

def bars_czech():
    # Figma: mostly 2.5-thick bars at a 5-unit pitch, six of them 1.9..3.0 thick or nudged, and the
    # right-hand columns a unit off the mirror image of the left. Here: 2.5 thick at a 5-unit pitch in
    # three blocks (5, 5 and 4 rows) with equal gaps between blocks, over the same height; columns
    # 26, 22, 22, 22, 26 wide with 4-unit gaps, symmetric about the middle one.
    cols = [(530, 556), (560, 582), (586, 608), (612, 634), (638, 664)]
    top, bottom = 262.416, 331.44
    gap = (bottom - top - 14 * 2.5 - 11 * 2.5) / 2
    out_ = []
    y = top
    for n, cs in ((5, [cols[0], cols[4]]), (5, [cols[0], cols[4]]), (4, cols)):
        for i in range(n):
            out_ += [(x0, r3(y), x1, r3(y + 2.5)) for x0, x1 in cs]
            y += 5
        y += gap - 2.5
    return rects(out_)

def fix_sweden(el):
    # A sliver of a circle peeks out above the podium (left over from a cut): dropped. The podium's
    # five bars lean 0.5..0.7 degrees as a group: turned level about the podium's middle, then each
    # row of bars set at one height.
    d = re.search(r' d="([^"]*)"', el).group(1)
    subs = re.findall(r'M[^M]*', d)
    keep, polys = [], []
    for sp in subs:
        if sp.startswith('M523.995 632'): continue
        if 'C' in sp: keep.append(sp); continue
        toks = re.findall(r'[MLHVZ]|-?[\d.]+', sp)
        P, i, cmd, x, y = [], 0, None, 0.0, 0.0
        while i < len(toks):
            t = toks[i]
            if t in 'MLHVZ':
                cmd = t; i += 1
                if t == 'Z': continue
            if cmd in 'ML': x, y = float(toks[i]), float(toks[i + 1]); i += 2
            elif cmd == 'H': x = float(toks[i]); i += 1
            elif cmd == 'V': y = float(toks[i]); i += 1
            P.append((x, y))
        polys.append(P)
    def lean(P):
        (ax, ay), (bx, by) = max(zip(P, P[1:] + P[:1]), key=lambda e: math.hypot(e[1][0] - e[0][0], e[1][1] - e[0][1]))
        return (math.atan2(by - ay, bx - ax) + math.pi / 2) % math.pi - math.pi / 2
    w = [math.hypot(max(p[0] for p in P) - min(p[0] for p in P), 1) for P in polys]
    a = sum(lean(P) * wi for P, wi in zip(polys, w)) / sum(w)
    allp = [p for P in polys for p in P]
    cx = sum(p[0] for p in allp) / len(allp); cy = sum(p[1] for p in allp) / len(allp)
    c, s_ = math.cos(-a), math.sin(-a)
    boxes = []
    for P in polys:
        Q = [(cx + (px - cx) * c - (py - cy) * s_, cy + (px - cx) * s_ + (py - cy) * c) for px, py in P]
        xs = sorted(q[0] for q in Q); ys = sorted(q[1] for q in Q)
        boxes.append([(xs[0] + xs[1]) / 2, (ys[0] + ys[1]) / 2, (xs[-1] + xs[-2]) / 2, (ys[-1] + ys[-2]) / 2])
    mids = [sum((o[1] + o[3]) / 2 for o in boxes if abs((o[1] + o[3]) / 2 - (b[1] + b[3]) / 2) < 1.5) /
            sum(1 for o in boxes if abs((o[1] + o[3]) / 2 - (b[1] + b[3]) / 2) < 1.5) for b in boxes]
    for b, m in zip(boxes, mids): b[1], b[3] = m - 2, m + 2          # one height per row
    # Mirror image about the chamber's axis (the arcs span 385..664): a bar and its partner across
    # the axis are averaged; the one on the axis is centred on it.
    A = (385 + 664) / 2
    done = set()
    for i, b in enumerate(boxes):
        if i in done: continue
        mx0, mx1 = 2 * A - b[2], 2 * A - b[0]
        j = min(range(len(boxes)), key=lambda k: abs(boxes[k][0] - mx0) + abs(boxes[k][2] - mx1) + abs(boxes[k][1] - b[1]))
        o = boxes[j]
        if j == i:
            half = (b[2] - b[0]) / 2; b[0], b[2] = A - half, A + half
        else:
            x0, x1 = (b[0] + 2 * A - o[2]) / 2, (b[2] + 2 * A - o[0]) / 2
            b[0], b[2] = x0, x1; o[0], o[2] = 2 * A - x1, 2 * A - x0
        done |= {i, j}
    keep += [f'M{r3(b[0]):g} {r3(b[1]):g}H{r3(b[2]):g}V{r3(b[3]):g}H{r3(b[0]):g}Z' for b in boxes]
    return el.replace(d, ''.join(keep))

def cyprus_podium():
    # Group 31's Cyprus: three stray pieces (left over from a cut: two by the podium's right end, one
    # an arc lying over Malta's label) are dropped, and the podium is redrawn from its own geometry:
    # three 5-wide arcs about one centre, 7 apart like the chamber's bars, cut by the same two slanted
    # lines, centred on the chamber (Figma had the top arc half from a circle 8 units off, and the
    # podium 0.86 units right of the chamber's axis).
    X, CY, m, ya = 353.0, 447.71, 0.46625, 429.65
    d = ''
    for ri in (39.21, 46.21, 53.21):
        ro = ri + 5
        pts = {}
        for r in (ri, ro):
            # right-hand cut: x - X = m (ya - y); with u = CY - y: m^2 (u - (CY - ya))^2 + u^2 = r^2
            k = CY - ya
            a, b, c = 1 + m * m, -2 * m * m * k, m * m * k * k - r * r
            u = (-b + math.sqrt(b * b - 4 * a * c)) / (2 * a)
            pts[r] = (m * (u - k), CY - u)
        (xo, yo), (xi, yi) = pts[ro], pts[ri]
        d += (f'M{r3(X - xo):g} {r3(yo):g}A{r3(ro):g} {r3(ro):g} 0 0 1 {r3(X + xo):g} {r3(yo):g}L{r3(X + xi):g} {r3(yi):g}'
              f'A{r3(ri):g} {r3(ri):g} 0 0 0 {r3(X - xi):g} {r3(yi):g}Z')
    return f'<path d="{d}" fill="#000"/>'

def extent(el):
    # A box that holds the element (a path's control points hold its curves); crop.mjs tightens it.
    if el.startswith('<rect'):
        g = lambda a: float(re.search(f' {a}="([^"]*)"', el).group(1))
        return g('x'), g('y'), g('x') + g('width'), g('y') + g('height')
    xs, ys, cmd, i = [], [], None, 0
    for t in re.findall(r'[A-Za-z]|-?\d*\.?\d+(?:e-?\d+)?', re.search(r' d="([^"]*)"', el).group(1)):
        if t.isalpha():
            assert t in 'MLHVCAZ', t      # Figma writes absolute commands only
            cmd, i = t, 0
            continue
        v = float(t)
        if cmd == 'H': xs.append(v)
        elif cmd == 'V': ys.append(v)
        elif cmd == 'A':                  # rx ry rotation large sweep x y
            if i % 7 == 5: xs.append(v)
            elif i % 7 == 6: ys.append(v)
        else: (xs if i % 2 == 0 else ys).append(v)
        i += 1
    sw = re.search(r' stroke-width="([^"]*)"', el)
    pad = float(sw.group(1)) / 2 if sw and 'stroke="#000"' in el else 0
    return min(xs) - pad, min(ys) - pad, max(xs) + pad, max(ys) + pad

widths = {}
for slug, (src, idx, lw) in COUNTRIES.items():
    parts = []
    for i in idx:
        el = ELS[src][i]
        if slug == 'bulgaria': el = bars_bulgaria()
        elif slug == 'czech-republic': el = bars_czech()
        elif slug == 'sweden': el = fix_sweden(el)
        elif slug == 'cyprus' and i == 55: el = cyprus_podium()
        parts.append(black(el))
    parts = list(dict.fromkeys(parts))      # the bar rebuilds replace a single path
    boxes = [extent(p) for p in parts]
    x0, y0 = min(b[0] for b in boxes) - 4, min(b[1] for b in boxes) - 4
    x1, y1 = max(b[2] for b in boxes) + 4, max(b[3] for b in boxes) + 4
    with open(f'{out}/chamber-{slug}.svg', 'w', encoding='utf8') as f:
        f.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{r3(x0):g} {r3(y0):g} {r3(x1 - x0):g} {r3(y1 - y0):g}">{"".join(parts)}</svg>')
    widths[slug] = lw
json.dump(widths, open(f'{out}/widths.json', 'w'), indent=1)
print(len(widths), 'written')
