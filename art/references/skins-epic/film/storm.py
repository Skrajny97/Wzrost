# storm.py: „Chmurnik” (mag-A) in motion. Everything is drawn on the figure's own pixel grid in the drawing's own colours.
# The figure faces left as in the drawing; the march turns the finished layer round, so "behind" is to the right here.
import math, random
import numpy as np
from PIL import Image

S = '/tmp/claude-0/s/948221237035/scratchpad/'
FPS, T = 24, 8
N = FPS * T
TAU = 2 * math.pi
SRC = np.array(Image.open(S + 'skins/ocena/mag-A-gra.png').convert('RGBA')).astype(np.int32)
H, W = SRC.shape[:2]
RGB, SOLID = SRC[..., :3], SRC[..., 3] > 0
LUM = (RGB * [.3, .59, .11]).sum(-1)
WARM = RGB[..., 0] - RGB[..., 2]
YY, XX = np.mgrid[0:H, 0:W]

CLOUD = [(4, 5, 23), (21, 21, 45), (34, 33, 63), (43, 41, 70), (64, 64, 97), (81, 84, 108), (98, 103, 143), (109, 115, 154), (136, 139, 178), (167, 176, 195), (223, 229, 240), (255, 255, 255)]
BOLT = [(162, 135, 61), (191, 160, 74), (215, 196, 129), (247, 228, 135), (246, 241, 184), (253, 252, 230), (255, 255, 255)]
LIT = np.array([236, 230, 255])


def wave(n, turns, phase=0.0):
    """A sine that closes with the loop: `turns` whole turns in T seconds."""
    return math.sin(TAU * (turns * n / N + phase))


def noise(seed, steps):
    r = random.Random(seed)
    return [r.random() for _ in range(steps)]


# ---- the parts of the drawing ----------------------------------------------------------------
region = lambda x0, y0, x1, y1: (XX >= x0) & (XX <= x1) & (YY >= y0) & (YY <= y1)
gold = SOLID & (WARM > 55)
pale = SOLID & (LUM > 215)
BALL = (17.5, 19.0)
ball = SOLID & ((XX - BALL[0]) ** 2 + (YY - BALL[1]) ** 2 <= 5.4 ** 2) & (gold | pale)
loose = SOLID & region(5, 6, 31, 36) & (gold | pale) & ~ball
crown = SOLID & region(41, 5, 64, 24) & (gold | pale | (WARM > 30))
eyes = SOLID & region(42, 25, 57, 30) & ((LUM > 190) | gold)
veins = SOLID & (YY >= 46) & (YY <= 68) & (XX >= 28) & (XX <= 82) & (WARM > 35) & (RGB[..., 0] > 180)

ROWS = [(79, 36, 72), (82, 36, 70), (85, 38, 69), (88, 39, 68), (91, 41, 67), (94, 43, 66), (97, 45, 68), (100, 47, 69), (103, 51, 68), (106, 50, 68), (108, 46, 68), (112, 46, 66), (115, 46, 62)]
left_of = lambda y: float(np.interp(y, [r[0] for r in ROWS], [r[1] for r in ROWS]))
right_of = lambda y: float(np.interp(y, [r[0] for r in ROWS], [r[2] for r in ROWS]))
XL = np.array([left_of(y) for y in range(H)])
XR = np.array([right_of(y) for y in range(H)])
staff_x = lambda y: 31 + (y - 65) * 13 / 50
staff = SOLID & (YY >= 60) & (YY <= 117) & (np.abs(XX - staff_x(YY) - .5) <= 2.6) & (WARM > -9)
whirl = SOLID & (YY >= 79) & (YY <= 116) & (XX >= XL[:, None]) & (XX <= XR[:, None]) & ~staff
rim = SOLID & region(35, 67, 71, 79) & (LUM > 116) & (WARM < 0) & ~staff
swirls = [region(21, 65, 28, 75), region(22, 77, 35, 90) & (XX < staff_x(YY) - 1.5), region(77, 67, 87, 78), region(71, 78, 84, 95)]
swirls = [SOLID & m & ~whirl & ~staff & ~rim for m in swirls]
swirls[3] &= XX > XR[:, None] + 1.5
mist = SOLID & (YY >= 97) & ~whirl & ~staff & ((XX < XL[:, None] - 1) | (XX > XR[:, None] + 1.5) | (YY > 116))
mantle = SOLID & (YY <= 49) & ((XX >= 54) & (YY >= 24) & (XX + YY >= 92) | (XX <= 46) & (XX >= 31) & (YY >= 29)) & (WARM < 0) & ~eyes & ~crown

