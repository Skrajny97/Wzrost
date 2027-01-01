"""What each part of an epic skin's picture is and which way it runs, for its
living effects (src/client/epic-paint.js): out of the drawing and its mask.

An epic skin (`living` of an outfit in data/cosmetics.json) moves by itself:
the water runs down the cloak, a light goes through the veins of a storm. For
that the page has to know more of a picture than its colours, and it is worked
out here once, so that a phone counts nothing: a picture of the same size as
the drawing, clear where nothing moves, else

  red    the part, by its number in PARTS,
  green  and
  blue   two numbers of that part:

  water, foam   (of a waterfall drawn in layers the stripe, from the left, 10 and
                more on the dark sheet behind; how many rows under the ledge)
                the strand of the current, a pixel wide, from the left, and in
                the two highest bits how fast it runs (0 at the edge of the
                cloak, 3 in its middle); how far down the current it lies
  snow          0; 0
  crown         the spike, 0 for the band they stand on; how high in it
  lightning     how far down its vein from the shoulder; 0
  vein          the same on the face
  cloud         how far the nearest vein is, at most 15; how far down its
                vein that place is, so that a light in the vein lights it
  staff         the spark, 0 for the ball; how far from the ball's middle
  bolt          1 on its edge; how high over the palm
  eyes          of a moth's mask how far from the iris in the hollow round it,
                else 0; 0
  velvet        the cloth of a moth's wing: 0 on a rib, then the steps the light
                fades by round one, or, within the ring, WITHIN and those round
                the skull; 16 more on the wing's edge, 32 more on the second
                wing; how far the skull on it is, which is the way the light goes
  amber         (of one drawn in layers: 1 its ring, 2 a vein, 3 its edge and the
                dots there, 4 the amber underside, 32 more on the lower wing; how far
                it is from the skull)
                what is gold and brown on the wing: 1 for the ring round the
                skull, else 0, and the same two marks; how far the skull is
  skull         0 for bone, 1 for its hollows, 32 more for the second; 0
  feeler        how far from its tip; 0
  blade         as velvet, but for the first five bits; how far the skull is
  feather       of a bird: the tick at which the light comes to it; 0
  spot, ring    the blue of the spot at a feather's end and the gold round it:
                the same tick for all of one; 1 for its dark heart, else 0
  string, bow   how high over the string's foot; 0
  topaz, ruby,
  amethyst,
  sapphire      glass, by its own colour: the tick at which the light comes to
                the pane; the pane's number
  violet        a fold of a gown, which the light goes down: the same two
  hair          long hair before a bird's feathers: the tick at which the gleam
                slides over it; 0
  eyes          of these two: the tick at which the light comes to them; 0 for
                the white in their middle, else 1
  billow        of a storm drawn in layers: which ball of the cloud it is, in
                the order the light goes, from 16 on those round the neck; how
                deep in it, 0 in its middle, 7 in the crease to the next
  stitch        gold sewn on its cloth: how far along it from its middle; 0
  crown, eyes   of such a one: 8 more on the rim of a spike; 0 for the white of
                the eye and 1 for its iris
  flame         the black fire of a coat's torn hem and of a blade: the spot its
                tongues rise from, 0 for none, 32 more on the blade, 64 more where
                the figure itself is behind it; how far it is from the coat's
                nearest fold, or from the hilt
  hem           the cloth beside it: how far from the fire, at most 12; the same way
                from the fold
  edge          of the blade: how far from the hilt; 0
  brand         the red line down the mask: how many rows from its top; 0
  lining        the red inside of the coat: 0; how far from its middle
  eyes, hair    of this one: 1 for the red, 2 for the dark hollow round it, 3 for
                what is white for a moment; and as of a moth, the lock, how far along

The mask (art/epic/<picture>.png) has one flat colour for each part (LEGEND)
and is drawn with the picture. What is in the mask alone (ALONE) helps to work
the map out: the ribs of a moth's wing, which show only while the light goes
through them, where a bird's feathers grow and the quills of its cloak, and
which panes are one, for two that touch have not the same colour. The current
follows the folds as they are drawn: their direction comes from the light and
the dark of the water itself.

A figure that was put together out of layers, each of them one drawing which
only moves and sways (from 26.12.2026 on), needs no such rules. What is what is
numbered once, on the still drawing, and every pixel of its pictures knows from
where on it it came (art/references/skins-epic/effects/epic_layers.py): the light
cannot flicker from one picture to the next, and goes on where an arm hides it.
Its source is art/epic/<picture>.map.png: in red the part, or SKIN and LINE where
it is skin or a dark line round it, for the tones (tools/walk-tones.py); in green
which piece of its kind it is (which feather, pane, strand, billow), and in blue
how far along it. When the light comes to each piece and how fast it goes on along
it is said here (FLIGHT, …), and the map has the ticks, as above; a storm's and a fire's
are the source's own numbers, which their painters count by themselves. (Of a fire the
portrait comes the same way, art/epic/<picture>.map.png.)

One map serves every skin tone of its picture, so no skin may be in a mask:
fingers would flash with the bolt they hold (test/epic-fx.test.js looks).
Numbers the painter takes for the same are one here (down, NEAR), and the files
are stored thin (tools/thin-art.py): a storm's are half as large for it.

    python3 -I tools/epic-maps.py [--view FOLDER]

makes them all anew; --view also writes them enlarged beside the drawings, the
strands striped, to look at.
"""
import colorsys
import heapq
import importlib.util
import io
import json
import math
import os
import sys
from collections import deque

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART = os.path.join(ROOT, 'src/client/art')
MASKS = os.path.join(ROOT, 'art/epic')

