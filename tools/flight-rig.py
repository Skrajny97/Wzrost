"""The body of a flying mount moved like a living thing, pixel by pixel, out of
its accepted drawing (tools/flight-frames.py puts the wings to it): the dragon.

The drawing is cut into layers (the far legs, the trunk with the tail, the neck
and the head, the near legs), and each bends along its own chain of joints: a
point of the drawing goes with the nearest place of its chain, turned as the
chain is turned there, so a neck bends and never breaks. Every pixel of a frame
asks where in the drawing it comes from and takes the colour there, from the
drawing enlarged eight times by Scale2x, which keeps its colours and gives
clean slanted lines. What a layer uncovers under it is filled from its edge.
"""
import math

import numpy as np
from PIL import Image, ImageDraw

SCALE = 8
CHAINS = {
    'tail': [(66, 104), (56, 111), (45, 113), (35, 108), (28, 97), (25, 85), (22, 73), (17, 62), (8, 53)],
    'neck': [(134, 126), (140, 112), (143, 97), (143, 83), (142, 69), (145, 56), (149, 47)],
    'hind': [(70, 98), (67, 118), (63, 133), (48, 131), (40, 156)],
    'fore': [(117, 117), (114, 131), (134, 142), (139, 154)],
    'hind_far': [(80, 128), (64, 139), (52, 151)],
    'fore_far': [(133, 126), (146, 137), (151, 153)],
}
LAYERS = {
    'hind_far': [(48, 153), (48, 146), (54, 138), (61, 138), (69, 138), (69, 131), (76, 125), (90, 125), (88, 131), (79, 139), (63, 141), (57, 153)],
    'fore_far': [(126, 131), (133, 128), (140, 124), (152, 134), (156, 147), (156, 157), (145, 157), (145, 147), (140, 143), (138, 137), (130, 133)],
    'hind': [(57, 100), (64, 92), (76, 93), (81, 104), (81, 121), (77, 129), (70, 138), (62, 139), (54, 138), (49, 147), (47, 160), (33, 160), (33, 149), (40, 138), (45, 132), (44, 125), (53, 126), (58, 124)],
    'fore': [(107, 117), (127, 117), (127, 126), (124, 130), (132, 133), (139, 138), (146, 148), (146, 158), (129, 158), (128, 146), (119, 139), (104, 135), (104, 129), (107, 126)],
}
HEAD = [(118, 8), (178, 8), (178, 64), (152, 64), (150, 58), (141, 58), (133, 51), (118, 51)]
PIVOT = (115, 90)
ORDER = ['hind_far', 'fore_far', 'main', 'hind', 'fore']


def polygon(points, size):
    mask = Image.new('L', size, 0)
    ImageDraw.Draw(mask).polygon([tuple(p) for p in points], fill=255)
    return np.array(mask) > 0


def scale2x(a):
    p = np.pad(a, 1, mode='edge')
    e, b, d, f, h = p[1:-1, 1:-1], p[:-2, 1:-1], p[1:-1, :-2], p[1:-1, 2:], p[2:, 1:-1]
    ok = (b != h) & (d != f)
    out = np.empty((a.shape[0] * 2, a.shape[1] * 2), a.dtype)
    out[0::2, 0::2] = np.where(ok & (d == b), d, e)
    out[0::2, 1::2] = np.where(ok & (b == f), f, e)
    out[1::2, 0::2] = np.where(ok & (d == h), d, e)
    out[1::2, 1::2] = np.where(ok & (h == f), f, e)
    return out


def packed(image):
    a = np.array(image.convert('RGBA')).astype(np.uint32)
    a[a[..., 3] < 128] = 0
    return (a[..., 0] << 24) | (a[..., 1] << 16) | (a[..., 2] << 8) | a[..., 3]


def unpacked(a):
    return Image.fromarray(np.stack([(a >> s) & 255 for s in (24, 16, 8, 0)], -1).astype(np.uint8), 'RGBA')


