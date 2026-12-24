# portrait.py: the portrait's window (96 × 128) with „Chmurnik” in motion
import math, random
import numpy as np
from PIL import Image
import storm as s

A = '/tmp/claude-0/s/948221237035/scratchpad/invwt/src/client/art/'
STRIKES = (44, 122)   # the frames of the two big bolts
GROUND = 119


def ground_of(name):
    return np.array(Image.open(f'{A}cosmetics/{name}.png').convert('RGB')).astype(np.int32)


def flash(n, strikes=STRIKES):
    return max((s.BEAT[(n - at) % s.N] for at in strikes if (n - at) % s.N < len(s.BEAT)), default=0.0)


def lit_ground(back, k):
    """The place behind in a flash: its lights lighter, its darks a cold blue."""
    if not k:
        return back
    k = round(k * 4) / 4
    lum = (back * [.3, .59, .11]).sum(-1, keepdims=True)
    return np.clip(back * (1 + .55 * k) + np.array([34, 36, 62]) * k * (.4 + lum / 160), 0, 255).round().astype(np.int32)


def crackle(sheet, foot, age, seed, reach=13):
    """Where a bolt hits: light on the ground, then little veins of it that run apart and go out."""
    if not 0 <= age < 14:
        return
    r = random.Random(seed)
    x0, y0 = foot
    if age < 5:
        wide = [5, 8, 7, 5, 3][age]
        for x in range(-wide, wide + 1):
            for y in (0, 1) if abs(x) < wide * .6 else (0,):
                sheet.dot(x0 + x, y0 + y, s.BOLT[5 if abs(x) < wide * .4 else 3])
    far = min(reach, 3 + age * 2)
    for k in range(6):
        way = (-1 if k % 2 else 1) * r.uniform(.4, 1)
        path = s.trace(s.bolt_path((x0, y0), (x0 + way * reach, y0 + r.uniform(-3, 3)), seed + k, .3))
        for x, y in path[max(0, (age - 5) * 2):round(far)]:
            sheet.dot(x, y, s.BOLT[5 if age < 3 else 3 if age < 7 else 1 if age < 11 else 0])
    for k in range(9):  # sparks thrown up
        vx, vy = r.uniform(-1.3, 1.3), -r.uniform(1.2, 2.6)
        x, y = x0 + vx * age, y0 + vy * age + .17 * age * age
        if y < y0 + 1:
            sheet.dot(round(x), round(y), s.BOLT[5 if age < 4 else 3 if age < 8 else 1])


def picture(n, back):
    sheet = s.Sheet()
    s.rain(sheet, n, False)
    # the bolt behind him to his left side comes from the ball, the one on the right from the cloud on his shoulder
    a, b = (n - STRIKES[0]) % s.N, (n - STRIKES[1]) % s.N
    whole = s.figure(sheet, n, strikes=STRIKES)
    if a < 14:
        s.strike(sheet, (83, 44), (89, GROUND), 311, a, forks=4)
        crackle(sheet, (89, GROUND), a, 17, 11)
    if b < 14:
        s.strike(sheet, (15, 15), (7, -2), 97, b, forks=2, wide=False)
        s.strike(sheet, (13, 24), (8, GROUND), 552, b, forks=4)
        crackle(sheet, (8, GROUND), b, 23, 11)
    s.rain(sheet, n, True)
    ground = lit_ground(back, flash(n))
    solid = sheet.px[..., 3] > 0
    out = ground.copy()
    out[solid] = sheet.px[..., :3][solid]
    return out.astype(np.uint8)


if __name__ == '__main__':
    import sys
    z = int(sys.argv[1]); names = sys.argv[2].split(','); frames = list(map(int, sys.argv[3].split(',')))
    W = Image.new('RGB', (len(frames) * (96 * z + 6), len(names) * (128 * z + 6)), (200, 0, 200))
    for j, name in enumerate(names):
        back = ground_of(name)
        for k, n in enumerate(frames):
            W.paste(Image.fromarray(picture(n, back)).resize((96 * z, 128 * z), 0), (k * (96 * z + 6), j * (128 * z + 6)))
    W.save('view.png'); print(W.size)
