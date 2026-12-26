"""„Duch Gór”, her, on a horse: one picture, told by its places."""
from epic_layers import PART, SKINS, lum, skin, within
from mountain_her_walk import GREAT, ICICLE, LEDGE, snow, there, white

FIGURE = dict(name='skin-mountain-spirit-female', kind='ride', sheet=there(f'{SKINS}/jezdzcy3/duch-gor-ona.png', f'{SKINS}/mountain-her-2/finals/duch-gor-ona-jezdziec-gra.png'))
# The left edge of the bright sheet and its right one, where its white stripe ends,
# by the row; behind it hangs the dark sheet. The stripes have the numbers they have
# on foot: 0 the left edge, 1 to 7 the bright ones, from 8 on the dark sheet.
LEFT = [(47, 19), (55, 19), (56, 18), (60, 17), (63, 16), (67, 15), (70, 14), (72, 13), (75, 12), (78, 11), (81, 10), (84, 10)]
RIGHT = [(47, 28), (50, 28), (52, 27), (54, 26), (57, 26), (59, 25), (63, 24.6), (66, 24), (68, 23), (72, 23), (76, 22), (79, 21), (89, 21)]
TOP, TORN = 48, 85
LIPS, LASHES = {(46, 36), (47, 36), (47, 37)}, {(43, 31), (44, 31), (45, 31)}


def at(way, row):
    for (top, left), (bottom, right) in zip(way, way[1:]):
        if row <= bottom:
            return left + (right - left) * max(0, row - top) / (bottom - top)
    return way[-1][1]


def told(still):
    all_, out = still['all'], {}
    blue = {place: c for place, c in all_.items() if c[2] > c[0] + 14 and lum(c) > 24 or lum(c) > 200 and c[2] > c[0] + 4}
    for y in range(TOP, 95):
        left, right = at(LEFT, y), at(RIGHT, y)
        # (Under the lip of the ledge only the first stripes are to be seen.)
        for x in range(int(left), 25 if y < 50 else int(right + .5)):
            if (x, y) in blue and y < TORN:
                out[x, y] = (PART['water'], 0 if x + .5 < left + 1 and y > 55 else 1 + max(0, min(6, int(7 * (x - .5 - left) / (right - left - 1)))), y - TOP)
        # The dark sheet, as far as the black line of her back and the hip plate.
        x = int(right + .5)
        while y >= 50 and (x, y) in blue and lum(blue[x, y]) < 140:
            out[x, y] = (PART['water'], 8 + max(0, int((x + .5 - right) / 1.7)), y - TOP)
            x += 1
    foam = {(x, y) for x, y in blue if y >= TORN and x < 27 and (x, y) not in out}
    lowest = max(y for _, y in foam)
    out.update({(x, y): (PART['foam'], 0, lowest - y) for x, y in foam})
    icicles = {place for place in blue if 14 < place[0] < 19 and 49 < place[1] < 55 and place not in out and lum(blue[place]) > 60}
    ledge = {place for place in white(all_, (12, 44, 32, 50)) if place not in out}
    slab = white(all_, (27, 37, 38, 40), 190) | white(all_, (26, 44, 41, 50), 190)
    face = {place: one for place, one in skin(within(all_, (37, 26, 50, 39))).items() if place not in LIPS | LASHES}
    return {'all': {
        **out, **snow(white(all_, (17, 13, 34, 24), 140), GREAT), **snow(ledge | slab, LEDGE), **snow(icicles, ICICLE),
        **face, (44, 32): (PART['eyes'], 0, 0), (45, 32): (PART['eyes'], 1, 0),
    }}
