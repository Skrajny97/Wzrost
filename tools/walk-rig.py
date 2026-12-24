"""The walk of a mount moved like a living thing, pixel by pixel, out of its
accepted drawing (tools/mount-trots.py, "walk" of a mount's "trot" in
art/mounts.json): the Turoń, the Bies and the Niedźwiedź Przewodnik.

As the Smok's body (tools/flight-rig.py), the drawing is cut into parts and
each pixel of a frame asks where in the drawing it comes from. The legs step:
a foot stands on one place of the ground while it carries weight, going back
with it, then lifts, folds and swings forward (four beats: hind, front, the
other hind, the other front), and the leg follows by two-bone reach from its
hip, bending the way it bends in the drawing. The body rocks over them, the
head nods a little later, and all that hangs (fur, fringes, bells, ribbons, a
chain) swings later still.
"""
import importlib.util
import math
import os

import numpy as np
from PIL import Image, ImageDraw

_spec = importlib.util.spec_from_file_location('flight_rig', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'flight-rig.py'))
base = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(base)
polygon, scale2x, packed, unpacked, grown, pieces, smooth = base.polygon, base.scale2x, base.packed, base.unpacked, base.grown, base.pieces, base.smooth
SCALE = 8
MARGIN = (14, 10, 6)      # left and right, top, bottom


def wave(phase, lag=0.0):
    return math.sin(2 * math.pi * (phase - lag))


def turn(point, about, degrees):
    a = math.radians(degrees)
    x, y = point[0] - about[0], point[1] - about[1]
    return about[0] + x * math.cos(a) - y * math.sin(a), about[1] + x * math.sin(a) + y * math.cos(a)


class Part:
    """A piece of the drawing with its own colours, eight times enlarged."""

    def __init__(self, colours):
        for _ in range(3):
            colours = scale2x(colours)
        self.big = colours

    def taken(self, sx, sy):
        cx, cy = np.floor(sx * SCALE).astype(int), np.floor(sy * SCALE).astype(int)
        inside = (cx >= 0) & (cy >= 0) & (cx < self.big.shape[1]) & (cy < self.big.shape[0])
        out = np.zeros(sx.shape, np.uint32)
        out[inside] = self.big[cy[inside], cx[inside]]
        return out


