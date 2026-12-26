"""„Żywy Witraż”, her, on foot."""
import math
import sys

from bird import beside, dense, spans, strands
from epic_layers import PART, SKINS, lum, within
from glass import LONG, blade, blue, gilt, glass, glow, panes, red, shards, told_panes, warm, ways

FIGURE = dict(name='skin-living-glass-female', kind='walk', sheet=f'{SKINS}/reszta-bw/out/zywy-witraz-ona-chod-gra.png', scripts=f'{SKINS}/reszta-bw', module='glasswwalk')
BLADES, SHOULDER = ('g8', 'g9', 'g7', 'g1', 'g6', 'g2', 'g5', 'g3', 'g4'), (50.6, 49.4)
SHARDS = [[(63.4, 41), (59.5, 37.4), (55, 33.8)], [(63, 43), (55, 38.8), (48.4, 36.4)], [(63, 45), (55, 43), (47.6, 41.6)], [(62.6, 46.4), (55.4, 46.6), (49.2, 47.8)]]
BEHIND = [[(64, 25.6), (60.4, 17), (56.8, 9.4)], [(62, 29), (57, 22), (52.6, 15.6)], [(60.4, 32.2), (55.4, 28), (50.4, 23.2)]]
CROWN = [[(64.8, 22), (62.6, 9.4)], [(68, 22), (67.8, 5)], [(72.4, 22), (73, 2)], [(76, 22), (78, 10.4)]]
# The folds of the over-gown behind her, as they fall from the waist, and where the waist is.
FOLDS, WAIST = [[(47.7, 99.7), (42.3, 105.2), (35, 109.5)], [(51.8, 104.3), (47.7, 108.8), (42.3, 114.3)], [(53.6, 110.6), (51.8, 115.2), (49.1, 118.8)]], (69, 66)
# Five locks of her hair, the uppermost first, from the root at the temple along the light on their backs.
LOCKS = [
    [(63, 29), (58, 28.6), (53, 27.6), (49, 27.4), (46, 28.4), (43.4, 30), (41.2, 31.9), (38.8, 33.7), (36.6, 35.5), (34.4, 37), (31, 38.3), (28, 37.7), (25, 36.3), (21, 35.2), (17, 34.8), (13, 35.7), (10.6, 36.6), (8.4, 38.6)],
    [(63, 30.6), (58, 30.8), (54, 30.9), (50, 31.4), (47, 32.3), (44.6, 33.7), (42.6, 35.2), (41, 37.2), (39.4, 39.6), (37.2, 41.6), (33.4, 43), (29.6, 42.7), (26.4, 41.2), (22, 40.1), (17, 39.9), (13, 40.8), (10, 42), (8.4, 43.8), (6.8, 45.8), (5.7, 47.6), (5.5, 49.4)],
    [(63, 32.2), (58, 33.3), (52, 34), (48.6, 34.9), (46.6, 36.4), (45, 38.4), (43.6, 40.4), (42, 42.6), (40, 44.8), (37, 46.6), (33, 47.6), (29, 47.2), (25, 45.9), (21, 44.9), (17, 45.5), (14.6, 46.5), (13, 48.2), (11.6, 50.4)],
    [(63, 34), (57, 35.6), (51, 36.8), (48, 38.8), (46.6, 41.2), (45.4, 43.8), (44.4, 46.2), (42.6, 48.4), (40, 50.2), (36.6, 51.7), (32.6, 52.2), (28.6, 51.8), (24.6, 50.4), (20.4, 49.6), (17, 50.2), (15.2, 51.4), (14, 53), (13.4, 54.6), (13.8, 56.2), (15.4, 56.7)],
    [(63, 36), (57, 38), (51, 39.8), (49, 42.6), (48, 45.8), (47, 49), (45.6, 51.8), (43.4, 53.7), (40.4, 55.4), (36.6, 56.6), (32.6, 57.2), (28.6, 57), (24, 56.2), (20.6, 56.7), (19.3, 57.9), (18.5, 59.6)],
]
# The throat by its rows, and under the choker the strip above the breastplate.
NECK = {34: (65, 65), 35: (65, 65), 36: (64, 66), 37: (64, 68), 38: (64, 68), 39: (64, 68), 40: (65, 69), 41: (65, 70), 42: (66, 67), 43: (68, 71)}


def told(still):
    chest, over, strip = {**still['P.trunk'], **still['P.breast']}, still['P.over'], still['P.strip']
    folds = {place for place, c in over.items() if place[1] >= 94 and glass(c) == 'amethyst'}
    lines = [dense(line) for line in FOLDS]
    fall = {(x, y): (PART['violet'], 150 + min((beside(line, x, y)[0], n) for n, line in enumerate(lines))[1], LONG + round(math.dist((x, y), WAIST))) for x, y in folds}
    sheet = {'chest': panes(chest, 10), 'over': panes({place: c for place, c in over.items() if place not in folds}, 40), 'strip': panes(strip, 75)}
    far = ways(sheet.values(), sheet['chest'][71, 46][1])
    arm = panes({place: c for place, c in still['P.arm'].items() if place[1] < 72}, 90)
    top = min(place[1] for place in arm)
    far.update(ways([arm], {number for (x, y), (_, number) in arm.items() if y == top}, 3))
    head = still['P.head']
    eye = glow(within(head, (68, 26, 74, 30), lambda c: lum(c) > 180))
    mask = panes({place: c for place, c in head.items() if place[1] < 31}, 110)
    chest_ = told_panes(sheet['chest'], far)
    return {
        **{f'BL.{name}.0': blade(still[f'BL.{name}.0'], SHOULDER, n) for n, name in enumerate(BLADES, 1)},
        'P.trunk': {place: one for place, one in chest_.items() if place in still['P.trunk']}, 'P.breast': {place: one for place, one in chest_.items() if place in still['P.breast']},
        'P.over': {**told_panes(sheet['over'], far), **fall}, 'P.strip': told_panes(sheet['strip'], far),
        'P.arm': {**told_panes(arm, far), **warm(within(still['P.arm'], (45, 73, 54, 84)))},
        'P.paul': shards(within(still['P.paul'], (0, 0, 128, 128), red), SHARDS, 130, 'ruby'),
        'P.crown': {**shards(within(still['P.crown'], (40, 0, 65, 40), red), BEHIND, 140, 'ruby'), **shards(within(still['P.crown'], (61, 0, 82, 26), gilt), CROWN, 145, 'topaz')},
        'P.head': {**{place: (PART[kind], number, 3) for place, (kind, number) in mask.items() if place not in eye}, **eye, **warm(within(head, (66, 30, 75, 37)))},
        'P.neck': warm(spans(still['P.neck'], NECK)),
        'P.hair': strands(within(still['P.hair'], (0, 0, 66, 62), blue), LOCKS, 'hair', 1, 5.5),
    }


def rest(k, picture, untraced):
    """The violet under-skirt is drawn anew in every picture, between valley lines the program knows: its five folds."""
    walk, out = sys.modules['glasswwalk'], {}
    rise = sys.modules['walklib'].RISE[k % 8]
    for (x, y), name in untraced.items():
        c = picture[y, x][:3]
        if name != 'gown-under-skirt' or lum(c) < 34:
            continue
        row = y - rise + .5
        valleys = [walk.at(line, row) + walk.front(row, k) * share for line, share in walk.VAL]
        fold = max([n for n in range(5) if valleys[n] <= x + .5] or [0])
        out[x, y] = (PART['violet'], 155 + fold, min(255, LONG + round(row - WAIST[1])))
    return out
