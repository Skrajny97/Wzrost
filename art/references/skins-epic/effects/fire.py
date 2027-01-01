"""„Ostatnie Cięcie”: what lives in the god and the goddess of death, for the light of
src/client/epic-fire.js: the black fire of the coat's torn hem and, on a portrait, of
the blade, the cloth beside it, which it lights and climbs, the edge of the blade, the
red line down the mask with its eyes, and the hair. (epic_layers.py says how.)

Of the fire the map says how far each place of it is from the coat's nearest fold,
for that is the way a gust goes through it, and from where its tongues rise: single
spots of it have a number, by which the painter knows how large they are (ROOTS). The
fire is drawn anew at every tick, so it also says what is behind it: where there is
nothing the tongues may leave the sky open, before the trousers and the cloth not."""
import math

from epic_layers import LINE, PART, SKIN, lum

# What is more in the first number of the fire: on the blade; before the figure itself.
BLADE, BEFORE = 32, 64
# How far from the fire the cloth still has its light.
NEAR = 12


def red(c):
    """The crimson of the fire, dark and light."""
    return c[0] > c[1] + 18 and c[1] < 62 and c[0] > c[2] + 12


def bone(c):
    return lum(c) > 58 and not red(c)


def inside(way, x, y):
    """Whether the middle of a pixel lies within a polygon."""
    x, y, out = x + .5, y + .5, False
    for (ax, ay), (bx, by) in zip(way, way[1:] + way[:1]):
        if (ay > y) != (by > y) and x < (bx - ax) * (y - ay) / (by - ay) + ax:
            out = not out
    return out


def burning(cells, way):
    """The fire: what is black or crimson in a polygon, with the few pixels of a shade
    between it and the cloth that lie in the midst of it."""
    flames = {place for place, c in cells.items() if inside(way, *place) and (red(c) or lum(c) < 32)}
    for _ in range(2):
        beside = {(x, y): sum((x + a, y + b) in flames for a in (-1, 0, 1) for b in (-1, 0, 1)) for x, y in cells if inside(way, x, y) and (x, y) not in flames}
        flames |= {place for place, many in beside.items() if many > (3 if lum(cells[place]) < 100 else 5)}
    return flames


def fire(cells, flames, fold, roots, more=0, before=lambda place: False, stretch=1, size=1):
    """The numbers of the fire: how far from the `fold` each place is, and the spots
    its tongues rise from, each a number and a place, `size` pixels to every side."""
    spots = {}
    for number, (x, y) in roots.items():
        for a in range(-size, size + 1):
            for b in range(-size, size + 1):
                if (x + a, y + b) in flames:
                    spots[x + a, y + b] = number
    return {place: (PART['flame'], spots.get(place, 0) + more + (BEFORE if before(place) else 0), min(255, round(stretch * math.hypot(place[0] - fold[0], place[1] - fold[1])))) for place in flames}


def cloth(cells, flames, fold, way=None, stretch=1):
    """The cloth beside it: how far from the fire, and the same way from the fold."""
    out = {}
    for (x, y), c in cells.items():
        if (x, y) in flames or not bone(c) or way and not inside(way, x, y):
            continue
        near = min(max(abs(x - a), abs(y - b)) for a, b in flames)
        if near <= NEAR:
            out[x, y] = (PART['hem'], near, min(255, round(stretch * math.hypot(x - fold[0], y - fold[1]))))
    return out


def brand(places):
    """The red line down the mask, from its top."""
    top = min(y for _, y in places)
    return {(x, y): (PART['brand'], y - top, 0) for x, y in places}


def eyes(iris, hollow=(), heart=()):
    """The red of the eyes, the dark round them (2), and what is white for a moment (3)."""
    return {**{place: (PART['eyes'], 2, 0) for place in hollow}, **{place: (PART['eyes'], 1, 0) for place in iris}, **{place: (PART['eyes'], 3, 0) for place in heart}}


def skin(cells, colours, lines=()):
    """Skin and the dark lines on it, by the drawing's own table of colours."""
    told = {**dict.fromkeys(colours.split(), SKIN), **dict.fromkeys(lines.split() if lines else (), LINE)}
    return {place: (told['%02x%02x%02x' % c[:3]], 0, 0) for place, c in cells.items() if '%02x%02x%02x' % c[:3] in told}


def along(cells, ways, reach, light=lambda c: True):
    """Hair: the lock a pixel lies nearest to, from 1, and how far along it that is."""
    def nearest(x, y, way):
        best, gone = (1e9, 0), 0
        for (ax, ay), (bx, by) in zip(way, way[1:]):
            long = math.hypot(bx - ax, by - ay)
            t = max(0, min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / long ** 2))
            best = min(best, (math.hypot(x - ax - (bx - ax) * t, y - ay - (by - ay) * t), gone + t * long))
            gone += long
        return best
    out = {}
    for (x, y), c in cells.items():
        if light(c):
            (off, far), lock = min((nearest(x + .5, y + .5, way), n) for n, way in enumerate(ways, 1))
            if off <= reach:
                out[x, y] = (PART['hair'], lock, min(255, round(far)))
    return out


# ---- On the way ----
# He and she wear one coat: hers is his, moved.

