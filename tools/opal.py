#!/usr/bin/env python3
"""The divine things in the colours of an opal (the author, 24.12.2026: „trzeba
będzie wtedy też materiały i wszystko co boskie przerobić w kolor opalu”).

The drawings stay as PixelLab made them; only their colours change. Each
pixel keeps its lightness and takes the tint of its place: white, blue, pink
and a little gold, as the frame of a divine item has them (--shine-frame in
src/client/styles.css). The golden ones lie in art/references/divine-gold.

    python3 tools/opal.py [folder for a trial]
"""
import colorsys
import math
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
GOLD = ROOT / 'art/references/divine-gold'
ART = ROOT / 'src/client/art'

# From the darkest to the lightest, a ramp for each tint.
RAMPS = {
    'blue': ['#16283f', '#2c5a7c', '#5aabcb', '#9beaf7', '#d9fbff', '#ffffff'],
    'pink': ['#2f1b3f', '#74427f', '#c47cc2', '#ffb3f3', '#ffe0fa', '#ffffff'],
    'gold': ['#2f2836', '#7d6a62', '#cbb287', '#ffe9ae', '#fff6dc', '#ffffff'],
    'white': ['#20223a', '#545a86', '#9aa3cc', '#dde3fa', '#f5f7ff', '#ffffff'],
}


def rgb(text):
    return tuple(int(text[at : at + 2], 16) for at in (1, 3, 5))


def lightness(pixel):
    return (0.299 * pixel[0] + 0.587 * pixel[1] + 0.114 * pixel[2]) / 255


def of_ramp(name, light):
    """The ramp's colour at a lightness, between its two nearest steps."""
    steps = [rgb(one) for one in RAMPS[name]]
    lights = [lightness(one) for one in steps]
    for low, high, a, b in zip(lights, lights[1:], steps, steps[1:]):
        if light <= high:
            part = max(0, min(1, (light - low) / (high - low)))
            return tuple(round(x + (y - x) * part) for x, y in zip(a, b))
    return steps[-1]


def recolour(name, tint_of, only=lambda pixel: True, lift=lambda light: light):
    image = Image.open(GOLD / f'{name}.png').convert('RGBA')
    pixels = image.load()
    for y in range(image.height):
        for x in range(image.width):
            pixel = pixels[x, y]
            if pixel[3] == 0 or not only(pixel):
                continue
            pixels[x, y] = (*of_ramp(tint_of(x, y, pixel), min(1, lift(lightness(pixel)))), pixel[3])
    return image


def golden(pixel):
    hue, _, _ = colorsys.rgb_to_hls(*(part / 255 for part in pixel[:3]))
    _, light, strong = colorsys.rgb_to_hls(*(part / 255 for part in pixel[:3]))
    return 0.09 <= hue <= 0.19 and strong > 0.6 and light > 0.35


def bands(order, width, slant=1.0):
    """Tints in slanting bands of `width` pixels."""
    return lambda x, y, pixel: order[int((x + y * slant) // width) % len(order)]


def around(order, size):
    """Tints round the middle of a picture, as the frame's conic gradient."""
    middle = ((size[0] - 1) / 2, (size[1] - 1) / 2)

    def tint(x, y, pixel):
        turn = (math.atan2(x - middle[0], middle[1] - y) / (2 * math.pi) - 200 / 360) % 1
        return order[int(turn * len(order)) % len(order)]

    return tint


def pale(light):
    """An opal is milky: what is neither an outline nor a shadow is lighter."""
    return light if light < 0.3 else 0.3 + 0.7 * ((light - 0.3) / 0.7) ** 0.72


def facets(x, y, pixel):
    """The diamond: pink on its left side, blue on its right, gold below."""
    if y > 20 and 12 <= x <= 17:
        return 'gold'
    return 'pink' if x < 10 else 'blue' if x > 20 else 'white'


def shard(x, y, pixel):
    """The Gwiezdny odprysk: each of its four sides, and the sparks by them."""
    return ('white' if y < 16 else 'blue') if x < 16 else ('pink' if y < 17 else 'white')


def small(image):
    """The picture with a palette of its own colours, none of them changed."""
    colours = sorted({image.getpixel((x, y)) for x in range(image.width) for y in range(image.height)}, key=lambda one: one[3])
    if len(colours) > 256:
        return image
    place = {one: at for at, one in enumerate(colours)}
    paletted = Image.new('P', image.size)
    paletted.putpalette([part for one in colours for part in one[:3]])
    paletted.putdata([place[image.getpixel((x, y))] for y in range(image.height) for x in range(image.width)])
    paletted.info['transparency'] = bytes(one[3] for one in colours)
    return paletted


def made():
    yield 'materials/material-divine', recolour('material-divine', bands(['white', 'pink', 'white', 'blue'], 5), lift=pale)
    yield 'materials/star-shard', recolour('star-shard', shard, lift=pale)
    yield 'minerals/diamond', recolour('diamond', facets, lift=pale)
    yield 'cards/frame-divine', recolour('frame-divine', around(['blue', 'white', 'pink', 'pink', 'white', 'gold', 'gold', 'white', 'blue'], (92, 124)), golden, pale)


if __name__ == '__main__':
    folder = Path(sys.argv[1]) if len(sys.argv) > 1 else ART
    for name, image in made():
        (folder / name).parent.mkdir(parents=True, exist_ok=True)
        paletted = small(image)
        assert paletted.convert('RGBA').tobytes() == image.tobytes()
        paletted.save(folder / f'{name}.png', optimize=True)
        print(name)
