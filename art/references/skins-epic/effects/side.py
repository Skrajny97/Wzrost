"""The masks of „Ptak z Wyraju” and „Żywy Witraż” seen from the side, a rider or
the eight pictures of a walk, for tools/epic-maps.py: out of the picture and the
mask the drawing comes with (../round-9/scripts/finals9.py), which names the
eyes, the crest, the plume and its spot, or the eyes, the crown, the chest, the
cloak and the robe. All else hangs on those and on the colours, and nothing on
one picture, so that new pictures need no new rules. A woman is told by her long
hair, which has a colour of its own there: it hangs before the feathers, and the
violet under the panes of her robe is a gown, in folds.

    python3 -I side.py bird|glass <picture.png> <its mask.png> <art/epic/….png> [look.png]

look.png shows the picture beside its mask, enlarged.
"""
import colorsys
import math
import sys
from collections import deque

import numpy as np
from PIL import Image

LEGEND = {
    'eyes': 0xFF00C8, 'crest': 0x00C896, 'mantle': 0x009664, 'train': 0x006EB4, 'spot': 0xFF6464,
    'heart': 0xFFF0C8, 'pane': 0xE6463C, 'pane2': 0xF0A03C, 'pane3': 0xAA3CC8, 'pane4': 0x6E1E28, 'slat': 0x3C78F0, 'slat2': 0x5AC8FA, 'slat3': 0x1E3CA0,
    'fold': 0x9646DC, 'fold2': 0xC896FF, 'hair': 0x966E46,
}
THEIRS = {'eyes': 0xFF00C8, 'crest': 0x00A078, 'plume': 0x3CB43C, 'plumeEye': 0x4B2DFF, 'crown': 0xFFD800, 'chest': 0xFFB450, 'shards': 0x2896FF, 'panes': 0xFF5A96, 'hair': 0x966E46}
# Skin and leather, which are as warm as glass.
SKIN = [0x97653F, 0x6D4939, 0xB27460, 0xCB8E71, 0xEAB087, 0xAA6344, 0xCA8462]
# The light on dark blue hair.
BLUE_HAIR = [0x1E2843, 0x364464, 0x3F547E, 0x516F9E, 0x6586B3, 0x232C45, 0x314369, 0x4A6B93]
# The ring of the spots on the feathers that lie in the shade.
DIM = [0x545B4B, 0x525159]


def opened(path):
    return np.asarray(Image.open(path).convert('RGBA')).astype(int)


def lightness(p):
    return .3 * p[..., 0] + .59 * p[..., 1] + .11 * p[..., 2]


def hues(p):
    return np.array([[colorsys.rgb_to_hsv(*(one[:3] / 255))[0] * 360 for one in row] for row in p])


def near(p, colours, by):
    out = np.zeros(p.shape[:2], bool)
    for one in colours:
        out |= (np.abs(p[..., :3] - [one >> 16, one >> 8 & 255, one & 255]).max(-1) <= by) & (p[..., 3] > 0)
    return out


def grown(cells, by=1):
    for _ in range(by):
        out = np.zeros_like(cells)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                out |= np.roll(np.roll(cells, dy, 0), dx, 1)
        cells = out
    return cells


def flood(ok, seeds, corners=True):
    seen = np.zeros_like(ok)
    todo = deque(tuple(s) for s in seeds if ok[tuple(s)])
    for s in todo:
        seen[s] = True
    around = ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1))[:8 if corners else 4]
    while todo:
        y, x = todo.popleft()
        for dy, dx in around:
            n = (y + dy, x + dx)
            if 0 <= n[0] < ok.shape[0] and 0 <= n[1] < ok.shape[1] and ok[n] and not seen[n]:
                seen[n] = True
                todo.append(n)
    return seen


def pieces(cells, corners):
    """The number of its piece for each cell, 0 for none."""
    out, n = np.zeros(cells.shape, int), 0
    for y, x in np.argwhere(cells):
        if not out[y, x]:
            n += 1
            out[flood(cells & (out == 0), [(y, x)], corners)] = n
    return out


def closed(cells, solid):
    """With the single pixels of the drawing that lie in the middle of them."""
    around = sum(np.roll(cells, by, axis).astype(int) for by in (1, -1) for axis in (0, 1))
    return cells | (solid & (around == 4))


