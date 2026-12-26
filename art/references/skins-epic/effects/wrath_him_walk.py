"""„Gniew Niebios”, him, on foot: the first figure told by its layers."""
from epic_layers import PART, SKINS, gold, line, lum, within, skin
from wrath import COLLAR, cloak, cloudy, crown, eye, face, sewn

FIGURE = dict(name='skin-wrath-of-heavens-male', kind='walk', sheet=f'{SKINS}/gniew-nowy/A-chod-gra.png', scripts=f'{SKINS}/wrath2', module='walk', parts='parts', ahead=('A',))
NECK = [(46, 46.4, 4.6, 3.8), (48, 40, 3.8, 3.4), (55, 45, 5.6, 4.2), (56.4, 38.4, 4.4, 3.6), (63.2, 40.4, 3.6, 3), (66, 45.4, 5, 3.8)]
FAR = [(78.4, 45, 3.6, 3.6)]
# The lashes over the eye are dark and warm too, and no skin.
LASHES = {(x, 30) for x in range(70, 74)}


def head(layer):
    out = {**crown(layer, [(58, 14), (62, 8), (70, 2), (77, 8), (80, 13)], 25, 25), **eye([(71, 31)], [(72, 31)])}
    vein = {place for place, c in within(layer, (67, 29, 74, 38), lambda c: gold(c) and c[1] > 150 and c[2] < 180 and c[1] - c[2] > 40).items() if place not in out}
    out.update(line(vein, min(vein, key=lambda place: place[1]), 'vein'))
    # (The collar behind his chin is drawn with the head.)
    behind = {place: (PART['billow'], COLLAR + len(NECK), 2 if lum(c) > 120 else 4) for place, c in within(layer, (74, 38, 79, 46)).items() if place not in out and lum(c) > 60 and c[2] >= c[0]}
    return {**out, **behind, **face(layer, (62, 26, 77, 46), but={*out, *behind, *LASHES})}


def told(still):
    robe = still['robe.0']
    return {
        'cloak.0': cloak(still['cloak.0']), 'still.near': cloudy(still['still.near'], NECK, 0, 50), 'still.head': head(still['still.head']),
        'still.farc': {**cloudy(still['still.farc'], FAR, len(NECK), 48), **{place: (PART['stitch'], 9, 0) for place, c in still['still.farc'].items() if gold(c)}},
        'robe.0': {**sewn(robe, (64, 49, 73, 64), (70, 54)), **{place: (PART['stitch'], 8, 0) for place in within(robe, (75, 50, 78, 57), gold)}},
        'arm': skin(within(still['arm'], (57, 76, 72, 87))),
    }