def grown(a, under, steps):
    """The layer's colours spread `steps` pixels into the places `under`
    others, so nothing shows through where those move away."""
    a = a.copy()
    for _ in range(steps):
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            moved = np.roll(a, (dy, dx), (0, 1))
            take = under & (a == 0) & (moved != 0)
            a[take] = moved[take]
    return a


def pieces(mask):
    """The pieces of a mask that touch (corners too), the biggest first."""
    left, found = mask.copy(), []
    while left.any():
        y, x = np.argwhere(left)[0]
        piece, todo = np.zeros_like(mask), [(y, x)]
        left[y, x] = False
        while todo:
            cy, cx = todo.pop()
            piece[cy, cx] = True
            for ny in range(max(0, cy - 1), min(mask.shape[0], cy + 2)):
                for nx in range(max(0, cx - 1), min(mask.shape[1], cx + 2)):
                    if left[ny, nx]:
                        left[ny, nx] = False
                        todo.append((ny, nx))
        found.append(piece)
    return sorted(found, key=lambda piece: -piece.sum())


def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


class Chain:
    def __init__(self, points):
        self.points = np.array(points, float)
        self.steps = np.diff(self.points, axis=0)
        self.lengths = np.hypot(*self.steps.T)

    def place(self, x, y):
        """For each point the nearest place of the chain: its segment and how
        far along it."""
        best, seg, along = np.full(x.shape, 1e9), np.zeros(x.shape, int), np.zeros(x.shape)
        for i, (p, v) in enumerate(zip(self.points[:-1], self.steps)):
            t = np.clip(((x - p[0]) * v[0] + (y - p[1]) * v[1]) / (v @ v), 0, 1)
            d = np.hypot(x - p[0] - t * v[0], y - p[1] - t * v[1])
            near = d < best - 1e-9
            best, seg, along = np.where(near, d, best), np.where(near, i, seg), np.where(near, t, along)
        return seg + along

    def pose(self, turns):
        """The chain turned at each joint by `turns` (degrees, clockwise on
        the picture), each on top of those before it: the turn at a place and
        where that place is now, both without a corner."""
        total = np.radians(np.cumsum(np.concatenate([[0], turns])))
        fine = np.linspace(0, len(self.steps), len(self.steps) * 24 + 1)
        angle = np.interp(fine, np.arange(len(total)), total)
        # Eased between the joints.
        angle = np.convolve(np.pad(angle, 12, mode='edge'), np.ones(25) / 25, 'valid')
        rest = np.stack([np.interp(fine, np.arange(len(self.points)), self.points[:, k]) for k in (0, 1)], 1)
        step = np.diff(rest, axis=0)
        mid = (angle[1:] + angle[:-1]) / 2
        moved = np.stack([step[:, 0] * np.cos(mid) - step[:, 1] * np.sin(mid), step[:, 0] * np.sin(mid) + step[:, 1] * np.cos(mid)], 1)
        now = np.concatenate([rest[:1], rest[:1] + np.cumsum(moved, 0)])
        return fine, angle, rest, now

    def shift(self, x, y, s, turns):
        fine, angle, rest, now = self.pose(turns)
        a = np.interp(s, fine, angle)
        r = [np.interp(s, fine, rest[:, k]) for k in (0, 1)]
        n = [np.interp(s, fine, now[:, k]) for k in (0, 1)]
        dx, dy = x - r[0], y - r[1]
        return n[0] + dx * np.cos(a) - dy * np.sin(a) - x, n[1] + dx * np.sin(a) + dy * np.cos(a) - y


