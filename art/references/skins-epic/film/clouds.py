# clouds.py: torn storm cloud in the drawing's own manner: lumps with ragged edges, mottled in a few tones, light from above
import math, random
from functools import lru_cache
import numpy as np
import storm as s


def field(seed, w, h, cell):
    """Smooth noise 0…1 on a w × h sheet."""
    r = np.random.default_rng(seed)
    gw, gh = int(w / cell) + 3, int(h / cell) + 3
    g = r.random((gh, gw))
    ys, xs = np.mgrid[0:h, 0:w] / cell
    y0, x0 = ys.astype(int), xs.astype(int)
    fy, fx = ys - y0, xs - x0
    fy, fx = fy * fy * (3 - 2 * fy), fx * fx * (3 - 2 * fx)
    return (g[y0, x0] * (1 - fx) + g[y0, x0 + 1] * fx) * (1 - fy) + (g[y0 + 1, x0] * (1 - fx) + g[y0 + 1, x0 + 1] * fx) * fy


@lru_cache(maxsize=4096)
def lump(seed, r10, flat10=8, torn10=0):
    """One lump of cloud of radius r10/10: tone numbers in the CLOUD ramp, −1 where there is none. `torn10`: how far it has already come apart."""
    r, flat, torn = r10 / 10, flat10 / 10, torn10 / 10
    size = 18   # one size for all, so a lump that swells keeps its own shape
    w = h = size * 2 + 1
    ys, xs = np.mgrid[-size:size + 1, -size:size + 1]
    rough, fine = field(seed, w, h, 4.2), field(seed + 1, w, h, 2.1)
    d = np.hypot(xs, ys / flat) / r
    edge = d + (rough - .5) * .75 + (fine - .5) * .3
    body = edge < 1 - torn * .55
    if torn:
        body &= (fine * .55 + rough * .45) > torn * .62   # holes open in it
    up = (-(ys / flat) * .85 - xs * .28) / r
    v = up * .9 + (rough - .5) * 1.5 + (fine - .5) * .8
    tone = np.full((h, w), -1)
    tone[body] = np.select([v[body] > .95, v[body] > .5, v[body] > .05, v[body] > -.42, v[body] > -.85], [8, 7, 6, 5, 4], 3)
    return tone


def paint(sheet, lumps, dark=0, outline=0):
    """Lumps (x, y, r, seed, flat, torn, darker) from the far ones to the near, one outline about them all."""
    px = sheet.px
    h, w = px.shape[:2]
    tone = np.full((h, w), -1)
    for x, y, r, seed, flat, torn, darker in lumps:
        if r < 1:
            continue
        t = lump(seed, max(10, round(r * 5) * 2), round(flat * 10), min(12, round(torn * 10)))
        n = t.shape[0] // 2
        cx, cy = round(x) + sheet.ox, round(y) + sheet.oy
        y0, y1, x0, x1 = max(0, cy - n), min(h, cy + n + 1), max(0, cx - n), min(w, cx + n + 1)
        if y0 >= y1 or x0 >= x1:
            continue
        cut = t[y0 - cy + n:y1 - cy + n, x0 - cx + n:x1 - cx + n]
        view = tone[y0:y1, x0:x1]
        has = cut >= 0
        # the fold under each lump, where it lies on the one behind it
        fold = has & (view >= 0)
        rim = fold & ~(np.roll(has, -1, 0) & np.roll(has, 1, 0) & np.roll(has, 1, 1) & np.roll(has, -1, 1))
        view[has] = np.maximum(2, cut[has] - round(darker))
        view[rim] = np.maximum(2, view[rim] - 2)
    solid = tone >= 0
    # lone pixels go, and the outline comes from what is left
    near = sum(np.roll(np.roll(solid, a, 0), b, 1) for a in (-1, 0, 1) for b in (-1, 0, 1) if a or b)
    solid &= near >= 3
    ring = np.zeros_like(solid)
    for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        ring |= np.roll(np.roll(solid, a, 0), b, 1)
    ring &= ~solid
    px[ring] = (*s.CLOUD[outline], 255)
    ramp = np.array([(*c, 255) for c in s.CLOUD])
    px[solid] = ramp[np.clip(tone[solid] - dark, 1, 11)]
    return solid


def largest(mask):
    """The one biggest piece of a mask, without the crumbs."""
    left, best = mask.copy(), None
    while left.any():
        y, x = np.argwhere(left)[0]
        piece, edge = np.zeros_like(mask), [(y, x)]
        left[y, x] = False
        while edge:
            y, x = edge.pop()
            piece[y, x] = True
            for b in range(max(0, y - 1), min(mask.shape[0], y + 2)):
                for a in range(max(0, x - 1), min(mask.shape[1], x + 2)):
                    if left[b, a]:
                        left[b, a] = False
                        edge.append((b, a))
        if best is None or piece.sum() > best.sum():
            best = piece
    return best


def cutting(mask, flip=False):
    """A piece of the drawing as a sheet of its own (RGBA) with its lower left corner known."""
    mask = largest(mask & (s.LUM > 13))
    ys, xs = np.nonzero(mask)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    pic = s.SRC[y0:y1, x0:x1].copy()
    pic[~mask[y0:y1, x0:x1]] = 0
    return pic[:, ::-1] if flip else pic


WAVES = [cutting(s.mist & (s.XX >= 62)), cutting(s.mist & (s.XX <= 47), True)]
WEAR = [field(700 + k, w.shape[1], w.shape[0], 3.2) * .6 + field(720 + k, w.shape[1], w.shape[0], 1.7) * .4 for k, w in enumerate(WAVES)]


def wave(sheet, kind, x, foot, worn, sink=0, darker=0):
    """A roll of the drawn mist at (x, foot), so far worn away (0…1)."""
    pic, wear = WAVES[kind], WEAR[kind]
    h, w = pic.shape[:2]
    rows = np.linspace(0, 1, h)[:, None]
    left = (pic[..., 3] > 0) & (wear * .8 + rows * .35 > worn * 1.12)
    for y, xx in zip(*np.nonzero(left)):
        c = pic[y, xx, :3]
        if darker:
            c = (c * .8 ** darker + np.array([18, 18, 40]) * (1 - .8 ** darker)).round()
        yy = foot - h + 1 + y + sink
        if yy <= foot:
            sheet.dot(x + xx, yy, c)


if __name__ == '__main__':
    from PIL import Image
    z = 8; sh = s.Sheet(0, 0, 100, 0)
    paint(sh, [(14, 16, 9, 5, .8, 0, 0)]); paint(sh, [(44, 16, 8, 6, .8, .3, 0)]); paint(sh, [(72, 16, 8, 7, .8, .6, 0)]); paint(sh, [(100, 16, 8, 8, .8, .9, 0)])
    r = random.Random(3)
    paint(sh, [(16 + k * 5.2, 54 + r.uniform(-7, 7), 9.5 - k * .13, 40 + k, .8, max(0, k - 14) / 16, k / 12) for k in range(29, -1, -1)])
    wave(sh, 0, 10, 100, 0); wave(sh, 0, 45, 100, .35); wave(sh, 1, 80, 100, 0); wave(sh, 1, 115, 100, .4); wave(sh, 1, 150, 100, .7)
    bg = np.zeros((*sh.px.shape[:2], 3), np.uint8); bg[:] = (52, 44, 40); on = sh.px[..., 3] > 0; bg[on] = sh.px[..., :3][on]
    Image.fromarray(bg).crop((0, 0, 196, 108)).resize((196 * z, 108 * z), 0).save('view.png')
