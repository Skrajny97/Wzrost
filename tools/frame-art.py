#!/usr/bin/env python3
"""The frames of the portrait (Sklep Systemu), thinner: the same drawings at the figure's own scale.

The author, 31.12.2026: „teraz serio ramki są zdecydowanie za grube”. The frames were drawn
120 x 160 (art/references/frames, PixelLab) and shown with their pixels half as large again as
those of the figure, which had been made smaller (DECISIONS.md, „Portrety: cieńsze ramki”).
Here each one becomes 180 x 240 with its own pixels: the corners and the ornaments stay as they
are, and the parts between them go on, made of their own columns. Where one column follows
another it did not stand beside, the two that differ least are looked for, and the cut between
them goes along the line that shows the least.

    python3 -I tools/frame-art.py [frame-gold …]     writes src/client/art/cosmetics/<frame>.png
                                                     and prints each one's window for data/cosmetics.json
"""
import os
import sys

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FROM = os.path.join(HERE, 'art/references/frames/')
TO = os.path.join(HERE, 'src/client/art/cosmetics/')

def feature(strip):
    a = strip.astype(float) / 255; a = np.concatenate([a[..., :3] * a[..., 3:], a[..., 3:] * 1.5], -1)
    return a.transpose(1, 0, 2).reshape(strip.shape[1], -1)

def jump_cost(f, part, W=4):
    """[i, k]: how badly column k, and those round it, would stand after column i. `part`: which strip each column is of."""
    n = len(f); d = ((f[:, None, :] - f[None, :, :]) ** 2).sum(-1); C = np.full((n, n), 1e6)
    for i in range(n):
        for k in range(n):
            s = m = 0
            for w in range(-W, W):
                a, b = i + 1 + w, k + w
                if 0 <= a < n and 0 <= b < n and part[a] == part[i] and part[b] == part[k]: g = 1 / (1 + abs(w + 0.5)); s += g * d[a, b]; m += g
            if m > 1.5: C[i, k] = s / m
    return C

def stretch(strip, part, a, b, length, also=(), ban=(), run=6, jump=0.6, W=4):
    """The columns that make the part a..b (b not in it) of the strip `length` long: from a to b - 1, in runs of at least `run`, also with those of `also`."""
    f = feature(strip); n = strip.shape[1]; C = jump_cost(f, part, W) / (strip.shape[0] / 20) + jump; ok = np.zeros(n, bool); ok[a:b] = True
    for lo, hi in also: ok[lo:hi] = True
    for lo, hi in ban: ok[lo:hi] = False
    ok[a] = ok[b - 1] = True; INF = 1e9
    best = np.full((length, n, run), INF); prev = np.full((length, n, run, 2), -1, int); best[0, a, 0] = 0
    for t in range(1, length):
        for j in range(n):
            if not ok[j]: continue
            if j > 0 and ok[j - 1] and part[j - 1] == part[j]:
                for r in range(run):
                    r2 = min(run - 1, r + 1); c = best[t - 1, j - 1, r]
                    if c < best[t, j, r2]: best[t, j, r2] = c; prev[t, j, r2] = (j - 1, r)
            src = np.where(ok, best[t - 1, :, run - 1] + C[:, j], INF)
            if j > 0 and part[j - 1] == part[j]: src[j - 1] = INF
            i = int(np.argmin(src))
            if src[i] < best[t, j, 0]: best[t, j, 0] = src[i]; prev[t, j, 0] = (i, run - 1)
    r = int(np.argmin(best[length - 1, b - 1])); total = best[length - 1, b - 1, r]; assert total < INF, ('no way', a, b, length)
    path = [b - 1]; j = b - 1; t = length - 1
    while t > 0: j, r = prev[t, j, r]; path.append(int(j)); t -= 1
    return path[::-1], float(total)

