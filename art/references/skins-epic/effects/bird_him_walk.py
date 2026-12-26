"""„Ptak z Wyraju”, him, on foot."""
from bird import FAR, HIS, NEAR, PLUMES, cloak, deep, eye, shoulder, strands
from epic_layers import SKINS, skin, within

FIGURE = dict(name='skin-bird-of-vyraj-male', kind='walk', sheet=f'{SKINS}/reszta-bw/out/ptak-z-wyraju-on-chod-gra.png', scripts=f'{SKINS}/reszta-bw', module='birdwalk')
# The brown line round his wrist beside the golden cuff, and the cheek in the shadow of the mask.
WRIST = {(62, 76), (63, 76), (63, 75)}
CHEEK = {(70, 33), (71, 33), (72, 33)}


def told(still):
    mask, arm = still['P.mask'], still['ARM.src']
    return {
        **cloak(still, HIS),
        'P.plume': strands({(x, y): c for (x, y), c in still['P.plume'].items() if deep(c) and not (x >= 64 and y >= 22)}, PLUMES, 'feather', 20),
        'P.mantle': shoulder(still['P.mantle'], (70, 38), NEAR), 'P.farm': shoulder(still['P.farm'], (75, 37), FAR),
        'P.mask': {**eye(within(mask, (67, 27, 74, 31)), {(70, 28), (70, 29), (71, 29)}), **skin({**within(mask, (67, 34, 77, 41)), **{place: mask[place] for place in CHEEK}})},
        'P.neck': skin(still['P.neck']),
        'ARM.src': skin({place: c for place, c in arm.items() if place[1] >= 77 or place in WRIST}),
    }