def named(mask):
    colours = mask[..., 0] << 16 | mask[..., 1] << 8 | mask[..., 2]
    return lambda name: (colours == THEIRS[name]) & (mask[..., 3] > 0)


def feathers(green, pale, light, ey, ex, down):
    """The feathers of the shoulder with their stripes, and none of the armour's trim."""
    yy, xx = np.mgrid[:green.shape[0], :green.shape[1]]
    shoulder = (yy >= ey + 4) & (yy <= ey + down) & (xx <= ex - 3) & (xx >= ex - 24)
    return (green | (pale & (light < 190) & (yy <= ey + 16) & (xx <= ex - 4.5))) & shoulder


def bird(p, mask, walk):
    at, light = named(mask), lightness(p)
    yy, xx = np.mgrid[:p.shape[0], :p.shape[1]]
    r, g, b = (p[..., i] for i in range(3))
    solid = p[..., 3] > 0
    green = solid & (g >= r) & (g >= b - 4) & (light > 26) & (g - r > 14)
    pale = solid & (r >= b) & (g >= b) & (r - b > 18) & (light > 90)
    blue = solid & (b > r + 6) & (b > g + 4) & (light > 16)
    ey, ex = np.argwhere(at('eyes')).mean(0)
    # The crest: what is feather-coloured round it, but for the gold of the mask.
    face = (xx >= ex - 7) & (yy >= ey - 4) & (yy <= ey + 12)
    his = at('crest')
    # The long hair of a woman hangs before the top of the cloak. (Its shade beside
    # the face goes with the tone of the skin.)
    hair = closed(at('hair'), solid) & ~(grown(near(p, SKIN, 3)) & (light < 54))
    long_haired = hair.any()
    # (The gold edge of her mask lies right under the feathers.)
    edge = long_haired & (yy >= ey - 6.5) & (r >= g)
    crest = (his | (grown(his, 2) & (green | pale) & ~face & (yy <= np.argwhere(his)[:, 0].max() + 1))) & ~(pale & face) & ~hair & ~edge
    spot, middles = np.zeros(solid.shape, bool), []
    marked = pieces(at('plumeEye'), True)
    for n in range(1, marked.max() + 1):
        one = marked == n
        if one.sum() > 3:
            spot |= one | (grown(one) & (pale | blue)) | (long_haired & ((grown(one, 2) & pale) | (grown(one) & near(p, DIM, 4))))
            middles.append((one.sum(), np.argwhere(one).mean(0)))
    # The cloak: the plume, and up to the shoulder no farther from the line between
    # that and the spot than a feather is wide there.
    ok = green & ~spot & ~crest & ~hair
    plume = at('plume') | (grown(at('plume'), 3) & ok)
    if long_haired and walk:
        # Under her hair the plume alone is seen, and the lining beside it is no feather.
        train = closed(flood(plume & ~spot, np.argwhere(at('plume') & ~spot), False), solid & ~spot)
    else:
        big, root = max(middles, key=lambda one: one[0])[1], np.array([ey + 18, ex - 18])
        way = big - root
        long = np.hypot(*way)
        on = ((yy - root[0]) * way[0] + (xx - root[1]) * way[1]) / long ** 2
        # (Towards the body less: there the arm hangs before it.)
        side = ((xx - root[1]) * way[0] - (yy - root[0]) * way[1]) / long
        up = ok & (on >= -.02) & (on < .8) & (side >= -4 - 7 * on) & (side <= 1.5 + 6 * on)
        train = (plume | flood(up | plume, np.argwhere(plume), False)) & ~spot & ~crest
    mantle = feathers(green, pale, light, ey, ex, 15 if long_haired and not walk else 19) & ~crest & ~train & ~hair
    if long_haired:
        crest, mantle = closed(crest, solid & ~edge), closed(mantle, solid)
    return [('hair', hair), ('train', train), ('crest', crest), ('mantle', mantle), ('spot', spot), ('eyes', at('eyes'))]