def seams(strip, part, path, over=3):
    """For every pixel of the longer strip the column it is taken from: each jump is cut along the least visible line. -1: nothing."""
    H = strip.shape[0]; take = np.tile(np.array(path), (H, 1)); f = strip.astype(float); f = np.concatenate([f[..., :3] * f[..., 3:] / 255, f[..., 3:]], -1); n = strip.shape[1]
    for t in range(1, len(path)):
        i, k = path[t - 1], path[t]
        if i < 0 or k < 0 or (k == i + 1 and part[i] == part[k]): continue
        w = [x for x in range(-over, over) if 0 <= i + 1 + x < n and 0 <= k + x < n and 0 <= t + x < len(path) and part[i + 1 + x] == part[i] and part[k + x] == part[k]]
        if len(w) < 2: continue
        D = np.stack([((f[:, i + 1 + x] - f[:, k + x]) ** 2).sum(-1) for x in w], 1)
        for y in range(1, H):
            for x in range(len(w)): D[y, x] += D[y - 1, max(0, x - 1):x + 2].min()
        x = int(np.argmin(D[-1])); cut = [0] * H; cut[-1] = x
        for y in range(H - 2, -1, -1): lo = max(0, x - 1); x = lo + int(np.argmin(D[y, lo:x + 2])); cut[y] = x
        for y in range(H):
            for m, x in enumerate(w): take[y, t + x] = i + 1 + x if m < cut[y] else k + x
    return take

def runs(path):
    r = []; s = e = path[0]
    for p in path[1:]:
        if p == e + 1: e = p
        else: r.append((s, e)); s = e = p
    r.append((s, e)); return r

W0, H0, W1, H1 = 120, 160, 180, 240
K = lambda a, b: ('keep', a, b)
G = lambda a, b, add, also=(), ban=(), **o: ('grow', a, b, add, also, ban, o)
N = lambda n: ('none', n)
# Strips: a band and its kin, one after another, so that a part can go on with columns of theirs: F the same turned round along its length, X the band opposite turned over, XF both.
F, X, XF = 1, 2, 3
def at(strip, lo, hi, n): return (strip * n + lo, strip * n + hi)
def kin(im, side, lo, hi):
    H, W = im.shape[:2]
    get = {'top': lambda a: a[lo:hi], 'bottom': lambda a: a[H - hi:H - lo], 'left': lambda a: a[:, lo:hi].transpose(1, 0, 2), 'right': lambda a: a[:, W - hi:W - lo].transpose(1, 0, 2)}[side]
    own = get(im); other = get(im[::-1] if side in ('top', 'bottom') else im[:, ::-1]); s = np.concatenate([own, own[:, ::-1], other, other[:, ::-1]], 1); n = own.shape[1]
    return s, np.repeat(np.arange(4), n), n
def band(im, side, lo, hi, parts, path=None):
    s, part, n = kin(im, side, lo, hi); cost = []
    if path is None:
        path = []
        for p in parts:
            if p[0] == 'keep': path += list(range(p[1], p[2]))
            elif p[0] == 'none': path += [-1] * p[1]
            else: q, c = stretch(s, part, p[1], p[2], p[2] - p[1] + p[3], p[4], p[5], **p[6]); path += q; cost.append(round(c, 1))
    N1 = W1 if side in ('top', 'bottom') else H1; assert len(path) == N1, (side, len(path), N1, runs(path)); return seams(s, part, path), path, cost
def put(out, im, side, lo, hi, take, rows=None):
    s, _, _ = kin(im, side, lo, hi); H = hi - lo; L = np.zeros((H, take.shape[1], 4), np.uint8)
    for y in range(H): ok = take[y] >= 0; L[y, ok] = s[y, take[y][ok]]
    if side in ('left', 'right'):
        L = L.transpose(1, 0, 2); x0 = lo if side == 'left' else W1 - hi; a, b = rows; out[a:b, x0:x0 + H] = L[a:b]
    else:
        y0 = lo if side == 'top' else H1 - hi; out[y0:y0 + H] = L
