# The Wieże's board (src/client/tower-board.js; DECISIONS.md, "Nowe Wieże:
# przebudowa", 4): one floor of the tower seen from outside (1408 A), cut
# from the PixelLab draft art/references/tower-board/outside-1.png (320 x
# 512, three floors) so that it repeats up the board without a seam: one
# tier a floor, its window the floor's place, cut at the foot of the
# corbels under a walkway, where the tier below begins with its band of
# runes.
# The tile is the rows [cut, cut + period) of the draft. The draft's period
# is where its rows repeat best (the mean difference of the rows at the cut
# and a period lower, five rows around it). The tower is a little wider
# lower down (the draft looks up at it), so its rows a period apart differ
# at the sides: there, in the last `blend` rows of the tile, its rows fade
# into those just above the cut, which the tile's own top follows in the
# draft, so that the tile's foot leads into its top. Only the sky round the
# tower (beyond its outline, the darkest pixels) is blended; the tower stays
# as drawn. Writes src/client/art/tower-board/outside.png and prints the
# tile's size, for TOWER_TILE in src/client/tower-board-art.js.
# Usage: python3 -I tools/tower-board-tiles.py <repo>
import sys
import numpy as np
from PIL import Image

repo = sys.argv[1]
DRAFT, CUT, PERIOD, BLEND = 'outside-1.png', 135, 173, 12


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


draft = Image.open(f'{repo}/art/references/tower-board/{DRAFT}').convert('RGB')
rgb = np.asarray(draft).astype(np.float32)
mask = sky_mask(rgb)
tile = rgb[CUT:CUT + PERIOD].copy()
for i in range(BLEND):
    lower, upper = CUT + PERIOD - BLEND + i, CUT - BLEND + i
    weight = (i + 1) / (BLEND + 1)
    both = mask[lower] & mask[upper]
    tile[PERIOD - BLEND + i, both] = rgb[lower, both] * (1 - weight) + rgb[upper, both] * weight
out = Image.fromarray(np.clip(np.rint(tile), 0, 255).astype(np.uint8))
out.save(f'{repo}/src/client/art/tower-board/outside.png', optimize=True)
print('outside', out.size)
