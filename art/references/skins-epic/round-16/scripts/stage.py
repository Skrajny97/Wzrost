# stage.py: what the game's own painters drew (dump.mjs) on the game's own road at the game's own speeds (data/animations.json),
# every pixel of the drawing Z x Z pixels of the film; road and land slide by whole pixels of the film, never of the drawing
# (DECISIONS, Epickie skórki, 15). By itself a sheet of ticks side by side, to look at each:
#   stage.py <dump.raw> portrait|walk|ride <out.png> <first tick> <how many> <across> [zoom]
import json
import os
import subprocess
import sys

import numpy as np
from PIL import Image

R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../../../')
A = R + 'src/client/art/scenes/'
G = json.load(open(R + 'data/animations.json'))['walk']
ROAD, LAND, TICKS = G['pathSpeed'], G['landSpeed'], 8
WALKER, RIDE = 28, 18       # styles.css: the walker's picture stands 28, the mount's 18 pixels over the bottom of the scene


def rgba(path):
    return np.array(Image.open(path).convert('RGBA'))


def big(a, k):
    return a.repeat(k, 0).repeat(k, 1)


class Lives:
    """A figure at each of its ticks and the marks of its steps, as dump.mjs stored them."""

    def __init__(s, raw):
        s.info = json.load(open(raw + '.json'))
        s.w, s.h, s.n, s.room = (s.info[k] for k in ('width', 'height', 'ticks', 'room'))
        s.px = np.fromfile(raw, np.uint8).reshape(s.n, s.h, s.w, 4)
        if 'life' in s.info:
            m = s.info['mark']
            s.marks = np.fromfile(raw + '.marks', np.uint8).reshape(len(s.info['marks']), s.info['life'], m['height'], m['width'], 4)


class Stage:
    """A scene W x H of the drawing's pixels; walk and ride give its picture at second t."""

    def __init__(s, W, H, Z=10, land='windfalls'):
        s.W, s.H, s.Z = W, H, Z
        whole = big(rgba(f'{A}lands/{land}.png'), 2)
        s.land, s.path, s.mounts = whole[max(0, whole.shape[0] - H):], big(rgba(A + 'path.png'), 3), {}

    def slid(s, strip, shift, out):
        """A strip that goes round, `shift` pixels of the film on, along the bottom."""
        Z, (h, w) = s.Z, strip.shape[:2]
        seen = np.repeat(strip[:, ((np.arange(s.W * Z) + shift) // Z) % w], Z, 0)[-s.H * Z:]
        on = seen[..., 3:] > 127
        out[s.H * Z - seen.shape[0]:] = np.where(on, seen[..., :3], out[s.H * Z - seen.shape[0]:])

    def gone(s, t):
        """How far the road has gone back at second t, in pixels of the film."""
        return round(t * ROAD * s.Z)

    def scene(s, t):
        out = np.zeros((s.H * s.Z, s.W * s.Z, 3), np.uint8)
        s.slid(s.land, round(t * LAND * s.Z), out)
        s.slid(s.path, s.gone(t), out)
        return out

    def put(s, out, picture, x, y):
        """A picture of the drawing's pixels with its corner at x, y of the film."""
        a = big(picture, s.Z)
        x0, y0, x1, y1 = max(0, x), max(0, y), min(out.shape[1], x + a.shape[1]), min(out.shape[0], y + a.shape[0])
        if x1 > x0 and y1 > y0:
            part = a[y0 - y:y1 - y, x0 - x:x1 - x]
            out[y0:y1, x0:x1] = np.where(part[..., 3:] > 0, part[..., :3], out[y0:y1, x0:x1])

    def walk(s, one, t, left):
        """`left`: the column the walker's 128 wide picture begins at."""
        Z, out, m, top = s.Z, s.scene(t), one.info['mark'], s.H - WALKER - 128
        for n, mark in enumerate(one.info['marks']):
            since = t * TICKS - mark['tick']
            age = since % 48
            if since < 0 or age >= one.info['life']:
                continue
            s.put(out, one.marks[n, int(age + 1e-6)], (left - one.room['left'] + mark['x'] - m['x']) * Z - s.gone(t) + s.gone(t - age / TICKS), (top - one.room['top'] + mark['y'] - m['y']) * Z)
        s.put(out, one.px[int(t * TICKS + 1e-6) % one.n], (left - one.room['left']) * Z, (top - one.room['top']) * Z)
        return out

    def ride(s, one, t, left, mount='horse'):
        """`left`: the column the mount's picture begins at."""
        Z, out, m, M = s.Z, s.scene(t), one.info['mark'], G['mounts'][mount]
        w, h, fps, hooves, life = M['width'], M['height'], M['fps'], M['hooves'], one.info['life'] / TICKS
        if mount not in s.mounts:
            s.mounts[mount] = rgba(R + 'src/client/' + M['file'])
        top, k = s.H - RIDE - h, int(t * fps + 1e-6) % M['frames']
        for turn in range(int(t * fps / hooves['stride']) + 1):
            for n, (fall, x, y) in enumerate(hooves['falls']):
                age = t - (turn * hooves['stride'] + fall) / fps
                if 0 <= age < life:
                    s.put(out, one.marks[(turn * len(hooves['falls']) + n) % len(one.marks), min(one.info['life'] - 1, int(age * TICKS + 1e-6))], (left + x - m['x']) * Z - s.gone(t) + s.gone(t - age), (top + y - m['y']) * Z)
        s.put(out, s.mounts[mount][:, k * w:k * w + w], left * Z, top * Z)
        sx, sy = M['seats'][k]
        s.put(out, one.px[int(t * TICKS + 1e-6) % one.n], (left + sx - 42 - one.room['left']) * Z, (top + sy - 67 - one.room['top']) * Z)
        return out


def film(out, frames, fps, crf=17):
    """Writes the pictures as H.264 and gives back how many there were."""
    p, n = None, 0
    for frame in frames:
        if p is None:
            p = subprocess.Popen(['nice', '-n', '10', 'ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{frame.shape[1]}x{frame.shape[0]}', '-r', str(fps), '-i', '-', '-c:v', 'libx264', '-threads', '2', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-crf', str(crf), '-preset', 'medium', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-vf', 'scale=out_color_matrix=bt709', '-movflags', '+faststart', out], stdin=subprocess.PIPE)
        p.stdin.write(frame.tobytes())
        n += 1
    p.stdin.close()
    assert p.wait() == 0
    print(os.path.basename(out), frame.shape[1::-1], round(n / fps, 2), 's', os.path.getsize(out) // 1024, 'kB', flush=True)
    return n


def main(raw, place, out, first, many, across, zoom='4'):
    one, tiles, s = Lives(raw), [], Stage(160, 166, int(zoom))
    for tick in range(int(first), int(first) + int(many)):
        if place == 'portrait':
            px = big(one.px[tick % one.n], int(zoom))
            tiles.append(np.where(px[..., 3:] > 0, px[..., :3], np.array((31, 38, 33), np.uint8)).astype(np.uint8))
        else:
            tiles.append(s.walk(one, tick / TICKS, 40) if place == 'walk' else s.ride(one, tick / TICKS, 30))
    h, w = tiles[0].shape[:2]
    page = np.full((-(-len(tiles) // int(across)) * (h + 4), int(across) * (w + 4), 3), 20, np.uint8)
    for n, tile in enumerate(tiles):
        y, x = n // int(across) * (h + 4), n % int(across) * (w + 4)
        page[y:y + h, x:x + w] = tile
    Image.fromarray(page).save(out)


if __name__ == '__main__':
    main(*sys.argv[1:])
