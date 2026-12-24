"""The walk of the Rumak ze Szczeliny (Najazdy, data/invasions.json;
tools/mount-trots.py, "walk" of a mount's "trot" in art/mounts.json with a
rig of PLANS here), pixel by pixel out of its PixelLab drawing.

The horse in it steps as the other horses do (tools/gait-rig.py, the plan of
the Rumak, whose layout the drawing has). What burns is cut off it first and
moves on its own: the mane and the tail are flames that stream back from
their roots and never stand still, smaller ones trail from the hooves, light
runs through the cracks of the body with every stride, and a crack opens in
the road where a hoof comes down and goes back with it. All of it comes back
after `loop` pictures, the horse's own after a `stride`. Nothing flies about
it (the author, 24.12.2026: „te kryształki co za nim latają będą kolidować z
aurą, więc trzeba je wywalić”).
"""
import importlib.util
import math
import os

import numpy as np

_spec = importlib.util.spec_from_file_location('gait_rig', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'gait-rig.py'))
gait = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(gait)
rig = gait.rig
polygon, packed, unpacked, pieces, smooth, turn, Part = rig.polygon, rig.packed, rig.unpacked, rig.pieces, rig.smooth, rig.turn, rig.Part
ROOM = (12, 2)            # more room on the left and on the right of the drawing


def rgb(colours):
    return [(colours >> s & 255).astype(float) for s in (24, 16, 8)]


def hue(colours):
    """The hue (0 to 1), how strong the colour is and how light."""
    r, g, b = rgb(colours)
    most, least = np.maximum(np.maximum(r, g), b), np.minimum(np.minimum(r, g), b)
    wide = np.maximum(most - least, 1e-6)
    turned = np.where(most == r, (g - b) / wide % 6, np.where(most == g, (b - r) / wide + 2, (r - g) / wide + 4)) / 6
    return turned, np.where(most > 0, (most - least) / np.maximum(most, 1), 0), most


def burning(colours):
    """The pixels of the light and its flames: violet to turquoise, never the
    dark coat's blue."""
    turned, strong, light = hue(colours)
    return (colours != 0) & (((turned > 0.46) & (turned < 0.9) & (strong > 0.42) & (light > 70)) | ((light > 200) & (turned > 0.46) & (turned < 0.9) & (strong > 0.05)))


def lit_up(colours):
    """The light in the cracks of the coat: what burns, without the coat's own
    blue greys."""
    turned, strong, light = hue(colours)
    return (colours != 0) & (turned > 0.46) & (turned < 0.9) & (((strong > 0.5) & (light > 120)) | ((strong > 0.3) & (light > 205)))


def ramps(colours):
    """The flames' own colours in two rows, the violet and the turquoise one,
    each from the darkest to the lightest: light moves along them, so no
    picture has a colour the drawing has not. Its greys are in neither."""
    own = np.unique(colours[colours != 0])
    turned, strong, light = hue(own)
    own = own[(strong > 0.42) | ((light > 235) & (strong > 0.15))]
    turned, _, _ = hue(own)
    r, g, b = rgb(own)
    light = 0.3 * r + 0.59 * g + 0.11 * b
    return [own[row][np.argsort(light[row])] for row in (turned >= 0.66, turned < 0.66)]


def lighter(colours, steps, rows):
    """Each flame pixel `steps` colours lighter (or darker) along its row."""
    out = colours.copy()
    for row in rows:
        at = np.searchsorted(row[np.argsort(row)], colours)
        order = np.argsort(row)
        at = np.clip(at, 0, len(row) - 1)
        mine = (colours != 0) & (row[order[at]] == colours)
        out[mine] = row[np.clip(order[at[mine]] + steps[mine], 0, len(row) - 1)]
    return out


def away(x, y, line):
    """How far each place is from a line of points, and how far along it."""
    line = np.array(line, float)
    best, along, gone = np.full(x.shape, 1e9), np.zeros(x.shape), 0.0
    for a, b in zip(line, line[1:]):
        way = b - a
        long = math.hypot(*way)
        part = np.clip(((x - a[0]) * way[0] + (y - a[1]) * way[1]) / long ** 2, 0, 1)
        far = np.hypot(x - a[0] - part * way[0], y - a[1] - part * way[1])
        near = far < best
        best, along = np.where(near, far, best), np.where(near, gone + part * long, along)
        gone += long
    return best, along


