# ride.py: „Chmurnik” in the saddle. To the waist he is the drawing itself; below it a storm cloud lies over the horse's back
# and hangs down its side where others have a leg. As in march.py all of his is drawn facing left and turned round at the end.
import json, math, random
import numpy as np
from PIL import Image
import storm as s
import march as m
from clouds import paint, wave
from portrait import crackle, A

VW, VH, SPEED = m.VW, m.VH, m.SPEED
HORSE = json.load(open('/tmp/claude-0/s/948221237035/scratchpad/invwt/data/animations.json'))['walk']['mounts']['horse']
sheet_ = Image.open('/tmp/claude-0/s/948221237035/scratchpad/invwt/src/client/' + HORSE['file']).convert('RGBA')
HW, HH = HORSE['width'], HORSE['height']
STEPS = [np.array(sheet_.crop((k * HW, 0, k * HW + HW, HH))).astype(np.int32) for k in range(HORSE['frames'])]
HX, HY = VW - HW - 6, VH - 18 - HH          # the horse's place, its hooves where the game has them
WAIST, MIDDLE = 71, 53                      # the drawing's waist and the middle of his body
STRIKES = (0, 50, 98, 146)
AT = {0: 160, 50: 126, 98: 182, 146: 140}
r = random.Random(21)
TAIL = [(r.uniform(68, 84), r.uniform(28, 46), r.uniform(8, 11.5), r.uniform(38, 57), r.randrange(44, 62)) for _ in range(s.N // 2)]
OVER = [(r.uniform(66, 76), r.uniform(70, 78), r.uniform(5, 7.5), r.uniform(74, 84), r.randrange(20, 34)) for _ in range(s.N // 3)]
# the cloud in the saddle: its lumps (x, y, radius, turns of its breath, phase), the last ones hanging down the horse's side
SEAT = [(48, 109, 2.8, 2, .15), (49, 103, 4.4, 3, .8), (51, 97, 6, 2, .5), (74, 79, 6.5, 2, .4), (53, 90, 7.6, 3, .05), (66, 77, 8, 3, .1), (36, 77, 5.5, 3, .7),
        (47, 83, 8, 3, .35), (59, 83, 8.5, 2, .65), (43, 75, 6.5, 2, .2), (61, 74, 6.5, 3, .55), (52, 76, 7.5, 2, .9)]


# where and when each hoof comes down, read off the trot's own pictures: (picture, x on the horse), and the row of the road
STAMPS, SOLE = [(5, 111), (11, 64), (18, 117), (23, 60)], 114


def layer(n):
    """Frame n: what is behind the horse, the horse, and what is before it, all going right, and the flash."""
    step = n % HORSE['frames']
    sx, sy = HORSE['seats'][step]
    ox = VW - 1 - (HX + sx) - MIDDLE
    oy = HY + sy - WAIST
    ground = HY + SOLE - oy                 # the road under the hooves, in his own rows
    new = lambda: s.Sheet(ox, oy, VW - ox - s.W, VH - oy - s.H)
    lit = max((s.BEAT[(n - at) % s.N] for at in STRIKES if (n - at) % s.N < len(s.BEAT)), default=0.0)
    # ---- behind the horse
    back = new()
    for k, (x, phase, turns, near) in enumerate(m.DROPS):
        p = (turns * 2 * n / s.N + phase) % 1
        y = 58 + (ground - 58) * p * 1.08
        if p < .925:
            for d in range(5 if near else 4):
                back.dot(round(x + p * 34 - d * .55), round(y - d), s.CLOUD[(10 if d < 2 else 8) if near else (8 if d < 2 else 6)])
        else:
            q = (p - .925) / .075
            for d in ((-1, 1) if q < .5 else (-2, 2)):
                back.dot(round(x + 32 + d + q * 6), ground - (0 if q < .5 else 1), s.CLOUD[10 if near else 8])
    far = []
    for k, (x, y, size, to, life) in enumerate(TAIL):
        age = (n - 2 * k) % s.N
        if age < life:
            p = age / life
            rad = size * (.82 + .3 * min(1, p * 3)) * (1 if p < .55 else 1 - .45 * (p - .55) / .45)
            far.append((p, (x + m.drift(age), y + (to - y) * (1 - math.exp(-age / 16)) + 2 * math.sin(age * .2 + k) * p, rad, 300 + k, .8, max(0, (p - .45) / .55) ** 1.3 * 1.15, p * 3)))
    far.sort(key=lambda b: -b[0])
    paint(back, [b for _, b in far])
    glows = []
    for k in range(18):
        at = k * 10 + (k * 7) % 5 + 4
        age = (n - at) % s.N
        if age < len(s.BEAT):
            glows.append((92 + (k * 53) % 100 + SPEED * age, 40 + (k * 17) % 16, 15 + (k * 5) % 7, s.BEAT[age]))
    s.light(back, n, glows, lit * .5)
    # ---- before the horse
    front = new()
    # the rump under a thin roll of cloud that keeps sliding off it
    over = []
    for k, (x, y, size, to, life) in enumerate(OVER):
        age = (n - 3 * k) % s.N
        if age < life:
            p = age / life
            over.append((p, (x + m.drift(age) * .8, y + (to - y) * p, size * (.8 + .3 * min(1, p * 3)) * (1 - .4 * p), 500 + k, .72, max(0, (p - .25) / .75) * 1.1, p * 2)))
    over.sort(key=lambda b: -b[0])
    paint(front, [b for _, b in over])
    # rain out of the cloud in the saddle
    for k in range(26):
        rr = random.Random(k * 7 + 3)
        x0, phase, turns = rr.uniform(38, 74), rr.random(), rr.choice((9, 10, 12))
        p = (turns * 2 * n / s.N + phase) % 1
        y = 88 + (ground - 88) * p
        for d in range(4):
            front.dot(round(x0 + p * 16 - d * .5), round(y - d), s.CLOUD[10 if d < 2 else 8])
    # himself down to the waist, with the staff before him
    him = new()
    s.figure(him, n, strikes=STRIKES, wind=1.0)
    own = np.arange(him.px.shape[0]) - him.oy
    cols = np.arange(him.px.shape[1]) - him.ox
    keep = (own[:, None] <= WAIST - 1) & ~((own[:, None] > 60) & (cols[None, :] > 62) & (own[:, None] > 74))
    rod = np.zeros_like(keep)
    for y in range(58, 96):
        a = round(s.staff_x(y))
        rod[y + him.oy, a - 2 + him.ox:a + 3 + him.ox] = True
    mask = (him.px[..., 3] > 0) & (keep | rod & (own[:, None] <= 95) & (him.px[..., 2] - him.px[..., 0] < 12))
    him.px[~mask] = 0
    for y in range(him.px.shape[0]):   # leaning into the ride from the waist up
        d = -round(4 * (WAIST - own[y]) / WAIST) if own[y] < WAIST else 0
        if d:
            row = np.zeros_like(him.px[y]); row[:d] = him.px[y, -d:]; him.px[y] = row
    front.px[him.px[..., 3] > 0] = him.px[him.px[..., 3] > 0]
    # the cloud in the saddle laps over his waist, so he grows out of it; the staff stands before it
    lumps = []
    for k, (x, y, size, turns, phase) in enumerate(SEAT):
        breath = s.wave(n, turns, phase)
        hang = max(0, y - 80) / 28
        lumps.append((x + hang * (3 + 2 * s.wave(n, 4, phase * .3)), y + .6 * breath, size * (1 + .07 * breath), 600 + k, .85, 0, hang * 1.2))
    paint(front, lumps)
    pools = []
    for k in range(14):
        at = k * 14 + 6
        age = (n - at) % s.N
        if age < len(s.BEAT):
            pools.append((44 + (k * 11) % 26, 76 + (k * 7) % 14, 13, s.BEAT[age] * .9))
    s.light(front, n, pools, 0)
    for y in range(60, 95):
        for x in range(round(s.staff_x(y)) - 2, round(s.staff_x(y)) + 3):
            if s.staff[y, x] or s.SOLID[y, x] and s.LUM[y, x] < 90 and s.WARM[y, x] > -9 and abs(x - s.staff_x(y) - .5) < 2:
                front.dot(x - (0 if y >= WAIST else round(4 * (WAIST - y) / WAIST)), y, s.SRC[y, x, :3])
    # every hoof strikes water and sparks out of the road
    for lap in range(s.N // HORSE['frames']):
        for j, (k, hx) in enumerate(STAMPS):
            age = (n - lap * HORSE['frames'] - k) % s.N
            if age < 30:
                x = VW - 1 - (HX + hx) - ox + SPEED * age
                seed = lap * 40 + j
                if age < 8:
                    for d in range(-4, 5):
                        front.dot(round(x + d * (1 + age * .5)), round(ground - abs(math.sin((age + 1) / 9 * math.pi)) * (7 - abs(d))), s.CLOUD[11 if age < 3 else 10 if age < 6 else 8])
                if age < 13:
                    crackle(front, (round(x), ground), age + 2, seed, 9)
                elif (age + j) % 3:
                    front.dot(round(x) + (seed % 3) - 1, ground, s.BOLT[1 if age < 22 else 0])
    for at in STRIKES:
        age = (n - at) % s.N
        if age < 30:
            behind = AT[at] + SPEED * age
            if age < 7:
                s.strike(front, (AT[at] - 8 + SPEED * age * .6, 52), (behind, ground), at * 3 + 5, age, forks=4)
            crackle(front, (behind, ground), age, at + 900, 13)
    return back.px[:, ::-1], STEPS[step], front.px[:, ::-1], lit


def whole(n):
    """The three layers as one, for scene.py."""
    back, horse, front, lit = layer(n)
    out = back.copy()
    view = out[HY:HY + HH, HX:HX + HW]
    on = horse[..., 3] > 0
    c = horse[..., :3]
    if lit:
        lum = (c * [.3, .59, .11]).sum(-1, keepdims=True)
        c = np.clip(c * (1 + .5 * lit) + np.array([24, 26, 50]) * lit * (.2 + lum / 170), 0, 255).round().astype(np.int32)
    view[on] = np.concatenate([c, np.full((*c.shape[:2], 1), 255)], -1)[on]
    out[front[..., 3] > 0] = front[front[..., 3] > 0]
    return out, lit
