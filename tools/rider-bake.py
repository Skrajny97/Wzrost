"""Bakes each placed rider's scale into its picture, so the game draws it at
scale 1 and nothing is resampled in the browser: the figure is scaled about
the saddle (42, 67) by whole rows and columns. Each added (or dropped) line
is chosen where it shows least (a dynamic programme within T pixels of the
exact scale) and is made the way a pixel artist would: an added line widens
the thicker of the two areas it lies between, so outlines, eyes and reins
stay one pixel thin, and a diagonal line crossing it gets one pixel more so
it stays joined; a dropped line's thin features (an eye, an outline) move
into the neighbouring area instead of vanishing. What it still spoils (a
speck on a beard, a broken outline) is fixed by hand afterwards, pixel by
pixel on the enlarged picture.

    python3 -I tools/rider-bake.py PLACED_DIR OUT_DIR [name ...]

PLACED_DIR is tools/rider-place.py's OUT_DIR (its pictures and
measures.json). OUT_DIR gets the baked pictures and bake.json (the rows and
columns added or dropped, and the eye row after). The picture the author
picked goes to src/client/art/riders/<look>.png, the look into
tools/rider-size.json (baked) and walk.rider.large.ids, its reins' ends
into walk.mounts.reindeer.reins.riders (tools/reindeer-reins.py), and
tools/rider-tones.py makes its skin tones.
"""
import json, os, sys
from PIL import Image

src_dir, out_dir = sys.argv[1:3]
only = set(sys.argv[3:])
os.makedirs(out_dir, exist_ok=True)
m = json.load(open(os.path.join(src_dir, 'measures.json')))
W, H, SEAT = 96, 104, (42, 67)
T = 1.0
CLEAR = (0, 0, 0, 0)


def grid(im):
    px = im.load()
    w, h = im.size
    return [[px[x, y] if px[x, y][3] else CLEAR for x in range(w)] for y in range(h)]


def transpose(g):
    return [list(col) for col in zip(*g)]


def runs(lines):
    """For every pixel the length of the run of its colour along the other axis."""
    n, width = len(lines), len(lines[0])
    rl = [[0] * width for _ in range(n)]
    for x in range(width):
        y = 0
        while y < n:
            z = y
            while z + 1 < n and lines[z + 1][x] == lines[y][x]:
                z += 1
            for k in range(y, z + 1):
                rl[k][x] = z - y + 1
            y = z + 1
    return rl


def alike(p, q):
    """One line drawn in near shades (an outline of black and dark brown)."""
    return p == q or (p[3] and q[3] and sum(abs(p[i] - q[i]) for i in range(3)) <= 80)


def links(a, b, x, width):
    """Diagonal joins of a's pixel at x to the line b after it: a like colour
    with no straight join, or any two opaque pixels with only air between them
    (reins in two shades)."""
    p = a[x]
    if not p[3]:
        return []
    out = []
    for d in (-1, 1):
        if not 0 <= x + d < width or not b[x + d][3]:
            continue
        q, side, under = b[x + d], a[x + d], b[x]
        if (alike(q, p) and not alike(under, p) and not alike(side, p)) or (not under[3] and not side[3]):
            out.append(d)
    return out


def costs(lines, rl, weights):
    """ins[r]: a line added between r and r + 1; drop[r]: line r dropped."""
    n, width = len(lines), len(lines[0])
    ins, drop = [0.0] * n, [0.0] * n
    for r in range(n):
        a = lines[r]
        b = lines[r + 1] if r + 1 < n else None
        u = lines[r - 1] if r > 0 else None
        ci = cd = 0.0
        for x in range(width):
            w = weights[r][x]
            p = a[x]
            if b is not None and p != b[x]:
                ra, rb = rl[r][x], rl[r + 1][x]
                k = 0.05
                if max(ra, rb) == 1:
                    k += 1.0
                elif min(ra, rb) == 1:
                    k += 0.05
                k += 0.3 * len(links(a, b, x, width))
                ci += k * w
            if u is not None and b is not None:
                if p == u[x] or p == b[x]:
                    if p[3] and rl[r][x] == 2:
                        cd += 0.15 * w
                    elif p[3] or u[x][3] or b[x][3]:
                        cd += 0.02 * w
                elif p[3]:
                    cd += (0.25 if rl[r - 1][x] >= 2 or rl[r + 1][x] >= 2 else 1.0) * w
        ins[r], drop[r] = ci, cd
    return ins, drop


