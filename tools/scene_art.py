"""What the scripts share that make the pictures of a painted scene from an artist's
raw drawings (house-art.py, camp-board-art.py): the tone of the place a drawing
stands in, the folder they are written to, and the words of a plan in JavaScript."""

import json
import os

import numpy as np
from PIL import Image


def dimmed(own, knee, slope, tint):
    """The glare taken off: what is brighter than `knee` keeps only a `slope` of what it has over it, and the brighter it was, the more it takes the `tint` of the evening."""
    bright = own @ np.array([0.213, 0.715, 0.072])
    over = np.clip(bright - knee, 0, None)
    share = (over / (255 - knee))[..., None]
    return own * ((np.minimum(bright, knee) + slope * over) / np.maximum(bright, 1))[..., None] * (1 - share + share * np.array(tint))


def toned(image, tone):
    """In the tone of where it stands: how much of its colour and light it keeps, with a share of the place's own colour mixed in; what burns or shines keeps its colours where the tone says so (`lights`). A light has none and stays as it is."""
    if not tone:
        return image.convert('RGBA')
    pixels = np.array(image.convert('RGBA')).astype(float)
    own = pixels[..., :3]
    s, light, floor = tone.get('saturation', 1), tone.get('light', 1), tone.get('floor', 0)
    rows = np.array([
        [0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s],
        [0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s],
        [0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s],
    ]) * np.array(tone.get('balance', [1, 1, 1]))[:, None] * light * (1 - floor)
    after = own @ rows.T + np.array(tone.get('colour', [0.16, 0.2, 0.12])) * floor * 255
    if tone.get('dim'):
        after = dimmed(after, **tone['dim'])
    if tone.get('lights'):
        share = lambda value: np.clip(value, 0, 1)
        lit = (share((own[..., 0] - 196) / 40) * share((own[..., 0] - own[..., 2] - 60) / 40))[..., None]
        after = after * (1 - lit) + own * lit
    pixels[..., :3] = np.clip(np.floor(after + 0.5), 0, 255)
    return Image.fromarray(pixels.astype('uint8'), 'RGBA')


def shining(image, cold=False, most=90, across=18):
    """What shines in a drawing, its windows, lamps and fires: [column, row, how many pixels] of the middle of each, for the light on the boards (src/client/board-light.js). `cold`: what glows blue. Anything larger than `most` pixels or wider than `across` is straw, leaves or bare wood of the same colour."""
    pixels = np.array(image.convert('RGBA')).astype(int)
    r, g, b, a = (pixels[..., at] for at in range(4))
    lit = (a > 200) & ((b > 190) & (g > 170) & (b - r > 70) if cold else (r > 205) & (g > 120) & (r - b > 75) & (g - b > 25))
    left, found = {(int(y), int(x)) for y, x in zip(*np.nonzero(lit))}, []
    for start in sorted(left):
        if start not in left:
            continue
        left.discard(start)
        own, waiting = [], [start]
        while waiting:
            y, x = waiting.pop()
            own.append((y, x))
            near = {(y + down, x + along) for down in range(-3, 4) for along in range(-3, 4)} & left
            left -= near
            waiting += near
        rows, columns = zip(*own)
        if 4 <= len(own) <= most and max(max(rows) - min(rows), max(columns) - min(columns)) <= across:
            found.append([round(sum(columns) / len(own)), round(sum(rows) / len(own)), len(own)])
    return found


def lit_up(image, name, plan, cold=False, every=False):
    """`shining` for a picture of the plan: only of those it names (`shines`), unless `every` one counts; of a fire (`fires`) its largest spot, whatever its size, with a 1 behind it."""
    if any(name.startswith(one) for one in plan['fires']):
        return [[*max(spots, key=lambda one: one[2]), 1]] if (spots := shining(image, cold, 400, 40)) else []
    return shining(image, cold) if every or any(name.startswith(one) for one in plan['shines']) else []


class Folder:
    """The folder of the pictures the game loads: each written once, in one tone, and in the end no other left there."""

    def __init__(self, path):
        self.path = path
        self.written = {}
        self.size = 0
        os.makedirs(path, exist_ok=True)

    def keep(self, image, tone, name, says=None):
        """`says`: what tells two uses of a name apart, the tone's own name."""
        if name in self.written:
            if self.written[name] != says:
                raise SystemExit(f'{name} stands in two tones: {self.written[name]} and {says}')
            return
        self.written[name] = says
        path = os.path.join(self.path, f'{name}.png')
        write(toned(image, tone), path)
        self.size += os.path.getsize(path)

    def close(self, others=()):
        """What is no longer drawn goes only now: a server that watches the folder (npm run dev) stops when a picture it is about to read is gone. `others`: pictures another script puts there, which stay."""
        for old in set(os.listdir(self.path)) - {f'{name}.png' for name in (*self.written, *others)}:
            os.remove(os.path.join(self.path, old))


def write(image, path):
    """With a palette where the colours are few enough, exact, and no alpha where there is none."""
    pixels = np.array(image.convert('RGBA'))
    pixels[pixels[..., 3] == 0] = 0
    colours, at = np.unique(pixels.reshape(-1, 4), axis=0, return_inverse=True)
    if len(colours) > 256:
        picture = Image.fromarray(pixels, 'RGBA')
        (picture.convert('RGB') if pixels[..., 3].min() == 255 else picture).save(path, optimize=True)
        return
    # The clear ones first, so that the list of alphas stays short.
    order = np.argsort(colours[:, 3], kind='stable')
    place = np.empty_like(order)
    place[order] = np.arange(len(order))
    picture = Image.fromarray(place[at].reshape(pixels.shape[:2]).astype('uint8'), 'P')
    picture.putpalette(colours[order][:, :3].astype('uint8').tobytes())
    alphas = colours[order][:, 3]
    more = {} if alphas.min() == 255 else {'transparency': bytes(int(one) for one in alphas[alphas < 255])}
    picture.save(path, optimize=True, **more)


def js(of):
    """A value of the plan as JavaScript."""
    return json.dumps(of, ensure_ascii=False).replace("'", "\\'").replace('"', "'").replace('True', 'true')


def line(of):
    """An object of the plan on a line of its own."""
    return '{ ' + ', '.join(f"{key if key.isidentifier() else js(key)}: {js(item)}" for key, item in of.items()) + ' }'
