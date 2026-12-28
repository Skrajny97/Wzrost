#!/usr/bin/env python3
"""The soft shade of the clouds that lies on the boards by day (src/client/board-light.js),
a small picture the game draws large and soft over them.

    python3 -I tools/board-light.py

Written once: two sizes of soft spots over one another, the darkest of them no darker
than SHADE, as the author accepted it (3773, 28.12.2026).
"""

import os

import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../src/client/art/board-light')
# The columns of a board and the rows of the highest, and how many of its pixels one of
# the picture's covers.
WIDTH, ROWS, STEP = 540, 1272, 6
SHADE = 0.42 * np.array([0.32, 0.24, 0.12])


def spots(size, seed):
    """Soft spots about `size` pixels wide."""
    points = np.random.default_rng(seed).random((ROWS // size + 3, WIDTH // size + 3))
    rows, columns = (np.mgrid[0:ROWS, 0:WIDTH][:, STEP // 2 :: STEP, STEP // 2 :: STEP]) / size
    down, across = rows.astype(int), columns.astype(int)
    soft = lambda part: (part * part * (3 - 2 * part))
    y, x = soft(rows - down), soft(columns - across)
    return (points[down, across] * (1 - x) + points[down, across + 1] * x) * (1 - y) + (points[down + 1, across] * (1 - x) + points[down + 1, across + 1] * x) * y


thick = np.clip((0.62 * spots(190, 7) + 0.38 * spots(80, 11) - 0.5) / 0.16, 0, 1)[..., None]
os.makedirs(OUT, exist_ok=True)
Image.fromarray((255 * (1 - thick * SHADE) + 0.5).astype('uint8'), 'RGB').save(os.path.join(OUT, 'clouds.png'), optimize=True)
print(f"clouds.png, {WIDTH // STEP} x {ROWS // STEP}, {os.path.getsize(os.path.join(OUT, 'clouds.png'))} bytes")
