"""The long hair of „Zmierzchnica”, her: which lock a pixel is of, 1 the uppermost to 4
the lowest, and how many pixels from the root at her temple, for a gleam that slides
to the tips. The way of each lock is where its own light was drawn along its back
(mountain-moth-2/scripts/hair_mf.py)."""
import math

from epic_layers import PART, lum

WALK = [
    [(65, 18.4), (58, 19), (54, 20.6), (49, 22.4), (44, 21.6), (40, 20.2), (35, 20.2), (31, 22), (27.6, 23.6), (24, 23.6), (22.4, 21)],
    [(64, 24), (61, 24.6), (55, 26.4), (52, 28), (48, 29.6), (44, 30), (40, 29), (36, 27.8), (33, 27.6), (30, 29), (26, 31.6), (21.6, 31.8), (19, 30)],
    [(62, 27), (57, 29), (53, 31), (50, 33.4), (47, 35.2), (43, 36.2), (36, 36.4), (33, 37.6), (30, 40.6), (27, 42.8), (22, 42.8), (20, 41.6)],
    [(60, 31), (54, 36), (50, 41), (47, 45.4), (42, 47.4), (39, 49.4), (36, 53), (33.4, 56.4), (29, 58), (24.6, 57), (23, 55)],
]
RIDE = [
    [(40, 22.6), (36, 23.4), (32, 24.6), (28, 26.2), (24, 26.4), (20, 24.8), (16, 25.2), (13, 26.8), (9.5, 27.4), (8, 25.6)],
    [(39, 28), (35, 29), (31, 30.4), (28, 31.8), (24, 33), (20, 31.6), (15, 30.4), (12, 32.6), (9, 34.2), (6, 34.2), (5, 32.4)],
    [(38, 31), (33, 33.6), (28, 36), (24, 37.8), (16, 38), (14, 40), (12, 42), (8, 42.8), (5.4, 42)],
    [(36, 35), (31, 40), (26, 44.6), (21, 47.6), (19, 49.6), (17, 52), (14.6, 54), (10.6, 54.8), (8.6, 52.6)],
]


def nearest(x, y, way):
    """How far a place is from a lock's way, and how far along it that is."""
    best, gone = (1e9, 0), 0
    for (ax, ay), (bx, by) in zip(way, way[1:]):
        long = math.hypot(bx - ax, by - ay)
        t = max(0, min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / long ** 2))
        best = min(best, (math.hypot(x - ax - (bx - ax) * t, y - ay - (by - ay) * t), gone + t * long))
        gone += long
    return best


def hair(cells, ways, reach=5.5):
    """Each violet place of the hair by the lock it lies nearest to; the black lines
    between the locks and what is deep in the shadow of the fur are none."""
    out = {}
    for (x, y), c in cells.items():
        if lum(c) >= 20 and c[2] > c[0] + 6:
            (off, along), lock = min((nearest(x + .5, y + .5, way), n) for n, way in enumerate(ways, 1))
            if off <= reach:
                out[x, y] = (PART['hair'], lock, round(along))
    return out