def alike(p, cells, by):
    """The panes as they are drawn: pixels that touch and are of nearly one
    colour; what is too small for a pane goes to the neighbour most like it."""
    out, n = np.zeros(cells.shape, int), 0
    for y, x in np.argwhere(cells):
        if out[y, x]:
            continue
        n += 1
        todo, own, many = deque([(y, x)]), p[y, x, :3].astype(float), 1
        out[y, x] = n
        while todo:
            v, u = todo.popleft()
            for a, b in ((v + 1, u), (v - 1, u), (v, u + 1), (v, u - 1)):
                if 0 <= a < cells.shape[0] and 0 <= b < cells.shape[1] and cells[a, b] and not out[a, b] and np.abs(p[a, b, :3] - own / many).max() < by:
                    out[a, b] = n
                    own += p[a, b, :3]
                    many += 1
                    todo.append((a, b))
    for i in sorted(range(1, n + 1), key=lambda i: (out == i).sum()):
        me = out == i
        beside = [j for j in np.unique(out[grown(me) & ~me]) if j] if 0 < me.sum() < 4 else []
        if beside:
            mine = p[me][:, :3].mean(0)
            out[me] = min(beside, key=lambda j: np.abs(p[out == j][:, :3].mean(0) - mine).sum())
    return out


def diamonds(cells, origin, way, long, wide):
    """Diamonds over a cloth whose panes are too small to be drawn."""
    yy, xx = np.mgrid[:cells.shape[0], :cells.shape[1]]
    u = way / np.hypot(*way)
    on, side = (yy - origin[0]) * u[0] + (xx - origin[1]) * u[1], (yy - origin[0]) * u[1] - (xx - origin[1]) * u[0]
    a, b = (np.floor(on / long + turn * side / wide).astype(int) for turn in (1, -1))
    return np.where(cells, (a + 50) * 100 + b + 50, 0)


def coloured(numbers, names):
    """Panes that touch by an edge in different colours."""
    ids = [int(i) for i in np.unique(numbers) if i]
    touch = {i: set() for i in ids}
    for a, b in ((numbers[1:], numbers[:-1]), (numbers[:, 1:], numbers[:, :-1])):
        for i, j in {(int(i), int(j)) for i, j in zip(a.ravel(), b.ravel()) if i and j and i != j}:
            touch[i].add(j)
            touch[j].add(i)
    got = {}
    for i in sorted(ids, key=lambda i: -len(touch[i])):
        got[i] = min(k for k in range(9) if k not in {got.get(j) for j in touch[i]})
    if ids and max(got.values()) >= len(names):
        raise SystemExit(f'too few colours: {max(got.values()) + 1}')
    return [(name, np.isin(numbers, [i for i in ids if got[i] == k])) for k, name in enumerate(names)]


