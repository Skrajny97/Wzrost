"""„Ptak z Wyraju”, him and her: what lives in the layers of their walks and in the
pictures of their rides, for the light. (epic_layers.py says how.)

A feather of the cloak is told by its own quill, the curve it was drawn along: a
barb counts as the place it grows from. The plumes over the mask and the locks of
her hair are told by lines read off the drawing, from the root to the tip; a pixel
is of the line it lies nearest to, and as far along as the place it lies beside.
On the horse the same curves and lines stand where the ride has them (`moved`)."""
import math

from epic_layers import PART, gold, lum, skin, within

NEAR, FAR = 30, 31


def bent(curve, n=240):
    """A quill of three points as many: (x, y, how far from the root)."""
    a, b, c = curve
    points = [((1 - t) ** 2 * a[0] + 2 * t * (1 - t) * b[0] + t * t * c[0], (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * b[1] + t * t * c[1]) for t in (i / n for i in range(n + 1))]
    return measured(points)


def measured(points):
    way, out = 0.0, []
    for n, point in enumerate(points):
        way += math.dist(point, points[n - 1]) if n else 0
        out.append((*point, way))
    return out


def dense(points, step=.25):
    """The same line in steps of a quarter of a pixel."""
    out = []
    for (x, y), (u, v) in zip(points, points[1:]):
        n = max(1, math.ceil(math.dist((x, y), (u, v)) / step))
        out += [(x + (u - x) * i / n, y + (v - y) * i / n) for i in range(n)]
    return measured(out + [points[-1]])


def beside(line, x, y):
    """How far from the line the middle of a pixel lies, and how far along it."""
    return min((math.hypot(x + .5 - u, y + .5 - v), way) for u, v, way in line)


def width(share, half):
    """Half the width of a feather at a share of its length, as it was drawn."""
    wide = .36 + .64 * min(1, share / .78) ** 1.3
    return half * wide * (math.sqrt(max(0, 1 - ((share - .86) / .14) ** 2)) if share > .86 else 1)


violet = lambda c: c[2] > c[1] + 12 and c[2] > 60
golden = lambda c: c[0] > c[1] - 4 and c[0] > c[2] + 34 and lum(c) > 58


def feather(cells, quill, number, eye=None):
    """One feather of the cloak: green, the blue spot at its end with its dark heart,
    and the golden ring round it. `eye`: how far along it the spot is, and its reach."""
    long, out = quill[-1][2], {}
    for (x, y), c in cells.items():
        off, way = beside(quill, x, y)
        near = eye and abs(way - eye[0]) <= eye[1] and off <= eye[1]
        if near and violet(c):
            out[x, y] = (PART['spot'], number, int(lum(c) < 58))
        elif near and golden(c):
            out[x, y] = (PART['ring'], number, 0)
        elif lum(c) > 13:
            out[x, y] = (PART['feather'], number, max(0, min(255, round(min(long, way) - .95 * off))))
    return out


def strands(cells, lines, part, first, reach=99):
    """Plumes or locks, each pixel of the line it lies nearest to."""
    lines, out = [dense(line) for line in lines], {}
    for x, y in cells:
        (off, way), n = min((beside(line, x, y), n) for n, line in enumerate(lines))
        if off <= reach:
            out[x, y] = (PART[part], first + n, min(255, round(way)))
    return out


def shoulder(cells, neck, number):
    return {(x, y): (PART['feather'], number, round(math.dist((x + .5, y + .5), neck))) for (x, y), c in cells.items() if lum(c) > 13}


def eye(cells, heart):
    """The glowing eye in the mask: its white heart and all that glints round it."""
    return {place: (PART['eyes'], int(place not in heart), 0) for place, c in cells.items() if c[1] > c[0] + 12 and c[1] > 88 or place in heart}


def moved(lines, scale, frm, to):
    """The same lines where the ride has them: `scale` times as large round `frm`, which lies on `to`."""
    across, down = scale if isinstance(scale, tuple) else (scale, scale)
    return [[(to[0] + (x - frm[0]) * across, to[1] + (y - frm[1]) * down) for x, y in line] for line in lines]


def deep(c):
    """No line and not the dark blue inside of cloak and hood."""
    return lum(c) > 13 and not (c[2] > c[1] and lum(c) < 46)


# His plumes, from the one over the beak to the hindmost, root to tip.
PLUMES = [
    [(73.5, 21.5), (71, 17), (68.5, 14), (66, 12)],
    [(69, 21.5), (67.5, 18.5), (64.5, 14.5), (61, 10.5)],
    [(65.5, 20.5), (62, 15.5), (58, 12.8), (52, 11.4)],
    [(65, 20.5), (60.5, 17), (54, 15), (49, 14.6), (44, 14.6)],
    [(65, 21), (59.5, 19.4), (54, 17.4), (46.5, 17), (42, 17), (39, 18.5)],
    [(65, 22), (60, 21.4), (52, 20.8), (45, 21), (42, 24), (39.5, 28), (35.5, 32.5), (31.5, 34.6)],
    [(65, 23.5), (59, 23), (52, 22.8), (46, 25), (43.6, 28.5), (41.5, 34), (39, 39), (36.5, 43), (33, 45.6)],
    [(65, 25), (57.5, 24), (53, 25), (49.5, 28), (47, 32.5), (45.4, 37), (43, 42), (39.5, 45.6)],
]
# Hers.
CREST = [
    [(75.6, 21.5), (76.5, 17.5), (76.4, 12.5)],
    [(74.6, 22.5), (74.6, 15), (73.6, 9.5), (71.5, 6.6), (68.4, 4.4)],
    [(72.6, 20), (72.4, 16), (70.6, 11.5), (68.5, 8.5), (66, 6.4), (61.5, 4.4), (57, 3.4)],
    [(69.6, 21.5), (69, 17.5), (67.5, 13.5), (64.5, 10.4), (61.5, 8.4), (57.5, 6.4), (51, 5.4), (46, 3.6), (44, 2.4)],
    [(67, 19.5), (65.5, 16.5), (63, 14), (60, 11.8), (55, 10), (47, 9), (40, 8.5), (36.5, 6.8), (34, 5.4)],
    [(64, 19.8), (61.5, 17.6), (57, 15.4), (52, 14.2), (45, 14.2), (38, 16.2), (33, 16.2), (30, 14.4), (28, 12.4)],
    [(61.5, 23.5), (57.5, 20.6), (52, 19.8), (46.5, 21), (41.5, 23.6), (37, 25.4), (33, 25.6), (31, 24.4)],
    [(60.5, 25.6), (56, 24), (52, 24.4), (48, 26.4), (44, 28.8), (39, 30.6)],
]
# Her hair: seven locks from the highest to the lowest, from the temple to the tips.
LOCKS = [
    [(61, 28.5), (56, 27), (50, 27.4), (42, 28), (37, 28), (33, 30), (29, 32.6), (26, 34), (22.5, 33.4), (21, 30.6), (22.4, 27.4)],
    [(61, 30), (54, 29), (46, 28.8), (40, 29.4), (36, 31.4), (33, 35), (31, 39), (28, 42), (25, 43.4), (21, 42), (17, 42), (14.6, 43.8), (13.6, 45.4)],
    [(61, 31), (56, 31), (50, 30.9), (43, 31.8), (38.8, 34), (36, 37), (34, 41), (32, 45), (29, 47.4), (24, 48.6), (18, 49), (13, 50.4), (10.6, 52.4), (10, 55.4)],
    [(61, 32.6), (52, 33.4), (46, 34.2), (42, 36), (39.4, 39), (37.6, 43), (36, 48), (33.5, 51), (30, 52), (24, 52), (18, 51.8)],
    [(61, 34), (56, 35), (50, 36), (45, 37.6), (42, 41), (40.6, 46), (39, 51), (36, 54.4), (31, 56), (25, 55.4), (21, 56), (18.6, 58), (17.4, 60.5), (18, 63.4)],
    [(61, 35.4), (54, 37.2), (48, 39), (45, 43), (43.6, 49), (42, 55.4), (40, 60.4), (36, 63.4), (30, 64.6), (25, 66), (22.2, 68), (21.5, 71), (23, 74.4), (26, 75.2)],
    [(61, 37), (55, 38.6), (50, 41.6), (47.6, 47), (46.6, 54), (45.5, 61), (43, 67), (39, 71), (35, 72.4), (32.4, 70.5)],
]
FRONT = [[(60.5, 28.5), (62.4, 33), (65.5, 37.5), (67.6, 41.5), (66.4, 46), (65, 50.5), (66, 54.5)]]
BEHIND = [[(71, 36), (73, 39.5), (76.5, 43.5), (79.5, 47.5)]]
# The feathers of the cloaks from behind to the front: layer, quill, half the width, where the spot is.
HIS = [
    ('f1', [(48.4, 52), (42.4, 74), (12, 96)], 5.6, .78), ('f6', [(52, 56), (55, 84), (53, 107)], 4.8, .80), ('f2', [(48.4, 51), (44, 78), (16.6, 108)], 6.0, .79),
    ('f5', [(50.6, 51), (52, 86), (46.4, 118)], 6.0, .80), ('f3', [(48.8, 51), (46.4, 82), (25, 116.6)], 6.3, .80), ('f4', [(49.6, 51), (49.2, 84), (36.4, 121)], 6.4, .81),
]
HERS = [
    ('w1', [(49.6, 47), (43.6, 70), (14, 92)], 4.9, .78), ('w2', [(50, 46), (45.6, 75), (17.4, 104)], 5.2, .79), ('w5', [(52.6, 46), (53.2, 83), (46, 115)], 5.1, .80),
    ('w3', [(50.6, 46), (47.8, 79), (25.6, 113.4)], 5.4, .80), ('w4', [(51.4, 46), (50.2, 82), (35.8, 118.6)], 5.5, .81),
]


def cloak(still, feathers):
    out = {}
    for number, (name, curve, _, spot) in enumerate(feathers, 1):
        quill = bent(curve)
        out[f'FE.{name}.0'] = feather(still[f'FE.{name}.0'], quill, number, (spot * quill[-1][2], 9.5))
    return out


def cloaked(cells, feathers):
    """The cloak of a rider, one picture: a pixel is of the front-most feather that
    is so wide there; a spot and its ring are of the feather whose spot is nearest."""
    quills = [(measured(line), half, spot) for _, line, half, spot in feathers]
    quills = [(dense([point[:2] for point in line]), half, spot) for line, half, spot in quills]
    spots = [min(line, key=lambda p: abs(p[2] - spot * line[-1][2]))[:2] for line, _, spot in quills]
    out = {}
    for (x, y), c in cells.items():
        if lum(c) <= 13:
            continue
        far, number = min((math.dist((x + .5, y + .5), spot), n) for n, spot in enumerate(spots, 1))
        if far <= 7 and violet(c):
            out[x, y] = (PART['spot'], number, int(lum(c) < 58))
            continue
        if far <= 7 and golden(c):
            out[x, y] = (PART['ring'], number, 0)
            continue
        ways = [beside(line, x, y) for line, _, _ in quills]
        over = [off - width(way / line[-1][2], half) for (off, way), (line, half, _) in zip(ways, quills)]
        front = next((n for n in range(len(quills) - 1, -1, -1) if over[n] <= .4), over.index(min(over)))
        if over[front] <= 1.6:
            off, way = ways[front]
            out[x, y] = (PART['feather'], front + 1, max(0, round(way - .95 * off)))
    return out


def spans(cells, rows):
    """The pixels of rows, each from its first to its last."""
    return {(x, y): cells[x, y] for y, (left, right) in rows.items() for x in range(left, right + 1) if (x, y) in cells}


def inside(cells, corners, wanted=lambda colour: True):
    """The pixels whose middle lies within a shape."""
    def within_it(x, y):
        odd = False
        for (a, b), (c, d) in zip(corners, corners[1:] + corners[:1]):
            if (b > y) != (d > y) and x < a + (y - b) * (c - a) / (d - b):
                odd = not odd
        return odd
    return {(x, y): c for (x, y), c in cells.items() if within_it(x + .5, y + .5) and wanted(c)}


green = lambda c: c[1] >= c[0] + 6 and c[1] > c[2]
leafy = lambda c: deep(c) and (green(c) or lum(c) > 150)
