# The Wieże's board (TOWER_BOARD; src/client/tower-board.js; DECISIONS.md,
# "Nowe Wieże: przebudowa", 4): one floor of each of the two looks, cut from
# the PixelLab drafts in art/references/tower-board/ (320 x 512, three floors
# each) so that it repeats up the board without a seam.
#   outside: the tower from outside, one tier a floor, its window the floor's
#            place; cut at the foot of the corbels under a walkway, where the
#            tier below begins with its band of runes.
#   inside:  the tower from inside, one landing a floor, its glowing seal the
#            floor's place; cut under a landing's front edge, where the alcove
#            of the floor below begins. (Draft 4 repeats a little better at
#            its seams, but a floor of it is 178 px tall against 127 here, so
#            the board would show 40% fewer floors; draft 1 it is, with its
#            side stairs blended.)
# A tile is the rows [cut, cut + period) of its draft. The draft's period is
# where its rows repeat best (the mean difference of the rows at the cut and
# a period lower, five rows around it). The tower is a little wider lower
# down (the drafts look up at it), so its rows a period apart differ at the
# sides: there, in the last `blend` rows of the tile, its rows fade into
# those just above the cut, which the tile's own top follows in the draft,
# so that the tile's foot leads into its top. Only the sky round the tower
# (outside: beyond its outline, the darkest pixels) or the side walls and
# stairs (inside: beyond `keep`, the middle columns) are blended; the tower
# and the landing stay as drawn. Writes src/client/art/tower-board/<look>.png
# and prints each tile's size, for TILES in src/client/tower-board-art.js.
# Usage: python3 -I tools/tower-board-tiles.py <repo>
import sys
import numpy as np
from PIL import Image

repo = sys.argv[1]
LOOKS = {
    'outside': {'draft': 'outside-1.png', 'cut': 135, 'period': 173, 'blend': 12, 'sky': True},
    'inside': {'draft': 'inside-1.png', 'cut': 175, 'period': 127, 'blend': 10, 'keep': (92, 228)},
}


def sky_mask(rgb):
    # Beyond the tower's outline on each row: left of its first outline
    # pixel and right of its last, the outline taken as the widest it is
    # over nine rows, so that a row whose outline the drawing left open
    # does not let the mask into the tower.
    height, width, _ = rgb.shape
    dark = rgb.max(axis=2) < 20
    left = np.full(height, width)
    right = np.full(height, -1)
    for y in range(height):
        xs = np.nonzero(dark[y])[0]
        if len(xs):
            left[y], right[y] = xs[0], xs[-1]
    mask = np.zeros((height, width), bool)
    for y in range(height):
        lo, hi = max(0, y - 4), min(height, y + 5)
        l, r = left[lo:hi].min(), right[lo:hi].max()
        if r < 0:
            mask[y] = True
            continue
        mask[y, :max(0, l - 1)] = True
        mask[y, r + 2:] = True
    return mask


def side_mask(rgb, keep):
    height, width, _ = rgb.shape
    mask = np.ones((height, width), bool)
    mask[:, keep[0]:keep[1]] = False
    return mask


for look, rule in LOOKS.items():
    draft = Image.open(f'{repo}/art/references/tower-board/{rule["draft"]}').convert('RGB')
    rgb = np.asarray(draft).astype(np.float32)
    cut, period, blend = rule['cut'], rule['period'], rule['blend']
    mask = sky_mask(rgb) if rule.get('sky') else side_mask(rgb, rule['keep'])
    tile = rgb[cut:cut + period].copy()
    for i in range(blend):
        lower, upper = cut + period - blend + i, cut - blend + i
        weight = (i + 1) / (blend + 1)
        both = mask[lower] & mask[upper]
        tile[period - blend + i, both] = rgb[lower, both] * (1 - weight) + rgb[upper, both] * weight
    out = Image.fromarray(np.clip(np.rint(tile), 0, 255).astype(np.uint8))
    out.save(f'{repo}/src/client/art/tower-board/{look}.png', optimize=True)
    print(look, out.size)