COAT = [(19, 80), (37.6, 80), (38, 84), (46.6, 84), (46.6, 88), (51, 86), (52.6, 83), (59, 83), (58, 91), (54.6, 96), (54, 104), (45, 111), (19, 111)]
# The nearest fold, and the spots: 1 to 9 on the fire's back, where tongues stream
# away behind, 10 to 14 on the cloth, which they climb, 15 to 20 in the midst of it.
FOLD = (55, 93)
ROOTS = {
    1: (37, 84), 2: (33, 85), 3: (30, 86), 4: (28, 91), 5: (25, 94), 6: (28, 98), 7: (33, 103), 8: (45, 103), 9: (50, 99),
    10: (43, 87), 11: (48, 88), 12: (53, 87), 13: (54, 92),
    15: (35, 90), 16: (33, 94), 17: (39, 93), 18: (38, 99), 19: (45, 93), 20: (46, 99),
}


def moved(way, by):
    return [(x + by[0], y + by[1]) for x, y in way]


def coat(layer, by=(0, 0)):
    flames = burning(layer, moved(COAT, by))
    fold, roots = (FOLD[0] + by[0], FOLD[1] + by[1]), {n: (x + by[0], y + by[1]) for n, (x, y) in ROOTS.items()}
    return {**cloth(layer, flames, fold), **fire(layer, flames, fold, roots)}


# ---- On a portrait ----
# The fire has two sides there, each from its own fold of the coat outwards, and a third
# of its own on the blade; the numbers go on from one to the next.

def sides(cells, left, right, blade, lining=None):
    """Each side: its polygon (`way`), its `fold`, the `roots` of its tongues and the
    polygon in which the cloth or the trousers are behind it (`over`), and the `cloth`
    it climbs; the blade: two polygons (behind the head it is not seen), the hilt it
    begins at, the roots."""
    out, flames = {}, {}
    for name, side in (('left', left), ('right', right)):
        flames[name] = burning(cells, side['way'])
    both = flames['left'] | flames['right']
    for name, side in (('left', left), ('right', right)):
        for place, one in cloth(cells, both, side['fold'], side['cloth']).items():
            out.setdefault(place, one)
        out.update(fire(cells, flames[name], side['fold'], side['roots'], before=lambda place: inside(side['over'], *place), size=1))
    for way in blade['ways']:
        own = burning(cells, way)
        out.update(fire(cells, own, blade['hilt'], blade['roots'], BLADE, size=1))
    hilt = blade['hilt']
    for way in blade['edge']:
        out.update({(x, y): (PART['edge'], min(255, round(math.hypot(x - hilt[0], y - hilt[1]))), 0) for (x, y), c in cells.items() if inside(way, x, y) and (x, y) not in out and lum(c) > 50})
    if lining:
        out.update({(x, y): (PART['lining'], 0, abs(x - lining[0]) + max(0, lining[1] - y) // 3) for (x, y), c in cells.items() if inside(lining[2], x, y) and red(c)})
    return out


# ---- In the saddle ----
# Both riders wear the one coat, and it lies in the same place.

SEATED = [(7, 72), (22.4, 72), (22.4, 74), (20, 77), (20.4, 79), (26, 73.6), (29, 76), (33, 77), (31, 82), (29, 84), (28, 86.4), (27, 90), (24, 93), (7, 93)]
FOLD_SEATED = (31, 80)
ROOTS_SEATED = {
    1: (18, 76), 2: (15, 77), 3: (12, 79), 4: (11, 83), 5: (10, 86), 6: (14, 87), 7: (17, 90), 8: (24, 88),
    10: (22, 77), 11: (25, 79), 12: (29, 78), 13: (28, 83),
    15: (17, 80), 16: (16, 84), 17: (20, 82), 18: (21, 87),
}


def seated(cells):
    flames = burning(cells, SEATED)
    return {**cloth(cells, flames, FOLD_SEATED, [(18, 58), (44, 58), (40, 72), (30, 90), (18, 84)]), **fire(cells, flames, FOLD_SEATED, ROOTS_SEATED)}


# ---- The hair ----
# The ways of the locks, each from the temple to its tip.

MANE = [
    [(66, 14.5), (60, 15), (55, 15.5), (53, 13.5)], [(66, 16.5), (61, 17.5), (56, 19.5), (50, 20.5), (46, 18.5)], [(66, 20.5), (60, 21.5), (54, 23.8), (46, 25), (41, 24.5)],
    [(66, 22), (58, 25.5), (52, 27.5), (45, 29.5), (41, 31.5), (38, 35)], [(66, 22), (60, 28), (57, 30.5), (50, 31.5), (46, 33), (43, 37), (41, 42), (39, 47)],
    [(66, 22), (60, 30), (52, 34), (48, 37.5), (46, 42), (44.5, 47), (42, 50.5), (38, 52)], [(66, 24), (57, 34), (50, 40), (48, 46), (46.5, 51), (43, 55)],
]
TRESSES = [
    [(68, 23), (64, 26.5), (61, 30), (57, 35), (52, 38), (46, 39.5), (42, 41.5), (39, 45), (38, 50)],
    [(68, 25), (66, 31), (63, 36), (59, 38.5), (54, 40.5), (50, 44), (46.5, 48), (45, 54), (44.5, 60), (43, 65), (40, 70), (36, 73), (31, 72), (28, 69)],
    [(68, 25), (63, 36), (54, 40.5), (49, 44), (43, 49), (41.5, 54), (39.5, 60), (36, 64)],
    [(68, 28), (60, 41), (52, 45), (48, 52), (47, 62), (45, 69), (41, 73)], [(68, 30), (57, 44), (53, 54), (51, 62), (48, 70)], [(68, 32), (62, 50), (55, 56), (53.5, 64), (50, 70)],
]


def dark(c):
    """Of black hair what is not its outline."""
    return 17 < lum(c) < 130 and not red(c)