class Limb:
    """A chain of straight bones: each point of it hangs on the nearest place
    of the chain, turned as the bone is turned there; the turn passes softly
    from one bone to the next over `soft` pixels, and at the root it grows from
    nothing over `root` pixels (a leg under its own fur)."""

    def __init__(self, points, soft=5, root=0, squeeze=1.0):
        self.points = np.array(points, float)
        steps = np.diff(self.points, axis=0)
        lengths = np.hypot(*steps.T)
        ends = np.concatenate([[0], np.cumsum(lengths)])
        self.at = np.arange(0, ends[-1] + 0.25, 0.5)
        self.rest = np.stack([np.interp(self.at, ends, self.points[:, k]) for k in (0, 1)], 1)
        self.bone = np.clip(np.searchsorted(ends, self.at, side='right') - 1, 0, len(lengths) - 1)
        self.soft, self.root, self.squeeze = soft, root, squeeze

    def pose(self, turns, at, lead=0.0):
        """The chain with its bones turned by `turns` degrees, its root moved
        to `at`: the turn and the place of each of its points. Its top goes
        `lead` pixels lower still, with the body it is cut from."""
        angle = np.radians(np.array(turns, float))[self.bone]
        n = int(self.soft * 2) | 1
        angle = np.convolve(np.pad(angle, n // 2, mode='edge'), np.ones(n) / n, 'valid')
        if self.root:
            angle = angle * smooth(self.at, 0, self.root)
        step = np.diff(self.rest, axis=0) * self.squeeze
        mid = (angle[1:] + angle[:-1]) / 2
        moved = np.stack([step[:, 0] * np.cos(mid) - step[:, 1] * np.sin(mid), step[:, 0] * np.sin(mid) + step[:, 1] * np.cos(mid)], 1)
        now = np.concatenate([[at], np.array(at) + np.cumsum(moved, 0)])
        now[:, 1] += lead * (1 - smooth(self.at, 0, (self.root or 10) * 1.1))
        return angle, now

    def source(self, x, y, angle, now):
        """Where in the drawing the places (x, y) of the frame come from."""
        shape = x.shape
        px, py = x.ravel(), y.ravel()
        best, which = np.full(px.shape, 1e9), np.zeros(px.shape, int)
        for start in range(0, len(now), 32):
            d = (px[:, None] - now[None, start:start + 32, 0]) ** 2 + (py[:, None] - now[None, start:start + 32, 1]) ** 2
            k = d.argmin(1)
            v = d[np.arange(len(px)), k]
            near = v < best
            best, which = np.where(near, v, best), np.where(near, k + start, which)
        a, q, r = -angle[which], now[which], self.rest[which]
        dx, dy = px - q[:, 0], py - q[:, 1]
        return (r[:, 0] + dx * np.cos(a) - dy * np.sin(a)).reshape(shape), (r[:, 1] + dx * np.sin(a) + dy * np.cos(a)).reshape(shape)


class Leg(Limb):
    """A leg of three bones, the last one the foot: `stand` finds the turns
    that put its toe where it should be."""

    def reach(self, hip, toe, foot):
        p = self.points
        first, second, last = np.hypot(*(p[1] - p[0])), np.hypot(*(p[2] - p[1])), p[3] - p[2]
        a = math.radians(foot)
        ankle = np.array(toe) - np.array([last[0] * math.cos(a) - last[1] * math.sin(a), last[0] * math.sin(a) + last[1] * math.cos(a)])
        way = ankle - np.array(hip)
        far = min(max(np.hypot(*way), abs(first - second) + 0.5), first + second - 0.05)
        u, v = p[1] - p[0], p[2] - p[0]
        side = np.sign(u[0] * v[1] - u[1] * v[0]) or 1
        bend = math.acos(max(-1, min(1, (first ** 2 + far ** 2 - second ** 2) / (2 * first * far))))
        to = math.atan2(way[1], way[0])
        upper = to - side * bend
        knee = np.array(hip) + first * np.array([math.cos(upper), math.sin(upper)])
        lower = math.atan2(*(np.array(hip) + way / max(np.hypot(*way), 1e-6) * far - knee)[::-1])
        rest = lambda v: math.atan2(v[1], v[0])
        tidy = lambda v: math.degrees((v + math.pi) % (2 * math.pi) - math.pi)
        return [tidy(upper - rest(p[1] - p[0])), tidy(lower - rest(p[2] - p[1])), foot]

    def stand(self, hip, toe, foot, lead=0.0):
        goal, want = np.array(toe, float), np.array(toe, float)
        for _ in range(6):
            angle, now = self.pose(self.reach(hip, want, foot), hip, lead)
            want = want + (goal - now[-1]) * 0.8
        return angle, now


def step(phase, stride, lift, stand, curl):
    """A foot at this phase of its own step: how far ahead of its middle place,
    how high, and how the foot is turned. It stands for `stand` of the time."""
    phase %= 1
    if phase < stand:
        part = phase / stand
        # Towards the end the heel comes up and the foot rolls off its toes.
        heel = smooth(np.float64(part), 0.45, 1.05)
        return stride * (0.5 - part), 0.0, float(curl * 0.8 * heel)
    part = (phase - stand) / (1 - stand)
    ahead = part - math.sin(2 * math.pi * part) / (2 * math.pi)
    up = math.sin(math.pi * part ** 0.85)
    tip = curl * (0.78 * (1 - part) ** 2 + 0.75 * math.sin(math.pi * part ** 0.8)) - 9 * math.sin(math.pi * part) * part ** 3
    return stride * (ahead - 0.5), lift * up, float(tip)


def strands(where, colours):
    """Fur nobody sees but between two locks of the coat: strands of a few
    colours side by side."""
    wide = np.arange(where.shape[1])
    pick = np.array([(r << 24) | (g << 16) | (b << 8) | 255 for r, g, b in colours], np.uint32)[(wide * 7 // 3) % len(colours)]
    return np.where(where, pick[None, :], 0).astype(np.uint32)


def locks(where, colours):
    """Strands that end in locks, as the coat does: the sides are jagged, the
    lower end falls to pieces, and the edge is dark."""
    noise = lambda n, most: (n * 7919 + n * n * 104729) % 97 % (most + 1)
    cut = where.copy()
    for y in np.nonzero(where.any(1))[0]:
        x = np.nonzero(where[y])[0]
        cut[y, x[0]:x[0] + noise(y // 2, 2)] = False
        cut[y, x[-1] + 1 - noise(y // 3 + 40, 3) - (y % 3 == 2):x[-1] + 1] = False
    for x in np.nonzero(cut.any(0))[0]:
        y = np.nonzero(cut[:, x])[0][-1]
        cut[y - noise(x // 2 + 11, 5):y + 1, x] = False
    out = strands(cut, colours)
    inside = cut.copy()
    inside[:, 1:-1] &= cut[:, :-2] & cut[:, 2:]
    inside[:-1] &= cut[1:]
    r, g, b = min(colours, key=sum)
    edge = (r * 6 // 10 << 24) | (g * 6 // 10 << 16) | (b * 7 // 10 << 8) | 255
    return np.where(cut & ~inside, np.uint32(edge), out).astype(np.uint32)


def darker(a, by, blue=0):
    """The same colours in the shade, for the legs on the far side."""
    r, g, b, alpha = [(a >> s) & 255 for s in (24, 16, 8, 0)]
    r, g, b = [np.minimum(255, (c * by + add)).astype(np.uint32) for c, add in ((r, 0), (g, 0), (b, blue))]
    return np.where(alpha != 0, (r << 24) | (g << 16) | (b << 8) | alpha, 0).astype(np.uint32)


class Beast:
    """A mount cut into its parts. `plan` (PLANS) says how."""

    def __init__(self, image, plan):
        self.plan, self.size = plan, image.size
        whole = packed(image)
        # Loose hairs of the drawing, that would hang in the air once it moves.
        for x, y in plan.get('drop', ()):
            whole[y, x] = 0
        mask = {name: polygon(points, image.size) & (whole != 0) for name, points in plan['cut'].items()}
        for name, others in plan.get('without', {}).items():
            for other in others:
                mask[name] &= ~mask[other]
        body = (whole != 0) & ~np.any([mask[name] for name in mask], axis=0)
        # What lies loose beside the body is an edge of the nearest part.
        for piece in pieces(body)[1:]:
            if piece.sum() > 60:
                continue
            y, x = np.argwhere(piece)[0]
            near = min(mask, key=lambda name: np.min(np.hypot(*(np.argwhere(mask[name]) - [y, x]).T)) if mask[name].any() else 1e9)
            mask[near] |= piece
            body &= ~piece
        flesh = polygon(plan['flesh'], image.size)
        # The legs step out from under it, so only the rest lies over it.
        over = np.any([mask[name] for name in mask if name in plan.get('above', ()) or (name not in plan['legs'] and name not in plan.get('behind', ()))], axis=0)
        own = np.where(body, whole, 0).astype(np.uint32)
        if 'fill' in plan['fur']:
            # Under what lies over it the fur goes on: at the top of a leg as
            # it is drawn, so no seam opens there, below in strands of its own.
            for name in plan.get('above', ()):
                top = np.zeros(own.shape, bool)
                top[:plan['tops'][name]] = True
                own = np.where(mask[name] & top, whole, own).astype(np.uint32)
            # Under a thing that hangs and swings the coat round it goes on.
            for name in plan.get('lit', ()):
                own = grown(own, mask[name], 12)
            own = np.where((own == 0) & over & flesh, strands(flesh, plan['fur']['fill']), own).astype(np.uint32)
        self.parts = {'body': Part(grown(own, over & flesh, 26))}
        for name in mask:
            own = np.where(mask[name], whole, 0)
            hidden = plan.get('hidden', {}).get(name)
            if hidden:
                own = self.unseen(own, locks(polygon(hidden, image.size), plan['fur'][name if name in plan['fur'] else 'dark']))
            self.parts[name] = Part(own)
        for name, (source, shade, blue) in plan.get('copies', {}).items():
            own = np.where(mask[source], whole, 0)
            self.parts[name] = Part(darker(own, shade, blue))
        w, h = image.width + 2 * MARGIN[0], image.height + MARGIN[1] + MARGIN[2]
        gy, gx = np.mgrid[0:h, 0:w].astype(float)
        self.x, self.y = gx + 0.5 - MARGIN[0], gy + 0.5 - MARGIN[1]

    # What was made up under the coat is marked by its alpha (254), so it shows
    # only where there is coat over it (under).
    @staticmethod
    def unseen(own, more):
        return np.where((own == 0) & (more != 0), (more & 0xFFFFFF00) | 254, own).astype(np.uint32)

    @staticmethod
    def under(leg, body):
        covered = np.cumsum(body != 0, axis=0) > 0
        leg = np.where(((leg & 255) == 254) & ~covered, 0, leg)
        return np.where(leg != 0, leg | 255, 0).astype(np.uint32)

    def bent(self, name, field):
        """A part moved by a soft field: each place asks back where it came
        from until it holds."""
        sx, sy = self.x.copy(), self.y.copy()
        for _ in range(14):
            dx, dy = field(sx, sy)
            sx, sy = (sx + self.x - dx) / 2, (sy + self.y - dy) / 2
        return self.parts[name].taken(sx, sy)

    def stiff(self, name, move):
        """A part moved as a whole: `move` is (dx, dy, degrees, about)."""
        dx, dy, degrees, about = move
        x, y = turn((self.x - dx, self.y - dy), about, -degrees)
        return self.parts[name].taken(x, y)

    def hung(self, name, limb, angle, now, shift=(0, 0)):
        sx, sy = limb.source(self.x, self.y, angle, now)
        return self.parts[name].taken(sx - shift[0], sy - shift[1])


def together(layers):
    out = np.zeros_like(layers[0])
    for layer in layers:
        out = np.where(layer != 0, layer, out)
    for piece in pieces(out != 0)[1:]:
        if piece.sum() < 12:
            out[piece] = 0
    # A pinhole between two parts would glitter: it takes the darkest colour
    # beside it.
    for piece in pieces(out == 0)[1:]:
        if piece.sum() <= 6:
            y, x = np.nonzero(piece)
            ring = np.zeros(out.shape, bool)
            for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
                ring[y + dy, x + dx] = True
            around = out[ring & (out != 0)]
            out[piece] = min(around, key=lambda c: (int(c) >> 24) + (int(c) >> 16 & 255) + (int(c) >> 8 & 255))
    return out


def sunk(plan, height):
    """How many whole pixels lower the saddle is, with `level` in the plan
    set so that no height lasts for one frame only (a hop)."""
    return round(float(height(plan['seat'][0])) + plan['level'])


def cloth(plan, height, t, first, last):
    """The saddle and its cloth go with the rider, by whole pixels, or their
    fine pattern would shimmer; the fringe and the stirrup under row `first`
    swing."""
    lower = sunk(plan, height)

    def field(x, y):
        return smooth(y, first, last) * 1.6 * np.sin(2 * np.pi * (2 * t - 0.36 - x * 0.008)), np.full(x.shape, float(lower))
    return field


def footfall(plan, middle, ahead, up, foot):
    """Where the end of a leg's chain goes: the foot rolls about its toes,
    `toes` pixels ahead of it, so that they never sink into the road."""
    tip = math.radians(max(foot, 0.0))
    return middle[0] + ahead + plan['toes'] * (1 - math.cos(tip)), middle[1] - up - plan['toes'] * math.sin(tip)


# ---- The Turoń ----

TURON = {
    'cut': {
        'hind_near': [(19, 104), (24, 103), (31, 103), (30, 108), (29, 114), (33, 119), (33, 125), (21, 125), (19, 114)],
        'fore_near': [(87, 117.4), (89.6, 116.6), (89.6, 109), (96, 109), (97, 113), (97, 117), (99, 119.6), (101, 122), (101, 127), (90, 127), (87, 121)],
        'hind_far': [(38, 101), (41, 93), (46, 89), (52, 87.5), (58, 92.5), (54, 97), (50, 102), (49, 106), (50, 112), (55, 117), (55, 122), (45, 122), (42, 113), (39, 104)],
        'fore_far': [(100.5, 92), (107, 88), (113, 89), (113, 99), (109, 108), (107, 110), (107, 115), (112, 119), (112, 124), (101.6, 124), (98, 119), (99, 110), (101, 107)],
        'cloth': [(49, 46), (56, 45), (56, 38), (78, 38), (80, 34), (86, 34), (86, 42), (87, 44), (86, 85), (81, 85), (81, 89), (72, 89), (72, 85), (49, 85)],
        # The fur of the near legs goes with them.
        'sleeve_hind': [(16, 82), (24, 76), (36, 76), (40, 84), (40, 95), (36, 102), (30, 106), (24, 106), (16, 113)],
        'sleeve_fore': [(82, 84), (86, 77), (97, 76), (101, 86), (101, 104), (99, 112), (92, 114), (84, 113), (81, 102)],
        'ribbon_near_up': [(103, 18), (101, 22.6), (94, 24.8), (84, 24.8), (77, 24), (71, 28), (68, 26), (68, 22), (74, 19), (84, 19), (92, 21.4), (98, 19.6)],
        'ribbon_near_down': [(103, 20), (102, 24), (96, 28.5), (85, 30), (79, 35), (71, 35), (71, 30), (77, 29), (83, 25.2), (94, 24.9), (100, 22)],
        'ribbon_far_up': [(138, 20), (138, 24), (131, 29.5), (117, 31), (116, 25), (126, 24), (131, 24)],
        'ribbon_far_down': [(139, 23), (137, 28), (131, 34), (125, 37), (120, 37), (120, 31), (129, 30), (134, 26)],
        'bell_near': [(105, 29.5), (109.6, 30), (109.6, 35.5), (105, 35.5)],
        'bell_far': [(135.5, 27), (139.8, 27), (139.8, 32), (135.5, 32)],
        'horn_near': [(89, 9), (101, 9), (108, 14), (113.5, 21), (116.5, 30), (121, 39), (128, 45), (127, 52), (120, 52), (113, 45), (109.5, 36), (109, 28), (105, 22), (100, 16), (89, 14)],
        'horn_far': [(126, 13), (133, 13), (140, 17), (145, 25), (148, 32), (147, 41), (143, 50), (137, 46), (138, 40), (140, 33), (139.5, 26), (137, 21), (134, 18), (126, 17)],
        'jaw': [(132, 72), (136, 71), (139, 72), (142, 75), (146, 74), (151, 74.5), (151, 80), (147, 82), (140, 82), (135, 78)],
        'beard': [(125, 78), (131, 76), (135, 78), (140, 82), (141, 88), (138, 93), (132, 94), (128, 89), (125, 84)],
        'bell_1': [(96, 48.5), (101, 48.5), (101, 54.5), (96, 54.5)],
        'bell_2': [(98, 60), (103, 60), (103, 65), (98, 65)],
        'bell_3': [(102, 71), (107, 71), (107, 76.5), (102, 76.5)],
        'bell_4': [(107, 80), (112, 80), (112, 85.5), (107, 85.5)],
        'bell_5': [(116, 84), (121, 84), (121, 90.5), (116, 90.5)],
    },
    'without': {
        'fore_far': ['fore_near'],
        'sleeve_hind': ['hind_near', 'hind_far'], 'sleeve_fore': ['fore_near', 'fore_far', 'cloth'],
        'ribbon_near_down': ['ribbon_near_up'], 'ribbon_far_down': ['ribbon_far_up', 'bell_far'], 'ribbon_far_up': ['bell_far'], 'beard': ['jaw'],
        'horn_near': ['ribbon_near_up', 'ribbon_near_down', 'bell_near'], 'horn_far': ['ribbon_far_up', 'ribbon_far_down', 'bell_far'],
    },
    # Where the body goes on under what lies over it.
    'flesh': [(86, 42), (100, 40), (112, 41), (120, 44), (128, 43), (140, 45), (142, 52), (150, 62), (150, 73), (136, 70), (134, 79), (122, 82), (118, 88), (110, 96), (90, 112), (20, 104), (20, 70), (60, 60)],
    'hidden': {
        'hind_near': [(22, 74), (42, 74), (42, 90), (32, 107), (21, 107), (20, 100)], 'fore_near': [(87, 74), (98, 74), (96, 98), (95.4, 112), (90.6, 112), (90, 98)],
        'hind_far': [(40, 72), (60, 72), (58, 94), (50, 104), (41, 104)], 'fore_far': [(96, 72), (114, 72), (113, 92), (108, 110), (99, 110)],
        'horn_far': [(135, 42), (142, 42), (142, 52), (135, 52)], 'beard': [(127, 75.6), (134, 75.6), (138, 82), (127, 82)],
    },
    'fur': {'hind_near': [(28, 20, 24), (38, 28, 28), (20, 14, 21)], 'fore_near': [(30, 22, 25), (42, 31, 30), (22, 15, 21)], 'horn_far': [(40, 30, 30), (30, 22, 25)], 'beard': [(16, 10, 18), (26, 18, 22), (12, 7, 15)], 'dark': [(7, 4, 13), (14, 8, 17), (7, 4, 13)]},
    'legs': {
        # The chain in the drawing; the hip it steps from; the middle of its
        # step on the ground; its moment of the stride.
        'hind_near': ([(33, 78), (37, 91), (25, 104), (27, 123.5)], (33, 78), (30, 123.5), 0.0),
        'fore_near': ([(94, 76), (87, 90), (92, 107), (96, 125.5)], (94, 76), (94, 125.5), 0.25),
        'hind_far': ([(50, 76), (55, 89), (44, 103), (50, 120.5)], (38, 76), (36, 120.5), 0.5),
        'fore_far': ([(107, 74), (100, 88), (103, 106), (107, 122.5)], (99, 74), (100, 122.5), 0.75),
    },
    'level': 0.0, 'give': 1.6, 'toes': 5, 'stride': 33, 'lift': 8, 'stand': 0.62, 'curl': 40,
    'seat': (69, 50),
}


def bump(frame, start, end, rise=0.5):
    return base.bump(frame, start, end, rise)


def snapping(frame, loop):
    """How far the wooden jaw hangs open (degrees): it breathes, and once in
    the loop it opens wide and snaps shut twice."""
    at = frame - round(loop * 0.52)
    opened = 1.0 + 1.5 * wave(frame / loop * 4, 0.1)
    for start, most in ((0, 17), (9, 14)):
        n = at - start
        if 0 <= n <= 5:
            opened = max(opened, most * float(smooth(np.float64(n), -1, 5)))
        elif n in (6, 7):
            opened = -11.0
        elif n == 8 or (n == 9 and start):
            opened = -5.0
    return opened


def turon(beast, frame, stride, loop):
    plan, t, u = beast.plan, frame / stride, frame / loop
    # The body rocks over the legs: its front and its rear sink in turn, twice
    # a stride each, the whole of it a little.
    whole = 1.5 * math.cos(4 * math.pi * (t - 0.17))
    front = whole + 1.4 * math.cos(4 * math.pi * (t - 0.06)) + 0.6 * wave(t, 0.1)
    rear = whole + 1.4 * math.cos(4 * math.pi * (t - 0.31)) - 0.4 * wave(t, 0.1)
    height = lambda x: rear + (front - rear) * np.clip((np.asarray(x, float) - 30) / 64, -0.35, 1.5)
    snap = bump(frame, loop * 0.50, loop * 0.62, 0.35)
    nod = 2.0 * wave(2 * t, 0.2) + 2.6 * wave(u, 0.05) - 5.0 * snap + 3.0 * bump(frame, loop * 0.12, loop * 0.34)
    pivot = (101, 66)
    steps = {}
    legs, sleeves = {}, {}
    for name, (points, hip, middle, moment) in plan['legs'].items():
        ahead, up, foot = step(t - moment, plan['stride'], plan['lift'], plan['stand'], plan['curl'])
        steps[name] = ahead
        # The joint gives a little under the rocking body, so no leg is too short.
        down = float(height(hip[0]))
        lead = 0.45 * down - plan['give']
        hip = (hip[0], hip[1] + down - lead)
        leg = Leg(points, soft=5)
        angle, now = leg.stand(hip, footfall(plan, middle, ahead, up, foot), foot)
        legs[name] = beast.hung(name, leg, angle, now)
        if name.endswith('near'):
            fur = Leg(points, soft=9, root=24)
            # As far as the leg under it at the hem, softer above.
            sleeves[name[:4]] = beast.hung('sleeve_' + name[:4], fur, *fur.pose(leg.reach(hip, now[-1], foot * 0.5), hip, lead))

    def body(x, y):
        dx, dy = np.zeros_like(x), height(x)
        # The head and the neck over the withers.
        w = smooth(x, 99, 119) * (1 - smooth(y, 86, 100))
        hx, hy = turn((x, y), pivot, nod)
        dx, dy = dx + (hx - x) * w, dy + (hy - y) * w
        # The coat swings at its hem.
        hem = smooth(y, 80, 108)
        dx = dx + smooth(y, 84, 100) * 1.3 * np.sin(2 * np.pi * (2 * t - 0.3 - x * 0.012))
        dy = dy + hem * 0.7 * np.sin(2 * np.pi * (2 * t - 0.25 - x * 0.006))
        # The long hair behind, and the breath in the flank.
        dx = dx + (1 - smooth(x, 17, 27)) * smooth(y, 70, 108) * 2.0 * np.sin(2 * np.pi * (t - 0.28))
        return dx, dy

    lift = float(height(118))
    head = (0, lift, nod, pivot)
    on_head = lambda point, extra=0.0: tuple(np.add(turn(point, pivot, nod + extra), (0, lift)))
    out = [legs['hind_far'], legs['fore_far'], legs['hind_near'], legs['fore_near']]
    out.append(beast.stiff('horn_far', head))

    def ribbon(name, points, hang, squeeze, lag):
        limb = Limb(points, soft=6, squeeze=squeeze)
        # Each length straightened towards the first, then waving more and more.
        lean = [math.degrees(math.atan2(b[1] - a[1], b[0] - a[0])) % 360 for a, b in zip(points, points[1:])]
        turns = [nod + hang + 0.75 * (lean[0] - lean[k]) + (6 + 8 * k) * wave(2 * t, lag + 0.13 * k) + (4 + 4 * k) * wave(u * 3, lag + 0.1 * k) for k in range(len(points) - 1)]
        return beast.hung(name, limb, *limb.pose(turns, on_head(points[0])))

    far = [ribbon('ribbon_far_down', [(137, 25), (132, 31), (126, 33), (120, 35)], -38, 0.95, 0.2), ribbon('ribbon_far_up', [(138, 22), (131, 27), (124, 27), (116, 28.5)], -26, 0.9, 0.12)]

    def bell(name, top, at, lag):
        x, y = top
        dx, dy = at
        return beast.stiff(name, (dx, dy, 15 * wave(2 * t, lag) + 8 * snap * wave(frame / 5), (x, y)))

    out += far
    where = on_head((138, 27))
    out.append(bell('bell_far', (138, 27), (where[0] - 138, where[1] - 27), 0.35))
    coat = beast.bent('body', body)
    out[:4] = [beast.under(leg, coat) for leg in out[:4]]
    out += [coat, sleeves['hind'], sleeves['fore'], beast.bent('cloth', cloth(plan, height, t, 79, 84))]
    # The maw behind the jaw, as wide as it is open.
    opened = snapping(frame, loop)
    hinge = (134, 70.5)
    if opened > 3:
        shape = Image.new('L', beast.x.shape[::-1], 0)
        corners = [on_head(hinge), on_head((147, 70)), on_head(turn((146, 75), hinge, opened)), on_head(turn((137, 74), hinge, opened))]
        ImageDraw.Draw(shape).polygon([(x + MARGIN[0], y + MARGIN[1]) for x, y in corners], fill=255)
        out.append(np.where(np.array(shape) > 0, np.uint32(0x2A0B10FF), np.uint32(0)))
    beard = Limb([(133, 77), (134, 85), (135, 94)], soft=6)
    out.append(beast.hung('beard', beard, *beard.pose([nod * 0.4 + 6 * wave(2 * t, 0.3) + opened * 0.5, nod * 0.2 + 12 * wave(2 * t, 0.42) + opened * 0.3], on_head(turn((133, 77), hinge, opened * 0.6)))))
    jaw = Limb([hinge, (150, 78)], soft=1)
    out.append(beast.hung('jaw', jaw, *jaw.pose([nod + opened], on_head(hinge))))
    for number, (x, y) in enumerate(((98.5, 48.5), (100.5, 60), (104.5, 71), (109.5, 80), (118.5, 84)), 1):
        dx, dy = body(np.array([[x]], float), np.array([[y]], float))
        out.append(bell(f'bell_{number}', (x, y), (float(dx[0, 0]), float(dy[0, 0])), 0.2 + 0.09 * number))
    out.append(beast.stiff('horn_near', head))
    out.append(ribbon('ribbon_near_down', [(102, 21), (95, 26.5), (84, 28), (72, 33)], -76, 0.68, 0.3))
    out.append(ribbon('ribbon_near_up', [(103, 19), (93, 23), (82, 21.5), (69, 24)], -58, 0.62, 0.2))
    where = on_head((108.5, 30))
    out.append(bell('bell_near', (108.5, 30), (where[0] - 108.5, where[1] - 30), 0.4))
    seat = (plan['seat'][0], plan['seat'][1] + sunk(plan, height))
    return together(out), seat


# ---- The Bies ----

BIES = {
    'drop': [(112, 89), (112, 90), (85, 94), (88, 95), (88, 96), (89, 96), (88, 97), (89, 97), (90, 97), (89, 98), (89, 99)],
    'cut': {
        'tail': [(37, 46), (31, 48), (20, 57), (9, 71), (5, 82), (5, 108), (14, 108), (19, 100), (18, 90), (12, 82), (13, 75), (22, 66), (28, 61.5), (30, 57), (36, 53)],
        'hind_near': [(30, 62), (37, 57), (46, 60), (50, 70), (50, 86), (45, 94), (41, 99), (36, 100), (35, 107), (43, 113), (44, 121), (21, 121), (19, 110), (20, 94), (27, 87), (25, 80), (27, 66)],
        'fore_near': [(85, 62), (91, 56), (106, 56), (111, 68), (111, 84), (113, 98), (116, 106), (122, 113), (121, 119), (121, 122), (96, 122), (96, 112), (97, 106), (93, 101), (88, 93), (84, 88), (84, 70)],
        'cloth': [(52, 38), (57, 36), (60, 30), (80, 27), (86, 27), (86, 34), (84, 42), (84, 84), (52, 84)],
        # Behind the body the drawing's far legs give way to the near ones in
        # the shade: the far foreleg was drawn curled up, and never stood.
        'old_hind': [(50, 83), (72, 84), (68, 90), (62, 95), (60, 100), (62, 105), (70, 107), (76, 110), (76, 115), (54, 115), (48, 105), (44, 98), (46, 93), (50, 90)],
        'old_fore': [(112, 87), (118, 83), (130, 78), (136, 87), (141, 98), (141, 112), (137, 118), (124, 118), (121, 112), (121, 106), (126, 105), (125, 101), (121, 100), (118, 96), (114, 92)],
        'fern': [(82, 17), (89, 9), (110, 7), (119.6, 14), (120, 22), (113, 27), (109, 36), (109, 50), (105, 56), (99, 55), (94, 46), (88, 50), (84, 42), (88, 33), (84, 24)],
        'amber': [(121, 64.4), (127, 64.4), (128, 70), (126, 76), (122, 76), (120.6, 70)],
        'jaw': [(133, 54), (138, 53), (148, 53), (150, 55), (148, 58), (145, 61), (142, 70), (138, 70), (134, 63), (131, 57)],
    },
    'without': {'old_hind': ['hind_near', 'cloth'], 'old_fore': ['fore_near'], 'tail': ['hind_near'], 'fern': ['fore_near', 'cloth'], 'fore_near': ['cloth']},
    'above': ['hind_near', 'fore_near'],
    'tops': {'hind_near': 72, 'fore_near': 70},
    'behind': ['old_hind', 'old_fore', 'tail'],
    'copies': {'hind_far': ('hind_near', 0.62, 3), 'fore_far': ('fore_near', 0.62, 3)},
    'flesh': [(36, 56), (46, 42), (84, 40), (92, 32), (104, 28), (112, 25), (120, 24), (130, 40), (134, 52), (131, 58), (130, 80), (116, 88), (110, 92), (84, 88), (50, 86), (46, 82), (40, 68)],
    'fur': {'fill': [(13, 17, 28), (17, 22, 34), (11, 14, 24), (14, 19, 30)], 'dark': [(10, 12, 20), (16, 20, 30), (6, 8, 14)]},
    'legs': {
        'hind_near': ([(42, 56), (42, 80), (27, 97), (32, 118.5)], (42, 56), (37, 118.5), 0.0),
        'fore_near': ([(99, 54), (94, 80), (104, 103), (109, 119.5)], (99, 54), (103, 119.5), 0.25),
        'hind_far': ([(42, 56), (42, 80), (27, 97), (32, 118.5)], (51, 55), (46, 115.5), 0.5),
        'fore_far': ([(99, 54), (94, 80), (104, 103), (109, 119.5)], (110, 53), (114, 116.5), 0.75),
    },
    'level': 0.1, 'give': 1.4, 'toes': 11, 'stride': 37, 'lift': 7, 'stand': 0.62, 'curl': 34,
    'seat': (70, 43),
}


def bies(beast, frame, stride, loop):
    plan, t, u = beast.plan, frame / stride, frame / loop
    # A heavy lumbering walk: the shoulders and the rump sink in turn.
    whole = 1.7 * math.cos(4 * math.pi * (t - 0.18))
    front = whole + 1.7 * math.cos(4 * math.pi * (t - 0.07)) + 0.8 * wave(t, 0.12)
    rear = whole + 1.5 * math.cos(4 * math.pi * (t - 0.32)) - 0.5 * wave(t, 0.12)
    height = lambda x: rear + (front - rear) * np.clip((np.asarray(x, float) - 40) / 60, -0.4, 1.5)
    breath = 0.5 + 0.5 * wave(u * 3, 0.1)
    look = base.bump(frame, loop * 0.45, loop * 0.72, 0.4)
    nod = 2.4 * wave(2 * t, 0.22) + 3.0 * wave(u, 0.6) - 5.5 * look
    pivot = (112, 48)
    legs = {}
    for name, (points, hip, middle, moment) in plan['legs'].items():
        ahead, up, foot = step(t - moment, plan['stride'], plan['lift'], plan['stand'], plan['curl'])
        near = name.endswith('near')
        # The joint gives a little under the rocking body, so no leg is too short.
        down = float(height(hip[0]))
        lead = 0.45 * down - plan['give']
        hip = (hip[0], hip[1] + down - lead)
        leg = Leg(points, soft=11, root=22 if near else 14)
        legs[name] = beast.hung(name, leg, *leg.stand(hip, footfall(plan, middle, ahead, up, foot), foot, lead))
        if name == 'fore_near':
            # The shoulder blade rises over a leg that stands under it.
            blade = math.cos(2 * math.pi * (t - moment - plan['stand'] / 2))

    def body(x, y):
        dx, dy = np.zeros_like(x), height(x)
        w = smooth(x, 106, 126) * (1 - smooth(y, 72, 90))
        hx, hy = turn((x, y), pivot, nod)
        dx, dy = dx + (hx - x) * w, dy + (hy - y) * w
        # The shoulder blade, the breath in the flank and in the chest.
        dy = dy - 1.5 * blade * np.exp(-((x - 97) / 13) ** 2 - ((y - 42) / 16) ** 2)
        dy = dy + (0.75 + 0.75 * wave(t, 0.4)) * smooth(y, 58, 86) * smooth(x, 46, 58) * (1 - smooth(x, 82, 92))
        dx = dx + 1.4 * breath * smooth(x, 112, 126) * smooth(y, 56, 68) * (1 - smooth(y, 80, 92))
        # The long fur under the belly.
        dx = dx + smooth(y, 80, 94) * 1.5 * np.sin(2 * np.pi * (2 * t - 0.3 - x * 0.012))
        # The slack of the chain.
        slack = np.exp(-((x - 121) / 7) ** 2 - ((y - 61) / 6) ** 2)
        dx = dx + slack * 1.3 * np.sin(2 * np.pi * (2 * t - 0.42))
        return dx, dy

    def at(point):
        dx, dy = body(np.array([[point[0]]], float), np.array([[point[1]]], float))
        return point[0] + float(dx[0, 0]), point[1] + float(dy[0, 0])

    def fern(x, y):
        dx, dy = body(np.minimum(x, 105.0), y)
        high = np.clip((54 - y) / 45, 0, 1) ** 1.2
        dx = dx + high * (2.6 * np.sin(2 * np.pi * (2 * t - 0.3 - x * 0.004)) + 1.3 * np.sin(2 * np.pi * (3 * u - 0.02 * y)))
        dy = dy + high * 0.8 * np.sin(2 * np.pi * (2 * t - 0.45 - x * 0.02))
        return dx, dy

    root = (37, 50)
    tail = Limb([(37, 50), (28, 56), (15, 69), (9, 84), (13, 97), (9, 106)], soft=9, root=6)
    turns = [(3 + 2.2 * k) * wave(t, 0.2 + 0.1 * k) + (3 + 2 * k) * wave(u * 2, 0.12 * k) for k in range(5)]
    out = [beast.hung('tail', tail, *tail.pose(turns, (root[0], root[1] + float(height(root[0]))))), legs['hind_far'], legs['fore_far'], beast.bent('body', body)]
    opened = 0.5 + 4.5 * breath + 9.0 * base.bump(frame, loop * 0.52, loop * 0.68, 0.35)
    hinge = (130, 50)
    lift = float(height(130))
    on_head = lambda point: tuple(np.add(turn(point, pivot, nod), (0, lift)))
    shape = Image.new('L', beast.x.shape[::-1], 0)
    corners = [on_head((135, 53)), on_head((147, 53.4)), on_head(turn((147, 53.6), hinge, max(opened, 5))), on_head(turn((135, 54), hinge, max(opened, 5)))]
    ImageDraw.Draw(shape).polygon([(x + MARGIN[0] - 0.5, y + MARGIN[1]) for x, y in corners], fill=255)
    out.append(np.where(np.array(shape) > 0, np.uint32(0x2E0C10FF), np.uint32(0)))
    jaw = Limb([hinge, (147, 56)], soft=1)
    out.append(beast.hung('jaw', jaw, *jaw.pose([nod + opened], on_head(hinge))))
    where = at((124.5, 64))
    out.append(beast.stiff('amber', (where[0] - 124.5, where[1] - 64, 15 * wave(2 * t, 0.42) + 6 * wave(u * 3, 0.2), (124.5, 62))))
    out += [legs['hind_near'], legs['fore_near'], beast.bent('cloth', cloth(plan, height, t, 77, 82)), beast.bent('fern', fern)]
    seat = (plan['seat'][0], plan['seat'][1] + sunk(plan, height))
    return together(out), seat


# ---- The Niedźwiedź Przewodnik ----

BEAR = {
    'cut': {
        'hind_near': [(14, 86), (16, 76), (24, 72), (34, 68), (45, 70), (49, 80), (49, 92), (46, 100), (40, 104), (34, 110), (30, 114), (35, 119), (36, 126), (10, 126), (10, 108), (12, 96)],
        'fore_near': [(85, 82), (86, 72), (92, 66), (104, 66), (110, 76), (109, 90), (106, 100), (105, 114), (112, 118), (117, 123), (117, 129), (90, 129), (87, 114), (81, 101), (81, 92)],
        # The saddle with the blanket, the bag, the cloth and the stirrup goes with the rider.
        'cloth': [(34, 24), (70, 24), (70, 36), (82, 35), (83, 25), (92, 25), (92, 32), (90, 38), (87.5, 44), (87, 53), (86, 53), (86, 76), (77, 77), (77, 78), (72, 78), (72, 77), (50, 76), (50, 69), (38, 69), (34, 64), (34, 49), (37, 47), (34, 42)],
        'stirrup': [(72, 78), (77, 78), (80, 80), (80, 89), (69, 89), (69, 80)],
        'lamp_fore': [(85, 46), (96, 46), (96, 69), (84.6, 69), (84.6, 63), (86, 62), (86, 53), (87, 50)],
        'lamp_hind': [(24, 48), (35, 48), (35, 71), (23.6, 71), (23.6, 64), (25, 63), (25, 55)],
        # Behind the body the drawing's far legs give way to the near ones in the shade.
        'old_hind': [(43, 100), (47, 98), (62, 99), (72, 98), (69, 101), (66, 108), (64, 112), (75, 117), (76, 122), (49, 122), (46, 108)],
        'old_fore': [(105, 101), (106, 96), (110, 90), (118, 84), (126, 78), (133, 77), (132, 84), (130, 92), (128, 100), (127, 111), (132, 116), (140, 119), (140, 124), (114, 124), (110, 112), (107, 104)],
    },
    'without': {'old_hind': ['hind_near'], 'old_fore': ['fore_near'], 'cloth': ['lamp_fore', 'lamp_hind'], 'hind_near': ['cloth', 'lamp_hind', 'stirrup'], 'fore_near': ['cloth', 'lamp_fore', 'stirrup']},
    # Under a lantern that swings the light on the fur goes on.
    'lit': ['lamp_fore', 'lamp_hind'],
    'above': ['hind_near', 'fore_near'],
    'tops': {'hind_near': 84, 'fore_near': 82},
    'behind': ['old_hind', 'old_fore'],
    'copies': {'hind_far': ('hind_near', 0.5, 4), 'fore_far': ('fore_near', 0.5, 4)},
    'flesh': [(20, 52), (34, 42), (60, 40), (88, 34), (100, 28), (112, 28), (124, 32), (134, 60), (134, 74), (126, 80), (118, 86), (108, 92), (84, 94), (50, 97), (46, 94), (30, 92), (18, 84), (17, 66)],
    'fur': {'fill': [(36, 27, 31), (43, 33, 35), (30, 22, 28), (39, 30, 33)], 'dark': [(28, 21, 26), (38, 29, 32), (18, 14, 20)]},
    'legs': {
        'hind_near': ([(33, 72), (38, 92), (20, 108), (26, 122.5)], (33, 72), (27, 122.5), 0.0),
        'fore_near': ([(97, 72), (93, 95), (97, 113), (105, 125.5)], (97, 72), (102, 125.5), 0.25),
        'hind_far': ([(33, 72), (38, 92), (20, 108), (26, 122.5)], (45, 71), (40, 119.5), 0.5),
        'fore_far': ([(97, 72), (93, 95), (97, 113), (105, 125.5)], (112, 70), (118, 122.5), 0.75),
    },
    'level': 0.1, 'give': 1.5, 'toes': 9, 'stride': 35, 'lift': 7, 'stand': 0.63, 'curl': 26,
    'seat': (74, 45),
}


CRESCENT = ('....x....', '..o...o..', '.........', 'x.......x', 'xx.....xx', 'oxx...xxo', '.oxxxxxo.', '...ooo...')


def mark(beast, dx, dy, light):
    """The crescent and its dots, whole pixels, as bright as `light` (0-1)."""
    out = np.zeros(beast.x.shape, np.uint32)
    tone = {'x': ((52, 190, 178), (128, 246, 228)), 'o': ((32, 126, 126), (58, 184, 174))}
    level = round(light * 4) / 4
    for j, row in enumerate(CRESCENT):
        for i, key in enumerate(row):
            if key != '.':
                r, g, b = (round(low + (high - low) * level) for low, high in zip(*tone[key]))
                out[76 + j + dy + MARGIN[1], 93 + i + dx + MARGIN[0]] = r << 24 | g << 16 | b << 8 | 255
    return out


def flames(lamp, t):
    """The flame in a lantern flares and sinks, uneven as a flame is, and never goes out."""
    red, green, blue = [(lamp >> s & 255).astype(float) for s in (24, 16, 8)]
    lit = (lamp != 0) & (red > 190) & (green > 90) & (red - blue > 60)
    level = 0.5 + 0.3 * wave(2 * t, 0.15) + 0.2 * wave(5 * t, 0.4)
    level = round(min(1.0, max(0.0, level)) * 4) / 4
    dim, bright = 0.86, 1.1
    scale = dim + (bright - dim) * level
    warm = [np.minimum(255, np.round(c * scale + add * level)).astype(np.uint32) for c, add in ((red, 6), (green, 14), (blue, 10))]
    return np.where(lit, warm[0] << 24 | warm[1] << 16 | warm[2] << 8 | 255, lamp).astype(np.uint32)


def bear(beast, frame, stride, loop):
    plan, t, u = beast.plan, frame / stride, frame / loop
    # A wide rolling walk: the shoulders and the rump sink in turn.
    whole = 1.5 * math.cos(4 * math.pi * (t - 0.18))
    front = whole + 1.6 * math.cos(4 * math.pi * (t - 0.07)) + 0.8 * wave(t, 0.12)
    rear = whole + 1.5 * math.cos(4 * math.pi * (t - 0.32)) - 0.6 * wave(t, 0.12)
    height = lambda x: rear + (front - rear) * np.clip((np.asarray(x, float) - 34) / 64, -0.4, 1.4)
    breath = 0.5 + 0.5 * wave(u * 3, 0.1)
    # Once in the loop it lowers its nose to the road, as one who follows a trail.
    scent = base.bump(frame, loop * 0.42, loop * 0.76, 0.4)
    nod = 2.2 * wave(2 * t, 0.22) + 1.6 * wave(u, 0.6) + 7.0 * scent
    pivot = (112, 52)
    legs = {}
    for name, (points, hip, middle, moment) in plan['legs'].items():
        ahead, up, foot = step(t - moment, plan['stride'], plan['lift'], plan['stand'], plan['curl'])
        near = name.endswith('near')
        down = float(height(hip[0]))
        lead = 0.45 * down - plan['give']
        hip = (hip[0], hip[1] + down - lead)
        leg = Leg(points, soft=12, root={'hind_near': 16, 'fore_near': 18}.get(name, 14))
        legs[name] = beast.hung(name, leg, *leg.stand(hip, footfall(plan, middle, ahead, up, foot), foot, lead))
        if name == 'fore_near':
            blade = math.cos(2 * math.pi * (t - moment - plan['stand'] / 2))

    def body(x, y):
        dx, dy = np.zeros_like(x), height(x)
        w = smooth(x, 104, 128) * (1 - smooth(y, 74, 92))
        hx, hy = turn((x, y), pivot, nod)
        dx, dy = dx + (hx - x) * w, dy + (hy - y) * w
        # The hump rises over the shoulder that carries the weight; the breath in the flank.
        dy = dy - 1.7 * blade * np.exp(-((x - 102) / 13) ** 2 - ((y - 36) / 15) ** 2)
        dy = dy + (0.7 + 0.7 * wave(t, 0.4)) * smooth(y, 70, 94) * smooth(x, 48, 60) * (1 - smooth(x, 78, 88))
        dy = dy + 0.8 * breath * smooth(y, 80, 96) * smooth(x, 48, 60) * (1 - smooth(x, 78, 88))
        # The long fur under the belly and on the throat.
        dx = dx + smooth(y, 86, 98) * smooth(x, 44, 52) * (1 - smooth(x, 82, 90)) * 1.4 * np.sin(2 * np.pi * (2 * t - 0.3 - x * 0.012))
        return dx, dy

    out = [legs['hind_far'], legs['fore_far'], beast.bent('body', body), legs['hind_near'], legs['fore_near']]
    lower = sunk(plan, height)
    # All of the saddle by whole pixels, the stirrup under it a little behind.
    out.append(beast.stiff('stirrup', (round(1.2 * wave(2 * t, 0.36)), lower, 0, (74, 78))))
    out.append(beast.stiff('cloth', (0, lower, 0, (74, 45))))
    for name, hook, lag in (('lamp_hind', (29.5, 48), 0.44), ('lamp_fore', (90.5, 46), 0.4)):
        out.append(flames(beast.stiff(name, (0, lower, 5 * wave(2 * t, lag), hook)), t + lag))
    # The crescent on its shoulder, never bent, its light rising and sinking
    # with the breath; and the flames in the lanterns.
    dx, dy = body(np.array([[97.0]]), np.array([[80.0]]))
    out.append(mark(beast, round(float(dx[0, 0])), round(float(dy[0, 0])), 0.5 + 0.5 * wave(2 * t, 0.1)))
    return together(out), (plan['seat'][0], plan['seat'][1] + lower)


PLANS = {'turon': (TURON, turon), 'bies': (BIES, bies), 'bear': (BEAR, bear)}


def frames(rule, image):
    """The loop of a mount ("rig": its plan, "stride": the frames of one
    stride, "loop": of them all): its frames cut to the mount, the saddle in
    each, and the layers they are put together from: what comes back with every
    stride once, and the rest (the head and what hangs from it) all along."""
    plan, draw = PLANS[rule['rig']]
    beast, stride, loop = Beast(image, plan), rule['stride'], rule['loop']
    drawn = [draw(beast, frame, stride, loop) for frame in range(loop)]
    return sheets([picture for picture, _ in drawn], [(MARGIN[0] + x, MARGIN[1] + y) for _, (x, y) in drawn], stride)


def sheets(drawn, seats, stride):
    """A loop of pictures (packed) with the saddle's place in each, cut to the
    mount: its frames, the saddle in each, and its layers."""
    loop = len(drawn)
    seen = np.any([picture != 0 for picture in drawn], axis=0)
    ys, xs = np.nonzero(seen)
    # As the horses, it stands three pixels over the lower edge.
    left, top, right, bottom = xs.min(), ys.min(), xs.max() + 1, ys.max() + 4
    pictures = [picture[top:bottom, left:right] for picture in drawn]
    seats = [[int(x - left), int(y - top)] for x, y in seats]
    # What a pixel shows at the same moment of every stride goes to the sheet of
    # one stride; what differs, to the sheets of the whole loop.
    again = [np.all([pictures[at] == pictures[frame] for at in range(frame, loop, stride)], axis=0) for frame in range(stride)]
    rest = [np.where(again[frame % stride], 0, picture) for frame, picture in enumerate(pictures)]
    # The columns with something of the whole loop, in groups with room between.
    columns, groups = np.nonzero(np.any([picture != 0 for picture in rest], axis=(0, 1)))[0], []
    for column in columns:
        if groups and column - groups[-1][1] < 6:
            groups[-1][1] = column
        else:
            groups.append([column, column])
    layers = [((0, 0, right - left, bottom - top), [np.where(again[frame], pictures[frame], 0) for frame in range(stride)])]
    for first, last in groups:
        layers.append(((int(first), 0, int(last) + 1, bottom - top), [picture[:, first:last + 1] for picture in rest]))
    out = [unpacked(picture.astype(np.uint32)) for picture in pictures]
    return out, seats, [(box, [unpacked(picture.astype(np.uint32)) for picture in part]) for box, part in layers]