class Body:
    def __init__(self, image, margin):
        self.size, self.margin = image.size, margin
        whole = packed(image)
        masks = {name: polygon(points, image.size) & (whole != 0) for name, points in LAYERS.items()}
        for name in ('hind_far', 'fore_far'):
            masks[name] &= ~masks['hind'] & ~masks['fore']
        # What lies loose beside the trunk once the legs are cut out of it is
        # the legs' own edge.
        trunk = (whole != 0) & ~np.any(list(masks.values()), axis=0)
        for piece in pieces(trunk)[1:]:
            ys, xs = np.nonzero(piece)
            near = min(masks, key=lambda name: np.min(np.hypot(*(np.argwhere(masks[name]) - [ys[0], xs[0]]).T)))
            masks[near] |= piece
        above = np.zeros(whole.shape, bool)
        layers = {}
        for name in reversed(ORDER):
            own = masks.get(name)
            if own is None:
                own = (whole != 0) & ~np.any(list(masks.values()), axis=0)
            layer = grown(np.where(own, whole, 0), above, 12 if name == 'main' else 7)
            above |= own
            for _ in range(3):
                layer = scale2x(layer)
            layers[name] = layer
        self.layers = layers
        self.chains = {name: Chain(points) for name, points in CHAINS.items()}
        w, h = image.width + 2 * margin[0], image.height + margin[1] + margin[2]
        gy, gx = np.mgrid[0:h, 0:w].astype(float)
        self.x, self.y = gx + 0.5 - margin[0], gy + 0.5 - margin[1]
        head = Image.new('L', (w, h), 0)
        ImageDraw.Draw(head).polygon([(px + margin[0], py + margin[1]) for px, py in HEAD], fill=255)
        self.head = np.array(head) > 0
        # Where on its chain each place of the drawing hangs (sampled as the
        # frames ask for it).
        self.at = {name: chain.place(self.x, self.y) for name, chain in self.chains.items()}
        self.at['neck'] = np.where(self.head, len(CHAINS['neck']) - 1, self.at['neck'])

    def field(self, name, pose):
        """How far each place of the drawing goes, on its layer."""
        x, y = self.x, self.y
        if name == 'main':
            tx, ty = self.chains['tail'].shift(x, y, self.at['tail'], pose['tail'])
            nx, ny = self.chains['neck'].shift(x, y, self.at['neck'], pose['neck'])
            wt, wn = 1 - smooth(x, 58, 70), np.where((y < 67) & (x > 112), 1, smooth(x, 125, 134))
            wt = np.where(x > 100, 0, wt)
            dx, dy = tx * wt + nx * wn, ty * wt + ny * wn
            belly = smooth(y, 106, 130) * smooth(x, 74, 86) * (1 - smooth(x, 122, 134))
            dy = dy + pose['breath'] * belly
            chest = smooth(x, 126, 146) * smooth(y, 78, 96) * (1 - smooth(y, 118, 132))
            dx = dx + pose['chest'] * chest
        else:
            dx, dy = self.chains[name].shift(x, y, self.at[name], pose[name])
        a = math.radians(pose['pitch'])
        px, py = x + dx - PIVOT[0], y + dy - PIVOT[1]
        return PIVOT[0] + px * math.cos(a) - py * math.sin(a) - x, PIVOT[1] + px * math.sin(a) + py * math.cos(a) - y + pose['bob']

    def moved(self, pose, point):
        """By how many whole pixels this point of the trunk, the neck or the
        head goes."""
        x, y = round(point[0]) + self.margin[0], round(point[1]) + self.margin[1]
        dx, dy = self.field('main', pose)
        return round(float(dx[y, x])), round(float(dy[y, x]))

    def draw(self, pose):
        """The body in this pose, on the drawing's canvas with its margins."""
        h, w = self.x.shape
        out = {}
        for name in ORDER:
            dx, dy = self.field(name, pose)
            sx, sy = self.x - 0, self.y - 0
            for _ in range(24):
                ix, iy = np.clip(sx + self.margin[0] - 0.5, 0, w - 1.001), np.clip(sy + self.margin[1] - 0.5, 0, h - 1.001)
                x0, y0 = ix.astype(int), iy.astype(int)
                fx, fy = ix - x0, iy - y0
                at = lambda d: (d[y0, x0] * (1 - fx) + d[y0, x0 + 1] * fx) * (1 - fy) + (d[y0 + 1, x0] * (1 - fx) + d[y0 + 1, x0 + 1] * fx) * fy
                nx, ny = self.x - at(dx), self.y - at(dy)
                sx, sy = (sx + nx) / 2, (sy + ny) / 2
            layer = self.layers[name]
            cx, cy = np.floor(sx * SCALE).astype(int), np.floor(sy * SCALE).astype(int)
            inside = (cx >= 0) & (cy >= 0) & (cx < layer.shape[1]) & (cy < layer.shape[0])
            got = np.zeros((h, w), np.uint32)
            got[inside] = layer[cy[inside], cx[inside]]
            out[name] = got
        return out


