# march.py: „Chmurnik” on the road. Drawn as he stands in the drawing (facing left, the wind to the right) and turned round at the end,
# so on the film he goes right as everybody in the game. One pixel here is one of the game's own pixels on the way.
import math, random
import numpy as np
from PIL import Image
import storm as s
from clouds import paint, wave
from portrait import crackle, A

VW, VH = 260, 192           # the piece of the scene the film shows
LEFT, TOP = 30, 40          # where the drawing's corner is: his foot at the scene's 159th row, as the game's walkers stand
GROUND = 119
SPEED = 4                   # the road runs four pixels a frame (96 a second)
STRIKES = (0, 50, 98, 146)
AT = {0: 150, 50: 118, 98: 176, 146: 132}   # how far back each bolt falls
r = random.Random(9)
UPPER = [(r.uniform(70, 84), r.uniform(30, 47), r.uniform(7.5, 11), r.uniform(44, 64), r.randrange(40, 58)) for _ in range(s.N // 2)]
LOWER = [(r.uniform(62, 70), r.uniform(84, 112), r.uniform(3, 5.5), r.uniform(104, 114), r.randrange(24, 40)) for _ in range(s.N // 3)]
DROPS = [(r.uniform(60, 230), r.random(), r.choice((8, 9, 10)), r.random() < .5) for _ in range(90)]


def drift(age):
    """How far back something left behind has gone: slowly while it still clings to him, then with the road."""
    return SPEED * (age - 5 * (1 - math.exp(-age / 5)))


def trail(sheet, n):
    """The tail of storm: lumps torn from the mantle that swell, stretch back, darken and come apart."""
    far = []
    for k, (x, y, size, to, life) in enumerate(UPPER):
        age = (n - 2 * k) % s.N
        if age < life:
            p = age / life
            r = size * (.82 + .3 * min(1, p * 3)) * (1 if p < .55 else 1 - .45 * (p - .55) / .45)
            sway = 2 * math.sin(age * .2 + k) * p
            far.append((p, (x + drift(age), y + (to - y) * (1 - math.exp(-age / 16)) + sway, r, 100 + k, .8, max(0, (p - .45) / .55) ** 1.3 * 1.15, p * 3)))
    far.sort(key=lambda b: -b[0])
    paint(sheet, [lump for _, lump in far])


def low_mist(sheet, n):
    """Rolls of the mist about his foot stay behind on the road, one after another, and wear away."""
    for k in range(s.N // 12):
        age = (n - 12 * k) % s.N
        if age < 40:
            wave(sheet, k % 2, round(62 + SPEED * .86 * age), GROUND + 1, (age / 40) ** 1.2, 0, age / 14)


def shower(sheet, n, front):
    """The rain under the tail: it falls straight down on the world, so beside him it runs back."""
    for x, phase, turns, near in DROPS:
        if near != front:
            continue
        p = (turns * 2 * n / s.N + phase) % 1
        y = 62 + (GROUND + 1 - 62) * p * 1.1
        at = x + p * 30
        if p < .91:
            for d in range(5 if near else 4):
                sheet.dot(round(at - d * .55), round(y - d), s.CLOUD[(10 if d < 2 else 8) if near else (8 if d < 2 else 6)])
        else:
            q = (p - .91) / .09
            for d in ((-1, 1) if q < .5 else (-2, 2)):
                sheet.dot(round(at + d + q * 6), GROUND + (0 if q < .5 else -1), s.CLOUD[10 if near else 8])


def pools(sheet, n, lit):
    """His footprints: a puddle at every half second, with rings from the drops and the sky's light in it, that dries as it goes."""
    for k in range(s.N // 12):
        age = (n - 12 * k) % s.N
        if age > 60:
            continue
        x = 58 + SPEED * age
        half = min(13, 6 + age * 1.2) * (1 if age < 38 else 1 - (age - 38) / 26)
        if half < 2:
            continue
        y = GROUND + 2 + (k % 2) * 3
        tall = 2.2 if half > 6 else 1.3
        for dy in range(-3, 4):
            for dx in range(-14, 15):
                d = math.hypot(dx / half, dy / tall)
                if d <= 1:
                    edge = d > .72
                    c = s.CLOUD[8 if edge and dy < 0 else 6 if edge else 3 if dy > 0 else 4]
                    if lit > .3 and not edge:
                        c = s.CLOUD[9 if (dx + dy) % 3 else 10]
                    sheet.dot(round(x) + dx, y + dy, c)
        for born in (2, 14, 27):   # the rings
            ring = age - born
            if 0 <= ring < 11:
                rad = ring * 1.15 + 1
                for a in range(0, 360, 9):
                    dx, dy = math.cos(math.radians(a)) * rad, math.sin(math.radians(a)) * rad * .3
                    if math.hypot(dx / half, dy / tall) < 1:
                        sheet.dot(round(x + dx), round(y + dy), s.CLOUD[11 if ring < 3 else 10 if ring < 7 else 8])
        if age < 7:   # the splash as he lets go of it
            for d in range(-4, 5):
                far = d * (1 + age * .55)
                sheet.dot(round(x + far), round(y - 1 - abs(math.sin((age + 1) / 8 * math.pi)) * (6 - abs(d))), s.CLOUD[10 if age < 4 else 8])


def lean(sheet, most=5):
    """He leans into the way: every row a little further forward the higher it is, and the tip of the whirl drags behind."""
    px = sheet.px
    for y in range(px.shape[0]):
        own = y - sheet.oy
        d = -round(most * (1 - own / GROUND)) if own < 74 else round(((own - 74) / 46) ** 1.6 * 5)
        if d:
            row = np.zeros_like(px[y])
            if d < 0:
                row[:d] = px[y, -d:]
            else:
                row[d:] = px[y, :-d]
            px[y] = row


def layer(n):
    """Everything of his in frame n, already going right, and how bright the flash is."""
    lit = max((s.BEAT[(n - at) % s.N] for at in STRIKES if (n - at) % s.N < len(s.BEAT)), default=0.0)
    out = s.Sheet(LEFT, TOP, VW - LEFT - s.W, VH - TOP - s.H)
    pools(out, n, lit)
    shower(out, n, False)
    trail(out, n)
    glows = []
    for k in range(16):     # sheet lightning in the tail
        at = k * 12 + (k * 7) % 5
        age = (n - at) % s.N
        if age < len(s.BEAT):
            glows.append((95 + (k * 53) % 95 + SPEED * age, 46 + (k * 17) % 16, 15 + (k * 5) % 7, s.BEAT[age]))
    s.light(out, n, glows, lit * .5)
    low_mist(out, n)
    him = s.Sheet(LEFT, TOP, VW - LEFT - s.W, VH - TOP - s.H)
    s.figure(him, n, strikes=STRIKES, wind=1.0)
    lean(him)
    out.px[him.px[..., 3] > 0] = him.px[him.px[..., 3] > 0]
    for at in STRIKES:
        age = (n - at) % s.N
        if age < 44:
            back = AT[at] + SPEED * age
            if age < 7:
                s.strike(out, (AT[at] - 8 + SPEED * age * .6, 58), (back, GROUND + 1), at * 3 + 1, age, forks=4)
            crackle(out, (back, GROUND + 1), age, at, 13)
            if age >= 14:    # the scorched spot goes on glowing
                rr = random.Random(at)
                for k in range(9):
                    if rr.random() < 1 - (age - 14) / 30:
                        sheet_x = back + rr.randint(-6, 6)
                        out.dot(sheet_x, GROUND + 1 + rr.randint(0, 1), s.BOLT[3 if (n + k) % 4 == 0 and age < 30 else 1 if age < 30 else 0])
    shower(out, n, True)
    return out.px[:, ::-1], lit
