"""„Zmierzchnica”, him, on a horse: one picture, told by its places."""
from epic_layers import PART, lum
from moth import feeler, joined, lower, upper, warm
from mountain_moth import ride, skin

FIGURE = ride('skin-moth-male', 'zmierzchnica-on', 'moth-male')
SKIN = {
    'd98f6c', 'c07a59', '9f603d', 'ce8f71', 'e2a17f', 'e2a17c', 'b36f4b', 'cd9071', 'd58f6d', 'e39d79', 'e29e78', 'bc7a5b', 'bd7958', 'bf7a5a', '4e2e20', '693928', 'c77e5e',
    'e49c78', 'e3a07c', 'e2a27f', 'e3a17d', 'e29d78', '331c15', '633526', '733c28', 'd08768', 'e2a27e', 'e39e7a', 'cd7f5d', 'b06c4f', '6a3726', '552d1f', '512b1e',
}
# The middle of the skull and of the lower wing's eye; the veins as in the walk.
SKULL, EYE = (15, 78.5), (32, 74.5)
VEINS = [[(15, 71), (19, 64), (22, 60), (25, 54)], [(20, 72), (22, 68), (24.5, 64), (27, 58)], [(23, 85), (24, 78), (25, 73), (26, 67), (28, 61), (29.6, 55)]]


def wings(all_, fur=49):
    """Both wings of the rider, his and hers, which are one drawing: the upper one is
    what its black outline holds together under the last row of the `fur`."""
    light = {place: c for place, c in all_.items() if lum(c) >= 14}
    wing = joined({place for place in light if place[0] < 33 and fur < place[1] < 92}, (22, 77))
    wing |= {(x, y) for (x, y), c in light.items() if x < 28 and 78 < y < 92 and warm(c)}      # and the dots of its hem beyond that line
    ring = {(x, y) for x, y in wing if (x - 15.5) ** 2 + (y - 78.5) ** 2 < 7.3 ** 2 and not (x > 19 and y > 82)}
    above, stiff = upper({place: all_[place] for place in wing - ring}, {place: all_[place] for place in ring}, SKULL, 3.9, VEINS, size=.62)
    # The lower one shows as a thin strip behind the back and, wide, behind the thigh.
    strip = {(x, y): c for (x, y), c in light.items() if 55 <= y < 73 and 31 <= x <= (35 if y < 62 else 33) and warm(c)}
    wide = {(x, y): c for (x, y), c in light.items() if 73 <= y < 88 and 28 <= x < 40 and (warm(c) or y > 80)}
    return {**above, **stiff, **lower({place: c for place, c in {**strip, **wide}.items() if place not in wing}, EYE, 2.2, 81)}


def told(still):
    all_ = still['all']
    near = {(x, y) for (x, y), c in all_.items() if y < 26 and x < 42 and lum(c) > 55 and c[0] > c[2] + 8 and not (x > 38 and y < 14)}
    far = {(x, y) for (x, y), c in all_.items() if lum(c) > 55 and c[0] > c[2] + 8 and (y < 14 and x > 38 or y == 14 and x > 42 or 14 < y < 26 and x > 43 and (y < 24 or x == 47))}
    return {'all': {**wings(all_), **feeler(near, (41, 25), 1), **feeler(far, (47, 25), 2), **skin(all_, (40, 35, 48, 42), SKIN), (43, 31): (PART['eyes'], 0, 0)}}
