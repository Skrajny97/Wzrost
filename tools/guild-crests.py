#!/usr/bin/env python3
"""The sheets of the guilds' crests (3460–3463; data/guilds.json, `crest`), from the
pictures in art/references/crests.

    python3 tools/guild-crests.py            writes src/client/art/crests/*.png
    python3 tools/guild-crests.py --check    only tells whether they are as they should be

A crest is a sign on the guild's banner in one of its colours. The pictures it is made of:
  banner.png         the big banner on its pole, 84 × 45, in the blue of „Ramka Sztandaru”;
  small/banner.png   the small one, 23 × 24, for a name in a list, the chat or a plate;
  <sign>.png         the sign in gold, 32 × 32, drawn by PixelLab after the frame's stag;
  small/<sign>.png   the same sign drawn anew, pixel by pixel, for the small banner;
  colours.json       each colour's shades of the cloth and, where gold would be lost on it
                     (amber, silver), the shades of its dark sign, from the lightest.

The sheets, in the order of the lists in data/guilds.json (a sign a column):
  small.png    every small crest, a row a colour;
  cloths.png   the big banners without a sign, one after another;
  signs.png    the big signs in their places on the banner: a row in gold, then one for each
               colour with a dark sign. The page lays it over cloths.png (src/client/crest.js).

A new sign, or another picture of one: its two files, its line in data/guilds.json and
data/en/guilds.json, and this tool. test/guild-crest.test.js looks after the rest."""

import json
import math
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
ART = ROOT / 'art/references/crests'
OUT = ROOT / 'src/client/art/crests'
BIG = (84, 45)
SMALL = (23, 24)
GOLD = [(227, 181, 89), (211, 159, 78), (192, 144, 66)]
# The stag hangs where it always hung on the frame's banner; the others with their middle on the cloth's
# and a row of cloth between them and the gold trim.
STAG, STAG_AT = 'deer', (29, 11)
MIDDLE, ROW, TOP = 41.5, 25, 9  # the cloth's middle, and the highest row of a sign


def lightness(rgb):
    """The lightness of a colour as the eye takes it (OKLab), 0 to 1."""
    r, g, b = [(v / 255 / 12.92 if v / 255 <= 0.04045 else ((v / 255 + 0.055) / 1.055) ** 2.4) for v in rgb]
    l = (0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b) ** (1 / 3)
    m = (0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b) ** (1 / 3)
    s = (0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b) ** (1 / 3)
    return 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s


def pixels(image):
    """The drawn pixels of a picture: { (x, y): (r, g, b) }."""
    image = image.convert('RGBA')
    return {(x, y): image.getpixel((x, y))[:3] for y in range(image.height) for x in range(image.width) if image.getpixel((x, y))[3]}


def moved(sign):
    """A picture's pixels from its own corner, with its width and height."""
    left, top = min(x for x, _ in sign), min(y for _, y in sign)
    sign = {(x - left, y - top): colour for (x, y), colour in sign.items()}
    return sign, max(x for x, _ in sign) + 1, max(y for _, y in sign) + 1


def rgb(text):
    return tuple(int(text[at : at + 2], 16) for at in (1, 3, 5))


# The gold steps of a sign and what a dark one has in their place: the lightest gold the first dark
# shade, and its outline the last.
STEPS = [0.80, 0.735, 0.685, 0.587, 0.497]


def darkened(sign, shades):
    out = {}
    for at, colour in sign.items():
        light = lightness(colour)
        out[at] = rgb(shades[min(range(len(STEPS)), key=lambda step: abs(STEPS[step] - light))] if light > 0.3485 else shades[-1])
    return out


def painted(banner, shades):
    """The banner in a colour: the shades of its blue cloth, and nothing else of it."""
    shades = {rgb(blue): rgb(own) for blue, own in shades.items()}
    return {at: shades.get(colour, colour) for at, colour in banner.items()}


def place(sign, width, height, trim):
    """Where a big sign hangs on the banner."""
    left = int(round(MIDDLE - (width - 1) / 2))
    low = min(trim.get(left + x, BIG[1]) - 2 - max(y for at, y in sign if at == x) for x in range(width) if any(at == x for at, _ in sign))
    return left, max(TOP, min(math.ceil(ROW - height / 2), low))


def drawn(size, parts):
    image = Image.new('RGBA', size, (0, 0, 0, 0))
    for (left, top), part in parts:
        for (x, y), colour in part.items():
            image.putpixel((left + x, top + y), (*colour, 255))
    return image


