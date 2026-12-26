"""„Zmierzchnica” as he and she were drawn anew: what lives in the layers they share,
the upper wing with its ring and skull and the lower one with its eye, for the
light of src/client/epic-moth.js. (epic_layers.py says how.) Both were made of one
drawing, so that every place here is the same for him and for her; only his gold
is darker."""
import math

from epic_layers import PART, lum, steps

# The middle of the skull on the upper wing and of the eye on the lower one: the
# light goes out from there.
SKULL, SPOT = (31, 99.5), (54.5, 95)
RING, VEIN, EDGE, AMBER, LOWER = 1, 2, 3, 4, 32
# 16 more on the velvet where a twig hides in it, which only the light shows.
TWIG = 16
# The veins, each by a few places it goes through: the three up to the shoulder and
# the short ones between the ring and the hem.
VEINS = [
    [(28.5, 89.5), (33, 81), (38, 72), (42, 65), (45, 58)], [(38.5, 90.5), (42, 79), (44, 72), (47, 63), (48.4, 58)],
    [(41.4, 110), (43, 101), (45, 91), (47, 80), (49, 68), (50.6, 60)], [(20, 106), (21.4, 102)], [(37.4, 108), (37.4, 112)],
]


def warm(c):
    """Gold, and its dim upper ends in the shadow of the fur."""
    return c[0] > c[2] + 4 and c[0] >= c[1] and lum(c) > 26


def far(place, middle):
    return math.hypot(place[0] + .5 - middle[0] - .5, place[1] + .5 - middle[1] - .5)


