"""„Gniew Niebios”, her, on foot. The cloak, the cloud and the hair are his."""
from epic_layers import PART, SKINS, gold, line, skin, steps, within
from wrath import cloak, cloudy, crown, eye, face

FIGURE = dict(name='skin-wrath-of-heavens-female', kind='walk', sheet=f'{SKINS}/gniew-ona/ona-chod-gra.png', scripts=f'{SKINS}/wrath2', module='walkw', parts='parts')
NECK = [(47.5, 45.5, 4.6, 3.6), (48, 39.6, 4.4, 3.4), (54.6, 43.6, 5, 4.4), (55.6, 37.6, 4.4, 3.4), (60, 40.4, 3.6, 3.2), (62.6, 44.6, 3.8, 4)]
FAR = [(77.4, 41, 2.8, 3.8)]
BROW = {(70, 28), (71, 28), (72, 28)}
LASHES = {(x, 30) for x in range(69, 73)}
LIPS = {(74, 35), (73, 36), (74, 36), (74, 37)}
warm = lambda c: c[0] > c[2] + 30 and c[0] > c[1] + 12


def head(layer):
    out = {**crown(layer, [(60, 15), (63, 11), (69, 7), (75, 11), (78, 14)], 25, 25), **eye([(70, 31)], [(71, 31), (72, 31)])}
    vein = {place for place, c in within(layer, (67, 32, 72, 38), lambda c: gold(c) and c[1] > 150 and c[1] - c[2] > 44).items()}
    out.update(line(vein, min(vein, key=lambda place: place[1]), 'vein'))
    out.update({place: (PART['stitch'], 0, 0) for place in within(layer, (70, 48, 75, 51), gold)})
    bare = {place: c for place, c in within(layer, (66, 26, 77, 47), warm).items() if place not in {*out, *BROW, *LASHES, *LIPS}}
    return {**out, **skin(bare)}


def gown(layer):
    """The gold of her gown answers after the breast: down the band in front, and then the flowers on the back."""
    band = within(layer, (74, 72, 82, 107), gold)
    out = {(x, y): (PART['stitch'], 18 + (y - 74) // 2, 0) for x, y in band}
    flowers = within(layer, (52, 98, 66, 120), gold)
    return {**out, **{place: (PART['stitch'], 34 + round(way), 0) for place, way in steps(flowers, min(flowers, key=lambda place: place[1]), 2).items()}}


def told(still):
    torso = within(still['torso'], (66, 46, 82, 72), gold)
    return {
        'cloak.0': cloak(still['cloak.0']), 'near': cloudy(still['near'], NECK, 0, 49), 'farc': cloudy(still['farc'], FAR, len(NECK), 46), 'head': head(still['head']),
        'torso': {(x, y): (PART['stitch'], max(0, y - 49), 0) for x, y in torso}, 'gown': gown(still['gown']), 'arm': skin(within(still['arm'], (58, 74, 66, 84))),
    }
