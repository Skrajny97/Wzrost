"""„Duch Gór”, him, on a horse: one picture, told by its places."""
from epic_layers import PART, lum, within
from mountain_him_walk import GREAT, ICICLE, LEDGE, SMALL, snow, warm, white
from mountain_moth import ride

FIGURE = ride('skin-mountain-spirit-male', 'duch-gor-on', 'mountain-male')
# The left edge of the bright sheet and its right one, where its white stripe ends,
# by the row; behind it hangs the dark sheet.
LEFT = [(45, 21), (54, 20), (62, 17.4), (70, 14.8), (77, 12), (84, 10.6)]
RIGHT = [(45, 29.2), (50, 28.2), (55, 27), (60, 26), (66, 25), (72, 23.4), (78, 22), (84, 21)]


def at(way, row):
    for (top, left), (bottom, right) in zip(way, way[1:]):
        if row <= bottom:
            return left + (right - left) * max(0, row - top) / (bottom - top)
    return way[-1][1]


def told(still):
    all_, out = still['all'], {}
    blue = {place: c for place, c in all_.items() if c[2] > c[0] + 14 and lum(c) > 24 or lum(c) > 200 and c[2] > c[0] + 4}
    # The water, as far as the black line of his back, the hip plate and, under it, its own torn hem.
    for (x, y), c in blue.items():
        left, right = at(LEFT, y), at(RIGHT, y)
        if 45 < y < 89 and left - 1 <= x <= (30 if y < 66 else 29 if y < 77 else 33) and not (y > 83 and lum(c) > 120):
            stripe = 10 + int((x - right) / 1.7) if x + .5 >= right else 0 if x + .5 < left + 1 else 1 + min(8, int(9 * (x - .5 - left) / (right - left - 1)))
            out[x, y] = (PART['water'], max(0, stripe), y - 45)
    foam = {(x, y) for (x, y), c in blue.items() if y > 82 and x < 28 and (x, y) not in out}
    lowest = max(y for _, y in foam)
    out.update({(x, y): (PART['foam'], 0, lowest - y) for x, y in foam})
    icicles = {place for place, c in within(all_, (10, 49, 20, 54)).items() if c[2] >= c[0] and lum(c) > 60}
    ledge = {place for place in white(all_, (7, 43, 28, 49)) if place not in out}
    boulder = {(x, y) for x, y in white(all_, (25, 37, 40, 50)) if 45 < y < 49 or x < 35 and y < 42}
    return {'all': {
        **out, **snow(white(all_, (18, 11, 33, 24)), GREAT), **snow(white(all_, (10, 19, 18, 30)), SMALL), **snow({*ledge, *boulder}, LEDGE), **snow(icicles, ICICLE),
        **warm(within(all_, (37, 25, 48, 40))), (43, 32): (PART['eyes'], 0, 0), (44, 32): (PART['eyes'], 1, 0),
    }}
