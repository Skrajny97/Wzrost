"""Does a walk go smoothly? Where the same piece of a figure stands in each of
its eight pictures, against the first, and how far it jumps from one to the next.
A head that is one pixel off in a single picture is a stutter (25.12.2026, 3527
and 3528). In an accepted walk x stays and y goes the same way in both steps,
as 0, -2, -3, -3 twice.

    python3 -I walkcheck.py <walk.png> '{"head": [56, 20, 76, 38], "crest": [30, 8, 62, 30]}'

The boxes are left, top, right and bottom in the first picture. The last numbers
say how much the piece itself is drawn otherwise in each picture: about 0 for a
copy; over 30 it is another drawing and its place says little.
"""
import json
import sys

import numpy as np
from PIL import Image


def placed(first, other, box, reach=14):
    """The shift at which `other` is the most like what is in the box of `first`."""
    left, top, right, bottom = box
    piece = first[top:bottom, left:right]
    on = piece[..., 3] > 0
    best = None
    for dy in range(-reach, reach + 1):
        for dx in range(-reach, reach + 1):
            if top + dy < 0 or left + dx < 0:
                continue
            there = other[top + dy:bottom + dy, left + dx:right + dx]
            if there.shape != piece.shape:
                continue
            apart = np.where(there[..., 3] > 0, np.abs(piece[..., :3] - there[..., :3]).max(-1), 200)[on].mean()
            best = min(best or (apart, dx, dy), (apart, dx, dy))
    return best


walk = np.asarray(Image.open(sys.argv[1]).convert('RGBA')).astype(int)
pictures = [walk[:, at:at + 128] for at in range(0, 1024, 128)]
for name, box in json.loads(sys.argv[2]).items():
    found = [placed(pictures[0], one, box) for one in pictures]
    xs, ys = [dx for _, dx, _ in found], [dy for _, _, dy in found]
    jumps = [(xs[(n + 1) % 8] - xs[n], ys[(n + 1) % 8] - ys[n]) for n in range(8)]
    print(f'{name}: x {xs}, y {ys}, jumps {jumps}, drawn otherwise {[round(float(apart)) for apart, _, _ in found]}')