PARTS = {
    'water': 1, 'foam': 2, 'snow': 3, 'eyes': 4, 'crown': 5, 'lightning': 6, 'vein': 7, 'staff': 8, 'bolt': 9, 'cloud': 10,
    'velvet': 11, 'amber': 12, 'skull': 13, 'feeler': 14, 'blade': 15, 'feather': 16, 'spot': 17, 'ring': 18, 'string': 19, 'bow': 20, 'topaz': 21, 'ruby': 22, 'amethyst': 23, 'sapphire': 24, 'violet': 25, 'hair': 26, 'billow': 27, 'stitch': 28,
    'flame': 29, 'hem': 30, 'edge': 31, 'brand': 32, 'lining': 33,
}
# In the source of one put together out of layers alone: a dark line round the
# skin, and the skin.
LINE, SKIN = 254, 255
# Of the mask alone, with the part it is in the map: a rib of a moth's wing; and
# where a bird's feathers grow, with the quills of its cloak. The panes of a
# window have a few colours, so that no two that touch have the same; which glass
# each pixel of them is, its own colour tells (GLASS); but the folds of a gown
# are all of one, the violet.
PANES = ('heart', 'pane', 'pane2', 'pane3', 'pane4')
SLATS = ('slat', 'slat2', 'slat3')
FOLDS = ('fold', 'fold2')
ALONE = {'rib': 'velvet', 'crest': 'feather', 'mantle': 'feather', 'train': 'feather', 'quill': 'feather', **dict.fromkeys(PANES + SLATS, 'topaz'), **dict.fromkeys(FOLDS, 'violet')}
# Up to which hue, round the circle from violet on, each glass goes.
GLASS = [(170, 'topaz'), (255, 'sapphire'), (330, 'amethyst'), (372, 'ruby'), (400, 'topaz')]
LEGEND = {
    0x0060FF: 'water', 0x00E8FF: 'foam', 0xFFFFFF: 'snow', 0xFF00C8: 'eyes', 0xFFD800: 'crown',
    0xFF7800: 'lightning', 0xFF3C3C: 'vein', 0xA0FF00: 'staff', 0x00C850: 'bolt', 0x8C5AE6: 'cloud',
    0x5028A0: 'velvet', 0xD29628: 'amber', 0xFFFAAA: 'skull', 0xE6C8A0: 'feeler', 0xFFAA00: 'blade', 0xB478FF: 'rib',
    0x00C896: 'crest', 0x009664: 'mantle', 0x006EB4: 'train', 0x64FFC8: 'quill', 0xFF6464: 'spot', 0xC8FFFF: 'string', 0xD2A050: 'bow',
    0xFFF0C8: 'heart', 0xE6463C: 'pane', 0xF0A03C: 'pane2', 0xAA3CC8: 'pane3', 0x6E1E28: 'pane4', 0x3C78F0: 'slat', 0x5AC8FA: 'slat2', 0x1E3CA0: 'slat3', 0x9646DC: 'fold', 0xC896FF: 'fold2',
    0x966E46: 'hair',
}
# Where a skin's pictures lie, with the end of the mask's name and the width of
# one picture where there are several in a row.
KINDS = {'portraits': ('', None), 'walkers': ('-walk', 128), 'riders': ('-rider', None)}
AROUND = [(1, 0), (0, 1), (1, 1), (1, -1), (-1, 0), (0, -1), (-1, -1), (-1, 1)]
# A light goes down a vein so many pixels at once (FAST of epic-paint.js).
FAST = 6
# How far from a vein the cloud still takes its light, in the steps the light
# fades by (epic-paint.js cloud); farther off it takes none.
NEAR = [1, 1, 2, 3, 4, 5, 6, 7, 9, 9]
FAR = 15
# How far the ring round a moth's skull reaches, and how far behind the light is
# at the edges of the wing; the first step of the light within the ring
# (WITHIN of epic-moth.js), and the one so far from a rib that it gets none.
RING = 10.5
LATE = 6
WITHIN = 8
DARK = 6

# The light of a bird goes so many pixels at once along its feathers, and as a
# gleam so many down its hair. How near the eyes its crest begins, how much later
# than there the light comes to the shoulders and to the cloak, how far it is
# behind at the ends of the barbs, and how dark the heart of a spot is.
FLIES = 2
SLIDES = 4
BROW = 10
SHOULDERS = 6
CLOAK = 14
BARBS = 0.8
DEEP = 70
# Where the cloak is held, down and to the side from the eyes: there it begins if
# long hair hides its top.
HELD = (23, -18)
# And the light of a window so many from pane to pane, and how near the heart the
# panes of its chest are.
SHINES = 4
CHEST = 14
# A gown's folds: where they meet, down and to the side from the heart, how many
# degrees wide each is, and how many ticks the light is behind in one after another.
WAIST = (20, -4)
SPREAD = 7
BEHIND = (0, 1, 2, 0, 1, 0, 2, 1)

sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location('thin_art', os.path.join(ROOT, 'tools/thin-art.py'))
thin_art = importlib.util.module_from_spec(spec)
spec.loader.exec_module(thin_art)


