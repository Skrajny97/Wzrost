"""What lives in an epic skin that was put together out of layers, and what of it
is skin, for tools/epic-maps.py and tools/walk-tones.py: art/epic/<name>.map.png.

Such a walk or rider is a program (skins-epic/wrath-2/scripts/walk.py was the
first): each layer is one drawing, {(x, y): colour}, that is only moved, leaned,
stretched and waved, and put on the others. Its own program is run once more here
with colours that remember their layer and their place on it (`marked`,
`traced`), so that every pixel of the finished pictures says from where on the
still drawing it came. What is what is told once, on the still layers (`billows`,
`steps`, `skin`, wrath.py), and carried into every picture (`written`): nothing
flickers from one to the next, and the light goes on where an arm hides it.
"""
import heapq
import importlib.util
import io
import math
import os
import sys

import numpy as np
from PIL import Image

sys.dont_write_bytecode = True
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))))
spec = importlib.util.spec_from_file_location('epic_maps', os.path.join(ROOT, 'tools/epic-maps.py'))
epic_maps = importlib.util.module_from_spec(spec)
spec.loader.exec_module(epic_maps)
PART, SKIN, LINE = epic_maps.PARTS, epic_maps.SKIN, epic_maps.LINE
NEXT = [(1, 0), (-1, 0), (0, 1), (0, -1)]


# ---- Where every pixel came from ----

class Marked(tuple):
    """A colour that remembers its layer and its place there."""
    source = None


def mark(colour, source):
    one = Marked(colour)
    one.source = source
    return one


def marked(layer, name):
    """A still layer whose every pixel knows where it stands, in place."""
    for place, colour in list(layer.items()):
        layer[place] = mark(colour, (name, *place))
    return layer


def alike(change):
    """A function that makes a layer of a layer, pixel by pixel in its place (a
    darker one), so that they keep what they know."""
    def changed(layer, *how):
        return {place: mark(colour, getattr(layer[place], 'source', None)) for place, colour in change(layer, *how).items()}
    return changed


class Pixels:
    def __init__(self, image):
        self.pixels, self.known = image.load(), {}

    def __getitem__(self, place):
        return self.known.get(tuple(place)) or self.pixels[place]

    def __setitem__(self, place, colour):
        self.pixels[place] = tuple(colour)
        if isinstance(colour, Marked):
            self.known[tuple(place)] = colour
        else:
            self.known.pop(tuple(place), None)


class Picture:
    def __init__(self, image):
        self.image, self.pixels = image, Pixels(image)

    def load(self):
        return self.pixels

    def __getattr__(self, name):
        return getattr(self.image, name)


class Pictures:
    """PIL's Image for such a program: a new picture keeps what the colours know."""
    def new(self, *how):
        return Picture(Image.new(*how))

    def __getattr__(self, name):
        return getattr(Image, name)


def traced(picture):
    """{(x, y): (layer, x, y)} of a finished picture."""
    return {place: colour.source for place, colour in picture.pixels.known.items() if colour.source and picture.image.getpixel(place)[3]}


# ---- What is what, on the still layers ----

def lum(c):
    return .3 * c[0] + .59 * c[1] + .11 * c[2]


def gold(c):
    return c[0] > c[2] + 28 and c[0] >= c[1]


def within(layer, box, wanted=lambda colour: True):
    left, top, right, bottom = box
    return {place: colour for place, colour in layer.items() if left <= place[0] < right and top <= place[1] < bottom and wanted(colour)}


def steps(cells, start, gap=0, slant=0):
    """How many steps each cell is from the first one, along the cells; over a gap
    of so many pixels too, and so much more for a step aside."""
    far, todo = {start: 0}, [(0, start)]
    around = [(a, b) for a in range(-1 - gap, 2 + gap) for b in range(-1 - gap, 2 + gap) if a or b]
    while todo:
        way, (x, y) = heapq.heappop(todo)
        if way > far[x, y]:
            continue
        for a, b in around:
            place, on = (x + a, y + b), way + max(abs(a), abs(b)) + slant * min(abs(a), abs(b))
            if place in cells and on < far.get(place, 1e9):
                far[place] = on
                heapq.heappush(todo, (on, place))
    return far