class Steed(gait.Animal):
    """The horse of the drawing without its flames, which keeps what its gait
    did with it in a picture: the layers, the legs' chains and the body's
    field."""

    def hung(self, name, limb, angle, now, shift=(0, 0)):
        if name in self.plan['legs']:
            self.chains[name] = (limb, now)
        return super().hung(name, limb, angle, now, shift)

    def bent(self, name, field):
        if name == 'body':
            self.field = field
        return super().bent(name, field)

    def picture(self, frame, count):
        self.chains = {}
        whole, gait.together = gait.together, lambda layers: layers
        try:
            layers, down, _ = gait.gait(self, frame, count)
        finally:
            gait.together = whole
        far_hind, far_fore, _, trunk, hind, fore, saddle, stirrup = layers
        return {'hind_far': far_hind, 'fore_far': far_fore, 'body': trunk, 'hind': hind, 'fore': fore, 'saddle': saddle, 'stirrup': stirrup}, down


def layout(more):
    """The plan of the Rumak (gait.STEED) moved onto a drawing of the same
    layout, a little larger and `dx` pixels to the right."""
    steed, dx = gait.STEED, 24
    on = lambda p: (1.02 * p[0] + dx, 1.02 * p[1] + 11)
    area = lambda points: [on(p) for p in points]
    cut = {name: area(points) for name, points in steed['cut'].items() if name not in ('mane', 'tail')}
    plan = {
        **steed, 'scale': 1.0, 'room': ROOM,
        'cut': {'tail': [(-9, -9)] * 3, **cut}, 'fill': {},
        'skin': {name: area(points) for name, points in steed['skin'].items()},
        'flesh': area(steed['flesh']),
        'hoof': {name: 1.02 * row + 11 for name, row in steed['hoof'].items()},
        'legs': {name: (area(points), on(top), on(middle), moment) for name, (points, top, middle, moment) in steed['legs'].items()},
        'lift': (9.5, 7.5), 'nod': 3.2,
        'back': tuple(1.02 * x + dx for x in steed['back']), 'neck': tuple(on(p) for p in steed['neck']),
        'loop': (108 * 1.02 + dx, 114 * 1.02 + dx, 50 * 1.02 + 11, 57 * 1.02 + 11),
        'seat': on(steed['seat']), 'strap': on(steed['strap']),
        # The head with its crystals, its bridle and its eye goes by whole
        # pixels and is never turned, so nothing on it shimmers.
        'skull': (148, 48), 'rigid': [(138, 0, 240, 82)],
    }
    del plan['crest']
    plan['cut'].update(more.get('cut', {}))
    return {**plan, **{key: value for key, value in more.items() if key != 'cut'}}


# ---- The drawing ----

CROWN = layout({
    'cut': {
        'stirrup': [(92, 93), (94, 90), (95, 88.6), (98, 88.6), (99, 90), (101, 93), (101, 101), (92, 101)],
        'saddle': [(70, 87), (70, 79), (71, 70), (73, 63), (76, 58), (80, 60), (79, 53), (81, 50), (85, 50), (89, 57), (95, 57), (100.5, 55), (102, 50), (104, 49), (108, 50), (108, 57), (108, 78), (106, 85), (100, 86), (99, 89), (95.4, 89), (95.4, 87), (83, 86)],
    },
    # The flames: where they are, and the line they grow from.
    'mane': [(86, 10), (140, 10), (141, 30), (137, 36), (131, 38), (125, 40), (120, 44), (116, 50), (112, 56), (107, 57), (104, 51), (86, 53)],
    'crest': [(110, 55), (114, 50), (118, 45), (124, 40), (131, 37), (137, 34), (141, 29)],
    'tail_flame': [(0, 60), (53, 60), (52, 66), (49, 71), (48, 77), (47, 84), (47, 92), (49, 98), (48, 107), (45, 110), (41, 117), (37, 123), (0, 123)],
    'tail_line': [(50, 67), (43, 77), (38, 90), (31, 103), (19, 110), (8, 111), (1, 116)],
    'hoof_flames': {
        'hind': ([(36, 116), (45, 116), (46, 124), (51, 125), (51, 134), (44, 135), (36, 128)], (46.5, 131)),
        'hind_far': ([(54, 114), (58, 114), (62, 122), (66, 126), (65, 132), (58, 131), (54, 126)], (62, 129)),
        'fore': ([(102, 118), (107, 118), (109.6, 126), (113, 130), (112.6, 137), (104, 137), (101, 131)], (109, 134)),
        'fore_far': ([(114, 119), (119, 119), (122, 126), (123, 131), (121, 135), (115, 131), (113, 125)], (120, 132)),
    },
    # Under a hoof's flame the leg goes on: rows of it, from the left.
    'shanks': [(45, 124, 6, 10), (109, 126, 5, 9)],
    'crystals': [(139, 8), (160, 8), (160, 43), (150, 43), (143, 43), (143.5, 32), (139, 31)],
    # The points the edge of its canvas cut off the crown.
    'tips': [(140, 10, '..v..', '..v..', '.vp..', '.vpv.', '.vwv.', '.vwpv'), (147, 8, '..v...', '..vv..', '.vpv..', '.vpv..', '.vwpv.', '.pwpv.', 'vpwpv.', 'vpwppv')],
})
PLANS = {'rift': CROWN}
TIP = {'v': (108, 40, 187), 'p': (199, 111, 244), 'w': (245, 245, 248)}