top60 = lambda a, b, c, d: [K(0, a), G(a, b, 30), K(b, c), G(c, d, 30), K(d, 120)]
side80 = lambda a, b, c, d: [K(0, a), G(a, b, 40), K(b, c), G(c, d, 40), K(d, 160)]
R = {
 'frame-gold': dict(top=[(0, 30, top60(29, 47, 73, 91))], bottom=[(0, 30, top60(29, 47, 73, 91))], left=(27, side80(33, 63, 97, 127)), right=(27, 'same')),
 'frame-system': dict(top=[(0, 28, [K(0, 40), G(40, 80, 60), K(80, 120)])], bottom=[(0, 28, [K(0, 40), G(40, 80, 60), K(80, 120)])], left=(28, side80(29, 51, 109, 131)), right=(28, 'same')),
 'frame-forest': dict(top=[(0, 40, [K(0, 23), G(23, 87, 60), K(87, 120)])], bottom=[(0, 45, [K(0, 29), G(29, 93, 60), K(93, 120)])], left=(32, [K(0, 29), G(29, 116, 80), K(116, 160)]), right=(32, [K(0, 33), G(33, 113, 80), K(113, 160)])),
 'frame-stars': dict(top=[(0, 37, top60(27, 43, 77, 93))], bottom=[(0, 26, [K(0, 33), G(33, 87, 60), K(87, 120)])], left=(30, [K(0, 85), G(85, 121, 80), K(121, 160)]), right=(30, 'same')),
 'frame-chram': dict(top=[(0, 35, top60(24, 44, 76, 96))], bottom=[(0, 32, [K(0, 24), G(24, 96, 60), K(96, 120)])], left=(27, [K(0, 27), G(27, 51, 40), K(51, 120), G(120, 133, 40, also=[(33, 51)]), K(133, 160)]), right=(27, 'same')),
 'frame-szron': dict(top=[(0, 46, [K(0, 27), G(27, 93, 60), K(93, 120)])], bottom=[(0, 52, [K(0, 44), G(44, 76, 60), K(76, 120)])], left=(34, [K(0, 29), G(29, 101, 80), K(101, 160)]), right=(34, [K(0, 29), G(29, 101, 80), K(101, 160)])),
 'frame-newyear': dict(top=[(0, 34, top60(35, 44, 76, 85))], bottom=[(0, 30, top60(35, 49, 71, 85))], left=(36, [K(0, 39), G(39, 121, 80), K(121, 160)]), right=(36, 'same')),
 'frame-gate': dict(top=[(0, 48, [K(0, 44), G(44, 87, 60), K(87, 120)])], bottom=[(0, 48, [K(0, 39), G(39, 81, 60), K(81, 120)])], left=(28, [K(0, 74), G(74, 127, 80), K(127, 160)]), right=(28, 'same')),
}
def build(name, extra=(), log=False):
    ims = [np.array(Image.open(FROM + n + '.png').convert('RGBA')) for n in (name, *extra)]; outs = [np.zeros((H1, W1, 4), np.uint8) for _ in ims]; r = R[name]; tt, tb = max(b[1] for b in r['top']), max(b[1] for b in r['bottom']); path = None; maps = {}
    for side in ('left', 'right'):
        th, parts = r[side]; take, path, cost = band(ims[0], side, 0, th, parts, path if parts == 'same' else None); maps[side] = path
        if log: print(name, side, cost, runs(path))
        for im, out in zip(ims, outs): put(out, im, side, 0, th, take, (tt, H1 - tb))
    for side in ('top', 'bottom'):
        for lo, hi, parts in r[side]:
            take, path, cost = band(ims[0], side, lo, hi, parts); maps[side] = path
            if log: print(name, side, (lo, hi), cost, runs(path))
            for im, out in zip(ims, outs): put(out, im, side, lo, hi, take)
    return outs, maps


def art(n): return np.array(Image.open(FROM + n + '.png').convert('RGBA'))
def over(out, piece, x, y):
    h, w = piece.shape[:2]; m = piece[..., 3] > 0; out[y:y + h, x:x + w][m] = piece[m]
def rail(im, side, lo, hi, parts, flip=False):
    """A band of the new length as a picture of its own."""
    take, path, cost = band(im, side, lo, hi, parts); s, _, _ = kin(im, side, lo, hi); L = np.zeros((hi - lo, take.shape[1], 4), np.uint8)
    for y in range(hi - lo): ok = take[y] >= 0; L[y, ok] = s[y, take[y][ok]]
    return L