def line(cells, start, part, most=255):
    """A line of light: how far along it each pixel is."""
    return {place: (PART[part], min(most, round(way)), 0) for place, way in steps(cells, start, 1).items()}


def billows(cells, balls, first=0, reach=1.35):
    """The billows of a cloud as they lie, each a ball: the x and the y of its
    middle, half its width and, where it is not round, half its height. A pixel is
    of the ball it lies deepest in; one farther out than `reach` of all is none."""
    out = {}
    for x, y in cells:
        deep, which = min((math.hypot((x - ball[0]) / ball[2], (y - ball[1]) / ball[-1]), n) for n, ball in enumerate(balls))
        if deep <= reach:
            out[x, y] = (PART['billow'], first + which, min(7, int(7 * deep)))
    return out


def spikes(cells, tips, foot):
    """A crown, its spikes numbered from 1 by their tips and the band under them 0,
    8 more on the rim of a spike; how high over the band's foot."""
    ways, out = [steps(cells, tip, 1, .5) for tip in tips], {}
    for x, y in cells:
        which = min(range(len(tips)), key=lambda n: ways[n].get((x, y), 1e9) + tips[n][1]) + 1 if y < foot - 1 else 0
        sides = [(x + side, y) in cells for side in (-1, 1)]
        out[x, y] = (PART['crown'], which + (8 if which and sum(sides) == 1 else 0), foot - y)
    return out


def shade(c):
    return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]


# The deepest shade that is skin; what is darker and as warm is a line round it.
DEEPEST = 80


def skin(cells):
    return {place: (SKIN if shade(c) >= DEEPEST else LINE, 0, 0) for place, c in cells.items() if c[0] > c[2] + 14 and c[0] > c[1] + 8}


# ---- Into the pictures ----

def carried(traces, numbers, size):
    """The numbers of the still layers in each of the pictures, side by side."""
    width, height = size
    out = np.zeros((height, width * len(traces), 4), np.uint8)
    for n, trace in enumerate(traces):
        for (x, y), (layer, *place) in trace.items():
            one = numbers.get(layer, {}).get(tuple(place))
            if one and 0 <= x < width and 0 <= y < height:
                out[y, n * width + x] = (*one, 255)
    return out


def fewer(picture, kinds, most=254):
    """The picture in so few colours that it has a palette, as every walk of the
    game: the nearest shades become one, the rarest first, and none goes farther
    than it must. What is of another kind, the skin, has shades of its own: each
    tone paints it anew, and needs no more of them. Also how far the farthest went,
    and all on an average."""
    solid = picture[..., 3] > 0
    seen = picture[solid][:, :3].astype(int)
    every, where, count = np.unique(np.concatenate([seen, kinds[solid].astype(int)[:, None]], 1), axis=0, return_inverse=True, return_counts=True)
    where, kind, colours = where.ravel(), every[:, 3], every[:, :3]
    if len(every) <= most:
        return picture, 0, 0.0
    for limit in range(3, 64):
        middle, weight = colours.astype(float), count.astype(float)
        low, high, own, alive = colours.copy(), colours.copy(), np.arange(len(every)), np.ones(len(every), bool)

        def cost(n):
            price = ((middle - middle[n]) ** 2).sum(1) * weight * weight[n] / (weight + weight[n])
            spread = np.maximum(high, high[n]) - np.minimum(low, low[n])
            price[(spread.max(1) > limit) | ~alive | (kind != kind[n])] = np.inf
            price[n] = np.inf
            return price

        prices = np.array([cost(n) for n in range(len(every))])
        while alive.sum() > most:
            n, other = np.unravel_index(np.argmin(prices), prices.shape)
            if not np.isfinite(prices[n, other]):
                break
            middle[n] = (middle[n] * weight[n] + middle[other] * weight[other]) / (weight[n] + weight[other])
            weight[n] += weight[other]
            low[n], high[n] = np.minimum(low[n], low[other]), np.maximum(high[n], high[other])
            own[own == other] = n
            alive[other] = False
            prices[other] = prices[:, other] = np.inf
            prices[n] = prices[:, n] = cost(n)
        if alive.sum() <= most:
            break
    new = colours.copy()
    for n in np.nonzero(alive)[0]:
        of = own == n
        common = colours[of][np.argmax(count[of])]
        # (The commonest of them, where it is near enough to all, else their middle.)
        new[of] = common if np.abs(colours[of] - common).max() <= limit * .6 else np.round(middle[n]).astype(int)
    out = np.zeros_like(picture)
    out[solid] = np.concatenate([new[where], np.full((len(where), 1), 255)], 1)
    moved = np.abs(new[where] - seen).max(1)
    return out, int(moved.max()), float(moved.mean())


