"""The films of „Ostatnie Cięcie” for the author, one of the portrait and one of the walk and
then the ride for each of the two, with a still of each:

    python3 -B films.py <folder> [him|her] [portrait|way]

The portrait stands on the ground of its card in the Sklep Systemu (styles.css .shop-show), for
the whole loop, so that the film goes round without a seam. The walk and the ride have two
wakings of the mask each, at the pace of the game."""
import os
import subprocess
import sys
import tempfile

import numpy as np
from PIL import Image

from stage import Lives, Stage, TICKS, big, film

HERE = os.path.dirname(os.path.abspath(__file__))
WHO = {'him': ('male', 'on'), 'her': ('female', 'ona')}
Z, WAKING = 10, 48 / TICKS
# Round the portrait, in pixels of the drawing: over the head, beside it and under the
# feet, where the player's buttons are.
OVER, BESIDE, UNDER = 7, 8, 16


def dumped(who, place, folder):
    out = os.path.join(folder, f'{who}-{place}.raw')
    subprocess.run(['node', os.path.join(HERE, 'dump.mjs'), 'fire', 'skin-last-cut', who, place, out], check=True, cwd=HERE)
    return Lives(out)


def ground(width, height):
    """The card's: a calm light behind the figure on a dark ground, one of the page's pixels to half a pixel of the drawing."""
    y, x = np.mgrid[0:height, 0:width]
    far = np.hypot((x + 0.5 - width * 0.5) / (75 * Z), (y + 0.5 - height * 0.55) / (85 * Z))
    stops = [(0, (0x2b, 0x34, 0x2f)), (0.62, (0x17, 0x1d, 0x18)), (1, (0x10, 0x14, 0x10))]
    shade = np.stack([np.interp(far, [at for at, _ in stops], [colour[k] for _, colour in stops]) for k in range(3)], -1)
    # (Dithered, so that the film shows no rings.)
    return np.clip(shade + np.random.default_rng(1).random(far.shape)[..., None], 0, 255).astype(np.uint8)


def portrait(one, fps=24):
    still = ground((96 + 2 * BESIDE) * Z, (OVER + 128 + UNDER) * Z)
    for n in range(one.n * fps // TICKS):
        if n % (fps // TICKS) == 0:
            picture = still.copy()
            px = big(one.px[n * TICKS // fps], Z)
            part = picture[OVER * Z:(OVER + 128) * Z, BESIDE * Z:(BESIDE + 96) * Z]
            part[:] = np.where(px[..., 3:] > 0, px[..., :3], part)
        yield picture


def way(walk, ride, fps=60):
    """Two wakings on foot, then two in the saddle."""
    s = Stage(160, 166, Z)
    for n in range(round(2 * WAKING * fps)):
        yield s.walk(walk, n / fps, 40)
    for n in range(round(2 * WAKING * fps)):
        yield s.ride(ride, n / fps, 30)


def main(folder, only='', what=''):
    os.makedirs(folder, exist_ok=True)
    with tempfile.TemporaryDirectory() as raw:
        for name, (who, short) in WHO.items():
            if only and only != name:
                continue
            if what != 'way':
                one = dumped(who, 'portrait', raw)
                film(f'{folder}/ostatnie-ciecie-{short}-portret.mp4', portrait(one), 24)
                # The mask awake, the gust in the fire; and the light on the blade.
                for tick, piece in ((17, 'portret'), (23, 'portret-ciecie')):
                    Image.fromarray(next(frame for n, frame in enumerate(portrait(one)) if n == 3 * tick)).save(f'{folder}/ostatnie-ciecie-{short}-{piece}.png', optimize=True)
            if what != 'portrait':
                walk, ride = dumped(who, 'walk', raw), dumped(who, 'ride', raw)
                film(f'{folder}/ostatnie-ciecie-{short}-chod-i-jazda.mp4', way(walk, ride), 60, 21)
                s = Stage(160, 166, Z)
                for tick, piece in ((18, 'chod'), (25, 'chod-ciecie')):
                    Image.fromarray(s.walk(walk, (48 + tick + 0.5) / TICKS, 40)).save(f'{folder}/ostatnie-ciecie-{short}-{piece}.png', optimize=True)
                for tick, piece in ((18, 'jazda'), (25, 'jazda-ciecie')):
                    Image.fromarray(s.ride(ride, (48 + tick + 0.5) / TICKS, 30)).save(f'{folder}/ostatnie-ciecie-{short}-{piece}.png', optimize=True)


if __name__ == '__main__':
    main(*sys.argv[1:])