def taken(whole, points, size, loose=False):
    """What burns inside `points`, cut out of the drawing; of what lies apart
    only the great pieces, unless `loose`."""
    where = polygon(points, size) & burning(whole)
    if not loose:
        for piece in pieces(where)[1:]:
            if piece.sum() < 14:
                whole[piece] = 0
                where &= ~piece
    out = np.where(where, whole, 0).astype(np.uint32)
    whole[where] = 0
    return out


class Fire:
    """The drawing's parts that burn."""

    def __init__(self, image, plan):
        size, whole = image.size, packed(image)
        self.mane = taken(whole, plan['mane'], size)
        self.tail = taken(whole, plan['tail_flame'], size)
        self.hooves = {name: (Part(taken(whole, points, size)), base) for name, (points, base) in plan['hoof_flames'].items()}
        for x, y, *rows in plan['tips']:
            for down, row in enumerate(rows):
                for right, letter in enumerate(row):
                    if letter in TIP:
                        red, green, blue = TIP[letter]
                        whole[y + down, x + right] = red << 24 | green << 16 | blue << 8 | 255
        # Nothing hangs loose in the air: the few shards drawn over the rump go.
        for piece in pieces(whole != 0)[1:]:
            whole[piece] = 0
        # Where a flame lay on a leg, the leg goes on in its own dark.
        for x, y, wide, high in plan['shanks']:
            for row in range(y, y + high):
                for column in range(x, x + wide):
                    if whole[row, column] == 0:
                        whole[row, column] = 0x000103FF if column == x else 0x0C0B22FF if column < x + 3 else 0x141731FF
        self.rows = ramps(np.concatenate([self.mane.ravel(), self.tail.ravel()]))
        self.crystals = polygon(plan['crystals'], size)
        self.mane, self.tail = Part(self.mane), Part(self.tail)
        self.horse = unpacked(whole)


def flowed(steed, part, field):
    """A flame moved by its field: each place asks back where it came from."""
    sx, sy = steed.x.copy(), steed.y.copy()
    for _ in range(18):
        dx, dy = field(sx, sy)
        sx, sy = (sx + steed.x - dx) / 2, (sy + steed.y - dy) / 2
    return part.taken(sx, sy), sx, sy


def tidy(flame):
    """No single pixels off it: they would blink."""
    out = flame.copy()
    for piece in pieces(out != 0)[1:]:
        if piece.sum() < 9:
            out[piece] = 0
    return out


