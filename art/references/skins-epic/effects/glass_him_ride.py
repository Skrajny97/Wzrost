"""„Żywy Witraż”, him, on horseback: the same panes, shards and blades where the ride has them."""
from bird import inside, spans
from epic_layers import PART, SKINS, lum, within
from glass import carried, fan, gilt, glow, panes, red, shards, warm

FIGURE = dict(name='skin-living-glass-male', kind='ride', sheet=f'{SKINS}/jezdzcy3/zywy-witraz-on.png')
# Seven blades: the walk's numbers of those that lie this way there, from the horse's tail to the coat.
SHOULDER, EDGES, BLADES = (32.6, 45), (51.5, 42.8, 34.2, 25.6, 17.2, 9, 1.6, -6.5), (4, 6, 8, 9, 7, 5, 1)
SHARDS = [
    [(39.4, 39.4), (36.6, 35.6), (34.4, 32)], [(39, 40), (33.5, 37.9), (29, 36.6), (24.4, 34.9)], [(39.4, 42), (31, 42.8), (22.2, 43.9)],
    [(39.4, 44.6), (33.4, 46.2), (29, 48.6), (24.4, 50.4)], [(39.4, 46.6), (36, 49.4), (33.4, 52.2), (31.2, 55.2)],
]
BEHIND = [[(39.6, 28.4), (36.6, 23.8), (32.4, 16.4)], [(39.4, 32), (35.6, 29.4), (30.6, 23.4)]]
CROWN = [[(40.4, 27.6), (39.4, 21), (38.4, 14.8)], [(43.4, 27), (43, 20), (42.4, 12.8)], [(46.8, 27), (46.8, 18), (47.4, 9.6)], [(49.4, 28), (49.8, 23), (50.4, 18.8)]]
FACE = {35: (41, 41), 36: (41, 48), 37: (41, 47), 38: (41, 47), 39: (41, 48), 40: (41, 46), 41: (41, 46)}
HAND = {54: (55, 57), 55: (54, 58), 56: (52, 58), 57: (52, 58), 58: (52, 58), 59: (52, 58), 60: (55, 58), 61: (50, 51)}


def told(still):
    all_ = still['all']
    skinned = warm({**spans(all_, FACE), **spans(all_, HAND)})
    glassy = {place: c for place, c in all_.items() if place not in skinned}
    paul = shards(inside(glassy, [(20, 33), (31, 34), (32, 30.4), (35, 30.4), (41, 38), (41, 47), (35, 55), (30, 57), (22, 52)], red), SHARDS, 130, 'ruby')
    eye = glow(within(glassy, (42, 30, 48, 34)))
    mask = panes(within(glassy, (41, 27, 51, 36), lambda c: lum(c) > 26), 110)
    return {'all': {
        **carried(inside(glassy, [(43, 43), (50, 43), (50, 54.6), (52, 55), (52, 63), (43, 63), (43, 74), (40, 87), (30, 87), (31, 74), (35, 60), (37, 47), (43, 45)]), FIGURE['name'], 'glass_him_ride.png'),
        **fan(within(all_, (0, 46, 34, 90)), SHOULDER, EDGES, BLADES), **paul,
        **shards(within(glassy, (30, 15, 41, 33), red), BEHIND, 140, 'ruby'), **shards(within(glassy, (37, 9, 52, 29), gilt), CROWN, 145, 'topaz'),
        **{place: (PART[kind], number if kind == 'ruby' else 115, 3) for place, (kind, number) in mask.items()}, **eye, **skinned,
    }}
