"""The walk of the older mounts in as many pictures as a phone can show evenly
(tools/mount-trots.py, "gait" of a mount's "trot" in art/mounts.json), out of
the drawing each has had from the start: the same animal, only better moved
(the author, 22.12.2026: „warto byłoby podrównać te starsze opcje”).

As the Turoń and the Bies (tools/walk-rig.py) the drawing is cut into parts and
every pixel of a picture asks where in the drawing it comes from. The legs have
four bones here, as smooth legs show each joint. While a hoof carries weight it
goes back with the road, at the road's own speed, so it never slides; a foreleg
is then a straight strut under its shoulder, a hind leg gives in the stifle and
the hock together. Lifted, it folds, swings and reaches. The back sinks and
rises over them, the neck nods as a foreleg reaches, the mane, the tail and the
stirrup swing later still. The saddle moves by whole pixels, with the rider.

The pictures come in the size they have in the game, so the browser scales
nothing.
"""
import importlib.util
import math
import os

import numpy as np
from PIL import Image

_spec = importlib.util.spec_from_file_location('walk_rig', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'walk-rig.py'))
rig = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(rig)
polygon, packed, unpacked, grown, pieces, smooth = rig.polygon, rig.packed, rig.unpacked, rig.grown, rig.pieces, rig.smooth
Part, Limb, wave, turn, together = rig.Part, rig.Limb, rig.wave, rig.turn, rig.together

PATH_SPEED = 94           # pixels of the scene the road goes back in a second (data/animations.json, pathSpeed)


def region(shape, size):
    """Where a part is cut out of the drawing: a polygon, a row and the columns
    taken in it and in each row under it (`44-55`, two of them `41-44+48-55`,
    none `.`), or a list of such shapes, all of them together."""
    if isinstance(shape[0], int):
        mask = np.zeros((size[1], size[0]), bool)
        for y, row in enumerate(shape[1].split(), shape[0]):
            for span in row.split('+') if row != '.' else ():
                first, last = map(int, span.split('-'))
                mask[y, first:last + 1] = True
        return mask
    if isinstance(shape[0], tuple) and not isinstance(shape[0][1], str):
        return polygon(shape, size)
    return np.any([region(one, size) for one in shape], axis=0)


def length(v):
    return math.hypot(v[0], v[1])


def heading(v):
    return math.atan2(v[1], v[0])


def tidy(degrees):
    return (degrees + 180) % 360 - 180


