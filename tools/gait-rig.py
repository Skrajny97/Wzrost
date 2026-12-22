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


def length(v):
    return math.hypot(v[0], v[1])


def heading(v):
    return math.atan2(v[1], v[0])


def tidy(degrees):
    return (degrees + 180) % 360 - 180


class GaitLeg(Limb):
    """A leg of four bones in its drawing: `points` from the top of the
    shoulder or the hip to the tip of the hoof. `front`: whether it is a
    foreleg. The top bone lies deep in the body and may give a little."""

    def __init__(self, points, front, soft=5, root=10):
        super().__init__(points, soft=soft, root=root)
        self.front = front
        self.bones = [np.array(b, float) - np.array(a, float) for a, b in zip(points, points[1:])]

    def pose(self, turns, at, lead=(0.0, 0.0), stretch=1.0):
        angle = np.radians(np.array(turns, float))[self.bone]
        n = int(self.soft * 2) | 1
        angle = np.convolve(np.pad(angle, n // 2, mode='edge'), np.ones(n) / n, 'valid')
        if self.root:
            angle = angle * smooth(self.at, 0, self.root)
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

    def stand(self, top, toe, foot, fold, lead=(0.0, 0.0)):
        goal, want = np.array(toe, float), np.array(toe, float)
        for _ in range(8):
            turns, give = self.turns(top, want, foot, fold)
            angle, now = self.pose(turns, top, lead, give)
            want = want + (goal - now[-1]) * 0.8
        return angle, now


def hoof(phase, plan, front):
    """A hoof at this phase of its own stride: how far ahead of its middle
    place, how high, how it is turned (its toe down) and how far the knee is
    bent. `carry`: the share of the stride it stands."""
    carry, travel = plan['carry'], plan['travel']
    phase %= 1
    if phase < carry:
        part = phase / carry
        # The fetlock gives under the weight, then the heel comes up.
        sink = -plan['sink'] * math.sin(math.pi * min(1, part / 0.85)) ** 2
        heel = plan['roll'] * float(smooth(np.float64(part), 0.78, 1.04))
        return travel * (0.5 - part), 0.0, sink + heel, 0.0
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
    return ahead, up, foot, fold


def shaded(a, ramp, dim, hoof):
    """A leg on the far side: its coat in the darker colours of `ramp`, its
    greys and blacks, and its hoof (from row `hoof`), `dim` as light."""
    r, g, b, alpha = [(a >> s & 255).astype(float) for s in (24, 16, 8, 0)]
    light = 0.3 * r + 0.59 * g + 0.11 * b
    coat = (r > 1.45 * b + 8) & (np.arange(a.shape[0])[:, None] < hoof)
    steps = np.array(ramp, float)
    pick = np.clip(light / 105 * (len(ramp) - 1), 0, len(ramp) - 1).round().astype(int)
    out = np.where(coat[..., None], steps[pick], np.stack([r, g, b], -1) * dim).round().astype(np.uint32)
    return np.where(a != 0, (out[..., 0] << 24) | (out[..., 1] << 16) | (out[..., 2] << 8) | 255, 0).astype(np.uint32)


class Animal:
    """A drawing cut into its parts by a plan (PLANS)."""

    def __init__(self, image, plan):
        self.plan = plan
        whole = packed(image)
        for x, y in plan.get('drop', ()):
            whole[y, x] = 0
        mask = {name: polygon(points, image.size) & (whole != 0) for name, points in plan['cut'].items()}
        for name, others in plan.get('without', {}).items():
            for other in others:
                mask[name] &= ~mask[other]
        body = (whole != 0) & ~np.any(list(mask.values()), axis=0)
        for piece in pieces(body)[1:]:
            # A great one is the trunk behind the saddle.
            if piece.sum() > 60:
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
        own = grown(own, over & flesh, 30)
        # Where what was filled in is an edge of the body, it has its outline.
        full = np.pad(own != 0, 1)
        inside = full[:-2, 1:-1] & full[2:, 1:-1] & full[1:-1, :-2] & full[1:-1, 2:]
        own = np.where((own != 0) & ~inside & ~body, np.uint32(plan['line']), own).astype(np.uint32)
        self.parts = {'body': Part(own)}
        for name in mask:
            own = np.where(mask[name], whole, 0).astype(np.uint32)
            for into, points in plan.get('fill', {}).items():
                if into == name:
                    own = grown(own, polygon(points, image.size), 12)
            self.parts[name] = Part(own)
        for name, source in plan['copies'].items():
            self.parts[name] = Part(shaded(np.where(mask[source], whole, 0).astype(np.uint32), plan['far'], plan['dim'], plan['hoof']))
        # The picture in the size it has in the game.
        self.size = (round(image.width * plan['scale']), round(image.height * plan['scale']))
        gy, gx = np.mgrid[0:self.size[1], 0:self.size[0]].astype(float)
        self.x, self.y = (gx + 0.5) * image.width / self.size[0], (gy + 0.5) * image.height / self.size[1]

    bent = rig.Beast.bent
    stiff = rig.Beast.stiff
    hung = rig.Beast.hung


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
    'far': [(8, 0, 0), (44, 12, 14), (64, 20, 18), (84, 28, 20), (104, 40, 24)], 'dim': 0.8, 'hoof': 96, 'line': 0x0A0000FF,
    'legs': {
        # The bones in the drawing; where the hip or the shoulder is; where the
        # toe is in the middle of its stand; its moment of the stride.
        'hind': ([(29, 47), (33, 62.5), (24, 77.5), (24, 94), (29, 102.5)], (29, 47), (31.5, 102.8), 0.0),
        'fore': ([(76, 43), (75, 65), (74, 82), (73, 95), (78, 103.5)], (76, 43), (78, 103.8), 0.25),
        'hind_far': ([(29, 47), (33, 62.5), (24, 77.5), (24, 94), (29, 102.5)], (33, 46.4), (35.5, 100.8), 0.5),
        'fore_far': ([(76, 43), (75, 65), (74, 82), (73, 95), (78, 103.5)], (81, 42.4), (83.5, 101.8), 0.75),
    },
    'slide': 0.09, 'carry': 0.6, 'sink': 4, 'roll': 34, 'curl': 58, 'reach': 10, 'lift': (6.5, 5.5), 'fold': 62,
    'neck': ((80, 48), (99, 22)), 'nod': 3.4,
    'seat': (48, 43),
    'tail': [(23, 43), (18.5, 50), (16.6, 60), (16.6, 72), (16, 85)],
}


def gait(animal, frame, count):
    plan, t = animal.plan, frame / count
    # The withers and the croup rise over each leg that stands under them.
    front = -1.0 * math.cos(4 * math.pi * (t - 0.06)) - 0.7 * math.cos(4 * math.pi * (t - 0.18))
    rear = -1.0 * math.cos(4 * math.pi * (t - 0.31)) - 0.7 * math.cos(4 * math.pi * (t - 0.18))
    height = lambda x: rear + (front - rear) * np.clip((np.asarray(x, float) - 30) / 45, -0.2, 1.3)
    down = round(float(height(plan['seat'][0])) * plan['scale'])
    out = {}
    for name, (points, top, middle, moment) in plan['legs'].items():
        front_leg = name.startswith('fore')
        ahead, up, foot, fold = hoof(t - moment, plan, front_leg)
        leg = GaitLeg(points, front_leg, soft=4, root=20 if front_leg else 24)
        # The shoulder blade and the pelvis go a little way with the leg.
        slide = plan['slide'] * ahead
        top = (top[0] + slide, top[1] + float(height(top[0])))
        out[name] = animal.hung(name, leg, *leg.stand(top, (middle[0] + ahead, middle[1] - up), foot, fold, (-slide, 0.0)))

    base, poll = plan['neck']
    axis = np.subtract(poll, base)
    nod = plan['nod'] * math.cos(4 * math.pi * (t - 0.17))

    def body(x, y, swing=0.0):
        dx, dy = np.zeros_like(x), height(x)
        along = ((x - base[0]) * axis[0] + (y - base[1]) * axis[1]) / (axis @ axis)
        w = np.maximum(smooth(along, 0.0, 0.8), smooth(x, base[0] + 6, base[0] + 22)) * smooth(x, base[0] - 8, base[0] + 4)
        hx, hy = turn((x, y), base, nod)
        dx, dy = dx + (hx - x) * w, dy + (hy - y) * w
        # The loop of the reins hangs behind the head's nod.
        loop = smooth(x, 86, 92) * smooth(y, 42, 50)
        dx = dx + loop * 1.0 * math.sin(2 * math.pi * (2 * t - 0.5))
        dy = dy + loop * 0.9 * math.cos(2 * math.pi * (2 * t - 0.62))
        return dx, dy

    def mane(x, y):
        dx, dy = body(x, y)
        # Off the neck by its free edge, later than the nod.
        off = np.clip(((y - base[1]) * axis[0] - (x - base[0]) * axis[1]) / -length(axis) / 14, 0, 1)
        beat = np.sin(2 * np.pi * (2 * t - 0.34 - (y - 20) * 0.012))
        return dx - off * 1.1 * beat, dy - off * 0.9 * beat

    tail = Limb(plan['tail'], soft=6, root=5)
    sway = [8 + 4 * wave(t, 0.10), 5 + 7 * wave(t, 0.18) + 2 * wave(2 * t, 0.2), 2 + 10 * wave(t, 0.27) + 3 * wave(2 * t, 0.3), 1 + 13 * wave(t, 0.36) + 4 * wave(2 * t, 0.42)]
    at = (plan['tail'][0][0], plan['tail'][0][1] + float(height(plan['tail'][0][0])))
    lower = down / plan['scale']
    saddle = lambda x, y: (np.zeros_like(x), np.full(x.shape, lower))
    layers = [out['hind_far'], out['fore_far'], animal.hung('tail', tail, *tail.pose(sway, at)), animal.bent('body', body), out['hind'], out['fore'], animal.bent('mane', mane), animal.bent('saddle', saddle), animal.stiff('stirrup', (0, lower, 5 * math.sin(2 * math.pi * (2 * t - 0.4)), (62.5, 50)))]
    return together(layers), down


PLANS = {'horse': (HORSE, 24)}


def frames(name, image):
    """The pictures of a mount's stride and where the saddle is in each."""
    plan, count = PLANS[name]
    animal = Animal(image, plan)
    # The road goes back at one speed in the scene; the hooves with it.
    plan['travel'] = PATH_SPEED / plan['scale'] * plan['carry'] * count / 24
    drawn = [gait(animal, frame, count) for frame in range(count)]
    x, y = (round(place * plan['scale']) for place in plan['seat'])
    return [unpacked(picture.astype(np.uint32)) for picture, _ in drawn], [(x, y + down) for _, down in drawn]