def mapping(n, c, s, ins, drop):
    """For each output line its source line, c fixed, within T of c + (y - c) / s."""
    g = [None] * n
    g[c] = c
    if s == 1:
        return list(range(n))
    for d in (1, -1):
        ys = list(range(c + d, n if d > 0 else -1, d))
        layer = {(c, False): (0.0, None)}
        hist = []
        for y in ys:
            f = c + (y - c) / s
            new = {}
            for (src, last), (cost, _) in layer.items():
                for st in ((0, 1) if s > 1 else (1, 2)):
                    ns = src + d * st
                    if abs(ns - f) > T:
                        continue
                    special = st != 1
                    if special and last:
                        continue
                    if st == 0:
                        add = ins[src] if 0 <= src < n else 0.0
                    elif st == 2:
                        sk = src + d
                        add = drop[sk] if 0 <= sk < n else 0.0
                    else:
                        add = 0.0
                    key = (ns, special)
                    tot = cost + add
                    if key not in new or tot < new[key][0]:
                        new[key] = (tot, (src, last))
            hist.append(new)
            layer = new
        key = min(layer, key=lambda k: layer[k][0])
        for i in range(len(ys) - 1, -1, -1):
            g[ys[i]] = key[0]
            key = hist[i][key][1]
    return g


def apply(lines, g, rl):
    n, width = len(lines), len(lines[0])
    out = [list(lines[s]) if 0 <= s < n else [CLEAR] * width for s in g]
    for y in range(1, len(g)):
        s0, s1 = g[y - 1], g[y]
        if s1 == s0 and 0 <= s0 < n - 1:
            r = s0
            a, b = lines[r], lines[r + 1]
            new = [a[x] if a[x] == b[x] or rl[r][x] >= rl[r + 1][x] else b[x] for x in range(width)]
            for x in range(width):
                for d in links(a, b, x, width):
                    if not alike(new[x], a[x]) and not alike(new[x + d], a[x]) and not alike(new[x + d], b[x + d]):
                        new[x] = a[x]
            out[y] = new
        elif s1 - s0 == 2 and 0 < s0 + 1 < n - 1:
            r = s0 + 1
            a, p, b = lines[r - 1], lines[r], lines[r + 1]
            for x in range(width):
                if p[x][3] and p[x] != a[x] and p[x] != b[x]:
                    up, dn = rl[r - 1][x], rl[r + 1][x]
                    if up >= 2 and up >= dn:
                        out[y - 1][x] = p[x]
                    elif dn >= 2:
                        out[y][x] = p[x]
                    elif not a[x][3]:
                        out[y - 1][x] = p[x]
                    elif not b[x][3]:
                        out[y][x] = p[x]
    return out


def scale_lines(lines, c, s, weights):
    rl = runs(lines)
    ins, drop = costs(lines, rl, weights)
    g = mapping(len(lines), c, s, ins, drop)
    return apply(lines, g, rl), g


report = {}
for name, v in sorted(m.items()):
    if only and name not in only:
        continue
    s = v['scale']
    im = Image.open(os.path.join(src_dir, name + '.png')).convert('RGBA')
    g0 = grid(im)
    eye = v['row'][0]
    wts = [[2.5 if abs(y - eye) <= 5 else 1.0 for x in range(W)] for y in range(H)]
    g1, gy = scale_lines(g0, SEAT[1], s, wts)
    eye1 = SEAT[1] + (eye - SEAT[1]) * s
    wts1 = [[2.5 if abs(y - eye1) <= 5 else 1.0 for y in range(H)] for x in range(W)]
    t2, gx = scale_lines(transpose(g1), SEAT[0], s, wts1)
    g2 = transpose(t2)
    out = Image.new('RGBA', (W, H))
    out.putdata([p for row in g2 for p in row])
    out.save(os.path.join(out_dir, name + '.png'))
    report[name] = {'scale': s,
                    'rows': [y for y in range(1, H) if abs(gy[y] - gy[y - 1]) != 1],
                    'cols': [x for x in range(1, W) if abs(gx[x] - gx[x - 1]) != 1],
                    'eye': round(eye1, 1)}
json.dump(report, open(os.path.join(out_dir, 'bake.json'), 'w'), indent=1)
print(len(report), 'baked')
