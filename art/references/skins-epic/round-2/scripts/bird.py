# bird.py: „Ptak z Wyraju” on the way: a walker and a rider of the game dressed for the film in the falcon mask and a cloak of single
# peacock feathers that sway one by one and light their eyes in a wave. Every colour is from the accepted drawing.
import json, math, random, sys
sys.path[:0] = ['/tmp/claude-0/s/948221237035/scratchpad/skins/art2', '/tmp/claude-0/s/948221237035/scratchpad/skins/art']
import numpy as np
from PIL import Image

S = '/tmp/claude-0/s/948221237035/scratchpad/'
A = S + 'invwt/src/client/art/'
FPS, T = 24, 8
N = FPS * T
TAU = 2 * math.pi
hx = lambda c: (int(c[:2], 16), int(c[2:4], 16), int(c[4:], 16))
mix = lambda a, b, k: tuple(round(a[i] + (b[i] - a[i]) * k) for i in range(3))
INK, DEEP, SIDE, MID, LIGHT, QUILL = hx('031420'), hx('0f2a4a'), hx('164a56'), hx('1f6e60'), hx('339470'), hx('62c79a')
RIM, RING, CORE, HEART = hx('4fd8c0'), hx('e8c468'), hx('6a45e0'), hx('3a24a8')
WHITE, GOLD, GREEN = hx('fff8d8'), hx('ffe48e'), hx('7efad0')


def pulse(p, wide=.22):
    """A swell and a fall once a turn: 0…1 for a phase p."""
    p = p % 1
    return math.sin(math.pi * p / wide) ** 1.4 if p < wide else 0.0


class Board:
    """A clear sheet of the game's pixels; (0, 0) of the figure's own picture lies at (left, top)."""

    def __init__(self, w, h, left=0, top=0):
        self.px = np.zeros((h, w, 4), np.int32)
        self.ox, self.oy = left, top

    def dot(self, x, y, c, over=True):
        x, y = int(x) + self.ox, int(y) + self.oy
        if 0 <= y < self.px.shape[0] and 0 <= x < self.px.shape[1] and (over or not self.px[y, x, 3]):
            self.px[y, x] = (*c, 255)

    def paste(self, pic, x=0, y=0):
        h, w = pic.shape[:2]
        x, y = x + self.ox, y + self.oy
        y0, y1, x0, x1 = max(0, y), min(self.px.shape[0], y + h), max(0, x), min(self.px.shape[1], x + w)
        cut = pic[y0 - y:y1 - y, x0 - x:x1 - x]
        view = self.px[y0:y1, x0:x1]
        view[cut[..., 3] > 0] = cut[cut[..., 3] > 0]


def eye(board, x, y, r, glow, turn=0.0, flat=1.0):
    """The eye of a peacock's feather; `glow` 0…1 lights it from its drawn colours to white and gold."""
    rim, ring, core, heart = mix(RIM, hx('b8fff0'), glow), mix(RING, WHITE, glow), mix(CORE, hx('b89cff'), glow), mix(HEART, hx('8a6cff'), glow)
    c, s = math.cos(turn), math.sin(turn)
    far = math.ceil(r * 1.7) + 1
    for b in range(-far, far + 1):
        for a in range(-far, far + 1):
            u, v = (a * c + b * s) / 1.25, (-a * s + b * c) / flat
            d = math.hypot(u, v) / r
            if d <= 1.0:
                board.dot(round(x) + a, round(y) + b, heart if d < .34 else core if d < .62 else ring if d < .86 else rim)
            elif glow > .55 and d <= 1.32 and (round(x) + a + round(y) + b) % 2 == 0:
                board.dot(round(x) + a, round(y) + b, mix(RIM, hx('b8fff0'), glow), over=False)


