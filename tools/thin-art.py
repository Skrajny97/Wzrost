#!/usr/bin/env python3
"""Stores the game's drawings smaller, without changing a single pixel.

A drawing of at most 256 colours (transparency counted) becomes a PNG with a
palette. Every new file is decoded and compared with the old one: transparency
in every pixel, colour in every pixel that can be seen. A file stays as it is
when it has more colours, moves, carries a colour profile, or would not
shrink. A file that has a palette already is never touched: the mounts in
flight are read by their palette's numbers (src/client/flight.js), and so do
some of the tools. Safe to run again: what is thin already stays.

  python3 tools/thin-art.py            what it would save, nothing written
  python3 tools/thin-art.py --write    stores the files
  python3 tools/thin-art.py --write src/client/art/monsters   one folder
"""
import io
import os
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from PIL import Image

ART = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'client', 'art')


def pixels(raw):
    """The picture as it is seen: nothing hides under a transparent pixel."""
    seen = np.array(Image.open(io.BytesIO(raw)).convert('RGBA'))
    seen[seen[..., 3] == 0] = 0
    return seen


def thin(raw):
    """The same picture in fewer bytes, or None."""
    image = Image.open(io.BytesIO(raw))
    if image.mode == 'P' or getattr(image, 'n_frames', 1) > 1 or image.info.keys() & {'icc_profile', 'gamma', 'chromaticity'}:
        return None
    seen = pixels(raw)
    height, width = seen.shape[:2]
    colours, places = np.unique(seen.reshape(-1, 4).copy().view('<u4').ravel(), return_inverse=True)
    if len(colours) > 256:
        return None
    palette = colours.view('u1').reshape(-1, 4)
    # The transparent ones first: only they need a place in the file's list.
    order = np.argsort(palette[:, 3], kind='stable')
    rank = np.empty_like(order)
    rank[order] = np.arange(len(order))
    palette = palette[order]
    drawn = Image.fromarray(rank[places].reshape(height, width).astype('u1'), 'P')
    drawn.putpalette(palette[:, :3].tobytes())
    clear = palette[palette[:, 3] < 255, 3]
    out = io.BytesIO()
    drawn.save(out, 'PNG', optimize=True, **({'transparency': bytes(clear.tolist())} if len(clear) else {}))
    small = out.getvalue()
    if not np.array_equal(pixels(small), seen):
        raise ValueError('the picture changed')
    return small if len(small) < len(raw) else None


def one(job):
    path, write = job
    with open(path, 'rb') as file:
        raw = file.read()
    try:
        small = thin(raw)
    except Exception as error:  # noqa: BLE001 - the file is named and stays
        return path, len(raw), len(raw), f'{type(error).__name__}: {error}'
    if small and write:
        with open(path, 'wb') as file:
            file.write(small)
    return path, len(raw), len(small or raw), None


def main():
    write = '--write' in sys.argv
    roots = [arg for arg in sys.argv[1:] if not arg.startswith('--')] or [ART]
    paths = sorted(os.path.join(folder, name) for root in roots for folder, _, names in os.walk(root) for name in names if name.endswith('.png'))
    with ProcessPoolExecutor() as pool:
        done = list(pool.map(one, [(path, write) for path in paths], chunksize=20))
    before, after = sum(row[1] for row in done), sum(row[2] for row in done)
    for path, _, _, error in done:
        if error:
            print(f'left as it was: {os.path.relpath(path)}: {error}')
    print(f'{len(paths)} drawings, {sum(row[2] < row[1] for row in done)} smaller: {before / 1e6:.1f} MB -> {after / 1e6:.1f} MB{"" if write else " (nothing written)"}')
    return 1 if any(row[3] for row in done) else 0


if __name__ == '__main__':
    sys.exit(main())