def drawn(steed, fire, plan, frame, stride, loop):
    """One picture of the walk and where the saddle is in it."""
    # The same step of every stride, to the last pixel: what is the same in
    # each is kept once (sheets, tools/walk-rig.py).
    t, u = frame % stride / stride, frame / loop
    layers, down = steed.picture(frame % stride, stride)
    x, y, wave = steed.x, steed.y, lambda n, lag=0.0: np.sin(2 * np.pi * (n - lag))
    root = lambda px, py: [float(v[0, 0]) for v in steed.field(np.array([[px]], float), np.array([[py]], float))]

    # The mane: each tongue swings the more the further it is from the crest,
    # and the swing runs outward along it, as the light does.
    def mane(a, b):
        dx, dy = steed.field(np.maximum(a, plan['crest'][0][0]), b)
        far, along = away(a, b, plan['crest'])
        much = np.clip(far / 34, 0, 1.25) ** 1.1
        swing = much * (3.3 * wave(5 * u, far / 27 + along * 0.011) + 1.5 * wave(9 * u, far / 15 + 0.2 + along * 0.02))
        reach = much * (1.7 * wave(3 * u, 0.1 + along * 0.017) + 1.2 * wave(7 * u, far / 40 + along * 0.03))
        return dx + 0.5 * swing - 0.86 * reach, dy - 0.86 * swing - 0.5 * reach

    top, sx, sy = flowed(steed, fire.mane, mane)
    far, along = away(sx, sy, plan['crest'])
    glow = wave(4 * u, far / 30 + along * 0.008) + 0.45 * wave(7 * u, far / 13 + along * 0.03)
    top = tidy(lighter(top, np.round(1.5 * glow * np.clip(far / 7, 0, 1)).astype(int), fire.rows))

    # The tail: the same along its own line, wider the further it streams.
    lift = root(*plan['tail_line'][0])

    def tail(a, b):
        near, along = away(a, b, plan['tail_line'])
        much = np.clip(along / 78, 0, 1.1) ** 1.25
        swing = much * (6.2 * wave(3 * u, along / 74) + 2.4 * wave(7 * u, along / 33 + 0.3))
        edge = np.clip(near / 9, 0, 1) * np.clip(along / 24, 0, 1) * 1.5 * wave(8 * u, along / 21 + near * 0.05)
        reach = much * 2.6 * wave(2 * u, 0.2)
        # Across it: upright where it hangs down, up and down where it flies.
        flat = smooth(along, 38, 70)
        return lift[0] * (1 - much) + (swing + edge) * (1 - 0.8 * flat) - reach * flat, lift[1] * (1 - 0.6 * much) + (swing + edge) * (0.25 + 0.75 * flat) + reach * (1 - flat) * 0.5

    behind, sx, sy = flowed(steed, fire.tail, tail)
    near, along = away(sx, sy, plan['tail_line'])
    glow = wave(4 * u, along / 42 + near * 0.02) + 0.45 * wave(9 * u, along / 17)
    behind = tidy(lighter(behind, np.round(1.5 * glow * np.clip(along / 14, 0, 1)).astype(int), fire.rows))

    # The light in the cracks: two waves a stride from the breast back and
    # down the legs, along the drawing's own colours.
    def lit(layer, lag=0.0):
        coat = lit_up(layer)
        run = wave(2 * t, (float(plan['neck'][0][0]) - x + (y - 70) * 0.55) / 92 + lag)
        return np.where(coat, lighter(layer, np.round(1.9 * run - 0.35).astype(int), fire.rows), layer).astype(np.uint32)

    fire_rows, fire.rows = fire.rows, fire.cracks
    for name in ('body', 'hind', 'fore'):
        kept = layers[name]
        shone = lit(kept)
        if name == 'body':
            # The crystals and the eye keep their own light; now and then a
            # glint runs up the crystals.
            still = (x > plan['rigid'][0][0] - 2) & (y < 62)
            shone = np.where(still, kept, shone).astype(np.uint32)
            shift = root(plan['skull'][0], plan['skull'][1])
            cx, cy = np.clip(np.round(x - 0.5 - shift[0]).astype(int), 0, fire.crystals.shape[1] - 1), np.clip(np.round(y - 0.5 - shift[1]).astype(int), 0, fire.crystals.shape[0] - 1)
            on = fire.crystals[cy, cx] & lit_up(kept)
            glint = np.exp(-((((44 - cy) + (cx - 146) * 0.35) - (u * 110 - 14)) / 3.4) ** 2)
            shone = np.where(on, lighter(kept, np.round(5 * glint).astype(int), fire.rows), shone).astype(np.uint32)
        layers[name] = shone
    fire.rows = fire_rows

    # A flame at each hoof: it trails when the hoof flies forward, stands
    # when the hoof does.
    flames = {}
    for name, (part, base) in fire.hooves.items():
        points, _, _, moment = plan['legs'][name]
        limb, now = steed.chains[name]
        first = int(np.argmax(limb.bone == 3))
        place = now[first] + (now[-1] - now[first]) * 0.42
        ahead = [gait.hoof(t + step - moment, plan, name.startswith('fore'))[0] for step in (-0.02, 0.02)]
        speed = (ahead[1] - ahead[0]) / 0.04 / plan['travel']
        lean = 24 * float(np.clip(speed / 2.6, -0.35, 1.0))
        lag = moment + (0.13 if name.endswith('far') else 0)
        size = 1.0 + 0.13 * math.sin(2 * math.pi * (3 * t - lag * 3)) + 0.10 * float(np.clip(speed / 2.6, 0, 1))
        rx, ry = turn((x - place[0], y - place[1]), (0, 0), lean)
        high = np.clip(-ry, 0, None)
        rx = rx / 1.0 - np.clip(high / 12, 0, 1.3) * 1.7 * wave(3 * t, high / 13 + lag)
        shown = part.taken(rx + base[0], ry / size + base[1])
        if name.endswith('far'):
            shown = rig.darker(shown, 0.78)
        flames[name] = tidy(shown)

    # A crack in the road under each hoof as it comes down: it stays where it
    # opened, so it goes back with the road, and closes.
    ground = np.zeros_like(top)
    ox, oy = ROOM[0], 0
    for name, (points, _, middle, moment) in plan['legs'].items():
        age = (t - moment) % 1 * stride
        if age >= 15:
            continue
        reach = plan['travel'] / 2 - gait.PATH_SPEED / 24 * (24 / stride) * age
        row, column = int(round(middle[1])) + oy + 1, int(round(middle[0] + reach)) + ox - 1
        opened = min(1.0, (age + 1) / 3) * (1 - smooth(np.float64(age), 6, 15))
        half = int(round((14 if name.endswith('far') else 17) * opened))
        if half < 3:
            continue
        # An eye of light as the Szczelina itself, jagged, its rim violet.
        for step in range(-half, half + 1):
            share = abs(step) / max(1, half)
            deep = opened * (1 - share ** 1.6) * (2.6 if age < 8 else 1.8)
            jag = (0, 0.6, -0.4, 0.3, 0.8, -0.2, 0.4)[(step + 70) % 7]
            for low in range(-2, 4):
                far = abs(low - 0.5 - jag * 0.6)
                if far > deep + 0.55 or not 0 <= row + low < ground.shape[0] or not 0 <= column + step < ground.shape[1]:
                    continue
                inner = far / (deep + 0.55)
                if share < 0.62 and inner < 0.5:
                    tone = 0x71FDFCFF if age < 6 and share < 0.34 else 0x24F1F1FF if age < 9 else 0x2FA8DFFF
                elif inner < 0.8:
                    tone = 0x8B2CE6FF if age < 9 else 0x601ACFFF
                else:
                    tone = 0x420C96FF
                ground[row + low, column + step] = tone

    order = [ground, behind, layers['hind_far'], flames['hind_far'], layers['fore_far'], flames['fore_far'], layers['body'], layers['hind'], flames['hind'], layers['fore'], flames['fore'], top, layers['saddle'], layers['stirrup']]
    out = np.zeros_like(top)
    for layer in order:
        out = np.where(layer != 0, layer, out)
    seat = (plan['seat'][0], plan['seat'][1] + down)
    return out.astype(np.uint32), seat


def frames(rule, image):
    """The loop of the steed ("rig": its plan, "stride" and "loop" in
    pictures), as tools/walk-rig.py gives those of its own mounts."""
    plan, stride, loop = dict(PLANS[rule['rig']]), rule['stride'], rule['loop']
    plan['travel'] = gait.PATH_SPEED * plan['carry'] * stride / 24
    fire = Fire(image, plan)
    steed = Steed(fire.horse, plan)
    fire.cracks = ramps(np.where(lit_up(packed(fire.horse)), packed(fire.horse), 0))
    pictures = [drawn(steed, fire, plan, frame, stride, loop) for frame in range(loop)]
    return rig.sheets([picture for picture, _ in pictures], [(x + ROOM[0], y) for _, (x, y) in pictures], stride)