def parts_of(mask):
    """The number of each pixel's part, and the cells of what is of the mask alone."""
    rgb = mask[:, :, 0].astype(int) << 16 | mask[:, :, 1].astype(int) << 8 | mask[:, :, 2]
    out, alone = np.zeros(rgb.shape, int), {}
    for colour, name in LEGEND.items():
        cells = (rgb == colour) & (mask[:, :, 3] > 0)
        out[cells] = PARTS[ALONE.get(name, name)]
        if name in ALONE:
            alone[name] = cells
    unknown = (mask[:, :, 3] > 0) & (out == 0)
    if unknown.any():
        raise SystemExit(f'kolor spoza legendy: {sorted({hex(c) for c in rgb[unknown]})}')
    return out, alone


def edged(cells):
    """The pieces whose cells touch by their edges, not only at a corner."""
    return pieces(cells, AROUND[:2] + AROUND[4:6])


def pieces(cells, around=AROUND):
    """The connected pieces of a set of cells, the one that starts the
    farthest left first, each from its top."""
    left, found = set(map(tuple, np.argwhere(cells))), []
    while left:
        todo = [left.pop()]
        piece = set(todo)
        while todo:
            y, x = todo.pop()
            for dx, dy in around:
                near = (y + dy, x + dx)
                if near in left:
                    left.discard(near)
                    piece.add(near)
                    todo.append(near)
        found.append(sorted(piece))
    return sorted(found, key=lambda piece: min(x for _, x in piece))


def blurred(field, radius):
    out = np.zeros_like(field)
    for dy in range(-radius, radius + 1):
        for dx in range(-radius, radius + 1):
            out += math.exp(-(dx * dx + dy * dy) / (2 * (radius / 2) ** 2)) * np.roll(np.roll(field, dy, 0), dx, 1)
    return out


def current(picture, water, down=0.25):
    """Which way the water runs at each of its pixels: along the folds, whose
    light and dark change the least that way, and a little (`down`) downwards."""
    light = lightness(picture)
    # Beyond the water's edge it is as light as at it, or the outline would
    # count as a fold.
    at = lambda dy, dx: np.where(np.roll(np.roll(water, -dy, 0), -dx, 1), np.roll(np.roll(light, -dy, 0), -dx, 1), light)
    gx = (at(0, 1) - at(0, -1)) / 2 + (at(-1, 1) - at(-1, -1) + at(1, 1) - at(1, -1)) / 4
    gy = (at(1, 0) - at(-1, 0)) / 2 + (at(1, -1) - at(-1, -1) + at(1, 1) - at(-1, 1)) / 4
    gx, gy = np.where(water, gx, 0), np.where(water, gy, 0)
    xx, yy, xy = blurred(gx * gx, 5), blurred(gy * gy, 5), blurred(gx * gy, 5)
    turn = 0.5 * np.arctan2(2 * xy, xx - yy)
    dx, dy = -np.sin(turn), np.cos(turn)
    dx, dy = np.where(dy < 0, -dx, dx), np.where(dy < 0, -dy, dy)
    sure = np.hypot(xx - yy, 2 * xy) / (xx + yy + 1e-6)
    dx, dy = dx * sure, dy * sure + down
    size = np.hypot(dx, dy)
    return dx / size, dy / size


def laid(piece, way):
    """A number for each cell of a piece that grows by one a pixel along `way`,
    as nearly as it can everywhere at once."""
    index = {cell: n for n, cell in enumerate(piece)}
    pairs = [(n, index[(y + dy, x + dx)], dx, dy) for (y, x), n in index.items() for dx, dy in AROUND[:4] if (y + dy, x + dx) in index]
    if not pairs:
        return np.zeros(len(piece))
    a, b, dx, dy = (np.array(column) for column in zip(*pairs))
    ways = np.array([(way[0][cell], way[1][cell]) for cell in piece])
    grows = ((ways[a] + ways[b]) / 2 * np.stack([dx, dy], 1)).sum(1)
    weight = 1 / np.hypot(dx, dy)
    total = np.bincount(a, weight, len(piece)) + np.bincount(b, weight, len(piece))
    value = np.array([y for y, _ in piece], float)
    for _ in range(4000):
        value = (np.bincount(a, weight * (value[b] - grows), len(piece)) + np.bincount(b, weight * (value[a] + grows), len(piece))) / total
    return value - value.min()


def strands(picture, parts, out):
    water = (parts == PARTS['water']) | (parts == PARTS['foam'])
    if not water.any():
        return
    along = current(picture, water)
    across = (along[1], -along[0])
    for piece in pieces(water):
        far, side = laid(piece, along), laid(piece, across)
        count = max(1, int(side.max()) + 1)
        for (y, x), deep, strand in zip(piece, far, side):
            strand = int(strand)
            fast = min(3, int(4 * math.sin(math.pi * (strand + 0.5) / count))) if count > 3 else 1
            out[y, x, 1:3] = (fast << 6 | min(63, strand), min(255, round(deep)))


def run_of(piece):
    """How many steps each cell of a piece is from its first one."""
    left, steps, todo = set(piece), {piece[0]: 0}, deque(piece[:1])
    while todo:
        y, x = todo.popleft()
        for dx, dy in AROUND:
            near = (y + dy, x + dx)
            if near in left and near not in steps:
                steps[near] = steps[(y, x)] + 1
                todo.append(near)
    return steps