# --- Rzeźbiona belka: the beam, its fringe and the posts each go on by themselves
def beam():
    im = art('frame-carved-beam'); out = np.zeros((H1, W1, 4), np.uint8)
    F_ = lambda lo, hi: at(F, 120 - hi, 120 - lo, 120)
    for side, th in (('left', 24), ('right', 24)):
        L = rail(im, side, 0, th, [K(0, 60), G(60, 137, 80), K(137, 160)]).transpose(1, 0, 2); x0 = 0 if side == 'left' else W1 - th; out[:, x0:x0 + th] = L
    out[:28] = 0
    out[0:6] = rail(im, 'top', 0, 6, [K(0, 25), N(60 + 95 - 25), K(95, 120)])
    out[6:28] = rail(im, 'top', 6, 28, [K(0, 17), G(17, 22, 30, also=[(101, 110), at(F, 9, 18, 120)], run=5), K(22, 98), G(98, 110, 30, also=[at(F, 9, 18, 120)], run=5), K(110, 120)])
    fringe = rail(im, 'top', 28, 46, [K(0, 37), G(37, 83, 60), K(83, 120)]); m = fringe[..., 3] > 0; out[28:46, 24:W1 - 24] = fringe[:, 24:W1 - 24]
    out[H1 - 24:, 20:W1 - 20] = 0; out[H1 - 24:, :20] = 0
    src = im[H0 - 24:]; mids = [28, 38, 49, 59, 70, 80, 91]
    b = np.zeros((24, W1, 4), np.uint8); b[:, :24] = src[:, :24]; b[:, W1 - 24:] = src[:, 96:]; count = 13; first, last = mids[0], W1 - 1 - (119 - mids[-1]); spots = [round(first + (last - first) * i / (count - 1)) for i in range(count)]
    for x in range(24, W1 - 24):
        i = min(range(count), key=lambda q: abs(spots[q] - x)); m = mids[i % len(mids)]; b[:, x] = src[:, min(95, max(24, m + x - spots[i]))]
    out[H1 - 24:] = b
    return out

# --- Ramka Sztandaru: its banner whole in the middle, the rod and the carved wood behind it longer
def banner():
    im = art('frame-guild-banner'); outs, maps = None, None; out = np.zeros((H1, W1, 4), np.uint8)
    for side in ('left', 'right'):
        L = rail(im, side, 0, 26, side80(39, 77, 91, 129)).transpose(1, 0, 2); x0 = 0 if side == 'left' else W1 - 26; out[48:, x0:x0 + 26] = L[48:]
        out[15:48, x0:x0 + 26] = L[15:48]
    b = rail(im, 'bottom', 0, 24, top60(31, 53, 67, 89)); out[H1 - 24:] = b
    flipped = b[::-1]; inner = max(y for y in range(24) if flipped[y, 90, 3] > 0); own = max(y for y in range(48) if im[y, 26, 3] > 0); y0 = own - inner
    r = flipped.copy(); out[y0:y0 + 24, 27:W1 - 27][r[:, 27:W1 - 27][..., 3] > 0] = r[:, 27:W1 - 27][r[:, 27:W1 - 27][..., 3] > 0]
    left, right = im[14:40, 0:28].copy(), im[14:40, 92:120].copy(); left[15:, 27] = 0; right[15:, 0] = 0; over(out, left, 0, 14); over(out, right, W1 - 28, 14)
    out[0:14] = 0; over(out, im[0:14, 0:27], 0, 0); over(out, im[0:14, 93:120], W1 - 27, 0)
    for x in range(26, W1 - 26): out[4:10, x] = im[4:10, 35 + (x - 26) % 8]; out[9:10, x] = 0
    over(out, im[0:48, 28:92], 58, 0)
    return out

# --- Smocza ramka: the dragon as it is in the middle of the top, on a rail made of the bottom one turned over
def dragon():
    im = art('frame-dragon'); out = np.zeros((H1, W1, 4), np.uint8); th = 29
    inner = min(y for y in range(120, 160) if im[y, 45, 3] > 0); own = max(y for y in range(0, 60) if im[y, 26, 3] > 0); shift = own - (159 - inner)
    for side in ('left', 'right'):
        s, part, n = kin(im, side, 0, th)
        head = list(range(160, 160 + 39)); foot = list(range(122, 160)); need = H1 - shift - len(head) - len(foot)
        q, c = stretch(s, part, 160 + 38, 122, need + 1, also=[(57, 122), (198, 262)]); path = [-1] * shift + head + q[1:] + foot; assert len(path) == H1, len(path)
        take = seams(s, part, path); L = np.zeros((th, H1, 4), np.uint8)
        for y in range(th): ok = take[y] >= 0; L[y, ok] = s[y, take[y][ok]]
        x0 = 0 if side == 'left' else W1 - th; out[:, x0:x0 + th] = L.transpose(1, 0, 2)
    b = rail(im, 'bottom', 0, 28, [K(0, 28), G(28, 62, 32), K(62, 92), G(92, 94, 28, also=[(28, 60), at(F, 60, 92, 120)], run=2), K(94, 120)])
    foot = out[H1 - 28:].copy(); out[H1 - 28:] = b
    top = rail(im, 'bottom', 0, 28, [K(0, 28), ('grow', 28, 212, 124 - (212 - 28), [(28, 60), at(F, 60, 92, 120)], [(60, 180)], {}), K(212, 240)])[::-1]
    out[shift:shift + 28, 28:W1 - 28] = top[:, 28:W1 - 28]
    return out, im, shift