# what stays still: no loose sparks, crown, ball, swirls or mist (each is drawn anew), and a whirl without its bright lines
STILL = SRC.copy()
for part in (loose, crown, ball, mist, *swirls):
    STILL[part] = 0
STILL[crown & (YY >= 20)] = (*CLOUD[4], 255)
bright = whirl & (LUM > 112)
dark = whirl & ~bright
for y, x in zip(*np.nonzero(bright)):
    near = [tuple(RGB[b, a]) for b in range(max(0, y - 2), min(H, y + 3)) for a in range(max(0, x - 2), min(W, x + 3)) if dark[b, a]]
    near.sort(key=lambda c: sum(c))
    STILL[y, x] = (*(near[len(near) * 2 // 3] if near else CLOUD[3]), 255)

vein_far = np.hypot(XX - 49, YY - 50)


# ---- painting --------------------------------------------------------------------------------
class Sheet:
    """A clear canvas in the figure's pixels; (0, 0) is the drawing's own corner."""

    def __init__(self, left=0, top=0, right=0, bottom=0):
        self.ox, self.oy = left, top
        self.px = np.zeros((H + top + bottom, W + left + right, 4), np.int32)

    def dot(self, x, y, c):
        x, y = int(x) + self.ox, int(y) + self.oy
        if 0 <= y < self.px.shape[0] and 0 <= x < self.px.shape[1]:
            self.px[y, x] = (*c, 255)

    def paste(self, pic, mask=None):
        solid = pic[..., 3] > 0 if mask is None else mask
        view = self.px[self.oy:self.oy + H, self.ox:self.ox + W]
        view[solid] = pic[solid]

    def puffs(self, balls, tones):
        """A cloud of round puffs (x, y, r): one outline about all, then its body and its light from above."""
        h, w = self.px.shape[:2]
        yy, xx = np.mgrid[0:h, 0:w]
        layers = [np.zeros((h, w), bool) for _ in range(4)]
        for x, y, r in balls:
            if r < .6:
                continue
            x, y = x + self.ox, y + self.oy
            y0, y1, x0, x1 = max(0, int(y - r - 3)), min(h, int(y + r + 4)), max(0, int(x - r - 3)), min(w, int(x + r + 4))
            if y0 >= y1 or x0 >= x1:
                continue
            a, b = xx[y0:y1, x0:x1], yy[y0:y1, x0:x1]
            d = np.hypot(a - x, b - y)
            layers[0][y0:y1, x0:x1] |= d <= r + 1
            layers[1][y0:y1, x0:x1] |= d <= r
            layers[2][y0:y1, x0:x1] |= np.hypot(a - x + r * .18, b - y + r * .3) <= r * .72
            layers[3][y0:y1, x0:x1] |= np.hypot(a - x + r * .3, b - y + r * .5) <= r * .38
        for mask, tone in zip(layers, tones):
            self.px[mask] = (*tone, 255)
        return layers[1]


def bolt_path(p, q, seed, jag=.22, least=2.2):
    r = random.Random(seed)
    pts = [p, q]
    size = math.hypot(q[0] - p[0], q[1] - p[1]) * jag
    while math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) > least:
        out = [pts[0]]
        for a, b in zip(pts, pts[1:]):
            dx, dy = b[0] - a[0], b[1] - a[1]
            far = math.hypot(dx, dy) or 1
            off = r.uniform(-size, size)
            out += [((a[0] + b[0]) / 2 - dy / far * off, (a[1] + b[1]) / 2 + dx / far * off), b]
        pts, size = out, size * .52
    return pts


def trace(pts):
    """The pixels of a broken line, one after another with no gap."""
    seen = []
    for a, b in zip(pts, pts[1:]):
        steps = max(1, math.ceil(max(abs(b[0] - a[0]), abs(b[1] - a[1]))))
        for k in range(steps + 1):
            at = (round(a[0] + (b[0] - a[0]) * k / steps), round(a[1] + (b[1] - a[1]) * k / steps))
            if not seen or seen[-1] != at:
                seen.append(at)
    return seen


def strike(sheet, p, q, seed, age, forks=3, wide=True, jag=.13):
    """A bolt from p to q at `age` frames: white and wide, dark for a frame, once more thinner, then only its warm trace."""
    if age > 6 or age == 2:
        return
    path = trace(bolt_path(p, q, seed + (age > 2), jag, 4.5))
    r = random.Random(seed * 7 + (age > 2))
    arms = []
    for _ in range(forks):
        at = path[r.randrange(len(path) // 6, max(len(path) // 6 + 1, len(path) * 4 // 5))]
        turn = math.atan2(q[1] - p[1], q[0] - p[0]) + r.choice((-1, 1)) * r.uniform(.45, .95)
        far = r.uniform(.14, .32) * len(path)
        arms.append(trace(bolt_path(at, (at[0] + math.cos(turn) * far, at[1] + math.sin(turn) * far), r.random(), .2, 3.5)))
    core, side = {0: (6, 3), 1: (6, 3), 3: (5, 2), 4: (5, 1), 5: (2, None), 6: (0, None)}[age]
    upright = abs(q[1] - p[1]) > abs(q[0] - p[0])
    thick = wide and age < 2
    put = lambda x, y, d, c: sheet.dot(*((x + d, y) if upright else (x, y + d)), c)
    if side is not None:
        for x, y in path:
            put(x, y, -1, BOLT[side])
            put(x, y, 2 if thick else 1, BOLT[side])
    for arm in arms:
        for k, (x, y) in enumerate(arm):
            sheet.dot(x, y, BOLT[max(0, core - 1 - k * 3 // max(1, len(arm)))])
    for x, y in path:
        put(x, y, 0, BOLT[core])
        if thick:
            put(x, y, 1, BOLT[6])


def light(sheet, n, flashes, whole=0.0):
    """Lightning inside the clouds: round pools of light (x, y, radius, strength) on whatever is cloud there, and the whole figure lit in a strike."""
    px = sheet.px
    h, w = px.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    k = np.full((h, w), whole, float)
    for x, y, radius, power in flashes:
        k = np.maximum(k, power * np.clip(1.15 - np.hypot(xx - x - sheet.ox, (yy - y - sheet.oy) * 1.25) / radius, 0, 1))
    k = np.round(np.clip(k, 0, 1) * 5) / 5
    cloud = (px[..., 3] > 0) & (px[..., 2] >= px[..., 0]) & (k > 0)
    lum = (px[..., :3] * [.3, .59, .11]).sum(-1)
    k = k * np.clip(.1 + lum / 150, .1, .8)  # the light parts take the light, the outlines and the folds stay dark
    px[..., :3] = np.where(cloud[..., None], px[..., :3] + (LIT - px[..., :3]) * k[..., None], px[..., :3]).round()


# ---- the figure ------------------------------------------------------------------------------
BEAT = [.55, 1, .3, .8, .45, .15]


def glow_of(n, times):
    """How strongly a flash that begins at each of `times` shines in frame n."""
    best = 0.0
    for at in times:
        age = (n - at) % N
        if age < len(BEAT):
            best = max(best, BEAT[age])
    return best


r0 = random.Random(41)
SPOTS = [(66, 34), (75, 40), (40, 40), (60, 42), (71, 30), (37, 37), (80, 42), (50, 58), (68, 38), (43, 34)]
FLASHES = sorted((r0.randrange(N), *SPOTS[k % len(SPOTS)], r0.uniform(11, 17), r0.uniform(.6, 1)) for k in range(17))
RAIN = [(r0.uniform(16, 90), r0.random(), r0.choice((5, 6, 7)), r0.random() < .42) for _ in range(46)]
BANDS = [(81.5, 5.5, -2.5, 7), (85, 5.2, -1.5, 8), (88.6, 5, -2, 9), (92, 4.8, -3, 9), (95.8, 4.5, -3, 10), (99.4, 4.2, -3.4, 10), (102.6, 3.6, -3.8, 11), (106, 3.2, -3.6, 11), (109.4, 3, -3.4, 12), (112.6, 2.8, -3, 12), (115.4, 2.4, -1.6, 12)]
STREAKS = [[(r0.uniform(0, TAU), r0.uniform(1.3, 2.3)), (r0.uniform(0, TAU), r0.uniform(.9, 1.7))] for _ in BANDS]
CROWN = [(41, 45), (46, 48), (49, 53), (54, 57), (58, 64)]
CROWN_NOISE = [noise(70 + k, N // 3) for k in range(5)]
TOPS = [(43, 12), (47, 12), (52, 7), (56, 12), (62, 11)]
PUFFS = [(62, 33, 4.6, 0, 3), (68, 28, 5.2, .35, 2), (74, 29, 5, .7, 3), (79, 33, 4.8, .15, 2), (83, 38, 4.4, .55, 3), (85, 42, 3.6, .85, 3), (37, 37, 4, .1, 2), (41, 32, 4.4, .6, 3), (34, 42, 3.4, .4, 3)]


def turned(n):
    """The whirl turned about its axis by n frames, with its bright streaks running round it."""
    out = np.zeros_like(SRC)
    spin = TAU * 6 * n / N
    for y in range(79, 117):
        xl, xr = XL[y], XR[y]
        xc, half = (xl + xr) / 2, (xr - xl) / 2 + .5
        for x in range(math.ceil(xl), int(xr) + 1):
            if not whirl[y, x]:
                continue
            u = max(-1, min(1, (x - xc) / half))
            t = math.asin(u) - spin - y * .11
            t = (t + math.pi / 2) % math.pi - math.pi / 2
            us = math.sin(t)
            depth = half * .28
            ys = y - depth * (math.sqrt(1 - u * u) - math.sqrt(1 - us * us))
            ys = int(min(116, max(79, round(ys))))
            xs = int(round((XL[ys] + XR[ys]) / 2 + us * ((XR[ys] - XL[ys]) / 2)))
            c = STILL[ys, xs] if 0 <= xs < W and whirl[ys, xs] else STILL[y, x]
            c = c[:3]
            if abs(u) > .84:
                c = tuple(int(v * .62) for v in c)
            out[y, x] = (*c, 255)
    for (yb, depth, tilt, turns), streaks in zip(BANDS, STREAKS):
        for x in range(33, 75):
            ym = yb - depth / 2
            xl, xr = left_of(ym + 1), right_of(ym + 1)
            u = (x - (xl + xr) / 2) / ((xr - xl) / 2 + .5)
            if abs(u) > 1:
                continue
            y = round(yb - depth + depth * math.sqrt(1 - u * u) + tilt * u)
            if not (0 <= y < H and whirl[y, x]):
                continue
            a = math.asin(u)
            best = 0
            for start, length in streaks:
                p = ((a - TAU * turns * n / N - start) % TAU) / length
                if p < 1:
                    best = max(best, math.sin(math.pi * p) ** .7)
            tone = 11 if best > .8 else 10 if best > .6 else 9 if best > .4 else 8 if best > .22 else 6 if best > 0 else None
            if tone is None:
                continue
            if abs(u) > .8:
                tone = max(5, tone - 2)
            out[y, x] = (*CLOUD[tone], 255)
            if best > .7 and y + 1 < H and whirl[y + 1, x]:
                out[y + 1, x] = (*CLOUD[2], 255)
    return out


def flowing(mask, n, ax, ay, kx, ky, grow=2):
    """A part of the drawing in the wind: its pixels taken from a place that sways."""
    out = np.zeros_like(SRC)
    ys, xs = np.nonzero(mask)
    for y in range(ys.min() - grow, min(H - 5, ys.max() + grow) + 1):
        for x in range(max(0, xs.min() - grow), min(W - 1, xs.max() + grow) + 1):
            sx = x - round(ax * wave(n, kx, y * .06 + (x > 55) * .3))
            sy = y - round(ay * wave(n, ky, x * .045))
            if 0 <= sx < W and 0 <= sy < H and mask[sy, sx]:
                out[y, x] = SRC[sy, sx]
    return out


def shade(pic, steps):
    """A copy some steps darker, on the way out."""
    out = pic.copy()
    out[..., :3] = (out[..., :3] * .78 ** steps + np.array([20, 20, 44]) * (1 - .78 ** steps)).round()
    return out


def spark_arcs(sheet, n, count=5):
    """Short live arcs that leap out of the ball of lightning and go out at once."""
    for k in range(count):
        born = (n + k * 3) // 5
        age = (n + k * 3) % 5
        r = random.Random(born * 31 + k * 977 + 5)
        turn, far = r.uniform(0, TAU), r.uniform(7, 14)
        p = (BALL[0] + math.cos(turn) * 4.5, BALL[1] + math.sin(turn) * 4.5)
        q = (BALL[0] + math.cos(turn + r.uniform(-.5, .5)) * far, BALL[1] + math.sin(turn + r.uniform(-.5, .5)) * far)
        path = trace(bolt_path(p, q, born * 13 + k + (age > 2) * 501, .34))
        if age == 4:
            path = path[len(path) // 2:]
        for j, (x, y) in enumerate(path):
            sheet.dot(x, y, BOLT[[6, 6, 5, 3, 1][age] - (1 if j > len(path) * .6 and age < 4 else 0)])


def figure(sheet, n, strikes=(), wind=0.0):
    """The whole being in frame n on `sheet`; `strikes`: the frames in which a big bolt lights it all; `wind`: 0 at rest, 1 on the march."""
    whole = max((BEAT[(n - at) % N] for at in strikes if (n - at) % N < len(BEAT)), default=0.0)
    charge = max((1 - ((at - n) % N) / 12 for at in strikes if (at - n) % N < 12), default=0.0)
    # behind it: puffs that swell out of the mantle
    from clouds import paint
    lumps = []
    for k, (x, y, size, phase, turns) in enumerate(PUFFS):
        p = (turns * n / N + phase) % 1
        r = size * 1.25 * min(1, math.sin(math.pi * p) * 1.35)
        lumps.append((x + p * (3 + 14 * wind), y - p * (4 - 2 * wind), r, 900 + k, .85, 0, 0))
    paint(sheet, lumps)
    # the swirls of wind at its sides come, move off and go out
    for k, part in enumerate(swirls):
        p = (3 * n / N + [.1, .55, .35, .8][k]) % 1
        if p > .86:
            continue
        away = round(p * 5) * (-1 if k < 2 else 1)
        pic = shade(SRC, 2 if p < .1 else 0 if p < .55 else 1 if p < .7 else 3)
        ys, xs = np.nonzero(part)
        for y, x in zip(ys, xs):
            if p > .7 and (x + y) % 2:
                continue
            sheet.dot(x + away, y + round(p * 2), pic[y, x, :3])
    # the breath: the upper part a pixel up and down
    lift = 1 if wave(n, 8 if wind else 2) > 0 else 0
    base = STILL.copy()
    veil = np.zeros_like(SRC)
    # the veins of lightning: light runs from the heart outwards
    for y, x in zip(*np.nonzero(veins)):
        beat = max(math.exp(-(((n * 2.4 - vein_far[y, x] + s) % 76) - 6) ** 2 / 22) for s in (0, 38))
        c = np.array(SRC[y, x, :3], float)
        k = max(beat, whole, charge * .9)
        c = c * (.72 + .28 * k) + np.array([255, 255, 255]) * (.0 + .55 * k) * (1 if k > .15 else 0)
        base[y, x, :3] = np.clip(c, 0, 255).round()
        if k > .5:
            for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                if not veins[y + b, x + a] and SOLID[y + b, x + a] and LUM[y + b, x + a] > 40:
                    veil[y + b, x + a] = (150, 146, 170, 255)
    base[veil[..., 3] > 0] = veil[veil[..., 3] > 0]
    base[whirl] = 0
    # the mantle rolls
    roll = flowing(mantle, n, 1.15, .95, 2, 3, 1)
    solid = (roll[..., 3] > 0) & ~crown & ~eyes & ~veins
    head = region(43, 20, 61, 46) & SOLID & ~mantle
    solid &= ~head
    base[solid] = roll[solid]
    pic = np.zeros_like(SRC)
    if lift:
        pic[:73] = base[1:74]
        pic[73:] = base[73:]
    else:
        pic = base
    # the whirl, under the staff and the rim
    spun = turned(n)
    sheet.paste(spun)
    sheet.paste(pic)
    for y, x in zip(*np.nonzero(rim & ~whirl)):
        u = max(-1, min(1, (x - 52) / 17))
        run = .5 + .5 * math.cos(math.asin(u) - TAU * 6 * n / N)
        tone = 11 if run > .8 else 10 if run > .5 else 9 if run > .25 else 8
        if LUM[y, x] < 150:
            tone -= 2
        sheet.dot(x, y, CLOUD[tone])
    sheet.paste(SRC, staff & (YY > 73))
    # the mist about its foot
    sheet.paste(flowing(mist, n, 1.6, .9, 2, 3))
    # the crown: five bolts that never stand still
    for k, (x0, x1) in enumerate(CROWN):
        v = CROWN_NOISE[k][n // 3]
        up = round((v - .35) * 4) + round(charge * 3) + (2 if whole > .7 else 0)
        hot = v > .72 or whole > .4
        for x in range(x0, x1 + 1):
            col = [y for y in range(5, 25) if crown[y, x]]
            if not col:
                continue
            for y in col:
                c = SRC[y, x, :3]
                if hot and WARM[y, x] > 80:
                    c = BOLT[4] if LUM[y, x] > 170 else BOLT[3]
                yy = y - up - lift if y < 17 else y - lift
                sheet.dot(x, yy, c)
                if y == 17 and up > 0:
                    for d in range(up):
                        sheet.dot(x, 16 - d - lift, c)
    if n % 11 < 2:
        k = random.Random(n // 11).randrange(4)
        for x, y in trace(bolt_path(TOPS[k], TOPS[k + 1], n // 11, .3)):
            sheet.dot(x, y - 1 - lift, BOLT[6 if n % 11 == 0 else 4])
    # the ball of lightning breathes, and arcs leap from it
    size = 4.6 + .5 * wave(n, 8) + charge * 1.6 + (1.2 if whole > .5 else 0)
    for y in range(int(BALL[1] - 8), int(BALL[1] + 9)):
        for x in range(int(BALL[0] - 8), int(BALL[0] + 10)):
            d = math.hypot(x - BALL[0], y - BALL[1])
            if d <= size:
                sheet.dot(x, y - lift, BOLT[6 if d < size * .3 else 5 if d < size * .48 else 3 if d < size * .74 else 1])
    spark_arcs(sheet, n, 5 + round(charge * 4))
    # the lightning inside
    pools = []
    for at, x, y, radius, power in FLASHES:
        age = (n - at) % N
        if age < len(BEAT):
            pools.append((x, y, radius, power * BEAT[age]))
    light(sheet, n, pools, whole * .6)
    # the eyes burn over everything
    for y, x in zip(*np.nonzero(eyes)):
        sheet.dot(x, y - lift, SRC[y, x, :3] if whole < .4 else (255, 255, 255))
    if n % 9 < 5 or whole > .3:
        for x, y in ((42, 25), (57, 26), (57, 27)):
            sheet.dot(x, y - lift, BOLT[1 if n % 2 else 2])
    return whole


def rain(sheet, n, front, slant=.22, ground=119, clear=(35, 72)):
    """Drops from under the clouds, each with its splash on the ground."""
    for x, phase, turns, near in RAIN:
        if near != front or front and clear[0] < x + slant * 30 < clear[1]:
            continue   # none falls across his body
        p = (turns * 2 * n / N + phase) % 1
        top = 50 if x > 56 else 60
        fall = p * 1.12
        if fall < 1:
            y = top + (ground - top) * fall
            for d in range(5 if near else 4):
                sheet.dot(round(x + slant * (y - d - top)), round(y - d), CLOUD[(10 if d < 2 else 9 if d < 4 else 7) if near else (8 if d < 2 else 6)])
        else:
            q = (fall - 1) / .12
            foot = round(x + slant * (ground - top))
            for d in ((-1, 1) if q < .4 else (-2, 2)):
                sheet.dot(foot + d, ground - (1 if q < .4 else 2), CLOUD[10 if near else 8])
            sheet.dot(foot, ground, CLOUD[9])
