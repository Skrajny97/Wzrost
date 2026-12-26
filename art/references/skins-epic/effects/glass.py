"""„Żywy Witraż”, him and her: what lives in the layers of their walks and in the
pictures of their rides, for the light. (epic_layers.py says how.)

A pane is what lies between the leads: pixels of one glass that touch. The leads
(near black, and brown between the golden panes), the bronze rims and the skin are
left out. The light goes from the heart of the breast from pane to pane; how many
panes away one is, is counted on the drawing itself, where all parts lie together.
The blades of the cloak and the shards of crown and shoulders are long panes: the
light runs along each from its root."""
import colorsys
import math
import os

from collections import Counter

from PIL import Image

from bird import bent, beside, dense
from epic_layers import LINE, PART, ROOT, SKIN, lum, skin, within

LONG = 128
# Between two blades near the shoulder, and the inside of the cloak, on horseback.
LEAD = {(10, 23, 66), (3, 13, 44)}
AROUND = [(1, 0), (-1, 0), (0, 1), (0, -1)]
ALSO = AROUND + [(1, 1), (1, -1), (-1, 1), (-1, -1)]


def glass(c):
    """Which glass a colour is; None is lead, bronze or skin."""
    red, green, blue = c[:3]
    light, most, least = lum(c), max(c[:3]), min(c[:3])
    full = (most - least) / most if most else 0
    if light > 225:
        return 'topaz'
    if light < 26 or most - least < 30 or light < 44 and full < .85:
        return None
    hue = 360 * colorsys.rgb_to_hsv(red / 255, green / 255, blue / 255)[0]
    if 12 <= hue < 170:
        return None if red < 165 and light < 106 or full < .62 and light < 190 else 'topaz'
    if hue < 12:
        return None if light < 62 else 'ruby'
    return 'sapphire' if hue < 255 else 'amethyst' if hue < 310 else 'ruby'


def panes(cells, first, least=4):
    """{(x, y): (glass, number)}: every pane of a drawing its own number, from
    `first` on. One smaller than `least` pixels belongs to the pane it touches most."""
    kinds = {place: glass(c) for place, c in cells.items()}
    kinds = {place: kind for place, kind in kinds.items() if kind}
    left, groups = set(kinds), []
    for start in sorted(kinds, key=lambda place: (place[1], place[0])):
        if start not in left:
            continue
        left.discard(start)
        group = [start]
        for x, y in group:
            for a, b in AROUND:
                place = (x + a, y + b)
                if place in left and kinds[place] == kinds[start]:
                    left.discard(place)
                    group.append(place)
        groups.append(group)
    of = {place: n for n, group in enumerate(groups) for place in group}
    for n in sorted(range(len(groups)), key=lambda n: len(groups[n])):
        if len(groups[n]) >= least:
            continue
        near = Counter(of[x + a, y + b] for x, y in groups[n] for a, b in ALSO if (x + a, y + b) in of and of[x + a, y + b] != n)
        if near:
            other = near.most_common(1)[0][0]
            groups[other] += groups[n]
            for place in groups[n]:
                of[place] = other
        groups[n] = []
    big = [group for group in groups if len(group) >= least]
    out = {}
    for n, group in enumerate(big):
        kind = Counter(kinds[place] for place in group).most_common(1)[0][0]
        out.update({place: (kind, first + n) for place in group})
    return out


def ways(sheets, heart, start=0, reach=2):
    """How many panes each is from the heart, over the leads between them: {number: way}.
    `sheets`: the panes of several drawings that lie together in the same place.
    Where a broad bronze rim ends the way, it goes on over the rim."""
    at = {}
    for sheet in sheets:
        for place, (_, number) in sheet.items():
            at.setdefault(place, set()).add(number)
    every = set().union(*at.values())
    far = dict.fromkeys(heart if isinstance(heart, (set, list, tuple)) else [heart], start)
    while every - set(far) and reach < 9:
        touch = {}
        for (x, y), numbers in at.items():
            for a in range(-reach, reach + 1):
                for b in range(-reach, reach + 1):
                    for other in at.get((x + a, y + b), ()):
                        for number in numbers:
                            if number != other:
                                touch.setdefault(number, Counter())[other] += 1
        todo = sorted(far, key=far.get)
        for number in todo:
            for other, often in touch.get(number, {}).items():
                if other not in far and often >= 3:
                    far[other] = far[number] + 1
                    todo.append(other)
        reach += 1
    return far