def beside(place, way):
    """How far a place is from a line through some others."""
    best = 1e9
    for (ax, ay), (bx, by) in zip(way, way[1:]):
        t = max(0, min(1, ((place[0] - ax) * (bx - ax) + (place[1] - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)))
        best = min(best, math.hypot(place[0] - ax - (bx - ax) * t, place[1] - ay - (by - ay) * t))
    return best


def cloth(cells, golden, lower=0):
    """The velvet: how far each place of it is from the nearest gold, and how far
    along that is. Its black outline is none."""
    out = {}
    for place, c in cells.items():
        if lum(c) > 14:
            way, along = min((math.hypot(place[0] - x, place[1] - y), along) for (x, y), (_, _, along) in golden.items())
            out[place] = (PART['velvet'], lower + max(1, min(15, round(way))), along)
    return out


def drawn(points, step=.25):
    """A line in small steps: (x, y, how far along it, which way it goes there)."""
    out, along = [], 0.0
    for (ax, ay), (bx, by) in zip(points, points[1:]):
        long = math.hypot(bx - ax, by - ay)
        out += [(ax + (bx - ax) * i * step / long, ay + (by - ay) * i * step / long, along + i * step, math.atan2(by - ay, bx - ax)) for i in range(int(long / step))]
        along += long
    return out


def twigs(cells, golden, middle, veins, size):
    """The finer net between the veins, as in a moth's wing: twigs leave each long vein
    by turns to both sides, forward along it, bend back to its way and end before the
    next one; and short ones go out from the ring. {place: how far the light goes to
    it}. `size`: of the wing against the walk's."""
    out = {}

    def grown(x, y, way, bend, long, along):
        gone, spare = 0.0, 1.2
        while gone < long:
            place = (math.floor(x + .5), math.floor(y + .5))
            if gone > spare:
                if place in golden or place not in cells:
                    return
                out.setdefault(place, round(along + gone))
            x, y, gone, way = x + .25 * math.cos(way), y + .25 * math.sin(way), gone + .25, way + bend

    for n, points in enumerate(veins[:3]):
        line, side = drawn(points), -1 if n % 2 else 1
        long, every = line[-1][2], max(4.2, 4.6 * size)
        for one in range(int((long - 7 * size) / every)):
            x, y, on, way = line[min(len(line) - 1, int((3 * size + every * one) / .25))]
            near = min(golden, key=lambda place: math.hypot(place[0] - x, place[1] - y))
            grown(x, y, way + side * .85, -side * .012 / size, (10.5 - 4.5 * on / long) * size, golden[near][2])
            side = -side
    reach = max((far(place, middle) for place, one in golden.items() if one[1] == RING), default=12)
    for one in range(12):
        way = one * math.pi / 6 + .26
        grown(middle[0] + (reach + .4) * math.cos(way), middle[1] + (reach + .4) * math.sin(way), way, 0, 6.5 * size, reach)
    return out


def upper(wing, ring, middle=SKULL, bone=5.6, veins=VEINS, wide=1.8, size=1):
    """The upper wing and the stiff piece on it, the ring with the skull: `middle`
    of it, how far the `bone` reaches, and the ways of the veins."""
    gold, told = {place for place, c in wing.items() if warm(c)}, {}
    for way in veins:
        vein = {place for place in gold if beside(place, way) < wide and place not in told}
        if vein:
            start = min(vein, key=lambda place: far(place, middle))
            for place, on in steps(vein, start, 2).items():
                told[place] = (PART['amber'], VEIN, min(255, round(far(start, middle) + on)))
    # The hem and its dots one after another, from beside the back round to the tip of
    # the wing. (What is left of the veins under the fur is no hem.)
    for place in gold - set(told):
        turn = math.atan2(place[1] - middle[1], place[0] - middle[0]) % (2 * math.pi)
        told[place] = (PART['amber'], EDGE, round(16 * size * min(turn, math.pi * 1.1))) if place[1] > middle[1] - 12 * size else (PART['amber'], VEIN, round(far(place, middle)))
    round_it, skull = {}, {}
    for place, c in ring.items():
        if far(place, middle) < bone:
            if lum(c) > 120 and c[0] > c[2] + 8:
                skull[place] = (PART['skull'], 0, 0)
            elif c[0] > c[2] + 40:
                skull[place] = (PART['skull'], 1, 0)
        elif warm(c):
            round_it[place] = (PART['amber'], RING, round(far(place, middle)))
    # (The cloth beside single dots of the hem takes no light from them.)
    golden = {**{place: one for place, one in told.items() if one[1] == VEIN or any((place[0] + a, place[1] + b) in told for a in (-1, 0, 1) for b in (-1, 0, 1) if a or b)}, **round_it}
    # (The hem's own numbers are its order; the cloth beside it asks how far it is.)
    golden = {place: (part, piece, round(far(place, middle)) if piece == EDGE else along) for place, (part, piece, along) in golden.items()}
    velvet = cloth({place: c for place, c in wing.items() if place not in told}, golden)
    for place, along in twigs(velvet, golden, middle, veins, size).items():
        velvet[place] = (PART['velvet'], TWIG + velvet[place][1], along)
    return {**velvet, **told}, {**cloth({place: c for place, c in ring.items() if place not in round_it and place not in skull}, golden), **round_it, **skull}


def lower(wing, middle=SPOT, eye=3.6, hem=101):
    """The lower wing: amber beneath, with an eye that shines as the skull does; dots
    of its edge from the row `hem` on."""
    told = {}
    for place, c in wing.items():
        if c[0] > c[2] + 30 and lum(c) > 40 or lum(c) > 200:
            way = far(place, middle)
            single = place[1] > hem and lum(c) > 140 and sum((place[0] + a, place[1] + b) in wing and wing[place[0] + a, place[1] + b][0] > wing[place[0] + a, place[1] + b][2] + 30 for a in (-1, 0, 1) for b in (-1, 0, 1) if a or b) < 4
            told[place] = (PART['amber'], LOWER + (RING if way < eye else EDGE if single else AMBER), round(way))
    return {**cloth({place: c for place, c in wing.items() if place not in told}, told, LOWER), **told}


def feelers(walk, k, untraced):
    """The two feelers are drawn anew in each picture, a thin line that bends: which
    it is and how many pixels from its foot, the program itself knows (FEEL)."""
    return {place: (PART['feeler'], *walk.FEEL[k][place]) for place, name in untraced.items() if name == 'antennae' and place in walk.FEEL[k]}


def joined(cells, start):
    """What is one with a place, side by side."""
    todo, out = [start], {start}
    while todo:
        x, y = todo.pop()
        for place in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if place in cells and place not in out:
                out.add(place)
                todo.append(place)
    return out


def feeler(cells, foot, which):
    """A feeler of a still picture: how many pixels from its foot."""
    return {place: (PART['feeler'], which, round(way)) for place, way in steps(cells, foot, 1).items()}