def written(name, kind, sheet, traces, numbers, size=(128, 128)):
    """Stores the accepted picture (`sheet`, a file) as the game's and its numbers
    beside the masks. The tones and the map then come from tools/walk-tones.py (or
    rider-tones.py) --ids <name> and tools/epic-maps.py."""
    picture = np.array(Image.open(sheet).convert('RGBA'))
    made = carried(traces, numbers, size)
    assert made.shape == picture.shape, (made.shape, picture.shape)
    ours = made[..., 0] >= LINE
    small, most, mean = fewer(picture, ours)
    # A hand in the shadow is the other one, darker: its deep shades are as lines there.
    for y, x in np.argwhere(ours):
        made[y, x, 0] = SKIN if shade(small[y, x]) >= DEEPEST else LINE
    folder, end = {'walk': ('walkers', '-walk'), 'ride': ('riders', '-rider')}[kind]
    for image, path in ((small, f'src/client/art/{folder}/{name}.png'), (made, f'art/epic/{name}{end}.map.png')):
        png = io.BytesIO()
        Image.fromarray(image).save(png, 'PNG', optimize=True)
        with open(os.path.join(ROOT, path), 'wb') as file:
            file.write(epic_maps.thin_art.thin(png.getvalue()) or png.getvalue())
    names = {number: part for part, number in PART.items()} | {SKIN: 'skin', LINE: 'line'}
    print(f'{kind} {name}: no channel moved by more than {most} of 255, {mean:.1f} on an average;', {names[n]: int((made[..., 0] == n).sum()) for n in np.unique(made[..., 0]) if n})
    return made


def looked(out, still, numbers, boxes, zoom=10):
    """The still layers and beside each what is told of it, enlarged, to look at."""
    hues = [(230, 60, 60), (60, 200, 90), (70, 120, 250), (240, 200, 60), (200, 80, 230), (60, 220, 220), (250, 140, 60), (160, 160, 250), (180, 240, 120)]
    told = {
        PART['billow']: lambda a, b: tuple(int(v * (1 - b * .11)) for v in hues[a % 16 % 9]), PART['crown']: lambda a, b: tuple(int(v * (.6 if a > 7 else 1)) for v in hues[a % 8]),
        SKIN: lambda a, b: (255, 0, 255), LINE: lambda a, b: (0, 230, 255), PART['eyes']: lambda a, b: (255, 255, 255) if a else (0, 255, 0),
    }
    along = lambda a, b: ((a * 24) % 256, 255 - (a * 24) % 256, a % 2 * 255)
    tiles = []
    for name, (left, top, right, bottom) in boxes:
        for of in (still[name], {**still[name], **{place: told.get(part, along)(a, b) for place, (part, a, b) in numbers.get(name, {}).items()}}):
            tile = np.full((bottom - top, right - left, 3), (74, 80, 76), np.uint8)
            for (x, y), colour in of.items():
                if left <= x < right and top <= y < bottom:
                    tile[y - top, x - left] = colour[:3]
            tiles.append(tile.repeat(zoom, 0).repeat(zoom, 1))
    high = max(tile.shape[0] for tile in tiles)
    Image.fromarray(np.concatenate([np.pad(tile, ((0, high - tile.shape[0]), (0, 6), (0, 0))) for tile in tiles], 1)).save(out)