# The dragon, from the edge of its left wing to the edge of the right one, without the corners and posts behind the wings.
EDGE = {9: 26, 10: 25, 11: 24, 12: 23, 13: 22, 14: 20, 15: 19, 16: 18, 17: 17, 18: 16, 19: 15, 20: 14, 21: 13, 22: 12, 23: 11, 24: 10, 25: 10, 26: 9, 27: 8, 28: 8, 29: 7, 30: 6, 31: 6, 32: 5, 33: 5, 34: 5, 35: 4, 36: 4, 37: 4, 38: 4, 39: 4, 40: 4, 41: 3, 42: 2, 43: 2, 44: 2}
def dragon_mask(im):
    m = np.zeros((60, 60), bool)
    for y in range(0, 9): m[y, 26:] = True
    for y in range(9, 45): m[y, EDGE[y]:] = True
    # under the rail: the wing's two fingers, and nothing of the post
    for y in range(36, 60): m[y, 22 if y < 48 else 21:] = False
    for y in range(41, 60):
        for x in range(13, 19):
            if im[y, x, :3].sum() < 100: m[y, x] = False
    for y in range(45, 57): m[y, 9:13] = True
    for y in range(45, 52): m[y, 18:22] = True
    m[51:, 9] = False; m[54:, 10] = False; m[54:, 12] = False; m[55:, 11] = False
    for y in range(46, 57): m[y, 18] = False
    m[48:, 19] = False; m[50:, 18:22] = False
    m[36:42, 56:60] = True
    m[36:38, 43:48] = True
    return m
def dragon_sprite(im):
    m = dragon_mask(im); s = np.zeros((60, 120, 4), np.uint8); s[:, :60][m] = im[:60, :60][m]; r = dragon_mask(im[:, ::-1]); s[:, ::-1][:, :60][r] = im[:60, ::-1][:, :60][r]; return s
# --- Ramka Szczeliny: the border without its cracks and splinters, longer, and then each of them once, where it was
def rift():
    names = ('frame-rift', 'frame-rift-light'); ims = [art(n) for n in names]; im = ims[0]
    def cut(box, both=True):
        x0, y0, x1, y1 = box; m = np.zeros(im.shape[:2], bool)
        for y in range(y0, y1):
            for x in range(x0, x1):
                r, g, b, a = (int(v) for v in im[y, x]);
                if a and (b > 150 and b - min(r, g) > 70 or (b > 90 and g > 90 and r < 90 and b - r > 60)): m[y, x] = True
        return m
    cracks = {'top': (78, 5, 94, 26), 'right': (95, 36, 114, 68), 'left': (4, 92, 26, 128), 'bottom': (28, 130, 52, 154)}
    half = lambda a: np.concatenate([a[:, :60], a[:, :60][:, ::-1]], 1)
    def clean(a):
        c = a.copy(); H, W = 160, 120
        c[0:32, 60:120] = c[0:32, 0:60][:, ::-1]                       # the top's right half as its left one
        c[128:160, 0:60] = c[128:160, 60:120][:, ::-1]                 # the bottom's left half as its right one
        c[88:130, 0:27] = c[88:130, 93:120][:, ::-1]                   # the left post's lower part as the right one's
        c[32:72, 93:120] = c[32:72, 0:27][:, ::-1]                     # and the right post's upper part as the left one's
        return c
    def splinters(a):
        # the small pieces that touch nothing
        seen = np.zeros(a.shape[:2], bool); found = []
        for y in range(160):
            for x in range(120):
                if seen[y, x] or not a[y, x, 3]: continue
                stack, cells = [(y, x)], []; seen[y, x] = True
                while stack:
                    p, q = stack.pop(); cells.append((p, q))
                    for u in (-1, 0, 1):
                        for v in (-1, 0, 1):
                            r, c = p + u, q + v
                            if 0 <= r < 160 and 0 <= c < 120 and not seen[r, c] and a[r, c, 3]: seen[r, c] = True; stack.append((r, c))
                if len(cells) < 40: found.append(cells)
        return found
    base = clean(im); bases = [base, clean(ims[1])]; small = splinters(base)
    for cells in small:
        for y, x in cells:
            for b in bases: b[y, x] = 0
    outs = [np.zeros((H1, W1, 4), np.uint8) for _ in ims]
    plan = dict(left=(27, side80(33, 63, 97, 127)), right=(27, side80(33, 63, 97, 127)), top=(32, top60(26, 38, 82, 94)), bottom=(32, top60(26, 47, 73, 94)))
    for side, (th, parts) in plan.items():
        take, path, cost = band(base, side, 0, th, parts)
        for b, out in zip(bases, outs): put(out, b, side, 0, th, take, (32, H1 - 32))
    move = {'top': (45, 0), 'right': (60, 28), 'left': (0, 50), 'bottom': (22, 80)}
    for name, box in cracks.items():
        m = cut(box); dx, dy = move[name]
        if name == 'top': m[10:20, :85] = False
        for a, out in zip(ims, outs):
            ys, xs = np.nonzero(m)
            for y, x in zip(ys, xs):
                if a[y, x, 3]: out[y + dy, x + dx] = a[y, x]
    for cells in splinters(im):
        for y, x in cells:
            nx, ny = round(x * 1.5) if 20 < x < 100 else (x if x < 60 else x + 60), round(y * 1.5) if 20 < y < 140 else (y if y < 80 else y + 80); y0, x0 = cells[0]
            bx = round(x0 * 1.5) if 20 < x0 < 100 else (x0 if x0 < 60 else x0 + 60); by = round(y0 * 1.5) if 20 < y0 < 140 else (y0 if y0 < 80 else y0 + 80)
            Y, X = by + y - y0, bx + x - x0
            if 0 <= Y < H1 and 0 <= X < W1:
                for a, out in zip(ims, outs):
                    if a[y, x, 3] and not out[Y, X, 3]: out[Y, X] = a[y, x]
    return outs

