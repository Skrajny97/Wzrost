"""„Żywy Witraż”, her, on horseback: the same panes, shards and blades where the ride has them."""
from bird import inside, spans, strands
from epic_layers import PART, SKINS, lum, within
from glass import LONG, blue, carried, fan, gilt, glass, glow, panes, red, shards, warm

FIGURE = dict(name='skin-living-glass-female', kind='ride', sheet=f'{SKINS}/jezdzcy3/zywy-witraz-ona.png')
SHOULDER, EDGES, BLADES = (31.8, 47.5), (52, 43.4, 34.8, 26.4, 18.4, 11, 4.4), (4, 6, 8, 9, 7, 5)
SHARDS = [[(41.6, 42.6), (39, 39), (36.4, 36.6)], [(41, 43.4), (36.6, 40.2), (31.2, 38.4)], [(41, 45), (36, 43.6), (30, 42.4)], [(41, 46.2), (36.6, 46.4), (32, 46.6)]]
BEHIND = [[(41, 31), (39, 26.4), (35.6, 18.4)], [(39.6, 34), (36, 29), (31.4, 23.6)], [(39, 37), (34.6, 34.2), (30.4, 29.4)]]
CROWN = [[(41.4, 30), (40.4, 18.8)], [(44.4, 28), (44.4, 14.8)], [(47.8, 28), (48.4, 12.8)], [(50, 28.4), (51, 24), (52.4, 19.8)]]
# The locks of her hair as the wave of the walk's first picture lays them.
LOCKS = [
    [(40.6, 33.4), (37.3, 33.1), (34.1, 32.4), (31.5, 32.1), (29.6, 32.8), (27.9, 33.8), (26.4, 35), (24.9, 36.1), (23.4, 37.2), (21.9, 38.1), (19.7, 38.7), (17.6, 38.1), (15.6, 37), (12.9, 36), (10.2, 35.6), (7.4, 36.4), (5.8, 37.2), (4.2, 39)],
    [(40.6, 34.6), (37.4, 34.8), (34.8, 34.8), (32.2, 35.1), (30.2, 35.6), (28.7, 36.5), (27.4, 37.4), (26.3, 38.7), (25.2, 40.3), (23.8, 41.5), (21.2, 42.2), (18.7, 41.8), (16.5, 40.5), (13.5, 39.6), (10.1, 39.5), (7.3, 40.4), (5.2, 41.6), (4.1, 43.3), (3, 45.2), (2.2, 46.5), (2.1, 47.9)],
    [(40.6, 35.8), (37.4, 36.7), (33.5, 37.1), (31.3, 37.6), (30, 38.5), (28.9, 39.8), (28, 41.1), (26.9, 42.6), (25.6, 43.9), (23.6, 45), (20.9, 45.5), (18.2, 45), (15.5, 44), (12.7, 43.2), (10, 43.8), (8.3, 44.8), (7.1, 46.4), (6.1, 48.4)],
    [(40.6, 37.2), (36.7, 38.3), (32.8, 39), (30.9, 40.3), (30, 41.9), (29.2, 43.6), (28.5, 45.3), (27.3, 46.7), (25.6, 47.7), (23.3, 48.6), (20.5, 48.7), (17.8, 48.4), (15.1, 47.3), (12.2, 46.9), (9.9, 47.6), (8.6, 48.8), (7.7, 50.3), (7.3, 51.8), (7.5, 53), (8.6, 53.3)],
    [(40.6, 38.7), (36.7, 40.1), (32.8, 41.2), (31.5, 43.1), (30.9, 45.2), (30.2, 47.4), (29.3, 49.3), (27.8, 50.4), (25.8, 51.4), (23.2, 52.1), (20.4, 52.4), (17.7, 52.3), (14.5, 51.9), (12.2, 52.6), (11.3, 53.7), (10.7, 55.3)],
]
FACE = {34: (43, 43), 35: (43, 49), 36: (43, 48), 37: (43, 46), 38: (42, 47), 39: (41, 47), 40: (41, 44), 41: (41, 44), 42: (42, 45)}
HAND = {55: (54, 57), 56: (52, 58), 57: (52, 58), 58: (52, 57), 59: (53, 57)}
WAIST = 61


def told(still):
    all_ = still['all']
    skinned = warm({**spans(all_, FACE), **spans(all_, HAND)})
    glassy = {place: c for place, c in all_.items() if place not in skinned}
    # Two folds of the violet skirt behind the panes and two before them.
    folds = {(x, y): 155 + (0 if x < 32 else 1) if x < 42 else 158 + (x - 46.6 > (88 - y) * .3) for (x, y), c in glassy.items() if y >= 80 and lum(c) > 30 and glass(c) == 'amethyst' and x < 53}
    rest = {place: c for place, c in glassy.items() if place not in folds}
    eye = glow(within(glassy, (44, 31, 49, 33), lambda c: lum(c) > 180))
    mask = panes(within(glassy, (42, 28, 50, 35), lambda c: lum(c) > 26), 110)
    return {'all': {
        **carried(inside(rest, [(36, 48), (42, 43), (51, 43), (52, 59.4), (55, 62), (55, 70), (53, 78), (43, 93), (36, 93), (30, 84), (30, 72)]), FIGURE['name'], 'glass_her_ride.png'),
        **strands(within(glassy, (0, 28, 37, 57), lambda c: blue(c) and c[2] < 2.9 * c[0]), LOCKS, 'hair', 1, 5.5),
        **fan(within(all_, (0, 48, 36, 90)), SHOULDER, EDGES, BLADES),
        **shards(inside(glassy, [(29, 37), (35, 36.6), (36, 36), (39, 36), (42, 41), (42, 47.4), (30, 48)], red), SHARDS, 130, 'ruby'),
        **shards(inside(glassy, [(29, 17), (39, 17), (43, 30), (42, 34), (39, 37.4), (36, 37), (29, 32)], red), BEHIND, 140, 'ruby'),
        **shards(within(glassy, (39, 12, 54, 30), gilt), CROWN, 145, 'topaz'),
        **{(x, y): (PART['violet'], number, LONG + y - WAIST) for (x, y), number in folds.items()},
        **{place: (PART[kind], number, 3) for place, (kind, number) in mask.items()}, **eye, **skinned,
    }}