class GaitLeg(Limb):
    """A leg of four bones in its drawing: `points` from the top of the
    shoulder or the hip to the tip of the hoof. `front`: whether it is a
    foreleg. The top bone lies deep in the body and may give a little. Its skin
    follows it from `still` pixels down, wholly from `root`."""

    def __init__(self, points, front, soft=5, root=10, still=0):
        super().__init__(points, soft=soft, root=root)
        self.still = still
        self.front = front
        self.bones = [np.array(b, float) - np.array(a, float) for a, b in zip(points, points[1:])]

    def pose(self, turns, at, lead=(0.0, 0.0), stretch=1.0):
        angle = np.radians(np.array(turns, float))[self.bone]
        n = int(self.soft * 2) | 1
        angle = np.convolve(np.pad(angle, n // 2, mode='edge'), np.ones(n) / n, 'valid')
        if self.root:
            angle = angle * smooth(self.at, self.still, self.root)
        step = np.diff(self.rest, axis=0) * np.where(self.bone[1:] == 0, stretch, 1.0)[:, None]
        mid = (angle[1:] + angle[:-1]) / 2
        moved = np.stack([step[:, 0] * np.cos(mid) - step[:, 1] * np.sin(mid), step[:, 0] * np.sin(mid) + step[:, 1] * np.cos(mid)], 1)
        now = np.concatenate([[at], np.array(at) + np.cumsum(moved, 0)])
        # At its top it stays with the skin it is cut from, `lead` away.
        now += np.array(lead)[None, :] * (1 - smooth(self.at, 0, self.root * 1.1))[:, None]
        return angle, now

    def turns(self, top, toe, foot, fold):
        """The turn of each bone (degrees) and how much the top one gives, so
        that the hoof, turned by `foot`, has its tip at `toe`; `fold`: how far
        a foreleg's knee is bent."""
        first, second, third, last = self.bones
        fetlock = np.array(toe, float) - turn(last, (0, 0), foot)
        way = fetlock - np.array(top, float)
        rest = [math.degrees(heading(bone)) for bone in self.bones]
        if self.front:
            far = math.sqrt(length(second) ** 2 + length(third) ** 2 + 2 * length(second) * length(third) * math.cos(math.radians(fold)))
            line = math.degrees(heading(way))
            open_ = math.degrees(math.acos(max(-1, min(1, (length(second) ** 2 + far ** 2 - length(third) ** 2) / (2 * length(second) * far)))))
            elbow = np.array(top, float) + way / length(way) * (length(way) - far)
            # The knee goes forward, the animal looking to the right.
            upper = line - open_
            knee = elbow + length(second) * np.array([math.cos(math.radians(upper)), math.sin(math.radians(upper))])
            lower = math.degrees(heading(fetlock - knee))
            return [tidy(line - rest[0]), tidy(upper - rest[1]), tidy(lower - rest[2]), foot], (length(way) - far) / length(first)
        # The stifle and the hock bend as one, as a horse's do.
        def shape(bend):
            return [rest[0] - bend / 2, rest[1] + bend / 2, rest[2] - bend / 2]

        def reach(bend, give=1.0):
            return sum((np.array([math.cos(math.radians(a)), math.sin(math.radians(a))]) * length(bone) * (give if number == 0 else 1) for number, (a, bone) in enumerate(zip(shape(bend), (first, second, third)))), np.zeros(2))

        low, high, give = -34.0, 95.0, 1.0
        if length(reach(low)) < length(way):
            bend = low
            for _ in range(24):
                give *= 1 + (length(way) - length(reach(bend, give))) / length(way)
        else:
            for _ in range(40):
                bend = (low + high) / 2
                if length(reach(bend)) > length(way):
                    low = bend
                else:
                    high = bend
        whole = math.degrees(heading(way) - heading(reach(bend, give)))
        return [tidy(a + whole - r) for a, r in zip(shape(bend), rest)] + [foot], give

    def stand(self, top, toe, foot, fold, lead=(0.0, 0.0), tries=8):
        goal, want = np.array(toe, float), np.array(toe, float)
        for _ in range(tries):
            turns, give = self.turns(top, want, foot, fold)
            angle, now = self.pose(turns, top, lead, give)
            want = want + (goal - now[-1]) * 0.8
        return angle, now


def blurred(values, inside, wide):
    """`values` smoothed over `wide` pixels, those `inside` alone."""
    at = np.arange(-3 * wide, 3 * wide + 1)
    bell = np.exp(-at ** 2 / (2 * wide ** 2))
    along = lambda a: np.apply_along_axis(lambda line: np.convolve(np.pad(line, 3 * wide), bell, 'valid'), 0, a)
    both = lambda a: along(along(a).T).T
    return both(np.where(inside, values, 0.0)) / np.maximum(both(inside.astype(float)), 1e-9)


class Coat:
    """A leg of a drawing with its coat on: each place of it goes with one point
    of the leg's bones. That is the nearest one, but smoothed over `wide`
    pixels as far down as the hock or the knee, so a haunch stretches over the
    joints under it and is never torn."""

    def __init__(self, part, own, leg, wide=5):
        inside = own != 0
        gy, gx = np.mgrid[0:own.shape[0], 0:own.shape[1]] + 0.5
        d = (gx[..., None] - leg.rest[:, 0]) ** 2 + (gy[..., None] - leg.rest[:, 1]) ** 2
        near = d.argmin(-1).astype(float)
        low = np.argmax(leg.bone == 2)
        share = smooth(near, low - 4, low + 8)
        point = blurred(near, inside, wide) * (1 - share) + blurred(near, inside, 1) * share
        y, x = np.nonzero(part.big)
        self.colour = part.big[y, x]
        self.x, self.y = (x + 0.5) / rig.SCALE, (y + 0.5) / rig.SCALE
        # Between the middles of the drawing's pixels.
        u, v = np.clip(self.x - 0.5, 0, own.shape[1] - 1.001), np.clip(self.y - 0.5, 0, own.shape[0] - 1.001)
        i, j = u.astype(int), v.astype(int)
        u, v = u - i, v - j
        self.point = (point[j, i] * (1 - u) + point[j, i + 1] * u) * (1 - v) + (point[j + 1, i] * (1 - u) + point[j + 1, i + 1] * u) * v
        self.rest = [np.interp(self.point, np.arange(len(leg.rest)), leg.rest[:, k]) for k in (0, 1)]
        self.far = np.hypot(self.x - self.rest[0], self.y - self.rest[1])

    def worn(self, shape, left, angle, now):
        """The picture of it on the bones as they are `now`: a pixel has the
        colour that comes to its middle, of two the one closer to the bone."""
        steps = np.arange(len(angle))
        a = np.interp(self.point, steps, angle)
        dx, dy = self.x - self.rest[0], self.y - self.rest[1]
        x = np.interp(self.point, steps, now[:, 0]) + dx * np.cos(a) - dy * np.sin(a) + left
        y = np.interp(self.point, steps, now[:, 1]) + dx * np.sin(a) + dy * np.cos(a)
        at_x, at_y = np.floor(x).astype(int), np.floor(y).astype(int)
        there = (np.hypot(x - at_x - 0.5, y - at_y - 0.5) < 0.19) & (at_x >= 0) & (at_y >= 0) & (at_x < shape[1]) & (at_y < shape[0])
        place = at_y[there] * shape[1] + at_x[there]
        order = np.lexsort((self.far[there], place))
        first = np.unique(place[order], return_index=True)
        out = np.zeros(shape[0] * shape[1], np.uint32)
        out[first[0]] = self.colour[there][order][first[1]]
        return out.reshape(shape)


def outline(on):
    """Where a picture ends: its pixels with a clear one beside them."""
    full = np.pad(on, 1)
    return on & ~(full[:-2, 1:-1] & full[2:, 1:-1] & full[1:-1, :-2] & full[1:-1, 2:])


def firm(leg):
    """A leg without the single pixels that stick out of it where its skin is
    drawn apart over a bent joint: all of it is two pixels wide at least."""
    full = np.pad(leg != 0, 1)
    square = full[:-1, :-1] & full[1:, :-1] & full[:-1, 1:] & full[1:, 1:]
    return np.where(square[:-1, :-1] | square[1:, :-1] | square[:-1, 1:] | square[1:, 1:], leg, 0).astype(np.uint32)


def plugged(out):
    """No single clear pixel in the middle of it, for the background to glint
    through: it takes the darkest colour beside it."""
    around = np.stack([np.pad(out, 1)[a, b] for a, b in ((slice(0, -2), slice(1, -1)), (slice(2, None), slice(1, -1)), (slice(1, -1), slice(0, -2)), (slice(1, -1), slice(2, None)))])
    light = sum((around >> s & 255).astype(int) for s in (24, 16, 8))
    darkest = np.take_along_axis(around, light.argmin(0)[None], 0)[0]
    return np.where((out == 0) & np.all(around != 0, axis=0), darkest, out).astype(np.uint32)


def lined(leg, trunk, line):
    """A leg with its dark line wherever it stands out of the body: a turned
    paw shows sides that lay on the leg in the drawing."""
    full = np.pad((leg != 0) | (trunk != 0), 1)
    edge = ~(full[:-2, 1:-1] & full[2:, 1:-1] & full[1:-1, :-2] & full[1:-1, 2:])
    light = sum((leg >> s & 255).astype(int) for s in (24, 16, 8))
    return np.where((leg != 0) & edge & (light > 150), np.uint32(line), leg).astype(np.uint32)


def joined(layers):
    """The named layers in one picture. As rig.together: nothing loose, and no
    glint of the background between two parts, but where the drawing itself is
    open, between the straps of the reins or the locks of the tail, it stays.
    Of a far leg that stands behind something no crumb looks out beside it."""
    def ring(piece):
        wide = np.pad(piece, 1)
        return (wide[:-2, 1:-1] | wide[2:, 1:-1] | wide[1:-1, :-2] | wide[1:-1, 2:]) & ~piece

    out, of = np.zeros_like(layers[0][1]), np.full(layers[0][1].shape, -1)
    for number, (_, layer) in enumerate(layers):
        out, of = np.where(layer != 0, layer, out), np.where(layer != 0, number, of)
    names = [name for name, _ in layers]
    for number, name in enumerate(names):
        for piece in pieces(of == number)[1:] if name.endswith('_far') else ():
            if piece.sum() < 6 and np.any(out[ring(piece)] == 0):
                out[piece], of[piece] = 0, -1
    for piece in pieces(out != 0)[1:]:
        if piece.sum() < 12:
            out[piece] = 0
    for piece in pieces(out == 0)[1:]:
        if piece.sum() > 6:
            continue
        around = ring(piece)
        beside = {names[number] for number in of[around] if number >= 0}
        if 'reins' in beside or beside == {'tail'}:
            continue
        out[piece] = min(out[around & (out != 0)], key=lambda c: (int(c) >> 24) + (int(c) >> 16 & 255) + (int(c) >> 8 & 255))
    return out


def curve(keys):
    """A smooth line through `keys` (where, what), with the slope of its ends
    given as the last of the first and the last key."""
    x, y = [np.array([key[k] for key in keys], float) for k in (0, 1)]
    n, h = len(x), np.diff(x)
    rows, right = np.zeros((n, n)), np.zeros(n)
    rows[0, 0] = rows[-1, -1] = 1
    right[0], right[-1] = keys[0][2], keys[-1][2]
    for k in range(1, n - 1):
        rows[k, k - 1:k + 2] = 1 / h[k - 1], 2 / h[k - 1] + 2 / h[k], 1 / h[k]
        right[k] = 3 * ((y[k] - y[k - 1]) / h[k - 1] ** 2 + (y[k + 1] - y[k]) / h[k] ** 2)
    slope = np.linalg.solve(rows, right)

    def at(value):
        k = int(np.clip(np.searchsorted(x, value) - 1, 0, n - 2))
        s = (value - x[k]) / h[k]
        return float((2 * s ** 3 - 3 * s ** 2 + 1) * y[k] + (s ** 3 - 2 * s ** 2 + s) * h[k] * slope[k] + (3 * s ** 2 - 2 * s ** 3) * y[k + 1] + (s ** 3 - s ** 2) * h[k] * slope[k + 1])
    return at


class Arm(Limb):
    """A cat's foreleg. Its `points`: a place in the shoulder, the elbow, the
    wrist, the knuckles, the tip of the paw. The elbow goes a few pixels, and
    the coat of the shoulder with it (gait's `body`), so the leg grows out of
    the shoulder in every picture; under it the forearm swings and the paw is
    folded back under the wrist as it is carried forward. While the paw stands
    the road leads it; in the air the turns pass through those of `swing`,
    (when, forearm, hand, paw) in degrees backward, into the next stand."""

    def __init__(self, points, plan):
        super().__init__(points, soft=plan['supple'])
        self.plan = plan
        self.fore, self.hand, self.paw = [np.array(b, float) - np.array(a, float) for a, b in zip(points[1:], points[2:])]
        self.rest_turn = [math.degrees(heading(bone)) for bone in (self.fore, self.hand)]
        ends = [self.standing(part) for part in (0.0, 0.001, 0.999, 1.0)]
        share = (1 - plan['carry']) / plan['carry']

        def swung(k, keys):
            first = (0.0, ends[3][k], (ends[3][k] - ends[2][k]) / 0.001 * share)
            last = (1.0, ends[0][k], (ends[1][k] - ends[0][k]) / 0.001 * share)
            return curve([first, *keys, last])

        self.lines = [swung(k, [(key[0], key[k + 1]) for key in plan['swing']]) for k in (0, 1, 2)]
        self.rise = swung(3, plan['lifted'])

    def standing(self, part):
        """As it stands: the turns of the forearm, the hand and the paw, and
        how much lower the elbow is, so that the leg is a straight strut."""
        plan = self.plan
        far = plan['far'] * math.cos(math.pi * part)
        foot = plan['roll'] * float(smooth(np.float64(part), plan['off'], 1.04))
        toe = np.array([plan['stand'] + plan['travel'] * (0.5 - part), 0.0])
        knuckles = self.points[-1] + toe - turn(self.paw, (0, 0), foot)
        strut = (length(self.fore) + length(self.hand)) * 0.9995
        low = knuckles[1] - math.sqrt(strut ** 2 - (knuckles[0] - self.points[1][0] - far) ** 2) - self.points[1][1]
        return *self.bend((far, low), toe, foot), low

    def bend(self, elbow, toe, foot):
        tip = self.points[-1] + (toe - np.array(elbow))
        way = tip - turn(self.paw, (0, 0), foot) - self.points[1]
        one, two = length(self.fore), length(self.hand)
        far = min(length(way), one + two - 0.01)
        line, open_ = math.degrees(heading(way)), math.degrees(math.acos(max(-1, min(1, (one ** 2 + far ** 2 - two ** 2) / (2 * one * far)))))
        upper = line - open_
        wrist = self.points[1] + one * np.array([math.cos(math.radians(upper)), math.sin(math.radians(upper))])
        lower = math.degrees(heading(tip - turn(self.paw, (0, 0), foot) - wrist))
        return [tidy(upper - self.rest_turn[0]), tidy(lower - self.rest_turn[1]), foot]

    def stood(self, phase, low):
        """The leg at this phase of its stride: the turn and the place of each
        of its points, and how far the elbow goes in the shoulder, which the
        back takes `low` lower: the leg stays a strut, the shoulder blade
        gives."""
        phase %= 1
        plan, carry = self.plan, self.plan['carry']
        if phase >= carry:
            part = (phase - carry) / (1 - carry)
            elbow = (-plan['far'] * math.cos(math.pi * part), self.rise(part))
            return *self.pose([0, *[line(part) for line in self.lines]], self.points[0] + elbow), (elbow[0], elbow[1] - low)
        part = phase / carry
        *turns, down = self.standing(part)
        elbow = (plan['far'] * math.cos(math.pi * part), down)
        goal = want = np.array([plan['stand'] + plan['travel'] * (0.5 - part), 0.0])
        for _ in range(12):
            angle, now = self.pose([0, *self.bend(elbow, want, turns[2])], self.points[0] + elbow)
            want = want + (self.points[-1] + goal - now[-1]) * 0.8
        return angle, now, (elbow[0], elbow[1] - low)


def hoof(phase, plan, front):
    """A hoof at this phase of its own stride: how far ahead of its middle
    place, how high, how it is turned (its toe down), how far the knee is
    bent, and how it would be turned if it were not tucked. `carry`: the share
    of the stride it stands. `tuck`: a forefoot folded back under the leg as it
    is carried forward, a cat's paw most of all: how far it is turned and the
    knee bent; by when (the share of its way through the air), until when and
    when it is open again."""
    carry, travel = plan['carry'], plan['travel']
    phase %= 1
    if phase < carry:
        part = phase / carry
        # The fetlock gives under the weight, then the heel comes up.
        sink = -plan['sink'] * math.sin(math.pi * min(1, part / 0.85)) ** 2
        heel = plan['roll'] * float(smooth(np.float64(part), 0.78, 1.04))
        return travel * (0.5 - part), 0.0, sink + heel, 0.0, sink + heel
    part = (phase - carry) / (1 - carry)
    # Off the road and onto it again at about the road's speed.
    speed = -travel / carry * (1 - carry)
    a, b = speed * 0.55, speed * 0.75
    h00, h10, h01, h11 = 2 * part ** 3 - 3 * part ** 2 + 1, part ** 3 - 2 * part ** 2 + part, -2 * part ** 3 + 3 * part ** 2, part ** 3 - part ** 2
    ahead = h00 * -travel / 2 + h10 * a + h01 * travel / 2 + h11 * b
    up = plan['lift'][0 if front else 1] * math.sin(math.pi * part ** 0.72) ** 1.15
    start = plan['roll'] * float(smooth(np.float64(1), 0.78, 1.04))
    foot = (start + (plan['curl'] - start) * math.sin(math.pi / 2 * min(1, part / 0.35))) if part < 0.35 else plan['curl'] * (0.5 + 0.5 * math.cos(math.pi * min(1, (part - 0.35) / 0.5)))
    foot -= plan['reach'] * float(smooth(np.float64(part), 0.6, 0.88) * (1 - smooth(np.float64(part), 0.9, 1.0)))
    fold = plan['fold'] * math.sin(math.pi * min(1, part / 0.86) ** 0.8) ** 1.3 if part < 0.86 else 0.0
    even = foot
    if 'tuck' in plan and front:
        curl, bend, folded, kept, opened = plan['tuck']
        shut = float(smooth(np.float64(part), -0.12, folded) * (1 - smooth(np.float64(part), kept, opened)))
        even = start * (1 - float(smooth(np.float64(part), 0.0, 0.5))) - plan['reach'] * float(smooth(np.float64(part), 0.6, 0.88) * (1 - smooth(np.float64(part), 0.9, 1.0)))
        foot, fold = even + (curl - even) * shut, bend * shut
    return ahead, up, foot, fold, even


def shaded(a, ramp, dim, hoof, dyed=False, bright=105, rim=0):
    """A leg on the far side: its coat in the darker colours of `ramp` (the
    last for a light of `bright`), its greys and blacks, and its hoof (from row
    `hoof`), `dim` as light. `dyed`: a coat without a colour of its own, all of
    it down to that row. `rim`: so many pixels of its front edge, seen from the
    inner side, keep the coat's own colour."""
    r, g, b, alpha = [(a >> s & 255).astype(float) for s in (24, 16, 8, 0)]
    light = 0.3 * r + 0.59 * g + 0.11 * b
    coat = (dyed | (r > 1.45 * b + 8)) & (np.arange(a.shape[0])[:, None] < hoof)
    steps = np.array(ramp, float)
    pick = np.clip(light / bright * (len(ramp) - 1), 0, len(ramp) - 1).round().astype(int)
    if rim:
        wide = np.arange(a.shape[1])
        front = np.where(a != 0, wide, -99).max(1)[:, None] - wide
        coat = coat & ~((front > 0) & (front <= rim) & (light > 60))
    out = np.where(coat[..., None], steps[pick], np.stack([r, g, b], -1) * np.array(dim)).round().astype(np.uint32)
    return np.where(a != 0, (out[..., 0] << 24) | (out[..., 1] << 16) | (out[..., 2] << 8) | 255, 0).astype(np.uint32)


def dotted(part, own, scale):
    """Single light pixels (an eye's glint, a bridle's studs) stay whole: the
    enlarging rounds off their corners, and they would come and go. As wide as
    one pixel of the game, so none is ever doubled."""
    light = sum((own >> s & 255).astype(int) for s in (24, 16, 8))
    around = np.pad(light, 1)
    alone = (own != 0) & np.all([light > near + 170 for near in (around[:-2, 1:-1], around[2:, 1:-1], around[1:-1, :-2], around[1:-1, 2:])], axis=0)
    for y, x in np.argwhere(alone):
        wide = math.ceil(rig.SCALE / scale)
        off = (rig.SCALE - wide) // 2
        part.big[y * rig.SCALE + off:y * rig.SCALE + off + wide, x * rig.SCALE + off:x * rig.SCALE + off + wide] = own[y, x]
    return part


class Animal:
    """A drawing cut into its parts by a plan (PLANS)."""

    def __init__(self, image, plan):
        self.plan = plan
        whole = packed(image)
        for x, y in plan.get('drop', ()):
            whole[y, x] = 0
        mask = {name: region(shape, image.size) & (whole != 0) for name, shape in plan['cut'].items()}
        for name, others in plan.get('without', {}).items():
            for other in others:
                mask[name] &= ~mask[other]
        self.shine, self.own, self.coats = {}, {}, {}
        self.outline = outline(whole != 0)
        for x, y in plan.get('shine', ()):
            self.shine[x, y] = whole[y, x]
            whole[y, x] = min(whole[y - 1, x], whole[y + 1, x], whole[y, x - 1], whole[y, x + 1])
        body = (whole != 0) & ~np.any(list(mask.values()), axis=0)
        for piece in pieces(body)[1:]:
            # A great one is the trunk behind the saddle.
            if piece.sum() > plan.get('loose', 60):
                continue
            y, x = np.argwhere(piece)[0]
            near = min(mask, key=lambda name: np.min(np.hypot(*(np.argwhere(mask[name]) - [y, x]).T)) if mask[name].any() else 1e9)
            mask[near] |= piece
            body &= ~piece
        flesh = polygon(plan['flesh'], image.size)
        own = np.where(body, whole, 0).astype(np.uint32)
        # Under what lies over it the coat goes on: where it is drawn, as it is
        # drawn there, else in the colours beside it.
        for name, points in plan['skin'].items():
            own = np.where((own == 0) & mask[name] & polygon(points, image.size), whole, own).astype(np.uint32)
        over = np.any([mask[name] for name in mask if name not in plan['behind']], axis=0)
        # Fur of another colour under a leg than beside it.
        for points, (red, green, blue) in plan.get('paint', ()):
            own = np.where((own == 0) & over & flesh & polygon(points, image.size), np.uint32(red << 24 | green << 16 | blue << 8 | 255), own).astype(np.uint32)
        if 'backed' in plan:
            # Between plates that lie on each other it is dark, a pixel inside
            # their edge, so nothing shines through where they come apart.
            names, (red, green, blue) = plan['backed']
            plates = np.pad(np.any([mask[name] for name in names], axis=0), 1)
            plates = plates[1:-1, 1:-1] & plates[:-2, 1:-1] & plates[2:, 1:-1] & plates[1:-1, :-2] & plates[1:-1, 2:]
            own = np.where((own == 0) & plates, np.uint32(red << 24 | green << 16 | blue << 8 | 255), own).astype(np.uint32)
        own = grown(own, over & flesh, 30)
        # Where what was filled in is an edge of the body, it has its outline.
        full = np.pad(own != 0, 1)
        inside = full[:-2, 1:-1] & full[2:, 1:-1] & full[1:-1, :-2] & full[1:-1, 2:]
        own = np.where((own != 0) & ~inside & ~body, np.uint32(plan['line']), own).astype(np.uint32)
        # What a leg uncovers, drawn by hand: from its first column and row on,
        # a letter of `ink` for each pixel, `.` as it is and `_` for none.
        self.inked(own, plan.get('drawn', ()))
        self.parts = {'body': dotted(Part(own), own, plan['scale']) if plan.get('dots') else Part(own)}
        self.own['body'] = own
        if 'over' in plan:
            # The head is never turned, so every pixel of it is as drawn.
            whole_head = np.any([polygon([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], image.size) for x0, y0, x1, y1 in plan['rigid']], axis=0)
            squares = np.ones((rig.SCALE, rig.SCALE), np.uint32)
            self.parts['body'].big = np.where(np.kron(whole_head, squares) != 0, np.kron(own, squares), self.parts['body'].big).astype(np.uint32)
        for name in mask:
            own = np.where(mask[name], whole, 0).astype(np.uint32)
            for into, points in plan.get('fill', {}).items():
                if into == name:
                    own = grown(own, region(points, image.size), plan.get('filled', 12))
                    if name in plan.get('shade', {}):
                        red, green, blue = plan['shade'][name]
                        own = np.where((own != 0) & ~mask[name], np.uint32(red << 24 | green << 16 | blue << 8 | 255), own).astype(np.uint32)
            self.inked(own, plan.get('under_it', {}).get(name, ()))
            self.parts[name] = dotted(Part(own), own, plan['scale']) if plan.get('dots') else Part(own)
            self.own[name] = own
        # Where a leg was cut out of the body, it has an edge of its own once it
        # leaves it (from row `edges`); on the far side, a little higher.
        cut = {}
        for name, row in plan.get('edges', {}).items():
            other = np.pad((whole != 0) & ~mask[name], 1)
            rim = mask[name] & (other[:-2, 1:-1] | other[2:, 1:-1] | other[1:-1, :-2] | other[1:-1, 2:])
            rows = np.arange(whole.shape[0])[:, None]
            cut[name] = rim & (rows >= row - 14)
            own = np.where(rim & (rows >= row), np.uint32(plan['line']), np.where(mask[name], whole, 0)).astype(np.uint32)
            self.parts[name] = dotted(Part(own), own, plan['scale'])
        for name, source in plan['copies'].items():
            # On the far side it may go up further, behind the body.
            taken = mask[source] | polygon(plan.get('taller', {}).get(name, [(-9, -9)] * 3), image.size) & (whole != 0)
            own = np.where(taken, whole, 0).astype(np.uint32)
            if source in plan.get('fill', {}):
                # With what was filled in above it.
                own = np.where(own == 0, self.own[source], own).astype(np.uint32)
            if name in plan.get('shoulder', {}):
                # With its upper arm, which stays behind the chest: an edge only
                # where the whole of it ends.
                taken |= polygon(plan['shoulder'][name], image.size) & (whole != 0)
                own = np.where(taken, whole, 0).astype(np.uint32)
                sides = np.pad(taken, 1)
                rim = taken & ~(sides[1:-1, :-2] & sides[1:-1, 2:] & sides[2:, 1:-1])
                own = np.where(rim & (np.arange(whole.shape[0])[:, None] >= 60), np.uint32(plan['line']), own).astype(np.uint32)
            elif source in cut:
                own = np.where(cut[source], np.uint32(plan['line']), own).astype(np.uint32)
            self.own[name] = shaded(own, plan['far'], plan['dim'], plan['hoof'][source], plan.get('dyed', False), plan.get('bright', 105), plan.get('rim', 0))
            self.parts[name] = Part(self.own[name])
        # The picture in the size it has in the game.
        width, height = round(image.width * plan['scale']), round(image.height * plan['scale'])
        # With room for a hoof that reaches out of the drawing, and without the
        # clear rows `under` its hooves that are too many.
        left, right = plan.get('room', (0, 0))
        gy, gx = np.mgrid[0:height - plan.get('under', 0), -left:width + right].astype(float)
        self.x, self.y = (gx + 0.5) * image.width / width, (gy + 0.5) * image.height / height

    def inked(self, own, pieces):
        """Draws into a part by hand what `pieces` (a plan's `drawn`) say."""
        for x, y, *rows in pieces:
            for down, row in enumerate(rows):
                for right, letter in enumerate(row):
                    if letter != '.':
                        red, green, blue = self.plan['ink'].get(letter, (0, 0, 0))
                        own[y + down, x + right] = 0 if letter == '_' else red << 24 | green << 16 | blue << 8 | 255

    bent = rig.Beast.bent
    stiff = rig.Beast.stiff
    hung = rig.Beast.hung

    def edged(self, name, field, layer, full):
        """What `bent` drew of a part, its outline whole: a line one pixel wide
        falls between two pixels here and there as it bends, so where the
        picture (`full`) ends each takes the colour that the drawing's edge has
        at the place it came from. An edge that a leg covered there and that it
        leaves now has the line too."""
        y, x = np.nonzero(outline(full) & (layer != 0))
        sx, sy = self.x[y, x], self.y[y, x]
        for _ in range(14):
            dx, dy = field(sx, sy)
            sx, sy = (sx + self.x[y, x] - dx) / 2, (sy + self.y[y, x] - dy) / 2
        rows, columns = np.nonzero(self.outline & (self.own[name] != 0))
        apart = np.hypot(columns + 0.5 - sx[:, None], rows + 0.5 - sy[:, None])
        near = apart.argmin(1)
        found = apart[np.arange(len(near)), near] < 1.5
        layer = layer.copy()
        layer[y[found], x[found]] = self.own[name][rows[near[found]], columns[near[found]]]
        bare = np.zeros(layer.shape, bool)
        bare[y[~found], x[~found]] = True
        light = sum((layer >> s & 255).astype(int) for s in (24, 16, 8))
        layer[bare & (light > 150)] = self.plan['line']
        return layer

    def whole(self, name, dx, dy, lean=lambda row: 0):
        """A part moved by whole pixels, every one of them as it is drawn (in
        the drawing's own size only); `lean`: how many more to the side each
        row of it goes."""
        own, out = self.own[name], np.zeros(self.x.shape, np.uint32)
        left = self.plan.get('room', (0, 0))[0]
        for y in np.nonzero(own.any(1))[0]:
            x = np.nonzero(own[y])[0]
            out[y + dy, x + left + dx + lean(y)] = own[y, x]
        return out

    def strung(self, name, field, until):
        """A strap that rises to the right between two other parts, its columns
        moved by the whole pixels nearest to what `field` says of them. Where
        that changes, before the column `until`, it goes down at a step of the
        strap and up between two of them, so the strap has no notches and no
        gaps."""
        own, out = self.own[name], np.zeros(self.x.shape, np.uint32)
        left = self.plan.get('room', (0, 0))[0]
        columns = np.nonzero(own.any(0))[0]
        low = np.argmax(own[::-1, columns] != 0, axis=0)
        level = np.nonzero((low[1:] == low[:-1]) & (columns[1:] < until))[0].tolist()
        rising = np.nonzero((low[1:] != low[:-1]) & (columns[1:] < until))[0].tolist()

        def changing(values, places):
            now = np.full(len(values), values[0])
            for k in np.nonzero(np.diff(values))[0]:
                change = int(values[k + 1] - values[k])
                free = places[change > 0]
                at = min(free, key=lambda place: abs(place - k))
                free.remove(at)
                now[at + 1:] += change
            return now

        dx, dy = np.round([field(x + 0.5) for x in columns]).astype(int).T
        dy = changing(dy, [level, rising])
        dx = changing(dx, [level, level])
        after = np.append((columns + dx)[1:], columns[-1] + dx[-1] + 1)
        for x, at, until, down in zip(columns, columns + dx, after, dy):
            y = np.nonzero(own[:, x])[0]
            out[y[:, None] + down, np.arange(at, max(at + 1, until)) + left] = own[y, x][:, None]
        return out


# ---- The horse ----

HORSE = {
    'scale': 1.1,
    'cut': {
        'tail': [(25, 41), (22, 42), (18, 44), (13, 52), (11, 60), (11, 88), (20, 86), (20, 74), (21, 72), (21, 62), (20, 58), (19, 56), (19, 50), (20, 47), (22, 45), (24, 43)],
        'hind': [(20, 50), (21, 48), (25, 44), (33, 42), (40, 47), (41, 56), (38, 62), (36, 65), (34, 69), (31, 74), (30, 75), (28, 78), (27, 79), (26, 84), (25, 90), (26, 92), (27, 96), (29, 99), (29, 103), (23, 103), (23, 98), (21, 94), (21, 76), (23, 73), (23, 64), (21, 58)],
        'fore': [(72, 59), (74, 55), (78, 55), (80, 59), (80, 64), (79, 66), (79, 70), (78, 74), (77, 78), (77, 82), (76, 84), (75, 88), (74, 92), (75, 96), (76, 99), (78, 100), (78, 103), (72, 103), (72, 100), (70, 96), (70, 93), (71, 88), (70, 83), (71, 80), (70, 74), (70, 68), (71, 66), (71, 60)],
        'old_hind': [(36, 64), (46, 64), (45, 67), (36, 79), (35, 90), (42, 98), (42, 102), (33, 102), (34, 97), (30, 94), (29, 84), (28, 82), (29, 77)],
        'old_fore': [(79, 66), (87, 63), (87, 70), (84, 80), (83, 92), (86, 98), (86, 103), (79, 103), (79, 98), (76, 95), (77, 84), (78, 78)],
        'mane': [(73, 37), (76, 30), (82, 24), (88, 19), (91, 18), (95, 18), (95, 20), (92, 23), (89, 27), (87, 31), (82, 35), (79, 38), (75, 39), (73, 41)],
        'stirrup': [(58, 64), (60, 63), (61, 62), (64, 62), (65, 64), (65, 69), (58, 69)],
        'saddle': [(41, 43), (44, 41), (46, 37), (47, 34), (51, 33), (54, 36), (62, 36), (64, 34), (65, 31), (68, 31), (69, 34), (70, 36), (69, 48), (67, 52), (64, 55), (64, 62), (60, 62), (60, 55), (45, 54), (41, 52)],
    },
    'without': {'hind': ['tail'], 'old_hind': ['hind'], 'old_fore': ['fore'], 'fore': ['saddle', 'stirrup'], 'saddle': ['stirrup']},
    'behind': ['old_hind', 'old_fore', 'tail'],
    'fill': {'tail': [(18, 45), (26, 42), (27, 50), (25, 62), (19, 62)]},
    'skin': {'hind': [(24, 47), (26, 42), (42, 42), (42, 62), (34, 63), (27, 58), (23, 50)], 'fore': [(70, 48), (84, 50), (85, 61), (80, 64), (70, 65)]},
    'flesh': [(25, 45), (45, 40), (70, 36), (90, 20), (97, 20), (88, 48), (87, 61), (82, 65), (70, 67), (58, 67), (45, 64), (30, 60), (24, 56)],
    'copies': {'hind_far': 'hind', 'fore_far': 'fore'},
    'far': [(8, 0, 0), (44, 12, 14), (64, 20, 18), (84, 28, 20), (104, 40, 24)], 'dim': 0.8, 'hoof': {'hind': 96, 'fore': 96}, 'line': 0x0A0000FF,
    'legs': {
        # The bones in the drawing; where the hip or the shoulder is; where the
        # toe is in the middle of its stand; its moment of the stride.
        'hind': ([(29, 47), (33, 62.5), (24, 77.5), (24, 94), (29, 102.5)], (29, 47), (31.5, 102.8), 0.0),
        'fore': ([(76, 43), (75, 65), (74, 82), (73, 95), (78, 103.5)], (76, 43), (78, 103.8), 0.25),
        'hind_far': ([(29, 47), (33, 62.5), (24, 77.5), (24, 94), (29, 102.5)], (33, 46.4), (35.5, 100.8), 0.5),
        'fore_far': ([(76, 43), (75, 65), (74, 82), (73, 95), (78, 103.5)], (81, 42.4), (83.5, 101.8), 0.75),
    },
    'slide': 0.09, 'carry': 0.6, 'sink': 4, 'roll': 34, 'curl': 58, 'reach': 10, 'lift': (6.5, 5.5), 'fold': 62,
    'back': (30, 75), 'neck': ((80, 48), (99, 22)), 'nod': 3.4, 'loop': (86, 92, 42, 50),
    'seat': (48, 43), 'strap': (62.5, 50),
    'tail': [(23, 43), (18.5, 50), (16.6, 60), (16.6, 72), (16, 85)],
}


def eased(leg, body, top, hock, line, high=13):
    """The hind leg's outline from the row `top` of the picture, under the
    tail, down to the point of the hock (about the row `hock`). What juts out
    behind over less than `high` rows, a tooth where the thigh of a leg that
    reaches far back leaves the croup, is levelled with the outline over and
    under it; over a thigh that swings forward the croup draws in by no more
    than a pixel a row, so it leaves no step, and under the tail the thigh
    comes out as gently; and all of it has its line."""
    leg = leg.copy()
    edge = lambda y: np.nonzero((leg[y] != 0) | (body[y] != 0))[0][0]
    point = min(range(hock - 9, hock + 5), key=lambda y: (edge(y), y))
    rows = range(top, point + 1)
    first = np.array([edge(y) for y in rows])
    window = lambda values, pick: pick(np.lib.stride_tricks.sliding_window_view(values, high), axis=1)
    level = window(window(np.pad(first, high - 1, 'edge'), np.max), np.min)
    level = np.array([max(level[m] - (m - n) for m in range(n, len(level))) for n in range(len(level))])
    for n in range(1, len(level) - 20):
        level[n] = max(level[n], level[n - 1] - 1)
    for y, now, wanted in zip(rows, first, level):
        leg[y, :wanted] = 0
        value = int(leg[y, wanted] or body[y, wanted])
        if wanted > now or max(value >> 24, value >> 16 & 255, value >> 8 & 255) > 60:
            leg[y, wanted] = line
    return leg


def heaving(plan, t):
    """How much lower the back is at this moment of the stride, along its
    columns: the withers and the croup rise over each leg that stands under
    them."""
    fore, croup, all_of_it = plan.get('heave', (1.0, 1.0, 0.7))
    front = -fore * math.cos(4 * math.pi * (t - 0.06)) - all_of_it * math.cos(4 * math.pi * (t - 0.18))
    rear = -croup * math.cos(4 * math.pi * (t - 0.31)) - all_of_it * math.cos(4 * math.pi * (t - 0.18))
    return lambda x: rear + (front - rear) * np.clip((np.asarray(x, float) - plan['back'][0]) / (plan['back'][1] - plan['back'][0]), -0.2, 1.3)


def stepping(animal, t, height):
    """The four legs at this moment under a back that is `height` lower, how
    far a cat's elbows are, and the row of the near hock."""
    plan, out, arms = animal.plan, {}, {}
    for name, (points, top, middle, moment) in plan['legs'].items():
        front_leg = name.startswith('fore')
        if front_leg and 'arm' in plan:
            # `middle`: how far the leg of the far side is from the near one.
            arm = Arm(points, {**plan, **plan['arm']})
            turns, nodes, arms[name] = arm.stood(t - moment, float(height(points[1][0])))
            out[name] = firm(animal.hung(name, arm, turns, nodes + np.array(middle), middle))
            continue
        ahead, up, foot, fold, even = hoof(t - moment, plan, front_leg)
        still, root = plan.get('upper', (0, 20)) if front_leg else plan.get('root', (0, 24))
        leg = GaitLeg(points, front_leg, soft=plan.get('supple', 4) if front_leg else plan.get('soft', 4), root=root, still=still)
        # The shoulder blade and the pelvis go a little way with the leg.
        slide = plan['slide'] * ahead
        top = (top[0] + slide, top[1] + float(height(top[0])))
        toe = np.array([middle[0] + ahead, middle[1] - up])
        if plan.get('set') and not up:
            # On the road the hoof stands on whole pixels, so it is as drawn.
            toe[0] = points[-1][0] + round(toe[0] - points[-1][0])
        if foot != even:
            # The joint over a tucked foot keeps its way, the toe goes under it.
            last = np.subtract(points[-1], points[-2])
            toe += np.subtract(turn(last, (0, 0), foot), turn(last, (0, 0), even))
            toe[1] = min(toe[1], middle[1] - 3 * min(1, abs(foot - even) / 30))
        turns, nodes = leg.stand(top, toe, foot, fold, (-slide, 0.0), 60 if plan.get('set') else 8)
        if 'over' in plan:
            if name not in animal.coats:
                animal.coats[name] = Coat(animal.parts[name], animal.own[name], leg)
            out[name] = animal.coats[name].worn(animal.x.shape, plan.get('room', (0, 0))[0], turns, nodes)
        else:
            out[name] = animal.hung(name, leg, turns, nodes)
        if 'arm' in plan:
            out[name] = firm(out[name])
        if name == 'hind':
            hock = round(float(nodes[np.argmax(leg.bone == 2)][1]) * plan['scale'])
    return out, arms, hock


def gait(animal, frame, count):
    plan, t = animal.plan, frame / count
    height = heaving(plan, t)
    down = round(float(height(plan['seat'][0])) * plan['scale'])
    out, arms, hock = stepping(animal, t, height)
    base, poll = plan['neck']
    axis = np.subtract(poll, base)
    nod = plan['nod'] * math.cos(4 * math.pi * (t - 0.17))

    def head():
        far, high = np.subtract(turn(plan['skull'], base, nod), plan['skull']) + (0, float(height(plan['skull'][0])))
        return [round(float(value) * plan['scale']) / plan['scale'] for value in (far, high)]

    def body(x, y, swing=0.0):
        dx, dy = np.zeros_like(x), height(x)
        along = ((x - base[0]) * axis[0] + (y - base[1]) * axis[1]) / (axis @ axis)
        w = np.maximum(smooth(along, 0.0, 0.8), smooth(x, base[0] + 6, base[0] + 22)) * smooth(x, base[0] - 8, base[0] + 4)
        if 'skull' in plan:
            # The head goes by whole pixels of the game and is never turned, so
            # the antlers and the face are the same in every picture.
            for x0, y0, x1, y1 in plan.get('rigid', ()):
                w = np.where((x >= x0) & (x <= x1) & (y >= y0) & (y <= y1), 1.0, w)
            far, high = head()
            dx, dy = dx * (1 - w) + far * w, dy * (1 - w) + high * w
        else:
            hx, hy = turn((x, y), base, nod)
            dx, dy = dx + (hx - x) * w, dy + (hy - y) * w
        if 'blade' in plan:
            # A cat's shoulder blade stands out over the leg it leans on.
            (bx, by), (wide, deep), much = plan['blade']
            lean = math.cos(2 * math.pi * (t - plan['legs']['fore'][3] - plan['carry'] / 2))
            dy = dy - much * lean * np.exp(-((x - bx) / wide) ** 2 - ((y - by) / deep) ** 2)
        if arms:
            # The coat of the shoulder goes with the elbow under it.
            (behind, back, front, before), (over, under) = plan['arm']['coat']
            with_it = smooth(x, behind, back) * (1 - smooth(x, front, before)) * smooth(y, over, under)
            dx, dy = dx + arms['fore'][0] * with_it, dy + arms['fore'][1] * with_it
        if 'loop' in plan:
            # The loop of the reins hangs behind the head's nod.
            loop = smooth(x, *plan['loop'][:2]) * smooth(y, *plan['loop'][2:])
            dx = dx + loop * 1.0 * math.sin(2 * math.pi * (2 * t - 0.5))
            dy = dy + loop * 0.9 * math.cos(2 * math.pi * (2 * t - 0.62))
        return dx, dy

    def mane(x, y):
        dx, dy = body(x, y)
        if 'crest' in plan:
            # Long locks swing by their ends, over the neck.
            (ax, ay), (bx, by), deep = plan['crest']
            off = np.clip((y - np.interp(x, (ax, bx), (ay, by))) / deep, 0, 1) ** 1.3
            return dx - off * 1.5 * np.sin(2 * np.pi * (2 * t - 0.36 - (x - ax) * 0.01)), dy
        # Off the neck by its free edge, later than the nod.
        off = np.clip(((y - base[1]) * axis[0] - (x - base[0]) * axis[1]) / -length(axis) / 14, 0, 1)
        beat = np.sin(2 * np.pi * (2 * t - 0.34 - (y - 20) * 0.012))
        return dx - off * 1.1 * beat, dy - off * 0.9 * beat

    def beard(x, y):
        if not plan['beard'][2]:
            # It does not swing: it goes with the chin.
            return [np.full(x.shape, value) for value in head()]
        dx, dy = body(x, y)
        off = np.clip((y - plan['beard'][0]) / (plan['beard'][1] - plan['beard'][0]), 0, 1) ** 1.2
        return dx - off * plan['beard'][2] * np.sin(2 * np.pi * (2 * t - 0.38 - y * 0.006)), dy

    tail = Limb(plan['tail'], soft=6, root=5)
    sway = [8 + 4 * wave(t, 0.10), 5 + 7 * wave(t, 0.18) + 2 * wave(2 * t, 0.2), 2 + 10 * wave(t, 0.27) + 3 * wave(2 * t, 0.3), 1 + 13 * wave(t, 0.36) + 4 * wave(2 * t, 0.42)]
    if 'sway' in plan:
        # For each length of it: how it hangs, its swing with the stride and
        # with each step, each with its lag.
        sway = [rest + once * wave(t, lag) + twice * wave(2 * t, late) for rest, once, lag, twice, late in plan['sway']]
    at = (plan['tail'][0][0], plan['tail'][0][1] + float(height(plan['tail'][0][0])))
    lower = down / plan['scale']
    saddle = lambda x, y: (np.zeros_like(x), np.full(x.shape, lower))
    trunk = animal.bent('body', body)
    if arms:
        # The breast under the reins too, where its coat is drawn together.
        x0, y0, x1, y1 = plan['arm']['breast']
        breast = (animal.x > x0) & (animal.y > y0) & (animal.x < x1) & (animal.y < y1)
        trunk = np.where(breast, lined(trunk, trunk, plan['line']), trunk).astype(np.uint32)
    for name in arms:
        out[name] = lined(out[name], trunk, plan['line'])
    if 'buttock' in plan:
        out['hind'] = eased(out['hind'], trunk, round(plan['buttock'] * plan['scale']), hock, np.uint32(plan['line']))
    swing = (0, lower, 5 * math.sin(2 * math.pi * (2 * t - 0.4)), plan['strap'])
    stirrup = animal.stiff('stirrup', swing)
    for (x, y), colour in animal.shine.items():
        # A light on the metal is one pixel in every picture.
        x, y = turn((x + 0.5, y + 0.5 + lower), (plan['strap'][0], plan['strap'][1] + lower), swing[2])
        stirrup[math.floor(y * plan['scale']), math.floor(x * plan['scale']) + plan.get('room', (0, 0))[0]] = colour
    layers = [out['hind_far'], out['fore_far'], animal.hung('tail', tail, *tail.pose(sway, at)), trunk, out['hind'], out['fore'], *[animal.bent(name, field) for name, field in (('mane', mane), ('beard', beard)) if name in animal.parts], animal.bent('saddle', saddle), stirrup]
    # Where the reins of the riders meet its own (tools/reindeer-reins.py).
    bit = None
    if 'bit' in plan:
        dx, dy = body(*(np.array([[value + 0.5]]) for value in plan['bit']))
        bit = [round(float(value + moved[0, 0]) * plan['scale']) for value, moved in zip(plan['bit'], (dx, dy))]
    out = together(layers)
    return plugged(out) if arms else out, down, bit


def harnessed(animal, frame, count):
    """The picture of a horse in armour or under packs (WAR, PACK, ALL): what is
    stiff goes by whole pixels, with the saddle or with the back under it, and
    so does the head, so it is the same in every picture; only the coat bends."""
    plan, t = animal.plan, frame / count
    height = heaving(plan, t)
    down = round(float(height(plan['seat'][0])))
    out, _, hock = stepping(animal, t, height)
    base, poll = plan['neck']
    axis = np.subtract(poll, base)
    nod = np.subtract(turn(plan['skull'], base, plan['nod'] * math.cos(4 * math.pi * (t - 0.17))), plan['skull'])
    # The head keeps itself steadier than the back that carries it (the author on
    # the warhorse, 29.12.2026: „troche za mocno ruszą tą głową moim zdaniem”).
    far, high = round(float(nod[0])), round(float(nod[1]) + plan['steady'] * float(height(plan['skull'][0])))

    def body(x, y):
        # The neck bends from its foot to the head.
        w = smooth(((x - base[0]) * axis[0] + (y - base[1]) * axis[1]) / (axis @ axis), 0.0, 0.85)
        for x0, y0, x1, y1 in plan['rigid']:
            w = np.where((x >= x0) & (x <= x1) & (y >= y0) & (y <= y1), 1.0, w)
        return far * w, height(x) * (1 - w) + high * w

    def mane(x, y):
        # Its locks swing by their ends, over the neck.
        dx, dy = body(x, y)
        (ax, ay), (bx, by), deep = plan['crest']
        off = np.clip((y - np.interp(x, (ax, bx), (ay, by))) / deep, 0, 1) ** 1.3
        return dx - off * 1.5 * np.sin(2 * np.pi * (2 * t - 0.36 - (x - ax) * 0.01)), dy

    def reins(x):
        # From the breast, where they go with a place of it (its plate's), to
        # the bit.
        first, last, at = plan['slack']
        share = min(1.0, max(0.0, (x - first) / (last - first)))
        dx, dy = body(*np.array(at, float))
        return (1 - share) * dx + share * far, (1 - share) * dy + share * high

    def stiff(name):
        """Whole: as the body goes at a place of it (`at`), or with the saddle.
        `lean`: its rows hang from the first of these to the second, and from
        there on they swing by `much`, so many `times` in a stride, so much
        later than its start."""
        rule = plan['stiff'][name]
        dx, dy = [round(float(value)) for value in body(*np.array(rule['at'], float))] if 'at' in rule else (0, down)
        first, last, much, times, lag = rule.get('lean', (0, 1, 0, 1, 0))
        beat = much * wave(times * t, lag)
        return animal.whole(name, dx, dy, lambda row: round(beat * min(1, max(0, (row - first) / (last - first)))))

    tail = Limb(plan['tail'], soft=6, root=5)
    sway = [rest + once * wave(t, lag) + twice * wave(2 * t, late) for rest, once, lag, twice, late in plan['sway']]
    at = (plan['tail'][0][0], plan['tail'][0][1] + float(height(plan['tail'][0][0])))
    trunk = animal.bent('body', body)
    # Down to the hock the haunch has its dark line, also where the tail leaves it.
    out['hind'][:hock] = lined(out['hind'], trunk, plan['line'])[:hock]
    layers = [('hind_far', out['hind_far']), ('fore_far', out['fore_far']), ('tail', animal.hung('tail', tail, *tail.pose(sway, at))), ('body', trunk), ('hind', out['hind']), ('fore', out['fore'])]
    for name in plan['over']:
        layers.append((name, animal.bent(name, mane) if name == 'mane' else animal.strung(name, reins, plan['slack'][1]) if name == 'reins' else stiff(name)))
    full = np.any([layer != 0 for _, layer in layers], axis=0)
    fields = {'body': body, 'mane': mane}
    return joined([(name, animal.edged(name, fields[name], layer, full) if name in fields else layer) for name, layer in layers]), down, None


# ---- The grey horse the companions ride ----

GREY = {
    'dots': True, 'scale': 1.1,
    'cut': {
        'tail': [(25, 43), (23, 44), (19, 46), (15, 53), (14, 58), (14, 72), (15, 88), (16, 94), (21, 94), (21, 76), (21, 60), (20, 57), (20, 50), (21, 47), (23, 45)],
        'hind': [(21, 50), (23, 47), (27, 45), (34, 44), (40, 48), (41, 56), (40, 63), (38, 67), (36, 70), (34, 73), (32, 76), (30, 79), (29, 81), (27, 84), (27, 99), (29, 101), (31, 103), (31, 105), (24, 105), (24, 101), (22, 97), (22, 82), (22, 78), (24, 75), (25, 72), (24, 66), (23, 62), (21, 58)],
        'fore': [(73, 62), (75, 58), (79, 58), (81, 62), (81, 67), (79, 70), (79, 79), (77, 86), (76, 90), (75, 94), (76, 98), (77, 101), (79, 102), (79, 106), (73, 106), (73, 102), (71, 98), (71, 95), (72, 90), (71, 86), (72, 82), (71, 76), (71, 70), (72, 67)],
        'old_hind': [(38, 67), (46, 66), (45, 69), (39, 80), (36, 81), (36, 91), (41, 99), (42, 103), (35, 103), (35, 98), (31, 95), (31, 83), (30, 82), (30, 78)],
        'old_fore': [(80, 68), (89, 65), (88, 70), (85, 80), (83, 88), (83, 95), (86, 101), (87, 104), (80, 104), (80, 100), (78, 97), (78, 86), (79, 80)],
        'mane': [(74, 40), (76, 33), (82, 27), (88, 22), (92, 20), (96, 20), (95, 24), (92, 28), (89, 33), (85, 38), (81, 43), (77, 45), (74, 44)],
        'stirrup': [(59, 66), (61, 65), (66, 65), (67, 66), (67, 71), (59, 71)],
        'saddle': [(41, 54), (41, 46), (39, 42), (38, 38), (42, 34), (44, 33), (49, 33), (52, 35), (55, 38), (61, 38), (65, 36), (66, 33), (69, 33), (70, 37), (71, 39), (71, 54), (69, 57), (64, 58), (64, 65), (61, 65), (61, 58), (47, 57), (44, 54)],
    },
    'without': {'hind': ['tail'], 'old_hind': ['hind'], 'old_fore': ['fore'], 'fore': ['saddle', 'stirrup'], 'saddle': ['stirrup']},
    'behind': ['old_hind', 'old_fore', 'tail'],
    'fill': {'tail': [(19, 47), (27, 44), (28, 52), (26, 64), (20, 64)]},
    'skin': {'hind': [(25, 49), (27, 44), (43, 44), (43, 64), (35, 65), (28, 60), (24, 52)], 'fore': [(71, 50), (85, 52), (87, 63), (82, 66), (71, 67)]},
    'flesh': [(26, 47), (46, 42), (71, 38), (91, 22), (98, 22), (89, 50), (88, 63), (83, 67), (71, 69), (59, 69), (46, 66), (31, 62), (25, 58)],
    'copies': {'hind_far': 'hind', 'fore_far': 'fore'},
    'far': [(0, 0, 0), (34, 34, 42), (52, 54, 64), (66, 68, 78), (88, 92, 102)], 'dyed': True, 'bright': 225, 'dim': 0.8, 'hoof': {'hind': 80, 'fore': 82}, 'line': 0x000000FF,
    'legs': {
        'hind': ([(30, 49), (34, 65), (25, 80), (25, 97), (30, 104.5)], (30, 49), (32.5, 104.8), 0.0),
        'fore': ([(77, 45), (76, 67), (75, 84), (74, 97), (79, 105.5)], (77, 45), (79, 105.8), 0.25),
        'hind_far': ([(30, 49), (34, 65), (25, 80), (25, 97), (30, 104.5)], (34, 48.4), (36.5, 102.8), 0.5),
        'fore_far': ([(77, 45), (76, 67), (75, 84), (74, 97), (79, 105.5)], (82, 44.4), (84.5, 103.8), 0.75),
    },
    'slide': 0.09, 'carry': 0.6, 'sink': 4, 'roll': 34, 'curl': 58, 'reach': 10, 'lift': (6.5, 5.5), 'fold': 62,
    'back': (31, 76), 'neck': ((81, 50), (100, 24)), 'nod': 3.4, 'loop': (88, 94, 44, 52),
    'seat': (50, 46), 'strap': (63, 52),
    'tail': [(24, 45), (19.5, 52), (17.6, 62), (17.6, 75), (17, 91)],
}

# ---- The steed ----

STEED = {
    'dots': True, 'scale': 1.0, 'room': (8, 0),
    'cut': {
        'tail': [(27, 53), (24, 54), (19, 58), (16, 68), (14, 76), (12, 92), (12, 110), (17, 113), (18, 108), (19, 98), (21, 92), (23, 86), (23, 64), (22, 60), (24, 57)],
        'hind': [(24, 62), (27, 56), (36, 50), (46, 56), (47, 72), (46, 79), (41, 85), (36, 90), (33, 94), (30, 97), (28, 101), (27, 104), (26, 110), (27, 115), (30, 119), (31, 121), (32, 125), (22, 125), (20, 121), (17, 119), (17, 113), (20, 108), (20, 100), (21, 94), (24, 87), (24, 70)],
        'fore': [(86, 77), (88, 73), (92, 73), (95, 77), (95, 82), (93, 88), (92, 94), (90, 98), (90, 104), (89, 108), (89, 114), (91, 119), (93, 122), (95, 124), (95, 128), (85, 128), (83, 125), (80, 122), (80, 116), (83, 112), (84, 106), (83, 103), (84, 97), (83, 92), (83, 86), (85, 82)],
        'old_hind': [(46, 76), (53, 80), (50, 86), (43, 95), (41, 99), (41, 108), (46, 116), (49, 121), (49, 123), (40, 123), (34, 119), (33, 113), (35, 108), (34, 92), (36, 90)],
        'old_fore': [(95, 85), (104, 81), (103, 88), (100, 95), (99, 112), (101, 117), (105, 122), (105, 125), (97, 125), (94, 121), (91, 119), (91, 114), (93, 110), (93, 97), (94, 90)],
        'mane': [(86, 43), (88, 37), (94, 30), (101, 25), (108, 21), (114, 21), (113, 30), (111, 38), (107, 43), (103, 42), (100, 48), (98, 56), (91, 54), (87, 49)],
        'stirrup': [(68, 80), (70, 77), (71, 76), (73, 76), (75, 80), (75, 86), (67, 87)],
        'saddle': [(46, 73), (45, 71), (46, 67), (47, 60), (48, 52), (52, 47), (55, 48), (54, 42), (56, 40), (60, 40), (64, 45), (70, 45), (75, 43), (77, 38), (79, 37), (82, 38), (82, 45), (82, 66), (80, 70), (74, 71), (73, 77), (70, 77), (70, 72), (62, 72), (50, 69)],
    },
    'without': {'hind': ['tail', 'saddle'], 'old_hind': ['hind'], 'old_fore': ['fore'], 'fore': ['saddle', 'stirrup'], 'saddle': ['stirrup']},
    'behind': ['old_hind', 'old_fore', 'tail'],
    'fill': {'tail': [(21, 60), (29, 54), (30, 64), (28, 80), (22, 80)]},
    'skin': {'hind': [(26, 62), (29, 54), (49, 52), (49, 78), (41, 80), (33, 76), (27, 68)], 'fore': [(83, 62), (100, 66), (104, 78), (98, 82), (83, 84)]},
    'flesh': [(28, 58), (49, 50), (82, 44), (108, 24), (118, 24), (108, 56), (107, 74), (101, 81), (84, 85), (67, 84), (52, 80), (37, 77), (28, 70)],
    'copies': {'hind_far': 'hind', 'fore_far': 'fore'},
    'far': [(0, 0, 0), (6, 6, 16), (12, 12, 24), (18, 20, 34), (26, 32, 48)], 'dyed': True, 'bright': 150, 'dim': 0.78, 'hoof': {'hind': 107, 'fore': 111}, 'line': 0x000000FF,
    'legs': {
        'hind': ([(35, 57), (40, 77), (25, 98), (22.5, 113), (31, 124.5)], (35, 57), (36, 124.6), 0.0),
        'fore': ([(90, 50), (88.5, 80), (87, 101), (85.5, 114), (94, 127.4)], (90, 50), (94.5, 127.4), 0.25),
        'hind_far': ([(35, 57), (40, 77), (25, 98), (22.5, 113), (31, 124.5)], (40, 56.4), (41.5, 122.4), 0.5),
        'fore_far': ([(90, 50), (88.5, 80), (87, 101), (85.5, 114), (94, 127.4)], (96, 49.4), (101, 124.8), 0.75),
    },
    'slide': 0.09, 'carry': 0.62, 'sink': 2, 'roll': 34, 'curl': 58, 'reach': 9, 'lift': (8, 6.5), 'fold': 62,
    'back': (36, 88), 'neck': ((94, 60), (116, 28)), 'nod': 3.0, 'loop': (108, 114, 50, 57), 'crest': ((86, 41), (113, 21), 24),
    'seat': (57, 52), 'strap': (71.5, 58),
    'tail': [(25, 55), (19.5, 66), (17.5, 80), (16.5, 95), (15, 111)],
}

# ---- The pony ----

PONY = {
    'dots': True, 'scale': 1.2,
    'cut': {
        'tail': [(24, 34), (19, 34), (15, 39), (13, 44), (13, 64), (12, 72), (13, 74), (18, 73), (19, 70), (19, 58), (17, 52), (17, 46), (19, 40), (22, 36)],
        'hind': [(18, 47), (21, 41), (25, 37), (31, 38), (31, 56), (29, 61), (27, 64), (25, 66), (24, 70), (24, 76), (25, 79), (26, 80), (27, 83), (21, 83), (20, 80), (18, 79), (18, 76), (19, 73), (20, 64), (20, 57), (18, 51)],
        'fore': [(56, 60), (59, 56), (62, 55), (64, 58), (63, 61), (62, 66), (61, 70), (60, 73), (60, 78), (62, 80), (63, 83), (63, 85), (58, 85), (57, 83), (55, 81), (55, 77), (56, 73), (55, 70), (55, 64), (54, 61)],
        'old_hind': [(31, 57), (37, 60), (36, 63), (33, 69), (34, 74), (37, 78), (37, 82), (31, 82), (29, 78), (28, 72), (27, 66), (28, 62)],
        'old_fore': [(63, 62), (70, 61), (69, 67), (67, 71), (67, 77), (70, 80), (71, 83), (66, 83), (64, 81), (62, 80), (62, 76), (62, 70)],
        'mane': [(57, 31), (60, 27), (66, 21), (73, 16), (75, 18), (73, 24), (73, 32), (71, 39), (68, 38), (64, 43), (61, 40), (58, 36)],
        'stirrup': [(44, 56), (46, 54), (49, 54), (50, 56), (50, 59), (44, 59)],
        'saddle': [(37, 37), (37, 30), (39, 29), (43, 29), (46, 31), (51, 31), (52, 29), (53, 26), (54, 25), (56, 25), (56, 29), (55, 31), (54, 36), (54, 48), (49, 49), (49, 54), (46, 54), (46, 49), (40, 49), (31, 47), (31, 40), (33, 39)],
    },
    'without': {'hind': ['tail'], 'old_hind': ['hind'], 'old_fore': ['fore'], 'fore': ['saddle', 'stirrup'], 'saddle': ['stirrup']},
    'behind': ['old_hind', 'old_fore', 'tail'],
    'fill': {'tail': [(17, 42), (24, 35), (25, 46), (23, 58), (18, 58)]},
    'skin': {'hind': [(21, 42), (25, 35), (34, 34), (34, 57), (28, 57), (22, 50)], 'fore': [(54, 46), (68, 46), (71, 55), (66, 58), (54, 60)]},
    'flesh': [(23, 39), (40, 37), (56, 30), (73, 18), (80, 18), (73, 42), (72, 54), (69, 58), (55, 60), (44, 59), (36, 59), (30, 56), (23, 52)],
    'taller': {'fore_far': [(57, 50), (63, 48), (65, 52), (63, 60), (56, 60)]},
    'copies': {'hind_far': 'hind', 'fore_far': 'fore'},
    'far': [(0, 0, 0), (22, 14, 14), (34, 22, 20), (44, 30, 26), (56, 40, 34)], 'dyed': True, 'bright': 200, 'dim': 0.74, 'hoof': {'hind': 79, 'fore': 68}, 'line': 0x000000FF,
    'legs': {
        'hind': ([(26, 40), (29, 55), (22.5, 66), (22, 77), (27, 83.6)], (26, 40), (28.5, 83.7), 0.0),
        'fore': ([(62, 32), (60, 56), (58.5, 69), (58.5, 78), (63, 85.6)], (62, 32), (63.5, 85.7), 0.25),
        'hind_far': ([(26, 40), (29, 55), (22.5, 66), (22, 77), (27, 83.6)], (30, 39.4), (33, 81.8), 0.5),
        'fore_far': ([(62, 32), (60, 56), (58.5, 69), (58.5, 78), (63, 85.6)], (67, 31.4), (69, 83.6), 0.75),
    },
    'slide': 0.09, 'carry': 0.6, 'sink': 2, 'roll': 34, 'curl': 58, 'reach': 10, 'lift': (5.5, 4.5), 'fold': 60,
    'back': (26, 62), 'neck': ((66, 44), (81, 20)), 'nod': 3.6, 'loop': (74, 80, 37, 43), 'crest': ((57, 30), (74, 17), 16),
    'seat': (41, 36), 'strap': (47.5, 45),
    'tail': [(22, 36), (17, 43), (16, 52), (16, 62), (15.5, 73)],
}


# ---- The sabertooth ----

# Out of the first picture of its walk of November 2026, whose legs, paws and
# tail are drawn whole (art/references/mounts/sabertooth-walk.png).
SABERTOOTH = {
    'drop': [(153, 108), (151, 114)], 'shine': [(110, 67), (111, 68)],
    'dots': True, 'scale': 0.95,
    'cut': {
        'tail': [(55, 43), (50, 48), (44, 53), (40, 57), (33, 57), (29, 54), (27, 47), (23, 45), (18, 46), (19, 55), (24, 60), (31, 65), (40, 65), (47, 62), (52, 59), (55, 56), (55, 51), (57, 46)],
        'hind': [(56, 48), (62, 39), (70, 35), (77, 36), (76, 50), (79, 60), (82, 66), (81, 74), (79, 79), (76, 83), (74, 86), (70, 88), (68, 91), (67, 97), (68, 103), (72, 105), (75, 107), (75, 111), (72, 113), (62, 113), (59, 110), (58, 100), (55, 94), (55, 89), (58, 85), (60, 81), (59, 74), (57, 66), (56, 58)],
        'fore': [(128, 78), (131, 70), (136, 66), (141, 69), (143, 76), (144, 80), (144, 103), (149, 105), (153, 108), (153, 112), (151, 114), (136, 114), (133, 110), (131, 104), (130, 95), (128, 90), (126, 85)],
        'old_hind': [(83, 73), (93, 76), (90, 82), (87, 88), (86, 94), (88, 100), (92, 101), (97, 104), (97, 108), (92, 111), (84, 111), (79, 104), (75, 97), (73, 91), (75, 84), (79, 79)],
        'old_fore': [(145, 79), (149, 78), (148, 100), (145, 104)],
        'old_paw': [(126, 100), (130, 100), (131, 108), (126, 109)],
        'stirrup': [(103, 68), (106, 65), (110, 65), (113, 68), (113, 74), (103, 74)],
        'saddle': [(76, 50), (77, 38), (80, 33), (85, 31), (88, 30), (88, 25), (90, 24), (95, 24), (98, 28), (103, 31), (110, 30), (116, 27), (118, 22), (118, 19), (124, 19), (125, 22), (123, 24), (125, 27), (127, 28), (124, 33), (121, 40), (120, 58), (116, 59), (110, 58), (109, 66), (105, 66), (105, 59), (99, 60), (92, 58), (80, 58), (77, 56)],
    },
    'without': {'hind': ['tail', 'saddle'], 'old_hind': ['hind'], 'old_fore': ['fore'], 'old_paw': ['fore'], 'fore': ['saddle', 'stirrup'], 'saddle': ['stirrup']},
    'behind': ['old_hind', 'old_fore', 'old_paw', 'tail'],
    'fill': {'tail': [(52, 46), (62, 42), (64, 52), (58, 56)]},
    'skin': {'hind': [(59, 47), (63, 40), (79, 34), (77, 58), (76, 64), (68, 68), (61, 60)], 'fore': [(126, 56), (142, 60), (144, 70), (140, 72), (127, 72)]},
    'edges': {'fore': 79, 'hind': 78},
    'paint': [([(131, 73), (132, 73), (133, 77), (133, 77)], (54, 28, 26)), ([(139, 72), (140, 73), (142, 76), (142, 76)], (54, 28, 26)), ([(125, 79), (133, 78), (142, 77), (148, 75), (148, 86), (125, 86)], (158, 122, 98)), ([(74, 56), (90, 56), (90, 66), (74, 66)], (186, 88, 32)), ([(70, 66), (90, 66), (90, 78), (70, 78)], (152, 116, 92)), ([(125, 76), (128, 75), (130, 77), (133, 74), (136, 76), (138, 74), (141, 75), (145, 71), (148, 72), (148, 84), (125, 84)], (188, 152, 118))],
    # The belly running on into the chest, and the flank before the thigh.
    'drawn': [
        (122, 73,
         '........mmSmmmmmmmdS......',
         'ccSdddmmmmdSmmmmmmmS......',
         'BBScddmmcmmScmmcmmcBS.....',
         'BLDBcdcBBccBBcBBcBBLB.....',
         'BLBBBcBBLLBBBLLBBBBLBB....',
         'BBBBBLLBBBBLLBBBBBBDDDD...',
         'BBDBBBBBBBBBBBDDDDKKKKKK__',
         'BBDBBBBBBBDDDDKKKK________',
         'DDDBBBDDDDKKKK____________',
         'DDDDDDKKKK________________',
         'KKKKKK____________________',
         '__________________________',
         ),
        (70, 63,
         '....mmdSddddRS..........',
         '....mddSSddRRS..........',
         '...SmdddSSddRS..........',
         '...SSddddSSdRS..........',
         'ddddSSddcdSSRS..........',
         'ddcdcSSdcdcSdR..........',
         'DcDcDcScBcBcBc..........',
         'KDDBBBDBBBBBBDD.........',
         'KKDDBBBBLBBBBBB.........',
         '..KKDDBBBBBBBBB.........',
         '....KKKDDBBBBBB.........',
         '.......KKKDDDDDDD.......',
         '..........KKKKKKKKDDD...',
         '..................KKKDDD',
         '.....................KK.',
         ),
    ],
    'ink': {'K': (16, 8, 8), 'S': (38, 16, 20), 'm': (208, 102, 38), 'd': (182, 86, 37), 'R': (154, 73, 38), 'c': (187, 117, 66), 'B': (176, 139, 108), 'L': (192, 161, 123), 'D': (149, 114, 94)},
    'flesh': [(60, 50), (64, 41), (78, 34), (100, 32), (126, 30), (150, 23), (165, 30), (156, 62), (150, 75), (143, 78), (126, 81), (100, 79), (88, 74), (80, 75), (66, 70), (61, 62)],
    'copies': {'hind_far': 'hind', 'fore_far': 'fore'}, 'shoulder': {'fore_far': [(127, 80), (126, 62), (128, 55), (132, 60), (135, 64), (138, 70), (142, 78), (143, 80)]},
    'far': [(16, 8, 12), (36, 18, 22), (112, 86, 74), (140, 108, 90), (158, 122, 98), (176, 140, 108)], 'dyed': True, 'bright': 170, 'rim': 3, 'dim': 0.8, 'hoof': {'hind': 200, 'fore': 200}, 'line': 0x100808FF,
    'legs': {
        'hind': ([(68, 46), (74, 70), (60, 88), (62, 106), (73, 112.6)], (68, 46), (74, 112.6), 0.0),
        'fore': ([(134, 58), (134, 76), (138, 99), (141, 109), (151, 114)], None, (0, 0), 0.25),
        'hind_far': ([(68, 46), (74, 70), (60, 88), (62, 106), (73, 112.6)], (74, 45.4), (81, 110.8), 0.5),
        'fore_far': ([(134, 58), (134, 76), (138, 99), (141, 109), (151, 114)], None, (4, -2.4), 0.75),
    },
    'arm': {
        # The elbow goes so `far` ahead and behind, and in the air it is so
        # much lower (when, how much).
        'far': 7.0, 'stand': -7.0, 'supple': 5, 'roll': 26, 'off': 0.76,
        'swing': [(0.09, 25, 76, 54), (0.2, 11, 84, 90), (0.38, -12, 80, 106), (0.6, -36, 62, 90), (0.82, -42, 4, 24)], 'lifted': [(0.12, -3.2), (0.35, -3.6), (0.6, -3.0)],
        # Where it takes the coat with it: wholly from the second column to
        # the third, not before the first nor after the fourth; from the upper
        # row on, wholly from the lower.
        'coat': ((112, 128, 141, 157), (34, 74)), 'breast': (140, 63, 164, 84),
    },
    'buttock': 56, 'slide': 0.12, 'carry': 0.62, 'sink': 0, 'roll': 30, 'curl': 46, 'reach': 5, 'lift': (6, 5), 'fold': 52,
    'heave': (0.8, 0.8, 0.9), 'blade': ((132, 32), (13, 14), 1.9),
    'back': (68, 134), 'neck': ((134, 46), (160, 28)), 'nod': 2.0, 'skull': (174, 38), 'loop': (158, 168, 50, 58),
    'seat': (93, 37), 'strap': (107, 48),
    'tail': [(57, 47), (50, 54.5), (41, 60.5), (33, 61), (26, 57), (22, 47)],
    'sway': [(4, 4, 0.10, 0, 0), (4, 8, 0.20, 1, 0.2), (3, 12, 0.32, 2, 0.3), (4, 16, 0.44, 2, 0.4), (4, 20, 0.56, 3, 0.5)],
}

# ---- The bison ----

BISON = {
    'dots': True, 'scale': 0.95,
    'cut': {
        'tail': [(34, 37), (30, 37), (26, 41), (23, 45), (21, 50), (20, 62), (20, 70), (20, 76), (20, 87), (25, 83), (26, 78), (26, 70), (25, 64), (24, 58), (25, 51), (28, 46), (30, 42), (34, 38)],
        'hind': [(26, 50), (30, 45), (38, 38), (48, 37), (49, 45), (49, 66), (47, 73), (43, 79), (40, 83), (37, 88), (34, 92), (32, 98), (31, 104), (32, 108), (34, 111), (35, 113), (35, 115), (33, 117), (28, 117), (27, 113), (24, 110), (25, 106), (26, 100), (26, 93), (25, 90), (26, 86), (28, 82), (29, 78), (28, 72), (27, 66), (26, 62)],
        'fore': [(90, 72), (94, 66), (100, 66), (103, 72), (103, 80), (101, 88), (100, 94), (100, 98), (98, 101), (98, 106), (99, 110), (102, 112), (103, 115), (102, 118), (96, 118), (94, 114), (92, 112), (92, 108), (93, 102), (90, 99), (87, 95), (86, 91), (85, 86), (85, 81), (87, 78)],
        'old_hind': [(49, 74), (54, 78), (51, 85), (48, 90), (48, 99), (51, 107), (55, 111), (55, 114), (48, 114), (44, 108), (42, 100), (40, 92), (38, 88), (41, 84), (44, 79)],
        'old_fore': [(102, 88), (104, 84), (106, 87), (108, 83), (109, 86), (111, 82), (112, 85), (114, 81), (115, 83), (118, 80), (114, 86), (111, 92), (109, 98), (108, 104), (109, 109), (113, 112), (113, 115), (106, 115), (102, 110), (102, 106), (103, 100), (101, 97)],
        'beard': [(130, 72), (133, 67), (139, 67), (142, 70), (142, 75), (139, 81), (136, 81), (131, 76)],
        'stirrup': [(74, 70), (76, 66), (81, 66), (82, 70), (82, 74), (74, 75)],
        'saddle': [(51, 63), (51, 48), (52, 33), (54, 31), (58, 31), (58, 26), (63, 25), (65, 28), (73, 28), (79, 25), (81, 21), (82, 19), (85, 19), (86, 22), (85, 25), (87, 35), (87, 60), (83, 63), (80, 65), (62, 65)],
    },
    'without': {'hind': ['tail', 'saddle'], 'old_hind': ['hind'], 'old_fore': ['fore'], 'fore': ['saddle', 'stirrup'], 'saddle': ['stirrup']},
    'behind': ['old_hind', 'old_fore', 'tail'],
    'fill': {'tail': [(28, 44), (34, 38), (38, 38), (38, 50), (32, 52)]},
    'skin': {'hind': [(29, 47), (34, 38), (44, 32), (53, 31), (52, 68), (47, 74), (41, 70), (35, 62), (31, 54)], 'fore': [(86, 60), (106, 60), (107, 82), (100, 85), (86, 79)]},
    'flesh': [(31, 54), (29, 47), (34, 38), (44, 33), (52, 32), (86, 26), (92, 22), (118, 20), (124, 26), (126, 60), (126, 71), (116, 79), (104, 85), (86, 79), (66, 78), (52, 75), (46, 74), (41, 70), (35, 62)],
    'copies': {'hind_far': 'hind', 'fore_far': 'fore'},
    'far': [(8, 2, 8), (24, 12, 18), (36, 20, 24), (48, 30, 30), (66, 42, 38)], 'dyed': True, 'bright': 130, 'dim': 0.8, 'hoof': {'hind': 110, 'fore': 110}, 'line': 0x0C040AFF,
    'legs': {
        'hind': ([(38, 46), (43, 66), (30, 88), (28.5, 108), (34.5, 117)], (38, 46), (38, 117), 0.0),
        'fore': ([(97, 36), (96, 74), (96, 99), (95, 111), (102.5, 118)], (97, 36), (102, 118), 0.25),
        'hind_far': ([(38, 46), (43, 66), (30, 88), (28.5, 108), (34.5, 117)], (43, 45.4), (44.5, 114.6), 0.5),
        'fore_far': ([(97, 36), (96, 74), (96, 99), (95, 111), (102.5, 118)], (105, 35.4), (111, 115.4), 0.75),
    },
    'buttock': 46, 'slide': 0.09, 'carry': 0.64, 'sink': 0, 'roll': 30, 'curl': 78, 'tuck': (100, 82, 0.36, 0.36, 0.97), 'supple': 5, 'reach': 8, 'lift': (5, 4.5), 'fold': 50,
    'heave': (1.5, 1.1, 1.1),
    'back': (38, 97), 'neck': ((112, 48), (128, 44)), 'nod': 5.0, 'skull': (138, 50), 'rigid': [(120, 20, 171, 84)],
    'seat': (64, 35), 'strap': (78.5, 42), 'beard': (68, 81, 0),
    'tail': [(31, 42), (25.5, 49), (23, 58), (23, 69), (23, 85)],
}

# ---- The reindeer ----

REINDEER = {
    'dots': True, 'scale': 0.95,
    'cut': {
        'tail': [(31, 54), (27, 55), (23, 58), (20, 64), (20, 69), (24, 68), (27, 63), (30, 59)],
        'hind': [(25, 63), (28, 59), (34, 53), (44, 52), (47, 56), (46, 64), (48, 72), (49, 78), (48, 83), (44, 88), (40, 92), (36, 95), (33, 98), (31, 100), (29, 104), (28, 109), (27, 115), (29, 119), (32, 122), (33, 126), (24, 126), (22, 122), (20, 121), (20, 116), (22, 112), (22, 105), (23, 100), (23, 95), (26, 91), (28, 88), (28, 80), (26, 76), (25, 71)],
        'fore': [(86, 86), (89, 81), (93, 81), (96, 86), (95, 91), (93, 96), (93, 106), (91, 109), (91, 114), (93, 119), (96, 122), (98, 126), (98, 128), (89, 128), (87, 124), (84, 124), (84, 119), (86, 114), (86, 107), (85, 100), (84, 95), (84, 89)],
        'old_hind': [(50, 85), (55, 88), (51, 92), (46, 98), (45, 104), (48, 111), (50, 116), (54, 120), (54, 122), (47, 122), (43, 118), (41, 119), (41, 114), (41, 108), (39, 102), (37, 102), (36, 94), (39, 92), (45, 87)],
        'old_fore': [(96, 90), (105, 90), (103, 96), (102, 106), (101, 113), (104, 118), (108, 122), (108, 124), (100, 124), (96, 120), (96, 116), (97, 110), (96, 100), (95, 95)],
        'beard': [(107, 80), (112, 80), (120, 79), (125, 77), (125, 81), (121, 87), (116, 92), (111, 91), (107, 84)],
        'stirrup': [(71, 86), (72, 81), (74, 78), (77, 78), (79, 81), (79, 87), (72, 88)],
        'saddle': [(45, 70), (46, 60), (49, 50), (53, 47), (58, 49), (58, 45), (60, 44), (65, 45), (69, 48), (78, 47), (81, 44), (82, 39), (85, 39), (85, 42), (84, 47), (88, 47), (91, 45), (95, 46), (92, 52), (89, 58), (88, 70), (85, 75), (79, 76), (78, 79), (74, 79), (74, 76), (62, 76), (52, 72)],
    },
    'without': {'hind': ['tail', 'saddle'], 'old_hind': ['hind'], 'old_fore': ['fore'], 'fore': ['saddle', 'stirrup'], 'saddle': ['stirrup']},
    'behind': ['old_hind', 'old_fore', 'tail'],
    'fill': {'tail': [(27, 57), (33, 55), (33, 63), (28, 63)]},
    'skin': {'hind': [(28, 64), (31, 54), (41, 50), (52, 48), (52, 80), (47, 84), (36, 80), (30, 72)], 'fore': [(82, 70), (98, 68), (105, 82), (98, 87), (83, 88)]},
    'flesh': [(29, 66), (31, 54), (41, 50), (50, 49), (92, 48), (116, 50), (124, 60), (122, 74), (108, 83), (104, 87), (84, 88), (66, 87), (54, 84), (46, 84), (35, 78)],
    'copies': {'hind_far': 'hind', 'fore_far': 'fore'},
    'far': [(6, 2, 8), (28, 20, 28), (44, 36, 40), (58, 48, 50), (78, 66, 64)], 'dyed': True, 'bright': 165, 'dim': 0.8, 'hoof': {'hind': 114, 'fore': 117}, 'line': 0x0A040CFF,
    'legs': {
        'hind': ([(36, 56), (42, 80), (27, 97), (24.5, 115), (32, 126)], (36, 56), (37, 126), 0.0),
        'fore': ([(93, 56), (91, 84), (89, 104), (88, 118), (97.5, 128)], (93, 56), (97, 128), 0.25),
        'hind_far': ([(36, 56), (42, 80), (27, 97), (24.5, 115), (32, 126)], (41, 55.4), (43, 123.6), 0.5),
        'fore_far': ([(93, 56), (91, 84), (89, 104), (88, 118), (97.5, 128)], (99, 55.4), (104.5, 125.4), 0.75),
    },
    'root': (6, 30), 'soft': 8, 'buttock': 58, 'slide': 0.09, 'carry': 0.58, 'sink': 0, 'roll': 34, 'curl': 62, 'reach': 10, 'lift': (9, 7), 'fold': 74,
    'back': (36, 93), 'neck': ((104, 66), (120, 52)), 'nod': 3.6, 'skull': (132, 54), 'rigid': [(94, 0, 167, 45), (122, 44, 167, 72)], 'loop': (118, 126, 66, 74),
    'seat': (65, 48), 'strap': (76, 58), 'beard': (79, 92, 1.6), 'bit': (131, 60),
    'tail': [(28.5, 57.5), (24.5, 62), (22, 67)],
    'sway': [(0, 5, 0.1, 5, 0.2), (0, 6, 0.2, 9, 0.35)],
}

# ---- The stag ----

STAG = {
    'dots': True, 'scale': 1.0, 'room': (6, 0),
    'cut': {
        'tail': [(30, 83), (24, 84), (18, 88), (17, 94), (20, 95), (23, 94), (25, 92), (28, 89)],
        'hind': [(20, 97), (23, 95), (26, 91), (31, 86), (42, 85), (42, 98), (43, 104), (42, 109), (39, 114), (35, 118), (31, 121), (27, 125), (24, 129), (22, 133), (21, 139), (20, 146), (20, 152), (22, 156), (24, 160), (24, 162), (19, 162), (17, 158), (15, 155), (15, 151), (16, 146), (17, 140), (17, 124), (18, 121), (22, 118), (24, 113), (25, 109), (24, 106), (22, 103), (21, 100)],
        'fore': [(78, 107), (81, 101), (86, 101), (89, 107), (87, 111), (85, 115), (84, 120), (84, 134), (83, 137), (83, 152), (85, 156), (88, 160), (88, 162), (82, 162), (80, 158), (78, 157), (78, 154), (79, 150), (79, 136), (78, 132), (77, 124), (76, 116), (76, 111)],
        'old_hind': [(44, 109), (50, 111), (47, 117), (42, 122), (39, 127), (39, 135), (41, 143), (44, 150), (48, 156), (48, 158), (41, 158), (38, 152), (37, 144), (34, 136), (32, 129), (30, 124), (34, 119), (38, 116)],
        'old_fore': [(87, 113), (96, 110), (94, 118), (92, 128), (92, 140), (91, 148), (93, 153), (96, 158), (96, 159), (90, 159), (88, 155), (86, 152), (87, 146), (87, 134), (86, 126), (85, 119)],
        'stirrup': [(62, 105), (65, 101), (68, 101), (70, 105), (70, 110), (62, 110)],
        'saddle': [(42, 98), (43, 90), (45, 83), (47, 81), (51, 81), (51, 77), (54, 76), (57, 79), (60, 82), (68, 81), (71, 78), (72, 74), (76, 74), (76, 77), (77, 80), (77, 98), (75, 100), (69, 100), (69, 102), (65, 102), (65, 100), (57, 100), (50, 98)],
    },
    'without': {'hind': ['tail', 'saddle'], 'old_hind': ['hind'], 'old_fore': ['fore'], 'fore': ['saddle', 'stirrup'], 'saddle': ['stirrup']},
    'behind': ['old_hind', 'old_fore', 'tail'],
    'fill': {'tail': [(25, 88), (31, 86), (31, 95), (25, 95)]},
    'skin': {'hind': [(26, 93), (30, 84), (46, 80), (46, 106), (40, 109), (30, 104)], 'fore': [(75, 92), (90, 90), (97, 100), (92, 108), (76, 111)]},
    'flesh': [(27, 95), (30, 84), (46, 81), (76, 82), (92, 82), (98, 68), (104, 70), (109, 84), (107, 96), (98, 105), (88, 110), (74, 111), (58, 111), (44, 106), (32, 104)],
    'copies': {'hind_far': 'hind', 'fore_far': 'fore'},
    'far': [(6, 0, 6), (28, 14, 18), (42, 24, 24), (56, 34, 30), (76, 48, 38)], 'dyed': True, 'bright': 130, 'dim': 0.8, 'hoof': {'hind': 157, 'fore': 157}, 'line': 0x0E0609FF,
    'legs': {
        'hind': ([(33, 90), (38, 110), (20.5, 125), (18, 152), (24, 162)], (33, 90), (30, 162), 0.0),
        'fore': ([(86, 84), (83, 108), (82, 132), (81, 153), (88, 162)], (86, 84), (87.5, 162), 0.25),
        'hind_far': ([(33, 90), (38, 110), (20.5, 125), (18, 152), (24, 162)], (38, 89.4), (36, 159.6), 0.5),
        'fore_far': ([(86, 84), (83, 108), (82, 132), (81, 153), (88, 162)], (92, 83.4), (95, 159.6), 0.75),
    },
    'root': (6, 28), 'soft': 8, 'buttock': 94, 'slide': 0.09, 'carry': 0.58, 'sink': 0, 'roll': 34, 'curl': 64, 'reach': 10, 'lift': (10, 8), 'fold': 78,
    'back': (33, 84), 'neck': ((90, 86), (102, 68)), 'nod': 3.0, 'skull': (108, 66), 'rigid': [(76, 0, 159, 62), (100, 58, 159, 74)], 'loop': (104, 110, 78, 86),
    'seat': (54, 87), 'strap': (66.5, 90), 'bit': (90, 88),
    'tail': [(28, 86.5), (23, 90), (20.5, 95)],
    'sway': [(0, 4, 0.1, 4, 0.2), (0, 5, 0.2, 8, 0.35)],
}


# ---- The warhorse ----

# In armour (29.12.2026): the plates are stiff and go by whole pixels, each lame
# of the neck by itself, and the legs come out from under the cloth.
WAR = {
    'dots': True, 'scale': 1.0, 'under': 6, 'set': True, 'loose': 4,
    'cut': {
        'tail': (48, '31-31 30-31 29-30 27-30 26-30 26-29 25-29 24-28 24-28 24-28 23-27 23-27 23-27 23-27 23-27 23-26 22-26 22-26 22-26 21-26 21-26 21-26 21-26 20-26 20-25 20-24 20-24 20-26 '
                     '20-31 20-31 21-31 21-31 21-31 21-31 20-31 20-30 20-30 19-30 19-30 19-19+21-28 19-19+21-28 18-19+21-27 21-26 21-25 18-25 18-25 18-25 18-25 18-25 18-25 18-24 18-24 17-24 18-24 18-24 18-24 18-23 18-23 18-22 19-22 19-19+21-22 21-21'),
        'hind': (75, '34-49 32-48 32-47 32-46 32-46 32-45 32-44 32-43 31-42 31-41 31-40 31-40 29-39 29-39 28-38 27-37 26-36 26-35 26-35 26-34 26-34 26-33 26-33 25-33 25-32 25-32 25-32 25-32 26-32 25-32 25-32 24-32 24-32 23-32 22-32 '
                     '23-33 22-33 22-33 22-34 22-34 22-35 22-36 23-36 23-36 24-36 27-37 27-37 28-37'),
        'fore': (89, '90-99 90-98 90-98 90-97 90-97 90-97 90-97 90-97 90-97 90-97 90-97 90-97 90-97 90-96 90-96 90-95 89-95 88-95 88-95 88-95 87-95 87-95 86-95 86-95 85-96 86-96 86-96 85-97 85-98 85-99 85-99 86-100 87-100 87-101 90-101 91-101 92-101'),
        'old_hind': [(48, 75), (55, 75), (56, 82), (52, 90), (48, 97), (48, 104), (50, 108), (55, 116), (56, 120), (45, 120), (38, 116), (38, 109), (39, 86), (43, 81)],
        'old_fore': [(98, 90), (106, 90), (106, 105), (108, 111), (113, 119), (113, 122), (102, 122), (96, 119), (96, 104)],
        'croup': (41, '44-55 41-57 39-57 37-57 35-56 34-56 33-55 32-55 32-55 31-55 31-55 31-54 30-54 30-54 29-54 29-54 29-54 28-54 28-54 28-54 28-54 28-55 27-55 27-55 27-55 27-55 27-54 27-52 27-51 27-50 27-48 26-45 25-42 25-39 27-33'),
        'front': (39, '90-90 89-90 89-90 89-91 89-92 89-93 89-93 89-95 88-98 87-98 87-99 87-100 87-102 86-103 86-105 86-106 86-106 85-103 85-103 85-105 85-116 84-116 84-116 84-116 84-117 85-117 85-117 85-118 85-118 85-118 85-118 85-118 85-118 85-118 85-117 85-117 85-116 85-116 85-116 '
                      '85-117 85-118 85-118 85-117 84-114 84-114 84-114 84-114 84-114 89-114 90-109+112-113 100-108'),
        'lame_1': (31, '92-95 91-95 92-95 93-95 92-95 91-96 90-96 89-97 91-98 91-98 91-101 92-101 92-101 94-100 94-99 94-98'),
        'lame_2': (26, '95-97 94-98 95-99 96-99 96-100 96-100 96-100 96-101 96-102 96-103 97-103 97-103 98-103 99-103 99-103'),
        'lame_3': (22, '99-102 98-104 99-105 100-105 100-105 99-105 100-106 100-106 101-106 101-107 101-107 102-107 103-108 104-107 104-106'),
        'lame_4': (18, '104-105 103-107 104-109 105-111 105-111 105-111 106-111 106-111 106-111 106-112 107-113 107-113 107-112 108-111 108-110'),
        'lame_5': (13, '114-117 114-118 108-110+115-119 108-111+116-120 109-112+116-120 110-120 110-121 110-120 112-120 112-119 112-119 112-119 112-119 112-118 113-116 114-114'),
        'reins': (46, '127-129 126-128 125-131 124-130 123-130 122-129 121-128 116-128 116-127 119-126 104-124 104-122 106-118'),
        'stirrup': (52, '76-78 76-78 76-78 76-78 76-78 76-78 76-78 76-78 76-78 76-78 76-78 76-78 76-78 76-78 76-78 76-78 76-78 76-78 76-78 76-78 76-78 76-78 75-79 74-75+79-80 74-75+79-80 73-75+79-81 73-75+79-81 73-75+79-81 73-75+79-80 73-80 73-80 74-79'),
        'saddle': [(55, 48), (57, 45), (58, 43), (60, 42), (60, 37), (66, 37), (70, 42), (77, 42), (81, 39), (82, 35), (84, 33), (87, 33), (87, 38), (88, 39), (88, 46), (86, 48), (86, 51), (84, 57), (83, 62), (84, 64), (84, 81), (67, 81), (66, 80), (56, 80), (56, 63), (55, 60)],
    },
    'without': {'hind': ['tail'], 'old_hind': ['hind', 'saddle'], 'old_fore': ['fore'], 'front': ['lame_1'], 'saddle': ['stirrup', 'croup', 'front']},
    'behind': ['old_hind', 'old_fore', 'tail'],
    'over': ['croup', 'front', 'lame_1', 'lame_2', 'lame_3', 'lame_4', 'lame_5', 'reins', 'saddle', 'stirrup'],
    'stiff': {
        'croup': {'at': (40, 60)}, 'front': {'at': (100, 70), 'lean': (80, 86, 1.0, 1, 0.45)},
        'lame_1': {'at': (96, 40)}, 'lame_2': {'at': (99, 34)}, 'lame_3': {'at': (103, 29)}, 'lame_4': {'at': (109, 25)}, 'lame_5': {'at': (116, 21)},
        'saddle': {}, 'stirrup': {'lean': (52, 74, 2.0, 2, 0.4)},
    },
    'filled': 24,
    'fill': {
        'tail': [(27, 50), (33, 48), (38, 56), (34, 72), (28, 76), (24, 76), (24, 71), (26, 62)],
        'hind': [[(29, 58), (54, 54), (54, 68), (50, 76), (29, 76)], [(28, 70), (33, 70), (33, 88), (30, 86), (28, 80)]], 'fore': [(88, 66), (101, 66), (99, 90), (90, 90)],
        'saddle': [(72, 52), (82, 52), (82, 81), (72, 81)],
    },
    # The trim and the plate go on under the rein.
    'under_it': {'front': [(104, 56, '...yw', 'pqdsmwrr', '..dpsYYWrook')]},
    'ink': {'y': (217, 164, 80), 'w': (186, 134, 65), 'r': (157, 106, 55), 'o': (133, 89, 44), 'k': (105, 65, 38), 'p': (80, 87, 101), 'q': (92, 98, 115), 's': (100, 109, 123), 'm': (67, 74, 89), 'd': (42, 53, 69), 'Y': (33, 40, 57), 'W': (36, 37, 48)},
    'skin': {},
    'flesh': [(33, 54), (46, 46), (62, 48), (88, 46), (93, 40), (98, 32), (104, 26), (112, 22), (119, 21), (119, 50), (114, 56), (112, 60), (110, 76), (104, 84), (86, 84), (84, 78), (60, 78), (56, 78), (51, 77), (44, 75), (34, 72)],
    'backed': (['lame_1', 'lame_2', 'lame_3', 'lame_4', 'lame_5'], (16, 17, 27)),
    'paint': [([(103, 56), (114, 55), (114, 64), (103, 64)], (42, 14, 26))],
    'copies': {'hind_far': 'hind', 'fore_far': 'fore'},
    'far': [(1, 2, 9), (14, 6, 14), (28, 12, 20), (42, 17, 25), (62, 26, 28)], 'dim': 0.62, 'hoof': {'hind': 100, 'fore': 96}, 'line': 0x010209FF,
    'legs': {
        'hind': ([(38, 54), (45, 75), (30, 97), (28.5, 111), (36.5, 122.5)], (38, 54), (39.5, 122.5), 0.0),
        'fore': ([(95, 50), (94, 78), (94, 99), (91.5, 112), (100.5, 125.5)], (95, 50), (100.5, 125.5), 0.25),
        'hind_far': ([(38, 54), (45, 75), (30, 97), (28.5, 111), (36.5, 122.5)], (43, 53.4), (45.5, 119.5), 0.5),
        'fore_far': ([(95, 50), (94, 78), (94, 99), (91.5, 112), (100.5, 125.5)], (101, 49.4), (107.5, 122.5), 0.75),
    },
    # It lifts its forelegs high and carries its neck calmly.
    'root': (0, 28), 'soft': 6, 'slide': 0.09, 'carry': 0.6, 'sink': 0, 'roll': 34, 'curl': 62, 'reach': 9, 'lift': (11, 7.5), 'fold': 80,
    'back': (38, 95), 'neck': ((97, 57), (119, 27)), 'nod': 0.8, 'steady': 0.7, 'skull': (130, 32), 'rigid': [(119, 0, 160, 58)], 'slack': (106, 129, (100, 70)),
    'seat': (65, 49),
    'tail': [(29, 50), (24.5, 60), (22.5, 72), (22.5, 88), (21, 107)],
    'sway': [(8, 4, 0.10, 0, 0), (5, 7, 0.18, 2, 0.2), (2, 10, 0.27, 3, 0.3), (1, 13, 0.36, 4, 0.42)],
}

# ---- The packhorse ----

PACK = {
    'dots': True, 'scale': 1.0, 'under': 9, 'set': True, 'loose': 4,
    'cut': {
        'tail': (49, '30-33 29-32 28-32 26-31 25-31 25-30 25-30 25-30 24-29 24-28 24-28 23-28 23-27 23-27 22-27 22-28 22-28 22-28 21-28 21-28 21-28 21-28 21-28 21-28 21-29 21-30 21-31 22-31 22-31 22-32 22-32 22-32 22-32 22-32 22-33 22-32 22-32 21-32 21-32 '
                     '21-32 20-32 20-32 20-32 20-32 21-31 21-30 21-29 21-29 21-29 21-29 21-29 20-29 20-29 20-30 20-30 21-30 22-29 22-29 22-28 22-27 21-27 20-27 20-27'),
        'hind': [[(28, 62), (31, 54), (36, 50), (56, 50), (56, 66), (53, 76), (52, 79), (40, 82), (33, 78), (29, 76), (28, 70)],
                 (74, '30-53 31-53 31-53 32-53 33-52 33-52 33-52 33-51 32-51 33-50 33-49 33-48 33-47 33-47 33-47 33-46 33-45 33-44 33-43 32-43 31-42 30-42 30-41 30-40 30-40 30-39 30-38 30-38 30-38 31-38 31-37 '
                      '29-36 29-36 28-36 28-36 28-36 28-36 27-36 27-36 26-37 27-37 26-37 26-38 26-38 26-38 26-39 25-39 26-40 26-41 27-41 27-42 29-42 30-42 31-42 32-42')],
        'fore': [[(95, 88), (95, 70), (99, 64), (104, 67), (110, 73), (112, 80), (109, 84), (108, 89)],
                 (86, '95-108 95-109 95-109 95-108 95-107 95-107 95-107 95-107 95-107 95-107 95-106 96-106 96-105 96-105 96-105 96-105 96-105 96-105 96-105 97-105 97-104 96-104 96-104 95-104 95-104 95-104 94-104 93-104 93-104 93-104 93-104 93-104 93-105 '
                      '92-105 92-105 92-107 92-107 93-108 93-107 93-107 93-109 94-94+97-109 97-110 98-110 99-110')],
        'old_hind': [(52, 81), (62, 82), (63, 86), (58, 95), (54, 101), (54, 109), (57, 115), (61, 121), (63, 126), (50, 126), (42, 123), (42, 100), (44, 88)],
        'old_fore': [(107, 88), (111, 85), (119, 84), (119, 92), (117, 100), (116, 111), (119, 118), (122, 124), (122, 128), (110, 128), (104, 120), (104, 104)],
        'mane': (19, '124-128 121-128 118-128 116-128 114-128 112-127 110-126 109-126 108-126 107-125 106-125 105-125 103-125 102-125 101-124 101-123 100-123 99-123 98-122 98-122 98-119 98-116 98-116 98-116 98-116 98-116 98-113 98-113 100-113 100-113 106-107'),
        'reins': (53, '137-139 136-139 135-138 125-138 132-137 131-137 129-134 118-132 118-129'),
        'bell_1': (53, '97-100 97-100 97-100'),
        'bell_2': (56, '101-104 101-104 101-104 101-104'),
        'bell_3': (62, '107-110 107-110 107-110'),
        'bell_4': (67, '113-116 113-117 113-116'),
        'bell_5': (70, '120-123 120-123 120-123'),
        'bell_6': (65, '125-125 125-125 125-126 125-126 125-126 125-125'),
        'rope': (50, '40-45 39-45 38-46 38-47 37-47 37-47 36-47 36-47 36-47 35-48 35-48 35-48 35-48 35-48 35-48 35-48 35-48 35-48 36-48 36-48 37-48 37-48 37-48 38-47 38-47 39-46'),
        'herbs': (58, '58-70 56-70 57-71 57-71 56-71 56-71 55-71 54-71 54-71 57-71 57-71 56-70 56-70 59-69 59-64 62-63'),
        'stirrup': (52, '83-85 83-85 83-85 83-85 83-85 83-85 83-85 83-85 83-85 83-85 83-85 83-85 83-85 83-85 83-85 83-85 83-85 83-85 83-85 83-85 83-85 83-85 83-85 83-85 82-86 82-87 81-87 82-87 81-82+86-88 80-81+86-88 80-81+86-88 80-81+86-88 80-88 80-88 81-87'),
        'saddle': (26, '57-62 50-64 49-70 47-71 45-72 44-73 42-74 41-74+92-94 40-75+91-95 39-75+90-94 39-75+89-93 38-75+89-93 39-75+89-95 39-75+88-97 39-77+87-97 39-77+84-97 39-97 39-97 39-97 41-97 41-95 42-95 41-95 41-95 46-95 46-95 47-95 48-95 48-95 48-95 48-95 48-95 48-95 '
                       '49-95 49-95 49-95 49-95 49-95 49-95 49-95 49-95 49-95 49-95 56-95 56-95 59-92 59-64+70-88'),
    },
    'without': {'hind': ['tail', 'saddle', 'rope'], 'old_hind': ['hind'], 'old_fore': ['fore'], 'saddle': ['stirrup', 'rope', 'herbs', 'mane'], 'fore': ['saddle', 'stirrup']},
    'behind': ['old_hind', 'old_fore', 'tail'],
    'over': ['bell_1', 'bell_2', 'bell_3', 'bell_4', 'bell_5', 'bell_6', 'mane', 'reins', 'saddle', 'rope', 'herbs', 'stirrup'],
    'stiff': {
        # Each bell swings by a pixel, one after another; the last is on the
        # edge of the breast and stays by it.
        'bell_1': {'at': (99, 53), 'lean': (52, 53, 1.0, 2, 0.42)}, 'bell_2': {'at': (102, 56), 'lean': (55, 56, 1.0, 2, 0.39)}, 'bell_3': {'at': (109, 62), 'lean': (61, 62, 1.0, 2, 0.36)},
        'bell_4': {'at': (115, 67), 'lean': (66, 67, 1.0, 2, 0.33)}, 'bell_5': {'at': (121, 70), 'lean': (69, 70, 1.0, 2, 0.30)}, 'bell_6': {'at': (125, 66)},
        'saddle': {}, 'rope': {'lean': (58, 66, 1.0, 2, 0.45)}, 'herbs': {'lean': (58, 66, 1.0, 2, 0.5)}, 'stirrup': {'lean': (52, 76, 2.0, 2, 0.4)},
    },
    'filled': 24, 'shade': {'tail': (66, 40, 38)},
    # The lock at the tip of its tail is an open ring of single pixels in the
    # drawing; full of hair it keeps its shape as the tail sways.
    'ink': {'n': (161, 130, 104), 'o': (140, 110, 89)},
    'under_it': {'tail': [(21, 100, 'n', 'n', 'oo', '.o', '.o')]},
    'fill': {
        'tail': [(29, 50), (36, 48), (37, 55), (33, 64), (29, 74), (28, 62)],
        'hind': [(32, 54), (40, 46), (56, 46), (56, 78), (36, 78)], 'saddle': [[(80, 52), (89, 52), (89, 72), (80, 72)], [(54, 57), (74, 57), (74, 71), (54, 71)]],
    },
    'skin': {'hind': [(30, 57), (32, 52), (37, 48), (56, 46), (56, 78), (50, 80), (42, 76), (36, 68), (32, 61)], 'fore': [(94, 60), (112, 60), (114, 80), (94, 80)]},
    'flesh': [(33, 58), (37, 50), (56, 46), (98, 44), (124, 22), (132, 24), (125, 56), (124, 74), (119, 83), (112, 86), (104, 88), (94, 88), (74, 87), (62, 82), (50, 80), (42, 76), (36, 68)],
    'paint': [([(94, 81), (112, 81), (112, 82), (94, 82)], (136, 79, 45)), ([(94, 83), (112, 83), (112, 84), (94, 84)], (106, 60, 41)), ([(94, 85), (111, 85), (111, 86), (94, 86)], (84, 47, 36)), ([(94, 87), (110, 87), (110, 88), (94, 88)], (64, 35, 35))],
    'copies': {'hind_far': 'hind', 'fore_far': 'fore'},
    'far': [(7, 2, 2), (52, 28, 30), (68, 38, 36), (88, 50, 38), (112, 66, 44)], 'bright': 175, 'dim': (0.74, 0.67, 0.64), 'hoof': {'hind': 105, 'fore': 105}, 'line': 0x050404FF,
    'legs': {
        'hind': ([(44, 58), (50, 80), (35, 99), (31.5, 114), (41.5, 128.5)], (44, 58), (44.5, 128.5), 0.0),
        'fore': ([(102, 50), (102, 82), (101, 102), (98.5, 116), (109.5, 130.5)], (102, 50), (108.5, 130.5), 0.25),
        'hind_far': ([(44, 58), (50, 80), (35, 99), (31.5, 114), (41.5, 128.5)], (49, 57.4), (50.5, 125.5), 0.5),
        'fore_far': ([(102, 50), (102, 82), (101, 102), (98.5, 116), (109.5, 130.5)], (108, 49.4), (115.5, 127.5), 0.75),
    },
    # It steps low and heavily, and nods the most of the three.
    'root': (0, 28), 'upper': (12, 38), 'soft': 7, 'slide': 0.09, 'carry': 0.62, 'sink': 0, 'roll': 34, 'curl': 56, 'reach': 9, 'lift': (6, 5.5), 'fold': 56,
    'heave': (1.4, 1.2, 1.0),
    'back': (44, 102), 'neck': ((106, 60), (130, 26)), 'nod': 1.0, 'steady': 0.6, 'skull': (140, 38), 'rigid': [(129, 0, 168, 64)], 'slack': (124, 136, (124, 59)), 'crest': ((97, 38), (129, 18), 24),
    'seat': (74, 48),
    'tail': [(31, 51), (26, 60), (24.5, 74), (25.5, 90), (24.5, 109)],
    'sway': [(8, 4, 0.10, 0, 0), (5, 7, 0.18, 2, 0.2), (2, 10, 0.27, 3, 0.3), (1, 13, 0.36, 4, 0.42)],
}

# ---- The horse for all ----

ALL = {
    'dots': True, 'scale': 1.0, 'under': 7, 'set': True, 'loose': 4, 'drop': [(24, 116)],
    'cut': {
        'tail': (49, '30-33 28-33 27-32 26-31 25-31 25-30 24-30 24-29 23-29 23-29 22-28 22-27 22-27 22-27 22-27 21-28 21-28 21-28 21-28 21-28 21-29 21-29 21-29 21-29 21-29 21-29 21-29 21-29 21-30 21-30 21-30 21-30 21-30 21-30 21-30 21-30 21-29 21-29 '
                     '21-28 21-28 21-27 21-26 21-25 20-25 20-25 20-25 20-25 20-25 20-25 20-25 19-25 19-25 19-25 19-25 18-25 18-24 18-20+22-23 17-19+22-22 17-18'),
        'hind': [[(28, 62), (30, 55), (35, 50), (54, 50), (54, 64), (50, 74), (40, 80), (31, 77), (29, 74), (28, 68)],
                 (72, '30-50 30-50 30-50 30-49 30-49 31-48 31-47 31-47 31-46 31-45 31-44 31-43 31-42 30-41 30-40 29-39 29-38 28-38 27-37 26-36 26-35 26-35 26-34 26-34 26-34 26-33 26-33 26-32 26-32 26-32 26-32 26-32 26-32 26-32 26-32 25-32 25-32 25-32 24-32 '
                      '24-32 24-32 24-33 24-33 24-34 28-35 27-36 27-36 27-36 27-37 28-37')],
        'fore': [[(89, 86), (90, 66), (94, 60), (99, 66), (102, 73), (102, 77), (100, 82), (99, 87)],
                 (83, '89-99 89-99 89-99 89-99 89-99 89-98 89-98 90-98 90-97 90-97 90-96 90-96 90-96 90-96 90-96 89-96 89-96 89-96 90-96 90-95 90-95 90-95 89-95 89-94 89-94 89-94 88-94 88-94 87-94 87-94 86-95 86-95 86-95 86-96 86-97 86-98 87-98 89-98 89-99 89-100 91-100 92-99')],
        'old_hind': [(49, 75), (57, 75), (57, 79), (52, 88), (48, 95), (47, 104), (50, 110), (54, 115), (55, 120), (46, 120), (39, 116), (39, 88), (43, 82)],
        'old_fore': [[(100, 81), (108, 80), (108, 86), (106, 92), (105, 106), (107, 113), (111, 118), (111, 121), (102, 121), (96, 115), (96, 98)], (80, '101-108')],
        'mane': (17, '118-119 115-119 113-119 110-119 109-118 107-117 105-117 103-117 102-117 101-117 100-116 99-116 98-116 97-115 96-114 95-114 94-113 93-112 92-111 91-111 90-109 89-109 89-108 89-107 89-106 89-105 90-102 90-102 90-101 90-100 93-99 93-99'),
        'plate': (55, '95-98 95-100 95-102 93-103 93-113 94-114 95-114 96-114 97-114 98-114 99-114 100-114 101-114 101-114 102-114 102-114 102-114 103-114 103-113 104-113 104-112 104-112 105-111 106-110 104-109'),
        'reins': (47, '127-131 126-131 125-130 124-130 122-129 121-128 114-127 114-126 121-124 104-123 104-121 104-118'),
        'strap': (63, '41-44 41-43 40-43 40-43 40-43 40-43 39-42 39-42 39-42 38-42 38-41 38-41 38-41 38-41 38-40 39-39'),
        'girth_end': (73, '56-60 57-61 57-61 57-61 58-62 58-62 59-63 60-63 60-64 61-64 62-64 63-63'),
        'stirrup': (52, '76-78 76-78 76-78 76-78 76-78 76-78 76-78 76-78 76-78 76-78 76-78 76-78 76-78 76-78 76-78 76-78 76-78 76-78 76-78 76-78 76-78 76-78 75-79 74-80 74-80 73-75+79-81 73-75+79-81 73-75+79-81 73-75+79-81 73-81 73-81 74-79'),
        'saddle': (32, '40-41 39-42 39-42+84-86 40-42+56-62+83-87 40-43+53-64+82-86 41-43+52-65+82-85 41-44+50-66+82-86 42-44+50-66+82-88 42-45+47-67+81-88 43-68+79-88 43-70+76-88 40-89 40-89 39-89 44-89 43-89 42-89 41-89 43-89 42-89 42-89 42-89 42-89 42-89 41-89 36-89 33-89 30-89 '
                       '28-89 28-38+41-44+48-89 28-34+41-44+50-89 28-31+51-89 51-89 51-89 51-89 51-89 51-89 51-89 51-89 51-89 51-89 64-89'),
    },
    'without': {'hind': ['tail', 'saddle', 'strap'], 'old_hind': ['hind', 'girth_end'], 'old_fore': ['fore', 'plate'], 'saddle': ['stirrup', 'mane', 'strap', 'girth_end', 'tail'], 'fore': ['saddle', 'stirrup', 'plate']},
    'behind': ['old_hind', 'old_fore', 'tail'],
    'over': ['plate', 'mane', 'reins', 'girth_end', 'saddle', 'strap', 'stirrup'],
    'stiff': {'plate': {'at': (102, 66)}, 'saddle': {}, 'strap': {'lean': (66, 74, 1.0, 2, 0.45)}, 'girth_end': {'lean': (74, 82, 1.0, 2, 0.5)}, 'stirrup': {'lean': (52, 74, 2.0, 2, 0.4)}},
    'filled': 24, 'shade': {'tail': (48, 50, 60)},
    # The haunch under the hanging strap: from the light on one muscle down to
    # the furrow before the next.
    'ink': {'d': (236, 214, 138), 'e': (230, 197, 125), 'f': (233, 192, 124), 'g': (214, 171, 111), 'h': (206, 161, 104), 'i': (197, 152, 98), 'j': (187, 141, 92), 'k': (169, 124, 81), 'l': (160, 117, 77), 'm': (140, 97, 64)},
    'under_it': {'hind': [(38, 62, '...ikll', '...ikll', '...ikl', '..egil', '..egik', '..egik', '.degik', '.degi', '.egik', '.fgik', 'fgijh', 'ghikj', 'iijkj', 'hhjj', 'hijk', 'hjk', '.j')]},
    'fill': {
        'tail': [(29, 50), (36, 48), (36, 55), (32, 63), (28, 72), (27, 60)],
        'hind': [(31, 54), (38, 48), (54, 48), (54, 74), (44, 80), (33, 80)], 'saddle': [(74, 52), (81, 52), (81, 73), (74, 73)]
    },
    'skin': {'hind': [(29, 57), (31, 52), (36, 48), (54, 46), (54, 72), (48, 76), (42, 74), (36, 66), (31, 60)], 'fore': [(89, 56), (104, 56), (106, 76), (89, 76)]},
    'flesh': [(33, 56), (36, 48), (54, 46), (92, 44), (112, 24), (120, 26), (116, 54), (112, 60), (110, 74), (104, 80), (97, 82), (89, 82), (66, 80), (54, 76), (48, 76), (42, 74), (36, 66)],
    'paint': [([(99, 53), (114, 52), (114, 62), (106, 62)], (140, 97, 64)), ([(89, 77), (106, 77), (106, 78), (89, 78)], (169, 124, 81)), ([(89, 79), (105, 79), (105, 80), (89, 80)], (124, 83, 56)), ([(89, 81), (104, 81), (104, 82), (89, 82)], (85, 54, 37))],
    'copies': {'hind_far': 'hind', 'fore_far': 'fore'},
    'far': [(26, 10, 6), (62, 36, 28), (80, 50, 36), (104, 70, 48), (136, 98, 66)], 'dyed': True, 'bright': 205, 'dim': (0.66, 0.69, 0.75), 'hoof': {'hind': 104, 'fore': 106}, 'line': 0x0D0A12FF,
    'legs': {
        'hind': ([(39, 55), (45, 75), (31, 95), (28.5, 110), (36.5, 121.5)], (39, 55), (40.5, 121.5), 0.0),
        'fore': ([(95, 48), (94.5, 78), (93, 98), (91, 111), (99.5, 124.5)], (95, 48), (99.5, 124.5), 0.25),
        'hind_far': ([(39, 55), (45, 75), (31, 95), (28.5, 110), (36.5, 121.5)], (44, 54.4), (46.5, 118.5), 0.5),
        'fore_far': ([(95, 48), (94.5, 78), (93, 98), (91, 111), (99.5, 124.5)], (101, 47.4), (106.5, 121.5), 0.75),
    },
    # It steps lightly and reaches far ahead.
    'root': (0, 28), 'upper': (12, 36), 'soft': 7, 'slide': 0.09, 'carry': 0.6, 'sink': 0, 'roll': 34, 'curl': 58, 'reach': 12, 'lift': (8, 7), 'fold': 68,
    'back': (39, 95), 'neck': ((98, 58), (120, 24)), 'nod': 0.8, 'steady': 0.7, 'skull': (130, 32), 'rigid': [(119, 0, 160, 58)], 'slack': (113, 129, (102, 66)), 'crest': ((89, 37), (120, 17), 24),
    'seat': (67, 49),
    'tail': [(30, 51), (25.5, 61), (24, 74), (23.5, 90), (21, 105)],
    'sway': [(8, 4, 0.10, 0, 0), (5, 7, 0.18, 2, 0.2), (2, 10, 0.27, 3, 0.3), (1, 13, 0.36, 4, 0.42)],
}


# How many pictures each has in a stride: a small one steps quicker.
PLANS = {'sabertooth': (SABERTOOTH, 20), 'bison': (BISON, 24), 'reindeer': (REINDEER, 24), 'stag': (STAG, 24), 'horse': (HORSE, 24), 'companion-horse': (GREY, 24), 'steed': (STEED, 24), 'pony': (PONY, 20), 'war': (WAR, 24), 'pack': (PACK, 24), 'all': (ALL, 24)}


def frames(name, image):
    """The pictures of a mount's stride, where the saddle is in each, the room
    they have beside the drawing, on the left and on the right, and where the
    riders' reins meet its own in each (or None)."""
    plan, count = PLANS[name]
    animal = Animal(image, plan)
    # The road goes back at one speed in the scene; the hooves with it.
    plan['travel'] = PATH_SPEED / plan['scale'] * plan['carry'] * count / 24
    drawn = [(harnessed if 'over' in plan else gait)(animal, frame, count) for frame in range(count)]
    x, y = (round(place * plan['scale']) for place in plan['seat'])
    room = plan.get('room', (0, 0))
    bits = [[bit[0] + room[0], bit[1]] for _, _, bit in drawn] if 'bit' in plan else None
    return [unpacked(picture.astype(np.uint32)) for picture, _, _ in drawn], [(x + room[0], y + down) for _, down, _ in drawn], room, bits


def falls(name, pictures):
    """Where each hoof of a horse in harness comes down on the road in the
    pictures of its stride: which picture, the column of its middle and its
    lowest row (data/animations.json, `hooves`; the older mounts have theirs
    set by hand, so nothing is said of them)."""
    plan, count = PLANS[name]
    out = []
    if 'over' not in plan:
        return out
    for points, _, middle, moment in plan['legs'].values():
        toe = (middle[0] + plan['travel'] / 2) * plan['scale'] + plan.get('room', (0, 0))[0]
        row = math.floor(middle[1] * plan['scale'])
        picture = round(moment * count) % count
        there = np.nonzero(np.array(pictures[picture])[row, max(0, math.floor(toe) - 14):math.floor(toe) + 3, 3])[0]
        out.append([picture, round(max(0, math.floor(toe) - 14) + float(there.min() + there.max()) / 2), row])
    return sorted(out)