def down(far):
    """The light is there at the same tick for all of a whole stretch."""
    return min(255 // FAST, -(-far // FAST)) * FAST


def veins(parts, name, out):
    """Down a vein from its top; the veins that start lower down light later."""
    cells = parts == PARTS[name]
    if not cells.any():
        return
    top = np.argwhere(cells)[:, 0].min()
    for piece in pieces(cells):
        for (y, x), far in run_of(piece).items():
            out[y, x, 1] = down(far + piece[0][0] - top)


def clouds(parts, out):
    lit = np.argwhere(parts == PARTS['lightning'])
    for y, x in np.argwhere(parts == PARTS['cloud']):
        out[y, x, 1] = FAR
        if len(lit):
            away = np.hypot(lit[:, 0] - y, lit[:, 1] - x)
            if int(away.min()) < len(NEAR):
                nearest = lit[away.argmin()]
                out[y, x, 1:3] = (NEAR[int(away.min())], out[nearest[0], nearest[1], 1])


def crown(parts, out):
    """The spikes: what stands apart over the band at the crown's foot."""
    cells = parts == PARTS['crown']
    if not cells.any():
        return
    rows = np.argwhere(cells)[:, 0]
    foot = rows.max()
    # The highest row under which the crown is one piece.
    band = next(row for row in range(foot, rows.min() - 1, -1) if len(pieces(cells & (np.arange(len(cells))[:, None] <= row))) > 2)
    for y, x in np.argwhere(cells):
        out[y, x, 2] = foot - y
    above = cells & (np.arange(len(cells))[:, None] <= band)
    for number, piece in enumerate((one for one in pieces(above) if len(one) > 2), 1):
        for y, x in piece:
            out[y, x, 1] = number


def rest(parts, out):
    staff = sorted(pieces(parts == PARTS['staff']), key=len, reverse=True)
    if staff:
        middle = np.mean(staff[0], 0)
        for number, piece in enumerate(staff):
            for y, x in piece:
                out[y, x, 1:3] = (number, round(math.hypot(y - middle[0], x - middle[1])))
    bolt = parts == PARTS['bolt']
    if bolt.any():
        palm = np.argwhere(bolt)[:, 0].max()
        for y, x in np.argwhere(bolt):
            out[y, x, 1:3] = (int(not all(bolt[y + dy, x + dx] for dx, dy in AROUND[:2] + AROUND[4:6])), palm - y)


def lightness(picture):
    return picture[:, :, 0] * 0.3 + picture[:, :, 1] * 0.59 + picture[:, :, 2] * 0.11


def off(cells, shape):
    """How far each pixel is from the nearest of some cells."""
    yy, xx = np.mgrid[:shape[0], :shape[1]]
    away = np.full(shape, 999.0)
    for y, x in cells:
        away = np.minimum(away, np.hypot(yy - y, xx - x))
    return away


def beside(cells):
    """What touches a set of cells and is none of it."""
    near = np.zeros_like(cells)
    for dx, dy in AROUND:
        near |= np.roll(np.roll(cells, dy, 0), dx, 1)
    return near & ~cells


def wings(picture, parts, ribs, out):
    """The wings of a moth, each round the skull on it."""
    skulls = [piece for piece in pieces(parts == PARTS['skull']) if len(piece) > 12]
    if not skulls:
        return
    light = lightness(picture)
    velvet, amber, blade = (parts == PARTS[name] for name in ('velvet', 'amber', 'blade'))
    yy, xx = np.mgrid[:parts.shape[0], :parts.shape[1]]
    middles = [np.mean(piece, 0) for piece in skulls]
    second = np.array([np.abs(xx - x) for _, x in middles]).argmin(0)
    far = np.choose(second, [np.hypot(yy - y, xx - x) for y, x in middles])
    ring = amber & (far < RING) & (light > 120)
    # The light is behind at the edges of the wing.
    late = np.maximum(0, LATE - off(np.argwhere(beside(velvet | amber | blade | (parts == PARTS['skull']))), parts.shape))
    away = np.round(off(np.argwhere(ribs | (amber & (light > 120))), parts.shape))
    near = np.where(away < 1, 0, np.minimum(DARK, 1 + away // 2))
    # Within the ring the skull is the light.
    near = np.where(far < RING - 2, WITHIN + far // 4, near)
    # The edge that is seen against the sky: behind the wing, and under its tip.
    sky = picture[:, :, 3] == 0
    behind = [np.roll(sky, side, 1) | np.roll(sky, 2 * side, 1) for side in (1, -1)]
    side = np.choose(second, [np.abs(xx - x) for _, x in middles])
    under = (np.roll(sky, -1, 0) | np.roll(sky, -2, 0)) & (far < RING + 6) & (side < RING - 4)
    edge = np.choose(second, behind if len(middles) > 1 else behind[:1]) | under
    for y, x in np.argwhere(velvet | amber | blade):
        first = near[y, x] if velvet[y, x] else int(ring[y, x])
        out[y, x, 1:3] = (first + 16 * edge[y, x] + 32 * second[y, x], down(round(far[y, x] + late[y, x])))
    for number, piece in enumerate(skulls):
        for y, x in piece:
            out[y, x, 1] = 32 * number + int(light[y, x] < 110)


def head(picture, parts, out):
    """The hollows round a moth's eyes, and its feelers."""
    if not (parts == PARTS['feeler']).any():
        return
    eyes = parts == PARTS['eyes']
    round_iris = off(np.argwhere(eyes & (lightness(picture) > 70)), parts.shape)
    for y, x in np.argwhere(eyes):
        out[y, x, 1] = min(15, round(round_iris[y, x]))
    for piece in pieces(parts == PARTS['feeler']):
        foot = max(piece)
        tip = max(piece, key=lambda cell: math.hypot(cell[0] - foot[0], cell[1] - foot[1]))
        for y, x in piece:
            out[y, x, 1] = round(math.hypot(y - tip[0], x - tip[1]))


def spread(cells, start):
    """How far each of some cells is, going from one to the next, from those
    that have a `start`; elsewhere it is infinite."""
    far = np.where(cells, start, np.inf)
    todo = [(far[y, x], y, x) for y, x in np.argwhere(np.isfinite(far))]
    heapq.heapify(todo)
    while todo:
        here, y, x = heapq.heappop(todo)
        if here > far[y, x]:
            continue
        for dx, dy in AROUND:
            near = (y + dy, x + dx)
            if 0 <= near[0] < cells.shape[0] and 0 <= near[1] < cells.shape[1] and cells[near] and here + math.hypot(dx, dy) < far[near]:
                far[near] = here + math.hypot(dx, dy)
                heapq.heappush(todo, (far[near], *near))
    return far


def gaze(light, parts, comes, out):
    """The eyes of a mask that glow: when the light comes to them, and what of
    them is not the white in their middle."""
    for y, x in np.argwhere(parts == PARTS['eyes']):
        out[y, x, 1:3] = (round(comes[y, x]), int(light[y, x] < 240))


def plumage(picture, parts, alone, out, steady):
    """When the light that sets off from the eyes of the mask comes to each
    place of a bird's feathers: along the crest to the tips of its plumes, out
    over the shoulders, and down the cloak, as its barbs lie, to the spots.
    Returns how long each of these ways is and where it begins from the eyes, or
    takes them as `steady` says (maps_of)."""
    if not alone['crest'].any():
        return {}
    long_haired = (parts == PARTS['hair']).any()
    yy, xx = np.mgrid[:parts.shape[0], :parts.shape[1]]
    face = np.argwhere(parts == PARTS['eyes']).mean(0)
    away = np.hypot(yy - face[0], xx - face[1])
    far = spread(alone['crest'], np.where(away < BROW, away, np.inf))
    far = np.where(np.isfinite(far), far, away)
    ways = {'crest': far[alone['crest']].max()}
    far = far * steady.get('crest', ways['crest']) / ways['crest']
    mantle = alone['mantle']
    if mantle.any():
        ways['neck'] = np.argwhere(mantle)[:, 0].min() - face[0]
        neck = (face[0] + steady.get('neck', ways['neck']), face[1])
        over = np.hypot(yy - neck[0], xx - neck[1])
        # (Long hair and the arm hide now more of it, now less: that makes it no longer.)
        ways['mantle'] = 1 if long_haired else over[mantle].max()
        far = np.where(mantle, SHOULDERS + over * steady.get('mantle', ways['mantle']) / ways['mantle'], far)
    train = alone['train'] | alone['quill']
    top = np.argwhere(train)[:, 0].min()
    spots = [np.mean(piece, 0) for piece in pieces(parts == PARTS['spot'])]
    # Each quill belongs to the spot it points at. (The bowstring may cut one in
    # two: its root is the highest of its pieces.) Where the mask has none they
    # run straight from the cloak's top to each spot.
    roots = {}
    for quill in pieces(alone['quill']):
        first, foot = np.array(quill[0], float), np.array(quill[-1], float)
        turn = lambda spot: abs(math.remainder(math.atan2(*(spots[spot] - first)) - math.atan2(*(foot - first)), 2 * math.pi))
        if foot[0] - first[0] > 1:
            spot = min(range(len(spots)), key=turn)
            roots[spot] = min(roots.get(spot, (999, 999)), tuple(first))
    if not alone['quill'].any():
        # (In a walk an arm may hang before the cloak's top: it begins where it
        # does in most of the pictures.)
        ways['root'] = np.array([top, np.argwhere(train[:top + 3])[:, 1].mean()]) - face
        if long_haired and ways['root'][0] > HELD[0] + 9:
            ways['root'] = np.array(HELD, float)
        root = face + steady.get('root', ways['root'])
        top = root[0]
        roots = dict.fromkeys(range(len(spots)), tuple(root))
    best, along = np.full(parts.shape, np.inf), np.full(parts.shape, np.inf)
    ends = []
    for spot, root in roots.items():
        end = spots[spot]
        long = math.hypot(*(end - root))
        # A quill that is seen only from lower down begins later.
        late = root[0] - top
        way = (end - root) / long
        on = (yy - root[0]) * way[0] + (xx - root[1]) * way[1]
        side = np.abs((yy - root[0]) * way[1] - (xx - root[1]) * way[0])
        off_it = side + np.maximum(0, -on) + np.maximum(0, on - long - 14)
        along = np.where(off_it < best, late + on - BARBS * np.minimum(side, 9), along)
        best = np.minimum(best, off_it)
        ends.append((end, late + long))
    ways['cloak'] = max(long for _, long in ends)
    drawn = steady.get('cloak', ways['cloak']) / ways['cloak']
    far = np.where(train, CLOAK + along * drawn, far)
    for y, x in np.argwhere(parts == PARTS['feather']):
        out[y, x, 1] = max(0, min(255, round(far[y, x] / FLIES)))
    light = lightness(picture)
    for piece in pieces(parts == PARTS['spot']):
        middle = np.mean(piece, 0)
        long = min(ends, key=lambda one: math.hypot(*(one[0] - middle)))[1]
        for y, x in piece:
            blue = picture[y, x, 2] > picture[y, x, 0]
            out[y, x, :3] = (PARTS['spot' if blue else 'ring'], round((CLOAK + long * drawn) / FLIES), int(blue and light[y, x] < DEEP))
    gaze(light, parts, 0 * away, out)
    if long_haired:
        hair = parts == PARTS['hair']
        # Down each strand from where it is nearest to the eyes.
        roots = np.full(parts.shape, np.inf)
        for strand in pieces(hair):
            near = min(away[cell] for cell in strand) + 2
            for cell in strand:
                if away[cell] < near:
                    roots[cell] = away[cell]
        slides = spread(hair, roots)
        ways['hair'] = slides[hair].max()
        out[hair, 1] = np.minimum(255, np.round(slides[hair] * steady.get('hair', ways['hair']) / ways['hair'] / SLIDES))
    string = np.argwhere(parts == PARTS['string'])
    if len(string):
        foot = string[:, 0].max()
        for y, x in np.argwhere((parts == PARTS['string']) | (parts == PARTS['bow'])):
            out[y, x, 1] = max(0, min(255, foot - y))
    return ways


def window(picture, parts, alone, out, steady):
    """When the light that breaks out of the heart of a window comes to each of
    its panes, to a whole pane at once, and down the long ones of its cloak.
    Returns where the heart is from the eyes, or takes it from `steady` (main);
    then every pane is lit by how far it is alone, and only the chest has a
    number: the panes of a walk are not told from each other in every picture."""
    if not alone['heart'].any():
        return {}
    face = np.argwhere(parts == PARTS['eyes']).mean(0)
    from_eyes = np.argwhere(alone['heart']).mean(0) - face
    middle = face + steady.get('heart', from_eyes)
    count = 0
    for name in PANES + SLATS + FOLDS:
        for pane in edged(alone[name]):
            count += 1
            late = 0 if steady or name == 'heart' else (count * 7) % 3
            away = [math.hypot(y - middle[0], x - middle[1]) for y, x in pane]
            # (A pane that is cut otherwise in the next picture has its middle
            # where it was sooner than its nearest edge.)
            whole = 0 if name == 'heart' else sum(away) / len(away) - 2 if steady else min(away) + 2
            for y, x in pane:
                far = whole if name in PANES else math.hypot(y - middle[0], x - middle[1])
                out[y, x, 1:3] = (min(255, round(far / SHINES) + late), int(whole < CHEST) if steady else count % 256)
    if steady:
        # The folds of a gown that sways: they spread from the waist, and in some the
        # light is a little behind, as it is in those of a portrait.
        for y, x in np.argwhere(parts == PARTS['violet']):
            fold = math.degrees(math.atan2(x - middle[1] - WAIST[1], y - middle[0] - WAIST[0])) // SPREAD
            out[y, x, 1] += BEHIND[int(fold) % len(BEHIND)]
    gaze(lightness(picture), parts, np.hypot(*(np.mgrid[:parts.shape[0], :parts.shape[1]] - middle[:, None, None])) / SHINES, out)
    for y, x in np.argwhere(parts == PARTS['topaz']):
        red, green, blue = picture[y, x, :3] / 255
        hue, full, _ = colorsys.rgb_to_hsv(red, green, blue)
        turn = hue * 360 if hue * 360 >= 40 else hue * 360 + 360
        out[y, x, 0] = PARTS[next(glass for up_to, glass in GLASS if turn <= up_to)]
    return {'heart': from_eyes}


def map_of(picture, mask, steady={}):
    """The map of one picture, and how long the ways of the light are in it."""
    parts, alone = parts_of(mask)
    out = np.zeros((*parts.shape, 4), np.uint8)
    out[parts > 0, 0] = parts[parts > 0]
    out[parts > 0, 3] = 255
    strands(picture.astype(float), parts, out)
    for name in ('lightning', 'vein'):
        veins(parts, name, out)
    clouds(parts, out)
    crown(parts, out)
    rest(parts, out)
    wings(picture.astype(float), parts, alone['rib'], out)
    head(picture.astype(float), parts, out)
    ways = plumage(picture.astype(float), parts, alone, out, steady) | window(picture.astype(float), parts, alone, out, steady)
    return out, ways


def maps_of(picture, mask, step):
    """The maps of all the pictures in a row. The light goes on through a walk
    while its pictures change: its ways are as long in each as in most of them,
    or it would jump to and fro at every step."""
    shots = [(picture[:, at:at + step], mask[:, at:at + step]) for at in range(0, picture.shape[1], step)]
    made = [map_of(*shot) for shot in shots]
    if len(shots) > 1 and made[0][1]:
        steady = {way: np.median([ways[way] for _, ways in made if way in ways], 0) for way in made[0][1]}
        made = [map_of(*shot, steady) for shot in shots]
    return np.concatenate([one for one, _ in made], 1)


# A bird drawn in layers: the tick at which the light comes to the root of each
# feather and how many pixels it goes along it in one, on foot; the plumes over the
# mask one after another, the feathers of the cloak from the front one to the last,
# each a little later. In the saddle it goes round in fewer ticks (TRIPS, the TRIP
# of epic-bird.js), and all of it as much sooner.
FLIGHT = {'plume': (1, .3, 2.2), 'shoulder': (4, 1, 2.2), 'cloak': (7, .7, 2.6), 'hair': (2, .2, 3)}
TRIPS = {'walkers': 40, 'riders': 24}


def feathered(made, kind, picture):
    part, piece, along = (made[:, :, n].astype(int) for n in range(3))
    ticks = np.zeros(part.shape)
    last = piece[(part == PARTS['feather']) & (piece < 20)].max()
    for cells, name, order in (
        ((part == PARTS['feather']) & (piece < 20), 'cloak', last - piece), ((part == PARTS['feather']) & (piece >= 20) & (piece < 30), 'plume', piece - 20),
        ((part == PARTS['feather']) & (piece >= 30), 'shoulder', piece - 30), (part == PARTS['hair'], 'hair', piece),
    ):
        first, later, fast = FLIGHT[name]
        ticks[cells] = (first + order * later + along / fast)[cells]
    # A spot and its ring have the light all at once: when it is where they lie on
    # their feather, in all pictures the same.
    around = [(dy, dx) for dy in range(-2, 3) for dx in range(-2, 3)]
    for one in np.unique(piece[part == PARTS['spot']]):
        cells = ((part == PARTS['spot']) | (part == PARTS['ring'])) & (piece == one)
        beside = np.zeros(part.shape, bool)
        for dy, dx in around:
            beside |= np.roll(np.roll(cells, dy, 0), dx, 1)
        own = ticks[beside & (part == PARTS['feather']) & (piece == one)]
        ticks[((part == PARTS['spot']) | (part == PARTS['ring'])) & (piece == one)] = np.median(own)
    whole = np.round(ticks * TRIPS[kind] / TRIPS['walkers'])
    assert whole.max() < TRIPS[kind], whole.max()
    out = made.copy()
    out[:, :, 1] = whole
    out[:, :, 2] = np.where(part == PARTS['spot'], along, np.where(part == PARTS['eyes'], piece, 0))
    out[part == 0] = 0
    return out


def winged(made, kind, picture):
    """Of a moth's feelers also how far each pixel is from the tip, which is always
    aglow; and the dark hollow of the mask round its eye, which burns with it (2).
    The rest its painter counts by itself."""
    out = made.copy()
    part = made[:, :, 0]
    eyes = part == PARTS['eyes']
    beside = np.zeros(eyes.shape, bool)
    for dx, dy in AROUND:
        beside |= np.roll(np.roll(eyes, dy, 0), dx, 1)
    dark = beside & (part == 0) & (picture[:, :, 3] > 0) & (lightness(picture) < 90)
    out[dark] = (PARTS['eyes'], 2, 0, 255)
    feeler = part == PARTS['feeler']
    wide = {'walkers': 128, 'riders': made.shape[1]}[kind]
    for at in range(0, made.shape[1], wide):
        for one in (1, 2):
            cells = np.zeros(feeler.shape, bool)
            cells[:, at:at + wide] = feeler[:, at:at + wide] & (made[:, at:at + wide, 1] == one)
            if cells.any():
                out[cells, 1] = made[cells, 2].max() - made[cells, 2]
    return out


# A window drawn in layers: the light takes so many ticks from pane to pane, and in a
# long one, from 128 on, it sets off at a tick from its root and goes so many pixels
# in one: the shards of the shoulder, those behind the ear, the spikes of the crown,
# the blades of the cloak from the front one to the last, and the folds of a gown.
SHONE = 1.4
SHARDS = {'shoulder': (2, 4), 'ear': (4.5, 4), 'crown': (5, 3.5), 'blade': (4, 5), 'fold': (6, 4.5)}
LATER = .35
# The blades of the cloak side by side, from the body to the tail (their numbers go
# from the hindmost to the one in front): the light comes to them as a fan opens.
FAN = [1, 5, 7, 9, 3, 8, 6, 2, 4]
# (64 more where the light runs along a pane: it has a white front there.)
RUNS = 64


def paned(made, kind, picture):
    part, piece, along = (made[:, :, n].astype(int) for n in range(3))
    glass = (part >= PARTS['topaz']) & (part <= PARTS['violet'])
    ticks = np.where(glass, along * SHONE, 0)
    wide = {'walkers': 128, 'riders': made.shape[1]}[kind]
    row = np.arange(made.shape[0])[:, None] * np.ones(made.shape[1])
    eyes = np.concatenate([np.full((made.shape[0], wide), np.nonzero(part[:, at:at + wide] == PARTS['eyes'])[0].mean()) for at in range(0, made.shape[1], wide)], 1)
    blades = piece[(part == PARTS['sapphire']) & (along >= 128)]
    for one in np.unique(piece[glass & (along >= 128)]):
        cells = glass & (along >= 128) & (piece == one)
        which = np.bincount(part[cells]).argmax()
        # (Whether it stands over the eyes is told by where most of it is.)
        name = 'blade' if which == PARTS['sapphire'] else 'fold' if which == PARTS['violet'] else 'crown' if which == PARTS['topaz'] else 'ear' if (row - eyes)[cells].mean() < 4 else 'shoulder'
        first, fast = SHARDS[name]
        # (The blades take it one after another, a fold a little later than the one beside it.)
        first += LATER * FAN.index(one) if name == 'blade' else one * 2 % 3 if name == 'fold' else 0
        ticks[cells] = RUNS + first + (along[cells] - 128) / fast
    ticks[part == PARTS['eyes']] = 3 * SHONE
    out = made.copy()
    out[:, :, 1] = np.round(ticks)
    out[:, :, 2] = piece
    # (Of her hair the lock and how far along it.)
    hair = part == PARTS['hair']
    out[hair] = made[hair]
    out[part == 0] = 0
    return out


# The stripe from which on a waterfall's dark sheet is counted, behind its bright one
# (BEHIND of src/client/epic-water.js).
SHEET = 10


def watered(made, kind, picture):
    """Of a waterfall drawn in stripes the dark sheet behind the bright one from SHEET
    on: his bright one has nine stripes, hers seven."""
    water, shine = made[:, :, 0] == PARTS['water'], lightness(picture)
    stripes = [np.median(shine[water & (made[:, :, 1] == one)]) for one in range(int(made[water, 1].max()) + 1)]
    bright = np.median(stripes[1:6])
    first = next(one for one in range(6, len(stripes)) if stripes[one] < .62 * bright)
    out = made.copy()
    out[water & (made[:, :, 1] >= first), 1] += SHEET - first
    return out


# Of each kind what makes the numbers of the map out of the source's.
TIMED = {'bird': feathered, 'moth': winged, 'glass': paned, 'mountain': watered}


def bare(source, living, kind, picture):
    """The map of a figure whose pixels came numbered (<picture>.map.png)."""
    made = source.copy()
    made[made[:, :, 0] >= LINE] = 0
    return TIMED[living](made, kind, picture) if living in TIMED else made


def opened(path):
    return np.array(Image.open(path).convert('RGBA'))


def striped(picture, made):
    """The map to look at: the strands and the veins in stripes."""
    out = np.zeros((*made.shape[:2], 3), np.uint8)
    out[:] = 40
    out[picture[:, :, 3] > 0] = 80
    part, a, b = made[:, :, 0], made[:, :, 1].astype(int), made[:, :, 2].astype(int)
    current = (part == 1) | (part == 2)
    out[current] = np.stack([(b % 10 < 5) * 90 + 60, (a % 2) * 120 + 60, (a >> 6) * 60 + 60], -1)[current]
    for value, colour in {3: (240, 240, 240), 4: (255, 0, 200), 8: (160, 255, 0), 9: (0, 200, 80)}.items():
        out[part == value] = colour
    out[part == 5] = np.stack([a * 40 % 256, 200 - b * 5, 60 + b * 5], -1)[part == 5]
    out[(part == 6) | (part == 7)] = np.stack([(a // FAST % 2) * 155 + 100, a * 0 + 80, a * 0], -1)[(part == 6) | (part == 7)]
    out[part == 10] = np.stack([(b // FAST % 2) * (FAR - a) * 8 + 40, 40 + a * 0, 200 - a * 8], -1)[part == 10]
    wing = (part == 11) | (part == 12)
    out[wing] = np.stack([(b // FAST % 2) * 60 + 60, 40 + (a & 16) * 6, 90 + (a >> 5) * 90], -1)[wing]
    out[(part == 11) & (a % 16 == 0)] = (240, 200, 120)
    out[(part == 12) & (a % 16 == 1)] = (250, 120, 40)
    out[(part == 13) | (part == 15)] = np.stack([a % 32 * 8 + 90, 255 - a % 32 * 8, a * 0 + 60], -1)[(part == 13) | (part == 15)]
    out[part == 14] = np.stack([255 - a * 9, a * 9, a * 0 + 160], -1)[part == 14]
    # Of a bird and a window, in bands: when the light comes.
    out[part > 15] = np.stack([(a * 40) % 200 + 55, (a % 2) * 70 + 90, 255 - (a * 40) % 200], -1)[part > 15]
    return out


def main():
    view = sys.argv[sys.argv.index('--view') + 1] if '--view' in sys.argv else None
    outfits = [item for item in json.load(open(os.path.join(ROOT, 'data/cosmetics.json')))['items'] if item.get('living')]
    for outfit in outfits:
        for kind, (end, wide) in KINDS.items():
            for appearance in ('female', 'male'):
                name = f"{outfit['look']}-{appearance}"
                drawing, mask, layers = os.path.join(ART, kind, f'{name}.png'), os.path.join(MASKS, f'{name}{end}.png'), os.path.join(MASKS, f'{name}{end}.map.png')
                if not os.path.exists(mask) and not os.path.exists(layers):
                    continue
                picture = opened(drawing)
                parts = opened(layers if os.path.exists(layers) else mask)
                assert picture.shape == parts.shape, name
                made = bare(parts, outfit['living'], kind, picture) if os.path.exists(layers) else maps_of(picture, parts, wide or picture.shape[1])
                folder = os.path.join(ART, 'epic', kind)
                os.makedirs(folder, exist_ok=True)
                png = io.BytesIO()
                Image.fromarray(made).save(png, 'PNG', optimize=True)
                png = thin_art.thin(png.getvalue()) or png.getvalue()
                with open(os.path.join(folder, f'{name}.png'), 'wb') as file:
                    file.write(png)
                print(f'{kind}/{name}: {len(png)} B')
                if view:
                    ground = np.where(picture[:, :, 3:] > 0, picture[:, :, :3], 60)
                    both = np.concatenate([ground, striped(picture, made)], 0 if wide else 1).astype(np.uint8)
                    Image.fromarray(both).resize((both.shape[1] * 4, both.shape[0] * 4), 0).save(os.path.join(view, f'map-{kind}-{name}.png'))


if __name__ == '__main__':
    main()
