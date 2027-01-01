"""„Ostatnie Cięcie”, her, on foot. The coat is his."""
import sys

from epic_layers import PART, SKINS
from fire import BEFORE, TRESSES, along, brand, coat, dark, eyes, inside, red, skin

FIGURE = dict(name='skin-last-cut-female', kind='walk', sheet=f'{SKINS}/round-15/finals/smierc-ona-chod-gra.png', scripts=f'{SKINS}/round-15/scripts', module='walk', frame='frame_')
# Her skin, in the colours of the accepted women (round-15/scripts/first.py), and the
# dark lines in it.
SKIN = 'f0bc96 eab087 dc9c78 cb8e71 b47a5c a67359 88624d 6d4a38 e0a87f d09975 c18664 7e5445 9f6b50'
LINES = '5c3629 4a2c1e 3f2e29 4c3a33'


def told(still):
    head = still['HEAD']
    line = [place for place, c in head.items() if '%02x%02x%02x' % c[:3] in ('812f2f', '5d1b1f') and place[1] < 30]
    brow = {place: c for place, c in head.items() if inside([(69, 18), (82, 18), (82, 23), (72, 23), (69, 21)], *place)}
    return {
        'COAT': coat(still['COAT'], (1, 2)), 'HAIR': along(still['HAIR'], TRESSES, 7, dark),
        'HEAD': {**along(brow, [[(79, 22), (75, 20.4), (70, 19.6)]], 6, dark), **brand(line), **eyes([(75, 30), (76, 30), (75, 31), (76, 31)], [(74, 30), (75, 29), (76, 29), (77, 30), (77, 31)], [(76, 31)])},
    }


def rest(k, picture, untraced):
    """Where the fire has a rim of its own in each picture (walk.py rim), it is fire too."""
    return {(x, y): (PART['flame'], 0, 40) for x, y in untraced if y > 78 and x < 62 and red(tuple(int(v) for v in picture[y, x]))}


def settled(k, numbers, picture):
    """What the fire hides of her in picture k, and her skin, wherever it is."""
    layers = {}
    sys.modules['walk'].frame_(k, layers)
    for name in ('hair', 'far arm', 'legs'):
        for x, y in layers[name]:
            if 0 <= x < 128 and 0 <= y < 128 and numbers[y, x, 3] and numbers[y, x, 0] == PART['flame']:
                numbers[y, x, 1] |= BEFORE
    solid = {(int(x), int(y)): tuple(int(v) for v in picture[y, x]) for y, x in zip(*(picture[..., 3] > 0).nonzero())}
    for (x, y), one in skin(solid, SKIN, LINES).items():
        if not numbers[y, x, 3]:
            numbers[y, x] = (*one, 255)
    return numbers