def feather(board, root, tip, width, glow, sag=0.0, shade=0.0, bare=False):
    """One long feather from root to tip, bent by `sag`: dark edge, green barbs, a pale quill and the eye at its end."""
    dx, dy = tip[0] - root[0], tip[1] - root[1]
    long = math.hypot(dx, dy) or 1
    ctrl = ((root[0] + tip[0]) / 2 - dy / long * sag, (root[1] + tip[1]) / 2 + dx / long * sag)
    steps = max(4, round(long * 1.6))
    at = lambda t: tuple((1 - t) ** 2 * root[i] + 2 * (1 - t) * t * ctrl[i] + t * t * tip[i] for i in (0, 1))
    half = lambda t: width * (min(1, .34 + t * .95) if t < .84 else math.sqrt(max(0, 1 - ((t - .84) / .16) ** 2)))
    ways = []
    for k in range(steps + 1):
        t = k / steps
        x, y = at(t)
        a, b = at(min(1, t + .02)), at(max(0, t - .02))
        ux, uy = a[0] - b[0], a[1] - b[1]
        m = math.hypot(ux, uy) or 1
        ways.append((t, x, y, -uy / m, ux / m, half(t)))
    dim = lambda c: mix(c, INK, shade)
    for edge in (True, False):
        for t, x, y, nx, ny, w in ways:
            r = math.ceil(w + 1)
            for q in range(-2 * r, 2 * r + 1):
                v = q / 2
                if edge and abs(v) <= w + 1:
                    board.dot(round(x + nx * v), round(y + ny * v), INK)
                elif not edge and abs(v) <= w:
                    barb = (round(t * long) + round(abs(v))) % 4 == 0
                    c = LIGHT if v < -w * .2 else MID if v < w * .45 else SIDE
                    board.dot(round(x + nx * v), round(y + ny * v), dim(mix(c, SIDE, .5) if barb else c))
    for t, x, y, *_ in ways:
        if t < .72:
            board.dot(round(x), round(y), dim(mix(QUILL, GREEN, glow * .6)))
    if not bare:
        t, x, y, nx, ny, w = ways[round(steps * .83)]
        eye(board, x, y, max(2.1, width * .98), glow, math.atan2(-nx, ny))
    return tip