# --- Gwiezdna ramka: the light line the drawing had along its window, which the picture under it does not need
def stars():
    out = build('frame-stars')[0][0]
    for x in [*range(20, 30), *range(150, 160)]:
        for y in range(28, 95):
            r, g, b, a = (int(v) for v in out[y, x])
            if a and min(r, g, b) > 150 and max(r, g, b) - min(r, g, b) < 45: out[y, x] = out[y + 100 if y + 100 < 205 else 150, x]
    return out


def cover(a, axis, at, lo, hi):  # how much of the line `at` between lo and hi is hidden
    line = a[lo:hi, at] if axis == 'x' else a[at, lo:hi]
    return (line > 0).mean()
def window(a):
    H, W = a.shape; L, R, T, B = 40, W - 41, 60, H - 60
    # from the inside out: the first line hidden (nearly) all along, else the best one
    def seek(axis, frm, to, step, lo, hi):
        best = (0, frm)
        for at in range(frm, to, step):
            c = cover(a, axis, at, lo, hi)
            if c > best[0] + 0.004: best = (c, at)
            if c > 0.985: return at, c
        return best[1], best[0]
    l, cl = seek('x', 45, 2, -1, 60, H - 60); r, cr = seek('x', W - 46, W - 3, 1, 60, H - 60)
    t, ct = seek('y', 60, 3, -1, 50, W - 50); b, cb = seek('y', H - 61, H - 3, 1, 50, W - 50)
    # the first line that is hidden is the border's own: the picture goes one pixel under it (cosmetics.js)
    return [l + 1, t + 1, r - 1, b - 1], [round(float(c), 2) for c in (cl, ct, cr, cb)]


def dragon_frame():
    out, im, _ = dragon()
    over(out, dragon_sprite(im), 30, 0)
    return out


OWN = {
    'frame-carved-beam': lambda: {'frame-carved-beam': beam()},
    'frame-guild-banner': lambda: {'frame-guild-banner': banner()},
    'frame-dragon': lambda: {'frame-dragon': dragon_frame()},
    'frame-rift': lambda: dict(zip(['frame-rift', 'frame-rift-light'], rift())),
    'frame-stars': lambda: {'frame-stars': stars()},
}
if __name__ == '__main__':
    for name in sys.argv[1:] or [*R, *(one for one in OWN if one not in R)]:
        for file, out in OWN.get(name, lambda: {name: build(name)[0][0]})().items():
            Image.fromarray(out).save(TO + file + '.png', optimize=True)
            print(file, window(out[..., 3])[0])
