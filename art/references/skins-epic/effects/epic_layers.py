"""What lives in an epic skin that was put together out of layers, and what of it
is skin, for tools/epic-maps.py and tools/walk-tones.py: art/epic/<name>.map.png.

Such a walk is a program (skins-epic/wrath-2/scripts/walk.py was the first): each
layer is one drawing, {(x, y): colour}, that is only moved, leaned, stretched and
waved, and put on the others. Its own program is run once more here with colours
that remember their layer and their place on it (`marked`, `traced`), so that
every pixel of the finished pictures says from where on the still drawing it came.
What is what is told once, on the still layers (`billows`, `steps`, `skin`), and
carried into every picture (`written`): nothing flickers from one to the next, and
the light goes on where an arm hides it. A rider is one picture and its own layer, and
so is a portrait.

    python3 epic_layers.py <figure.py> [--look <picture to look at.png>] [--layers <folder>]

figure.py (wrath_him_walk.py is the first) says which walk or rider it is and what
is what in it:

    FIGURE = dict(name='skin-wrath-of-heavens-male', kind='walk',   # or 'ride', or 'portrait'
                  sheet=f'{SKINS}/….png',   # the accepted picture, 1024 × 128, 96 × 104 or 96 × 128
                  scripts=f'{SKINS}/…', module='walk',   # of a walk: the folder of its program and which it is
                  parts='parts', ahead=('A',), frame='frame')  # how it makes its layers, what stands before the
                                                # number of the picture in frame(…), and how that is called there;
                                                # all three may be left out
    def told(still):          {layer: {(x, y): (part, piece, along)}} of the still layers, see skins/mapy-przepis.md
    def rest(k, picture, untraced):   (may be left out) the same for pixels of picture k that no layer
                              tells of, {(x, y): name of the part, if the program knows it}
    def settled(k, numbers, picture):   (may be left out) the numbers of picture k once all is told, to change

--layers stores the still layers as pictures and lists what no layer tells of: the
first thing to look at, with nothing told yet (`return {}`).
"""
import heapq
import importlib.util
import io
import math
import os
import sys

from collections import Counter

import numpy as np
from PIL import Image