# ---- the walker and the rider, dressed ------------------------------------------------------
def dress(pic, face, hands):
    """The game's archer in the bird's clothes: (his body without the cape, where the cape was). `face`: the left upper corner of the mask."""
    a = np.array(pic.convert('RGBA')).astype(np.int32)
    h, w = a.shape[:2]
    r, g, b, solid = a[..., 0], a[..., 1], a[..., 2], a[..., 3] > 0
    red = solid & (r > 30) & (r > 4.5 * np.maximum(1, g))
    collar = np.full(w, h)
    for x in range(w):
        ys = np.nonzero(red[:, x])[0]
        if len(ys):
            collar[x] = ys[0]
    yy, xx = np.mgrid[0:h, 0:w]
    fx, fy = face
    top = np.nonzero(solid.any(1))[0][0]
    lum = .3 * r + .59 * g + .11 * b
    skin = solid & (r > 170) & (r - b > 60) & (r - b < 112) & (r / np.maximum(1, g) > 1.255) & (yy < top + 24)
    hair = solid & ~red & ~skin & (yy < collar[xx]) & (yy < top + 26) & (xx < fx + 9) & (r - b > 24) & (lum > 24)
    out = a.copy()
    ramp = [hx(c) for c in ('0f0a07', '1d120b', '2c1c12', '3f2a1a', '553820', '6e4c2d')]
    for y, x in zip(*np.nonzero(hair)):
        out[y, x, :3] = ramp[min(5, int(max(0, lum[y, x] - 24) / 205 * 6))]
    # his brown sleeves and breeches: emerald above the belt, deep blue below it
    cloth = solid & ~red & ~hair & ~skin & (r > 34) & (r < 150) & (r - b < 72) & (r / np.maximum(1, g) > 1.2)
    hand = np.zeros_like(solid)
    for x0, y0, x1, y1 in hands:
        hand |= (xx >= x0) & (xx <= x1) & (yy >= y0) & (yy <= y1)
    cloth &= ~hand
    waist = top + 46
    for y, x in zip(*np.nonzero(cloth)):
        k = min(1, max(0, (lum[y, x] - 24) / 90))
        out[y, x, :3] = mix(hx('0b2a30'), hx('2a8a6c'), k) if y < waist else mix(hx('0c1430'), hx('2c4a72'), k)
    skirt = solid & red & (yy < top + 27) & (xx > fx - 14)    # the red collar turns to sapphire feathers
    for y, x in zip(*np.nonzero(skirt)):
        out[y, x, :3] = mix(hx('10204a'), hx('4f86c8'), min(1, lum[y, x] / 45))
    cape = red & ~skirt
    out[cape] = 0
    pic = out
    put = lambda x, y, c: pic.__setitem__((y, x), (*hx(c), 255)) if 0 <= x < w and 0 <= y < h else None
    rows = ['. 8a6526 b98a3a e8c060 ffe9a0 e8c060 . .', '8a6526 b98a3a e8c060 ffe9a0 fff6cf ffe9a0 b98a3a .', 'b98a3a e8c060 ffe9a0 ffe9a0 fff6cf ffe9a0 e8c060 .',
            '8a6526 b98a3a 3a2410 3a2410 3a2410 e8c060 ffe9a0 .', '6b4a1c 8a6526 3a2410 fffbe0 ffc928 3a2410 ffe9a0 b98a3a', '6b4a1c b98a3a b98a3a ffc928 b98a3a e8c060 fff6cf ffe9a0',
            '. 8a6526 b98a3a e8c060 e8c060 ffe9a0 ffe9a0 e8c060', '. . 6b4a1c 8a6526 b98a3a 8a6526 e8c060 b98a3a', '. . . . . . 8a6526 .']
    for j, line in enumerate(rows):
        for k, c in enumerate(line.split()):
            if c != '.':
                put(fx + k, fy + j, c)
    for j, k in ((4, 8), (5, 8), (6, 8), (7, 8)):
        put(fx + k, fy + j, '0a0605')
    # feathers in his hair, streaming back
    for x0, y0, long, drop in ((fx - 5, fy + 2, 13, .35), (fx - 7, fy + 6, 12, .62)):
        for k in range(long):
            x, y = x0 - k, y0 + round(k * drop)
            put(x, y, '3aa57c' if k > 2 else '227a66')
            if 1 < k < long - 1:
                put(x, y + 1, '1f6260' if k % 3 else '7efad0')
    return pic, cape


WALK = Image.open(A + 'walkers/perun-son-male.png').convert('RGBA')
TOPS = []
STEPS = []
for k in range(8):
    f = WALK.crop((k * 128, 0, k * 128 + 128, 128))
    top = f.getchannel('A').getbbox()[1]
    lift = 0 if top >= 17 else -2
    TOPS.append(lift)
    STEPS.append(dress(f, (68, 21 + lift), [(40, 70, 56, 82), (60, 68, 72, 84), (76, 60, 96, 82)]))
RIDER = dress(Image.open(A + 'riders/perun-son-male.png'), (43, 26), [(50, 48, 72, 66)])


def cape_cloth(cape, pic_shape, source):
    """Where the cape was there is the dark lining of the cloak, so no hole shows between the feathers."""
    out = np.zeros((*pic_shape, 4), np.int32)
    lum = (source[..., 0] * .3 + source[..., 1] * .59 + source[..., 2] * .11)
    for y, x in zip(*np.nonzero(cape)):
        out[y, x] = (*mix(hx('0c1a34'), hx('17505a'), min(1, max(0, lum[y, x] - 14) / 34)), 255)
    return out


SRC8 = [np.array(WALK.crop((k * 128, 0, k * 128 + 128, 128))).astype(np.int32) for k in range(8)]
LINING = [cape_cloth(c, c.shape, SRC8[k]) for k, (_, c) in enumerate(STEPS)]
RSRC = np.array(Image.open(A + 'riders/perun-son-male.png').convert('RGBA')).astype(np.int32)
RLINING = cape_cloth(RIDER[1], RIDER[1].shape, RSRC)


