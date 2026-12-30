#!/usr/bin/env python3
"""Puts the drawn motions of the Opiekunowie Grodu (tools/animate-mounts.mjs,
kind guardians-animate) into the game's files: nine frames of one size side by
side, played there and back (styles.css, .keeper-moving).

Each entry of art/guardians.json with `run` (its time and its seed) is read
from the drafts. Every pixel takes the nearest colour of the start frame, so no
frame flashes in a colour of its own; `whole` keeps only the largest piece of a
frame (no stray sparks), `clear` empties boxes [frame, left, top, right, bottom]
of the canvas, `order` names the frames of the run to take, one after another,
`gem` turns a sparkle of five pixels in a box [left, top, right, bottom] into a
square stone, as it reads as a cross, `level` brings a shell that swells back to
the height of the start, row by row, and `rock` tilts an egg from side to side, its
rows moved by whole pixels and its foot staying.
The frame's box holds all nine, the creature's middle in the middle of it and
the lowest pixel of all at its foot, or is as large as `box` says ([width,
height]); `sink` cuts rows off the foot of a tall egg, which the nest hides anyway.
Prints the sizes for data/keeper.json.

  python3 tools/guardian-sheets.py --drafts <folder with the frames> --out <folder> [ids…]
"""
import argparse
import json
import os

import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
FRAMES = 9
# How far the top of an egg leans in each frame: it lies still, then rocks.
ROCK = [0, 0, 0, 1, 3, 1, -1, -3, -1]


def lab(colours):
    """Colours (n × 3, 0–255) in OKLab."""
    c = np.asarray(colours, float) / 255
    c = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    lms = np.cbrt(c @ np.array([[0.4122214708, 0.2119034982, 0.0883024619], [0.5363325363, 0.6806995451, 0.2817188376], [0.0514459929, 0.1073969566, 0.6299787005]]))
    return lms @ np.array([[0.2104542553, 1.9779984951, 0.0259040371], [0.7936177850, -2.4285922050, 0.7827717662], [-0.0040720468, 0.4505937099, -0.8086757660]])


def biggest(solid):
    """The largest piece of what is drawn, pixels touching also by a corner."""
    left = solid.copy()
    best = np.zeros_like(solid)
    while left.any():
        seed = np.zeros_like(solid)
        y, x = np.argwhere(left)[0]
        seed[y, x] = True
        while True:
            wide = seed.copy()
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    wide |= np.roll(np.roll(seed, dy, 0), dx, 1)
            wide &= left
            if (wide == seed).all():
                break
            seed = wide
        left &= ~seed
        if seed.sum() > best.sum():
            best = seed
    return best


def sheet_of(entry, name, drafts):
    frames = [np.array(Image.open(os.path.join(drafts, f'{name if "draft" not in entry else entry["draft"]}-{entry["run"]}-{i + 1}.png')).convert('RGBA')) for i in range(FRAMES)]
    frames = [frames[number - 1].copy() for number in entry.get('order', range(1, FRAMES + 1))]
    start = np.array(Image.open(os.path.join(ROOT, entry['start'])).convert('RGBA'))
    palette = np.unique(start[start[..., 3] > 127][:, :3], axis=0)
    known = lab(palette)
    for number, frame in enumerate(frames, 1):
        solid = frame[..., 3] > 127
        for which, left, top, right, bottom in entry.get('clear', []):
            if which == number:
                solid[top:bottom, left:right] = False
        if entry.get('whole'):
            solid = biggest(solid)
        colours, where = np.unique(frame[solid][:, :3], axis=0, return_inverse=True)
        nearest = palette[((lab(colours)[:, None] - known[None]) ** 2).sum(-1).argmin(1)]
        frame[:] = 0
        frame[solid] = np.concatenate([nearest[where.ravel()], np.full((int(solid.sum()), 1), 255, np.uint8)], 1)
        for left, top, right, bottom, *dark in entry.get('gem', []):
            tone = palette[((lab([dark]) - known) ** 2).sum(-1).argmin()]
            bright = (frame[..., 1] > 170) & (frame[..., 0] < 120) & (frame[..., 3] > 0)
            for y in range(top, bottom):
                for x in range(left, right):
                    corners = [(y - 1, x - 1), (y - 1, x + 1), (y + 1, x - 1), (y + 1, x + 1)]
                    if bright[y, x] and bright[y - 1, x] and bright[y + 1, x] and bright[y, x - 1] and bright[y, x + 1] and sum(bright[c] for c in corners) < 3:
                        for corner in corners:
                            frame[corner] = [*tone, 255]
        if entry.get('level'):
            rows, whole = np.where(solid.any(1))[0], np.where((start[..., 3] > 127).any(1))[0]
            source = np.rint(np.linspace(rows[0], rows[-1], whole[-1] - whole[0] + 1)).astype(int)
            level = np.zeros_like(frame)
            level[whole[0]:whole[-1] + 1] = frame[source]
            frame[:] = level
            solid = frame[..., 3] > 0
        if entry.get('rock'):
            rows = np.where(solid.any(1))[0]
            for y in range(rows[0], rows[-1] + 1):
                frame[y] = np.roll(frame[y], round(ROCK[number - 1] * (rows[-1] - y) / (rows[-1] - rows[0])), 0)
    drawn = np.logical_or.reduce([f[..., 3] > 0 for f in frames])
    rows, columns = np.where(drawn.any(1))[0], np.where(drawn.any(0))[0]
    middle = drawn.shape[1] / 2
    half = int(max(middle - columns[0], columns[-1] + 1 - middle))
    top, bottom = rows[0], rows[-1] + 1 - entry.get('sink', 0)
    if 'box' in entry:
        assert 2 * half <= entry['box'][0] and bottom - top <= entry['box'][1], (name, 2 * half, bottom - top)
        half, top = entry['box'][0] // 2, bottom - entry['box'][1]
    left = int(middle) - half
    return np.concatenate([f[top:bottom, left:left + 2 * half] for f in frames], 1)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--drafts', required=True)
    parser.add_argument('--out', required=True)
    parser.add_argument('ids', nargs='*')
    args = parser.parse_args()
    entries = json.load(open(os.path.join(ROOT, 'art', 'guardians.json'), encoding='utf8'))['guardians']
    sizes = {}
    for name, entry in entries.items():
        if 'run' not in entry or (args.ids and name not in args.ids):
            continue
        sheet = Image.fromarray(sheet_of(entry, name, args.drafts))
        colours = sheet.getcolors(1 << 16)
        file = os.path.join(args.out, f'{name}.png')
        flat = sheet.convert('RGB').quantize(min(255, len(colours)), Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE) if len(colours) > 255 else None
        if flat is None:
            table = sorted(c[1] for c in colours)
            table.sort(key=lambda c: c[3] > 0)
            index = {c: i for i, c in enumerate(table)}
            flat = Image.new('P', sheet.size)
            flat.putpalette(sum((list(c[:3]) for c in table), []))
            pixels = np.array(sheet)
            keys = pixels.reshape(-1, 4)
            uniq, back = np.unique(keys, axis=0, return_inverse=True)
            flat.putdata(np.array([index[tuple(int(v) for v in u)] for u in uniq])[back.ravel()].tolist())
            flat.save(file, optimize=True, transparency=0)
        else:
            sheet.save(file, optimize=True)
        sizes[name] = [sheet.width // FRAMES, sheet.height]
    print(json.dumps(sizes))


if __name__ == '__main__':
    main()