def with_palette(image):
    """The same picture with a palette, its first colour the clear one: a fifth of the weight."""
    colours = [(0, 0, 0, 0), *sorted(set(pixels(image).values()))]
    if len(colours) > 256:
        return image
    number = {colour: index for index, colour in enumerate(colours)}
    thin = Image.new('P', image.size, 0)
    for at, colour in pixels(image).items():
        thin.putpixel(at, number[colour])
    thin.putpalette([value for colour in colours for value in colour[:3]])
    thin.info['transparency'] = 0
    return thin


def small_crest(banner, colours, colour, sign):
    """A small crest: the sign in the middle of the cloth, the cloth right round it in its darkest shade,
    so that the sign stands off it; a dark sign has the cloth itself for its eyes and lines."""
    shades = colours[colour]['cloth']
    cloth = painted(banner, shades)
    base, deep = rgb(shades['#274676']), rgb(shades['#17274a'])
    dark = colours[colour].get('small')
    width, height = max(x for x, _ in sign) + 1, max(y for _, y in sign) + 1
    left, top = 11 - width // 2, 3 + (17 - height) // 2
    golds = ['#e3b559', '#d39f4e', '#c09042', '#a1722f', '#835821']
    for (x, y), colour_ in sign.items():
        if not dark:
            for i, j in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                if cloth.get((left + x + i, top + y + j)) == base:
                    cloth[(left + x + i, top + y + j)] = deep
    for (x, y), colour_ in sign.items():
        if dark:
            colour_ = {rgb(gold): rgb(shade) for gold, shade in zip(golds, dark)}.get(colour_, base)
        cloth[(left + x, top + y)] = colour_
    return cloth


def sheets():
    data = json.loads((ROOT / 'data/guilds.json').read_text(encoding='utf8'))['crest']
    signs, names = [one['id'] for one in data['signs']], [one['id'] for one in data['colours']]
    colours = json.loads((ART / 'colours.json').read_text(encoding='utf8'))['colours']
    picture = lambda name: Image.open(ART / f'{name}.png')
    banner = pixels(picture('banner'))
    trim = {}
    for x in range(16, 68):
        # The trim's top at each column, its soft end at a turn counted.
        rows = [y for y in range(31, 43) if banner.get((x, y)) in GOLD or banner.get((x, y)) in ((86, 78, 78), (112, 84, 60))]
        if rows:
            trim[x] = rows[0]
    dark = [colour for colour in names if 'dark' in colours[colour]]
    placed = []
    for index, name in enumerate(signs):
        sign, width, height = moved(pixels(picture(name)))
        left, top = STAG_AT if name == STAG else place(sign, width, height, trim)
        for row, shades in enumerate([None, *(colours[colour]['dark'] for colour in dark)]):
            placed.append(((index * BIG[0] + left, row * BIG[1] + top), darkened(sign, shades) if shades else sign))
    small = pixels(picture('small/banner'))
    crests = []
    for index, name in enumerate(signs):
        sign = pixels(picture(f'small/{name}'))
        for row, colour in enumerate(names):
            crests.append(((index * SMALL[0], row * SMALL[1]), small_crest(small, colours, colour, sign)))
    return {
        'small': drawn((len(signs) * SMALL[0], len(names) * SMALL[1]), crests),
        'cloths': drawn((len(names) * BIG[0], BIG[1]), [((index * BIG[0], 0), painted(banner, colours[colour]['cloth'])) for index, colour in enumerate(names)]),
        'signs': drawn((len(signs) * BIG[0], (1 + len(dark)) * BIG[1]), placed),
    }


def main():
    check = '--check' in sys.argv[1:]
    OUT.mkdir(parents=True, exist_ok=True)
    stale = []
    for name, sheet in sheets().items():
        file = OUT / f'{name}.png'
        if file.exists() and pixels(Image.open(file)) == pixels(sheet) and Image.open(file).size == sheet.size:
            continue
        stale.append(name)
        if not check:
            with_palette(sheet).save(file, optimize=True)
            print(f'{file.relative_to(ROOT)}: {sheet.width} × {sheet.height}, {file.stat().st_size} B')
    if check and stale:
        sys.exit(f'not as in art/references/crests: {", ".join(stale)} (python3 tools/guild-crests.py)')


if __name__ == '__main__':
    main()
