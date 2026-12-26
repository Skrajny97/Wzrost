"""„Duch Gór”, her, on foot: the water runs off the ledge on her shoulder, under the
dark peak, and boils behind her heel."""
import os
import sys

from epic_layers import PART, SKINS, lum, skin, within


def there(*ways):
    return next((way for way in ways if os.path.exists(way)), ways[-1])


# Her program in the folder it was made in or, once that is gone, beside this one.
FIGURE = dict(
    name='skin-mountain-spirit-female', kind='walk', module='mwwalk',
    sheet=there(f'{SKINS}/reszta-bw/out/duch-gor-ona-chod-gra.png', f'{SKINS}/mountain-her-2/finals/duch-gor-ona-chod-gra.png'),
    scripts=there(f'{SKINS}/reszta-bw/mwwalk.py', f'{SKINS}/mountain-her-2/scripts/mwwalk.py').rpartition('/')[0],
)
GREAT, LEDGE, ICICLE = 1, 3, 4
# Her lips keep their rose in every tone.
LIPS = {(70, 32), (71, 32)}


def snow(cells, piece):
    """Lit snow, each heap by itself: how many rows under its top."""
    top = min(y for _, y in cells)
    return {(x, y): (PART['snow'], piece, y - top) for x, y in cells}


def white(layer, box, least=165):
    return {place for place, c in within(layer, box).items() if lum(c) > least and c[2] >= c[0] - 4}


def told(still):
    head, shelf = still['P.head'], still['P.shelf']
    # (The icicles hang from the ice under the ledge, where their first rows are drawn.)
    ice = {place for place, c in within(still['P.icicles'], (24, 48, 46, 64)).items() if c[2] > c[0] + 20 and lum(c) > 60}
    # (The snow in the shade of the peak is greyer; the light specks in the middle of the slab are rock.)
    slab = {(x, y) for x, y in white(still['P.rock'], (43, 30, 66, 50), 190) if y < 38 or y > 41}
    return {
        'P.peak': snow(white(still['P.peak'], (26, 0, 56, 24), 140), GREAT),
        'P.shelf': snow(white(shelf, (24, 42, 60, 52)), LEDGE),
        'P.icicles': snow(ice, ICICLE),
        'P.rock': snow(slab, LEDGE),
        'P.head': {**{place: one for place, one in skin(within(head, (59, 20, 74, 37))).items() if place not in LIPS}, (67, 27): (PART['eyes'], 0, 0), (68, 27): (PART['eyes'], 1, 0), (69, 27): (PART['eyes'], 1, 0)},
    }


def rest(k, picture, untraced):
    """The water and its foam are drawn anew in each picture: which stripe a place is
    of and how far down, the program itself knows (STRAND)."""
    walk, out = sys.modules['mwwalk'], {}
    of = {place: name for place, name in walk.TAG[k].items() if name in ('fall-front', 'fall-deep', 'foam', 'drops') and 0 <= place[0] < 128 and 0 <= place[1] < 128 and picture[place[1], place[0], 3]}
    lowest = max(y for (_, y), name in of.items() if name == 'foam')
    for (x, y), name in of.items():
        if name in ('fall-front', 'fall-deep') and (x, y) in walk.STRAND[k]:
            out[x, y] = (PART['water'], *walk.STRAND[k][x, y])
        elif name in ('foam', 'drops') and lum(picture[y, x]) > 70:
            out[x, y] = (PART['foam'], int(name == 'drops'), max(0, lowest - y))
    return out