def bow(board, x, y, tall=66, lean=-.12):
    """The golden bow across his back."""
    pts = []
    for k in range(tall + 1):
        t = k / tall
        out = math.sin(math.pi * t)
        pts.append((x - 13 * out ** .8 + lean * (k - tall / 2) + (3 if t < .05 or t > .95 else 0), y + k))
    for a, b in pts:
        for d in (-1, 0, 1, 2):
            board.dot(round(a) + d, round(b), hx('0a0605'))
    for a, b in pts:
        board.dot(round(a), round(b), hx('e8c890'))
        board.dot(round(a) + 1, round(b), hx('9a7444'))
    for k in range(4, tall - 3):
        t = k / tall
        board.dot(round(x + 2 + lean * (k - tall / 2)), y + k, hx('dcc79b'), over=False)


def quiver(board, x, y, n):
    """Two arrows of light over his shoulder."""
    for k, (dx, dy) in enumerate(((0, 0), (5, 1))):
        beat = .5 + .5 * math.sin(TAU * (6 * n / N + k * .4))
        for j in range(15):
            a, b = x + dx - round(j * .42), y + dy - j
            for d in (-1, 1):
                board.dot(a + d, b, mix(hx('2a8a6c'), hx('6bdaa5'), beat))
            board.dot(a, b, WHITE if (j + n // 2) % 7 else GREEN)
        for d in (-2, 2):
            for j in (12, 13, 15):
                board.dot(x + dx - round(j * .42) + d, y + dy - j, mix(hx('37a879'), GREEN, beat))


class Down:
    """The glowing down that falls out of the feathers and stays behind for a while."""

    def __init__(self, seed, count, life=(24, 38)):
        r = random.Random(seed)
        self.bits = [(r.randrange(N), r.randrange(100), r.uniform(-3, 3), r.uniform(.16, .42), r.uniform(0, TAU), r.randint(*life), r.uniform(.5, .82)) for _ in range(count)]

    def draw(self, board, n, tips, speed):
        for born, which, off, fall, phase, life, lag in self.bits:
            age = (n - born) % N
            if age >= life:
                continue
            tx, ty = tips((n - age) % N)[which % len(tips(0))]
            p = age / life
            x = tx - speed * lag * age * (1 - math.exp(-age / 7)) + math.sin(phase + age * .23) * 2.2
            y = ty + off + fall * age * 1.5
            c = WHITE if p < .22 else GOLD if p < .4 else GREEN if p < .66 else hx('3f9f9a') if p < .86 else hx('24606a')
            board.dot(round(x), round(y), c)
            if p < .7:
                board.dot(round(x) + 1, round(y) - 1, mix(c, GREEN, .4))
            if p < .4:
                board.dot(round(x) - 1, round(y) + 1, mix(c, GREEN, .5))
                if (n + which) % 5 == 0:
                    for a, b in ((2, 0), (-2, 0), (0, 2), (0, -2)):
                        board.dot(round(x) + a, round(y) + b, GREEN)


def print_eye(board, x, y, age, life=46, big=1.0):
    """A peacock's eye that a step leaves on the road: it lights up, and goes out from its rim inwards."""
    if not 0 <= age < life:
        return
    p = age / life
    grow = min(1, .45 + age / 5)
    rx, ry = 8.5 * grow * big, 2.7 * grow * big
    glow = max(0, 1 - p * 1.5)
    for b in range(-4, 5):
        for a in range(-12, 13):
            d = math.hypot(a / rx, b / ry)
            if d > 1 or p > .5 and d > 1.25 - p or p > .7 and (round(x) + a + b) % 2:
                continue
            c = mix(HEART, hx('9a80ff'), glow) if d < .3 else mix(CORE, hx('b89cff'), glow) if d < .52 else mix(RING, WHITE, glow) if d < .78 else mix(RIM, hx('b8fff0'), glow)
            board.dot(round(x) + a, round(y) + b, mix(c, hx('2a3a34'), max(0, p - .45) * 1.1))
    if age < 5:
        for a, b in ((-10 - age, -2), (10 + age, -2), (-6 - age, -4 - age // 2), (6 + age, -4 - age // 2)):
            board.dot(round(x) + a, round(y) + b, GOLD if age < 3 else GREEN)