sys.dont_write_bytecode = True
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))))
spec = importlib.util.spec_from_file_location('epic_maps', os.path.join(ROOT, 'tools/epic-maps.py'))
epic_maps = importlib.util.module_from_spec(spec)
spec.loader.exec_module(epic_maps)
PART, SKIN, LINE = epic_maps.PARTS, epic_maps.SKIN, epic_maps.LINE
# Where the programs of the walks and the accepted pictures lie.
SKINS = os.environ.get('SKINS', os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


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


def is_layer(one):
    some = list(one.items())[:9] if isinstance(one, dict) else []
    return bool(some) and all(isinstance(place, tuple) and len(place) == 2 and isinstance(place[0], int) and isinstance(colour, tuple) and len(colour) in (3, 4) for place, colour in some)


class Program:
    """A walk's own program, run with colours that know where they come from:
    `still`, its layers by their names, and `pictures`, the eight of them."""

    def __init__(self, scripts, module, parts=None, ahead=(), frame='frame'):
        scripts, self.called = os.path.abspath(scripts), frame
        sys.path.insert(0, scripts)
        os.chdir(scripts)
        self.walk = importlib.import_module(module)
        self.ours = [one for one in list(sys.modules.values()) if os.path.dirname(os.path.abspath(getattr(one, '__file__', None) or '/')) == scripts]
        self.ahead, self.layers = ahead, getattr(self.walk, parts)(*ahead) if parts else None
        # Once as it is, so that whatever it makes on its way is there to be marked.
        self.plain = [self.frame(k) for k in range(8)]
        self.still, self.done = {}, set()
        if parts:
            self.find(self.layers, '')
        for one in [self.walk] + [one for one in self.ours if one is not self.walk]:
            for name, value in list(vars(one).items()):
                if not name.startswith('__') and (isinstance(value, (dict, list, tuple)) or self.is_ours(value)):
                    self.find(value, name if one is self.walk else f'{one.__name__}.{name}')
        for one in self.ours:
            if getattr(one, 'Image', None) is Image:
                one.Image = Pictures()
            if callable(getattr(one, 'dim', None)):
                one.dim = alike(one.dim)
        self.pictures = [self.frame(k) for k in range(8)]
        assert all(pixels_of(one) == pixels_of(other) for one, other in zip(self.pictures, self.plain)), 'marking changed the pictures'

    def frame(self, k):
        return getattr(self.walk, self.called)(*self.ahead, k, *(() if self.layers is None else (self.layers,)))

    def is_ours(self, value):
        return type(value).__module__ in {one.__name__ for one in self.ours} and not isinstance(value, type)

    def find(self, value, name, deep=0):
        """Every layer in a list, a dictionary or a thing of its own (an arm) is
        marked with the way there: `P.plume`, `FE.f4.0`, `arm.src`."""
        if id(value) in self.done or deep > 5:
            return
        self.done.add(id(value))
        if is_layer(value):
            self.still[name] = marked(value, name)
        elif isinstance(value, dict):
            for key, one in list(value.items()):
                self.find(one, f'{name}.{key}'.lstrip('.'), deep + 1)
        elif isinstance(value, (list, tuple)):
            for n, one in enumerate(value):
                self.find(one, f'{name}.{n}'.lstrip('.'), deep + 1)
        elif self.is_ours(value) and hasattr(value, '__dict__'):
            for key, one in list(vars(value).items()):
                if key == 'cache':
                    one.clear()
                else:
                    self.find(one, f'{name}.{key}'.lstrip('.'), deep + 1)

    def names(self, k):
        """What the program itself says of picture k: {(x, y): the name of the part}."""
        return dict(getattr(self.walk, 'TAG', {}).get(k, {}))


def pixels_of(picture):
    return list(getattr(picture, 'image', picture).convert('RGBA').get_flattened_data())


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


def written(name, kind, picture, made):
    """Stores the accepted picture as the game's and its numbers beside the masks.
    The tones and the map then come from tools/walk-tones.py (or rider-tones.py)
    --ids <name> and tools/epic-maps.py."""
    assert made.shape == picture.shape, (made.shape, picture.shape)
    ours = made[..., 0] >= LINE
    small, most, mean = fewer(picture, ours)
    # A hand in the shadow is the other one, darker: its deep shades are as lines there.
    for y, x in np.argwhere(ours):
        made[y, x, 0] = SKIN if shade(small[y, x]) >= DEEPEST else LINE
    folder, end = {'walk': ('walkers', '-walk'), 'ride': ('riders', '-rider'), 'portrait': ('portraits', '')}[kind]
    for image, path in ((small, f'src/client/art/{folder}/{name}.png'), (made, f'art/epic/{name}{end}.map.png')):
        png = io.BytesIO()
        Image.fromarray(image).save(png, 'PNG', optimize=True)
        with open(os.path.join(ROOT, path), 'wb') as file:
            file.write(epic_maps.thin_art.thin(png.getvalue()) or png.getvalue())
    names = {number: part for part, number in PART.items()} | {SKIN: 'skin', LINE: 'line'}
    print(f'{kind} {name}: no channel moved by more than {most} of 255, {mean:.1f} on an average;', {names[n]: int((made[..., 0] == n).sum()) for n in np.unique(made[..., 0]) if n})
    return made


def looked(out, still, numbers, zoom=8, wide=1900):
    """The still layers and beside each what is told of it, enlarged, to look at:
    every piece in a colour of its own, darker along it."""
    hues = [(230, 60, 60), (60, 200, 90), (70, 120, 250), (240, 200, 60), (200, 80, 230), (60, 220, 220), (250, 140, 60), (160, 160, 250), (180, 240, 120)]
    flat = {SKIN: (255, 0, 255), LINE: (0, 230, 255)}
    tiles = []
    for name in numbers:
        places = [place for place in still[name]]
        left, top = min(x for x, _ in places) - 1, min(y for _, y in places) - 1
        right, bottom = max(x for x, _ in places) + 2, max(y for _, y in places) + 2
        told = {place: flat.get(part) or tuple(int(v * (1 - (along % 16) / 20)) for v in hues[(piece + part) % 9]) for place, (part, piece, along) in numbers[name].items()}
        pair = []
        for of in (still[name], {**still[name], **told}):
            tile = np.full((bottom - top, right - left, 3), (74, 80, 76), np.uint8)
            for (x, y), colour in of.items():
                tile[y - top, x - left] = colour[:3]
            pair.append(tile.repeat(zoom, 0).repeat(zoom, 1))
        tiles.append(np.concatenate([pair[0], np.zeros((pair[0].shape[0], 4, 3), np.uint8), pair[1]], 1))
    rows, row = [], []
    for tile in tiles + [None]:
        if tile is None or row and sum(one.shape[1] + 12 for one in row) + tile.shape[1] > wide:
            high = max(one.shape[0] for one in row)
            rows.append(np.concatenate([np.pad(one, ((0, high - one.shape[0] + 12), (0, 12), (0, 0))) for one in row], 1))
            row = []
        row.append(tile)
    broad = max(one.shape[1] for one in rows)
    Image.fromarray(np.concatenate([np.pad(one, ((0, 0), (0, broad - one.shape[1]), (0, 0))) for one in rows])).save(out)


def main():
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    given = sys.argv[1]
    option = lambda name: os.path.abspath(sys.argv[sys.argv.index(name) + 1]) if name in sys.argv else None
    look, folder = option('--look'), option('--layers')
    spec = importlib.util.spec_from_file_location('figure', given)
    figure = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(figure)
    of = dict(figure.FIGURE)
    name, kind = of.pop('name'), of.pop('kind')
    picture = np.array(Image.open(of.pop('sheet')).convert('RGBA'))
    if kind != 'walk':
        still = {'all': {(int(x), int(y)): tuple(int(v) for v in picture[y, x]) for y, x in np.argwhere(picture[..., 3] > 0)}}
        traces, names, size = [{place: ('all', *place) for place in still['all']}], [{}], (picture.shape[1], picture.shape[0])
    else:
        program = Program(**of)
        assert all(pixels_of(one) == pixels_of(Image.fromarray(picture[:, 128 * k:128 * k + 128])) for k, one in enumerate(program.pictures)), 'the program does not make the accepted sheet'
        still, traces, names, size = program.still, [traced(one) for one in program.pictures], [program.names(k) for k in range(8)], (128, 128)
    if folder:
        os.makedirs(folder, exist_ok=True)
        for layer, pixels in still.items():
            one = np.zeros((128, 128, 4), np.uint8)
            for (x, y), colour in pixels.items():
                if 0 <= x < 128 and 0 <= y < 128:
                    one[y, x] = (*colour[:3], 255)
            Image.fromarray(one).save(os.path.join(folder, f'{layer}.png'))
        seen = Counter(source[0] for trace in traces for source in trace.values())
        for layer, many in seen.most_common():
            print(f'{layer}: {many} pixels in all pictures')
    numbers = figure.told(still)
    strange = set(numbers) - set(still)
    assert not strange, f'no such layers: {strange}'
    made = carried(traces, numbers, size)
    lost = Counter()
    for k, trace in enumerate(traces):
        left = k * size[0]
        own = picture[:, left:left + size[0]]
        untraced = {(int(x), int(y)): names[k].get((int(x), int(y))) for y, x in np.argwhere(own[..., 3] > 0) if (int(x), int(y)) not in trace}
        for (x, y), one in (figure.rest(k, own, untraced) if hasattr(figure, 'rest') else {}).items():
            made[y, left + x] = (*one, 255)
        if hasattr(figure, 'settled'):
            made[:, left:left + size[0]] = figure.settled(k, made[:, left:left + size[0]].copy(), own)
        lost.update(names[k].get(place) for place in untraced if lum(own[place[1], place[0]]) > 30 and not made[place[1], left + place[0], 3])
    if lost:
        print('light pixels no layer tells of, by the name the program has for them:', dict(lost))
    if not numbers:
        return print('nothing told yet, so nothing stored')
    if look:
        looked(look, still, numbers)
    written(name, kind, picture, made)


if __name__ == '__main__':
    main()