def glass(p, mask, walk):
    at, light, hue = named(mask), lightness(p), hues(p)
    h, w = light.shape
    yy, xx = np.mgrid[:h, :w]
    solid, most = p[..., 3] > 0, p[..., :3].max(-1)
    full = (most - p[..., :3].min(-1)) / np.maximum(most, 1)
    # The hair of a woman is as blue as the cloak, only duller.
    long_haired = at('hair').any()
    hair = at('hair') | (long_haired & near(p, BLUE_HAIR, 8))
    blue = solid & (hue > 180) & (hue < 245) & (light > 32) & (full > .4) & ~hair
    warm = solid & ~blue & ((full > .55) | (light > 200)) & (light > 26) & ~near(p, SKIN, 2) & ~hair
    # The lead: much darker than the lightest pixels round it.
    pad = np.pad(np.where(solid, light, 0), 2)
    high = np.sort(np.stack([pad[2 + dy:2 + dy + h, 2 + dx:2 + dx + w] for dy in range(-2, 3) for dx in range(-2, 3)]), 0)[-5]
    lead = (light < .62 * high) & (light < 120)
    eyes, robe = at('eyes'), at('panes')
    ey, ex = np.argwhere(eyes).mean(0)
    rows = np.argwhere(robe)[:, 0]
    face = (((xx >= ex - 9) & (yy <= ey + 4)) | ((xx >= ex - 4) & (yy <= ey + 9))) & (xx <= ex + 8) & (yy >= ey - 4) & ~at('crown')
    panes = warm & ~lead & ~face & (yy <= rows.max())
    if walk or long_haired:
        # The boots are no glass: what is red from the soles up. (A gown hangs as low
        # as they do: in the saddle hers ends at the knee.)
        red = warm & ((hue > 335) | (hue < 8)) & (light < 125) & (walk | (yy > rows.max() - 26))
        panes &= ~grown(flood(red, np.argwhere(red & (yy >= h - (14 if walk else 20)))), 0 if walk else 1)
    skirt = grown(robe) & panes
    # The violet of a gown: folds, and no panes.
    violet = pieces(skirt & (hue > 255) & (hue < 326), False) if long_haired else np.zeros((h, w), int)
    large = np.bincount(violet.ravel())[violet] >= 12
    beside = np.isin(violet, np.unique(violet[grown(large & (violet > 0), 2)]))
    violet = np.where(large | beside, violet, 0)
    skirt &= violet == 0
    panes &= violet == 0
    if walk or long_haired:
        numbers = alike(p, skirt, 46)
    else:
        cells = np.argwhere(robe)
        top, foot = (cells[(rows <= rows.min() + 3) if end else (rows >= rows.max() - 3)].mean(0) for end in (1, 0))
        numbers = diamonds(skirt, top, foot - top, 9, 7)
    rest = pieces(panes & (numbers == 0) & ((yy <= rows.min() + 6) | (not walk)), False)
    numbers = np.where(numbers > 0, numbers, np.where((rest > 0) & (np.bincount(rest.ravel())[rest] >= 3), rest + 20000, 0))
    if long_haired:
        # No specks of wine on the edges of the violet, and nothing of the bronze
        # between its two halves.
        specks = pieces(numbers > 0, False)
        top = np.argwhere(violet)[:, 0].min() if violet.any() else h
        for n in range(1, specks.max() + 1):
            rows_of = np.argwhere(specks == n)[:, 0]
            if len(rows_of) < 4 or (len(rows_of) < 12 and rows_of.max() > top + 4):
                numbers[specks == n] = 0
    # The heart: the lightest pane of the chest.
    chest = [i for i in np.unique(numbers[at('chest')]) if i and not (numbers == i)[skirt].any()]
    heart = numbers == max(chest, key=lambda i: light[numbers == i].sum()) if chest else at('chest')
    if long_haired:
        # (Her breastplate has more of them: those at one place under the chin.)
        breast = np.array([ey + (17 if walk else 13), ex])
        heart = np.isin(numbers, [i for i in chest if np.hypot(*(np.argwhere(numbers == i).mean(0) - breast)) < 6])
    numbers[heart] = 0
    # The panes of the cloak go on from the bright ends the drawing's mask names; a
    # blue lining elsewhere is no glass.
    slats = pieces(flood(blue & (yy > ey + 8), np.argwhere(at('shards') & blue)), False)
    halo = grown(eyes) & warm & (light > 60) & ~eyes
    return coloured(numbers, ['pane', 'pane2', 'pane3', 'pane4']) + [('heart', heart), ('eyes', eyes | halo)] + coloured(slats, ['slat', 'slat2', 'slat3']) + coloured(violet, ['fold', 'fold2'])


def main():
    kind, picture, mask, target = sys.argv[1:5]
    whole, theirs = opened(picture), opened(mask)
    assert whole.shape[:2] == theirs.shape[:2], (whole.shape, theirs.shape)
    walk = whole.shape[1] == 1024
    wide = 128 if walk else whole.shape[1]
    out = np.zeros((*whole.shape[:2], 4), np.uint8)
    for at in range(0, whole.shape[1], wide):
        parts = {'bird': bird, 'glass': glass}[kind](whole[:, at:at + wide], theirs[:, at:at + wide], walk)
        for name, cells in parts:
            colour = LEGEND[name]
            out[:, at:at + wide][cells] = (colour >> 16, colour >> 8 & 255, colour & 255, 255)
        print({name: int(cells.sum()) for name, cells in parts if cells.any()})
    Image.fromarray(out).save(target, optimize=True)
    if len(sys.argv) > 5:
        ground = np.where(whole[..., 3:] > 0, whole[..., :3], 96)
        marked = np.where(out[..., 3:] > 0, out[..., :3] * .75 + ground * .25, ground)
        Image.fromarray(np.concatenate([ground, marked], 0 if walk else 1).astype(np.uint8)).resize((whole.shape[1] * (1 if walk else 2) * 4, whole.shape[0] * (2 if walk else 1) * 4), 0).save(sys.argv[5])


if __name__ == '__main__':
    main()
