"""What each part of an epic skin's picture is and which way it runs, for its
living effects (src/client/epic-paint.js): out of the drawing and its mask.

An epic skin (`living` of an outfit in data/cosmetics.json) moves by itself:
the water runs down the cloak, a light goes through the veins of a storm. For
that the page has to know more of a picture than its colours, and it is worked
out here once, so that a phone counts nothing: a picture of the same size as
the drawing, clear where nothing moves, else

  red    the part, 16 times its number in PARTS,
  green  and
  blue   two numbers of that part:

  water, foam   the strand of the current, a pixel wide, from the left, and in
                the two highest bits how fast it runs (0 at the edge of the
                cloak, 3 in its middle); how far down the current it lies
  snow          1 on the ridge, where a glint shows best; the peak
  crown         the spike, 0 for the band they stand on; how high in it
  lightning     how far down its vein from the shoulder; 0
  vein          the same on the face
  cloud         how far the nearest vein is, at most 15; how far down its
                vein that place is, so that a light in the vein lights it
  staff         the spark, 0 for the ball; how far from the ball's middle
  bolt          1 on its edge; how high over the palm
  eyes          0; 0

The mask (art/epic/<picture>.png) has one flat colour for each part (LEGEND)
and is drawn with the picture. The current follows the folds as they are drawn:
their direction comes from the light and the dark of the water itself.

One map serves every skin tone of its picture, so no skin may be in a mask:
fingers would flash with the bolt they hold (test/epic-fx.test.js looks).
Numbers the painter takes for the same are one here (down, NEAR), and the files
are stored thin (tools/thin-art.py): a storm's are half as large for it.

    python3 -I tools/epic-maps.py [--view FOLDER]

makes them all anew; --view also writes them enlarged beside the drawings, the
strands striped, to look at.
"""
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

PARTS = {'water': 1, 'foam': 2, 'snow': 3, 'eyes': 4, 'crown': 5, 'lightning': 6, 'vein': 7, 'staff': 8, 'bolt': 9, 'cloud': 10}
LEGEND = {
    0x0060FF: 'water', 0x00E8FF: 'foam', 0xFFFFFF: 'snow', 0xFF00C8: 'eyes', 0xFFD800: 'crown',
    0xFF7800: 'lightning', 0xFF3C3C: 'vein', 0xA0FF00: 'staff', 0x00C850: 'bolt', 0x8C5AE6: 'cloud',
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

sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location('thin_art', os.path.join(ROOT, 'tools/thin-art.py'))
thin_art = importlib.util.module_from_spec(spec)
spec.loader.exec_module(thin_art)


def parts_of(mask):
    rgb = mask[:, :, 0].astype(int) << 16 | mask[:, :, 1].astype(int) << 8 | mask[:, :, 2]
    out = np.zeros(rgb.shape, int)
    for colour, name in LEGEND.items():
        out[(rgb == colour) & (mask[:, :, 3] > 0)] = PARTS[name]
    unknown = (mask[:, :, 3] > 0) & (out == 0)
    if unknown.any():
        raise SystemExit(f'kolor spoza legendy: {sorted({hex(c) for c in rgb[unknown]})}')
    return out


def pieces(cells):
    """The connected pieces of a set of cells, the one that starts the
    farthest left first, each from its top."""
    left, found = set(map(tuple, np.argwhere(cells))), []
    while left:
        todo = [left.pop()]
        piece = set(todo)
        while todo:
            y, x = todo.pop()
            for dx, dy in AROUND:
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
    light = picture[:, :, 0] * 0.3 + picture[:, :, 1] * 0.59 + picture[:, :, 2] * 0.11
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
    for number, piece in enumerate(pieces(parts == PARTS['snow'])):
        for y, x in piece:
            out[y, x, 1:3] = (int(parts[y - 1, x] != PARTS['snow'] or parts[y, x - 1] != PARTS['snow'] or parts[y, x + 1] != PARTS['snow']), number)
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


def map_of(picture, mask):
    parts = parts_of(mask)
    out = np.zeros((*parts.shape, 4), np.uint8)
    out[parts > 0, 0] = parts[parts > 0] * 16
    out[parts > 0, 3] = 255
    strands(picture.astype(float), parts, out)
    for name in ('lightning', 'vein'):
        veins(parts, name, out)
    clouds(parts, out)
    crown(parts, out)
    rest(parts, out)
    return out


def opened(path):
    return np.array(Image.open(path).convert('RGBA'))


def striped(picture, made):
    """The map to look at: the strands and the veins in stripes."""
    out = np.zeros((*made.shape[:2], 3), np.uint8)
    out[:] = 40
    out[picture[:, :, 3] > 0] = 80
    part, a, b = made[:, :, 0] // 16, made[:, :, 1].astype(int), made[:, :, 2].astype(int)
    current = (part == 1) | (part == 2)
    out[current] = np.stack([(b % 10 < 5) * 90 + 60, (a % 2) * 120 + 60, (a >> 6) * 60 + 60], -1)[current]
    for value, colour in {3: (250, 250, 250), 4: (255, 0, 200), 8: (160, 255, 0), 9: (0, 200, 80)}.items():
        out[part == value] = colour
    out[part == 3] = np.stack([a * 120 + 120] * 3, -1)[part == 3]
    out[part == 5] = np.stack([a * 40 % 256, 200 - b * 5, 60 + b * 5], -1)[part == 5]
    out[(part == 6) | (part == 7)] = np.stack([(a // FAST % 2) * 155 + 100, a * 0 + 80, a * 0], -1)[(part == 6) | (part == 7)]
    out[part == 10] = np.stack([(b // FAST % 2) * (FAR - a) * 8 + 40, 40 + a * 0, 200 - a * 8], -1)[part == 10]
    return out


def main():
    view = sys.argv[sys.argv.index('--view') + 1] if '--view' in sys.argv else None
    outfits = [item for item in json.load(open(os.path.join(ROOT, 'data/cosmetics.json')))['items'] if item.get('living')]
    for outfit in outfits:
        for kind, (end, wide) in KINDS.items():
            for appearance in ('female', 'male'):
                name = f"{outfit['look']}-{appearance}"
                drawing, mask = os.path.join(ART, kind, f'{name}.png'), os.path.join(MASKS, f'{name}{end}.png')
                if not os.path.exists(mask):
                    continue
                picture, parts = opened(drawing), opened(mask)
                assert picture.shape == parts.shape, name
                step = wide or picture.shape[1]
                made = np.concatenate([map_of(picture[:, at:at + step], parts[:, at:at + step]) for at in range(0, picture.shape[1], step)], 1)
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
