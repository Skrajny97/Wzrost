"""„Duch Gór”, him, on foot: the water runs off the ledge on his shoulder."""
import sys

from epic_layers import DEEPEST, LINE, PART, SKIN, lum, shade, within
from mountain_moth import walk

FIGURE = walk('skin-mountain-spirit-male', 'duch-gor-on', 'mountain-male', 'walk_dm')
GREAT, SMALL, LEDGE, ICICLE = 1, 2, 3, 4

def snow(cells, piece):
    """Lit snow, each heap by itself: how many rows under its top."""
    top = min(y for _, y in cells)
    return {(x, y): (PART['snow'], piece, y - top) for x, y in cells}


def white(layer, box, least=165):
    return {place for place, c in within(layer, box).items() if lum(c) > least and c[2] >= c[0] - 4}


def warm(cells):
    """The skin; the brown shadow under his brow is one of its dark lines, for on a
    dark face it would else be the lightest place."""
    return {place: (SKIN if shade(c) >= DEEPEST else LINE, 0, 0) for place, c in cells.items() if c[0] > c[2] + 14 and c[0] > c[1] + 8}


def told(still):
    ridge, boulder = still['ridge'], still['boulder']
    # (The rock behind the firs is grey there and hidden in most pictures.)
    great, small = white(ridge, (41, 4, 73, 32)), white(ridge, (29, 14, 41, 30))
    icicles = {place for place, c in within(ridge, (32, 53, 44, 61)).items() if c[2] > c[0] + 20 and lum(c) > 60}
    ledge = white(ridge, (28, 44, 60, 53)) - icicles
    return {
        'ridge': {**snow(great, GREAT), **snow(small, SMALL), **snow(ledge, LEDGE), **snow(icicles, ICICLE)},
        'boulder': snow(white(boulder, (48, 34, 74, 58)), LEDGE),
        'head': {**warm(within(still['head'], (66, 25, 80, 41))), (74, 32): (PART['eyes'], 0, 0), (75, 32): (PART['eyes'], 1, 0)},
        'hair': warm(within(still['hair'], (66, 31, 69, 36))),
    }


def rest(k, picture, untraced):
    """The water and its foam are drawn anew in each picture: which stripe a place is
    of and how far down, the program itself knows (STRAND)."""
    own, out = sys.modules['walk_dm'].STRAND[k], {}
    lowest = max(y for (_, y), name in untraced.items() if name == 'foam')
    for (x, y), name in untraced.items():
        if name in ('fall-front', 'fall-deep') and (x, y) in own:
            out[x, y] = (PART['water'], *own[x, y])
        elif name in ('foam', 'drops') and lum(picture[y, x]) > 70:
            out[x, y] = (PART['foam'], int(name == 'drops'), max(0, lowest - y))
    return out
