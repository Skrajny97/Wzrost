"""„Ptak z Wyraju”, her, on foot."""
from bird import BEHIND, CREST, FAR, FRONT, HERS, LOCKS, NEAR, cloak, deep, eye, shoulder, strands
from epic_layers import SKINS, lum, skin, within

FIGURE = dict(name='skin-bird-of-vyraj-female', kind='walk', sheet=f'{SKINS}/reszta-bw/out/ptak-z-wyraju-ona-chod-gra.png', scripts=f'{SKINS}/reszta-bw', module='birdwwalk')
# Her painted lips, and the shade the mask throws beside the cheek.
NO_SKIN = {(70, 33), (71, 33), (72, 33), (70, 34), (71, 34), *((x, 30) for x in (65, 66, 67, 70, 71, 72, 73))}


def told(still):
    mask, red = still['P.mask'], lambda c: lum(c) > 13 and c[0] > c[1]
    return {
        **cloak(still, HERS),
        'P.plume': strands(within(still['P.plume'], (0, 0, 80, 60), deep), CREST, 'feather', 20),
        'P.hair': strands(within(still['P.hair'], (0, 0, 80, 90), red), LOCKS, 'hair', 1),
        'P.lock': strands(within(still['P.lock'], (0, 0, 80, 90), red), FRONT, 'hair', 8), 'P.lock2': strands(within(still['P.lock2'], (0, 0, 90, 90), red), BEHIND, 'hair', 9),
        'P.mantle': shoulder(still['P.mantle'], (66, 38), NEAR), 'P.farm': shoulder(still['P.farm'], (74, 36), FAR),
        'P.mask': {**eye(within(mask, (65, 25, 70, 28)), {(67, 25), (67, 26), (68, 26)}), **skin({place: c for place, c in within(mask, (65, 30, 74, 37)).items() if place not in NO_SKIN})},
        'P.neck': skin(still['P.neck']),
        'P.arm': skin(within(still['P.arm'], (45, 73, 54, 84))),
    }
