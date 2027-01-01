"""„Ostatnie Cięcie”, him, on foot."""
import sys

from epic_layers import PART, SKINS
from fire import BEFORE, MANE, along, brand, coat, dark, eyes, inside, skin

FIGURE = dict(name='skin-last-cut-male', kind='walk', sheet=f'{SKINS}/round-14/finals/smierc-on-chod-gra.png', scripts=f'{SKINS}/round-14/scripts', module='walk', frame='frame14')
# His skin, in the colours of the accepted men (round-14/scripts/tint.py), and the
# dark lines in it.
SKIN = 'f0bc96 eab087 e5aa82 e0a87f d09975 c18664 b58162 b47a5c a67359 a0765d 9f6b50 88624d 7e5445 764e47 6d4a38'
LINES = '5c3629 4a2c1e 2a1810 3f2e29'


def told(still):
    head = still['HEAD']
    red = [place for place, c in head.items() if '%02x%02x%02x' % c[:3] == '812f2f']
    # (The hair over his brow is drawn with the mask.)
    brow = {place: c for place, c in head.items() if inside([(67, 11), (80, 11), (80, 17), (72, 17.4), (69, 15), (67, 15)], *place)}
    return {
        'COAT': coat(still['COAT']), 'MANE2': along(still['MANE2'], MANE, 6, dark),
        'HEAD': {**along(brow, [[(78, 16), (74, 14), (69, 12.4)]], 6, dark), **brand(red), **eyes([(74, 24), (74, 25), (75, 25)], [(73, 24), (73, 25), (74, 23), (75, 24), (74, 26), (75, 26)], [(75, 25)])},
    }


def settled(k, numbers, picture):
    """What the fire hides of him in picture k: there it never leaves the sky open. And
    his skin, wherever it is."""
    layers = {}
    sys.modules['walk'].frame14(k, layers)
    behind = {place for name in ('mane', 'far arm', 'legs') for place in layers[name]}
    for (x, y) in behind:
        if numbers[y, x, 3] and numbers[y, x, 0] == PART['flame']:
            numbers[y, x, 1] |= BEFORE
    solid = {(int(x), int(y)): tuple(int(v) for v in picture[y, x]) for y, x in zip(*(picture[..., 3] > 0).nonzero())}
    for (x, y), one in skin(solid, SKIN, LINES).items():
        if not numbers[y, x, 3]:
            numbers[y, x] = (*one, 255)
    return numbers