REST = {'tail': [0] * 8, 'neck': [0] * 6, 'hind': [0] * 4, 'fore': [0] * 3, 'hind_far': [0] * 2, 'fore_far': [0] * 2, 'pitch': 0, 'bob': 0, 'breath': 0, 'chest': 0}


def stacked(layers):
    out = np.zeros_like(next(iter(layers.values())))
    for name in ORDER:
        out = np.where(layers[name] != 0, layers[name], out)
    # A speck torn off at a bend goes.
    for piece in pieces(out != 0)[1:]:
        if piece.sum() < 12:
            out[piece] = 0
    return out


def wave(phase, lag=0.0):
    return math.sin(2 * math.pi * (phase - lag))


def bump(frame, start, end, rise=0.5):
    """0 outside of `start`..`end`, 1 at the top, eased: something that
    happens once in the loop."""
    if not start < frame < end:
        return 0.0
    top = start + (end - start) * rise
    part = (frame - start) / (top - start) if frame < top else (end - frame) / (end - top)
    return part * part * (3 - 2 * part)


def flight(frame, stroke, down, loop):
    """The pose of the body in this frame (from 0) of a loop of `loop`
    frames, a stroke of the wings to each `stroke` of them, `down` of it the
    way down. The dragon rises on the way down of its wings and sinks on their
    way up, its chest first; the neck, the tail and the legs come after, each
    joint a little later than the one before."""
    p, long = frame / stroke, frame / loop
    part = (p - 0.04) % 1
    lift = (1 - math.cos(math.pi * part / down)) / 2 if part < down else (1 + math.cos(math.pi * (part - down) / (1 - down))) / 2
    look = bump(frame, loop * 0.10, loop * 0.42, 0.4)
    back = bump(frame, loop * 0.50, loop * 0.66, 0.7)
    fire = bump(frame, loop * 0.62, loop * 0.84, 0.3)
    neck = [(1.6 + 0.25 * i) * wave(p, 0.16 + 0.07 * i) for i in range(6)]
    # The long sway, the look up and about, and the breath drawn in and out.
    for i in range(5):
        neck[i] += 0.9 * wave(long, 0.05 * i) - 2.2 * look * (1 if i < 3 else -0.4) - 2.6 * back * (1 if i < 3 else 0.1) + 2.4 * fire * (1 if i < 4 else 0.5)
    # The head keeps about level against the neck, then nods.
    neck[5] = -0.72 * sum(neck[:5]) + 4.5 * wave(p, 0.62) + 5 * wave(long, 0.55) + 9 * look * wave(frame / loop * 3.1, 0.18) - 5 * back + 4 * fire
    tail = [(1.4 + 0.75 * i) * wave(p, 0.30 + 0.085 * i) + (0.9 + 0.35 * i) * wave(long, 0.12 * i) for i in range(8)]
    return {
        'bob': -round(15 * lift - 7.5),
        'pitch': 2.4 * wave(p, 0.30) - 1.2 * back + 1.0 * fire,
        'breath': 1.6 * (0.5 + 0.5 * wave(p, 0.45)) + 1.2 * back,
        'chest': 1.2 * wave(p, 0.05) + 2.0 * back,
        'neck': neck,
        'tail': tail,
        'hind': [2.5 * wave(p, 0.42), 3 * wave(p, 0.5), 4 * wave(p, 0.58), 5 * wave(p, 0.68)],
        'fore': [3.5 * wave(p, 0.38), 5 * wave(p, 0.47), 6 * wave(p, 0.58)],
        'hind_far': [4 * wave(p, 0.48), 6 * wave(p, 0.6)],
        'fore_far': [4.5 * wave(p, 0.44), 7 * wave(p, 0.56)],
    }
