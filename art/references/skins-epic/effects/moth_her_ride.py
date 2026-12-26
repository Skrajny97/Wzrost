"""„Zmierzchnica”, her, on a horse: one picture, told by its places."""
from epic_layers import DEEPEST, LINE, PART, SKIN, lum, shade
from moth import feeler
from moth_hair import RIDE, hair
from moth_him_ride import wings
from mountain_moth import ride

FIGURE = ride('skin-moth-female', 'zmierzchnica-ona', 'moth-female')
# Her cheek, chin and throat, row by row from where to where; the mask over them is as
# warm in its shadows, the lips are painted. And the lobe of her ear among the hair.
FACE = {35: (39, 40), 36: (39, 44), 37: (39, 45), 38: (39, 46), 39: (39, 46), 40: (39, 46), 41: (39, 44), 42: (40, 43), 43: (41, 42), 34: (36, 37)}


def told(still):
    all_ = still['all']
    thin = {(x, y) for (x, y), c in all_.items() if y < 26 and lum(c) > 55 and c[0] > c[2] + 8}
    face = {(x, y): (SKIN if shade(all_[x, y]) >= DEEPEST else LINE, 0, 0) for y, (left, right) in FACE.items() for x in range(left, right)}
    # Her hair ends where the fur, the mask and, under her shoulder, the wing begin.
    locks = {(x, y): c for (x, y), c in all_.items() if y < 27 and x < 46 or y < 41 and x < 40 or y < 50 and x < 30 or y < 57 and x < 21}
    return {'all': {
        **hair(locks, RIDE, 4.5), **wings(all_, 50), **feeler({place for place in thin if place[0] < 43}, (41, 24), 1), **feeler({place for place in thin if place[0] > 45}, (47, 24), 2),
        **face, (43, 32): (PART['eyes'], 0, 0), (42, 32): (PART['eyes'], 1, 0),
    }}