def told_panes(sheet, far):
    return {place: (PART[kind], number, far[number]) for place, (kind, number) in sheet.items()}


def carried(cells, name, him, reach=3):
    """The panes on horseback, with the numbers they have on foot: where each came to
    lie, the program that seated the rider found (its picture beside the ride's file,
    the grey is the number); which glass it is and how far from the heart, the map of
    the walk says. A pixel of glass is of the pane that lies there, or nearest."""
    walk = Image.open(os.path.join(ROOT, f'art/epic/{name}-walk.map.png')).convert('RGBA')
    panes_ = {piece: (part, piece, along) for part, piece, along, there in set(walk.get_flattened_data()) if there and along < LONG and part < min(SKIN, LINE)}
    seat = Image.open(os.path.join(os.path.dirname(os.path.abspath(__file__)), him)).convert('RGBA')
    at = {(n % seat.width, n // seat.width): c[0] for n, c in enumerate(seat.get_flattened_data()) if c[3]}
    out = {}
    for x, y in (place for place, c in cells.items() if glass(c)):
        near = min(((a * a + b * b, a, b) for a in range(-reach, reach + 1) for b in range(-reach, reach + 1) if (x + a, y + b) in at), default=None)
        if near:
            out[x, y] = panes_[at[x + near[1], y + near[2]]]
    return out


def shards(cells, lines, first, kind=None):
    """Long panes: each pixel is of the line it lies nearest to, 128 and more along it from the root."""
    lines, out = [dense(line) for line in lines], {}
    for (x, y), c in cells.items():
        of = kind or glass(c)
        if not of or lum(c) < 30:
            continue
        (off, way), n = min((beside(line, x, y), n) for n, line in enumerate(lines))
        out[x, y] = (PART[of], first + n, min(255, LONG + round(way)))
    return out


def red(c):
    """A shard of ruby, up to its pink tip; no bronze and no lead."""
    return lum(c) >= 30 and (c[1] < c[0] * .5 or c[2] >= c[1] - 12 and c[0] > c[1] + 24)


def gilt(c):
    """A spike of the golden crown; no lead between two of them."""
    return c[0] > 165 and c[1] >= c[0] * .38 and c[0] >= c[2]


def blue(c):
    """Her blue-black hair; not the lines between its locks nor what is deep in the shadow."""
    return lum(c) >= 20 and c[2] > c[0] + 6


def blade(cells, root, number):
    return {(x, y): (PART['sapphire'], number, min(255, LONG + round(math.dist((x + .5, y + .5), root)))) for (x, y), c in cells.items() if lum(c) > 13}


def fan(cells, root, edges, numbers, long=64, bend=.8):
    """The blades of a ride, which were built there between curves from the shoulder:
    `edges`, the angles these end at, from the hindmost blade's back to the foremost
    one's front (0 is straight down). The leads and the dark inside of the cloak are left out."""
    curves, out = [], {}
    for angle in edges:
        full, half = math.radians(angle), math.radians(angle * bend)
        curve = bent([root, (root[0] - long * .5 * math.sin(half), root[1] + long * .5 * math.cos(half)), (root[0] - long * math.sin(full), root[1] + long * math.cos(full))])
        curves.append([(math.dist((x, y), root), math.atan2(root[0] - x, y - root[1])) for x, y, _ in curve[1:]])
    for (x, y), c in cells.items():
        if lum(c) <= 13 or c[2] <= 2.1 * c[0] or tuple(c[:3]) in LEAD:
            continue
        far, at = math.dist((x + .5, y + .5), root), math.atan2(root[0] - x - .5, y + .5 - root[1])
        n = sum(min(curve, key=lambda one: abs(one[0] - far))[1] > at for curve in curves) - 1
        if 0 <= n < len(numbers):
            out[x, y] = (PART['sapphire'], numbers[n], min(255, LONG + round(far)))
    return out


def warm(cells):
    """The skin of a cheek, a neck or a hand, without gold and red glass and its dark leads."""
    return skin({place: c for place, c in cells.items() if c[1] >= c[0] * .42})


def glow(cells):
    """The eye in the mask: its white heart and the gold that glints round it."""
    return {place: (PART['eyes'], int(lum(c) < 225), 0) for place, c in cells.items() if lum(c) >= 225 or glass(c) == 'topaz'}
