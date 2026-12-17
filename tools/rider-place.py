"""Puts picked rider drafts on the large rider box (96 x 104, saddle at
(42, 67), walk.rider.large in data/animations.json) and measures them: the
first step for a rider drawn on the rider mannequin (tools/rider-mannequin.py,
art/prompts.json walk-starts rider6-*); tools/rider-bake.py is the second.

For each picked version: detached specks of up to 3 pixels go; thin lines
(reins) more than 8 pixels in front of the fist go (as the third and fifth
forms' riders); the knee is the front of the thick part 19 to 27 rows above the lowest pixel,
the seat 21 pixels behind it (as on the rider mannequin), at the middle of
the thigh (the thigh's lower edge less 4 pixels, or, under a robe, 35/61 of
the way from the eye to the sole, as on the mannequin); the sole is the
lowest pixel in front of the knee less 14. The eye rows are read by hand
(EYES_JSON). Writes OUT_DIR/<look>-<n>.png (n = place in the picks) and
OUT_DIR/measures.json with the eye and sole rows on the box and the scale
that gives every rider one size (tools/rider-size.json, target).

    python3 -I tools/rider-place.py DRAFT_DIR PICKS_JSON EYES_JSON OUT_DIR [KEEP_JSON]

DRAFT_DIR holds the drafts as the art workflow drew them (art-drafts branch,
art/drafts/walk-starts/rider6-<look>-<stamp>-<seed>-<n>.png; downloads, so
run with -I). PICKS_JSON gives each look's picked versions, their places
among its drafts sorted by name, from 1 ({"barbarian-male": [1, 3]}), and
EYES_JSON the eye row of each on its draft ({"barbarian-male": {"1": 24,
"3": 25}}). KEEP_JSON, if given, names for a look a box on its drafts
[left, top, right, bottom] where nothing is taken away, for a look whose
own small pieces would count as specks: the runes of a ring of light
({"all-seeing-female": [18, 8, 66, 48]}).
"""
import glob, json, math, os, sys
from collections import deque
from PIL import Image

drafts, picks_path, eyes_path, out = sys.argv[1:5]
keeps = json.load(open(sys.argv[5])) if len(sys.argv) > 5 else {}
os.makedirs(out, exist_ok=True)
picks = json.load(open(picks_path))
eyes = json.load(open(eyes_path))
W, H, SEAT = 96, 104, (42, 67)
TARGET_SEAT, TARGET_SOLE = 34.8, 60.7


def components(alpha, w, h):
    seen, comps = set(), []
    for y in range(h):
        for x in range(w):
            if not alpha[x, y] or (x, y) in seen:
                continue
            q, pts = deque([(x, y)]), []
            seen.add((x, y))
            while q:
                cx, cy = q.popleft()
                pts.append((cx, cy))
                for dx in (-1, 0, 1):
                    for dy in (-1, 0, 1):
                        n = (cx + dx, cy + dy)
                        if 0 <= n[0] < w and 0 <= n[1] < h and n not in seen and alpha[n]:
                            seen.add(n)
                            q.append(n)
            comps.append(pts)
    comps.sort(key=len, reverse=True)
    return comps


def thick_mask(alpha, w, h):
    return {(x, y) for y in range(1, h - 1) for x in range(1, w - 1)
            if all(alpha[x + dx, y + dy] for dx in (-1, 0, 1) for dy in (-1, 0, 1))}


report = {}
for look, versions in picks.items():
    files = sorted(glob.glob(os.path.join(drafts, f'rider6-{look}-*-[0-9].png')))
    for n, v in enumerate(versions, 1):
        src = files[v - 1]
        im = Image.open(src).convert('RGBA')
        w, h = im.size
        px = im.load()
        alpha = im.getchannel('A').load()
        eye = eyes[look][str(v)]
        log = {'source': os.path.basename(src), 'version': v}
        kx0, ky0, kx1, ky1 = keeps.get(look, (0, 0, 0, 0))

        def kept(p):
            return kx0 <= p[0] < kx1 and ky0 <= p[1] < ky1

        specks = 0
        for c in components(alpha, w, h)[1:]:
            if len(c) <= 3 and not any(kept(p) for p in c):
                for p in c:
                    px[p] = (0, 0, 0, 0)
                specks += len(c)
        log['specks'] = specks
        alpha = im.getchannel('A').load()
        E = thick_mask(alpha, w, h)
        hands = [x for (x, y) in E if eye + 14 <= y <= eye + 26]
        fist = max(hands) + 2 if hands else None
        bottom = max(y for y in range(h) for x in range(w) if alpha[x, y])
        cut = 0
        if fist is not None:
            near = {(x + dx, y + dy) for (x, y) in E for dx in (-1, 0, 1) for dy in (-1, 0, 1)}
            for y in range(0, bottom - 10):
                for x in range(fist + 9, w):
                    if alpha[x, y] and (x, y) not in near and not kept((x, y)):
                        px[x, y] = (0, 0, 0, 0)
                        cut += 1
            # specks the cut left behind
            alpha = im.getchannel('A').load()
            for c in components(alpha, w, h)[1:]:
                if len(c) <= 6 and not any(kept(p) for p in c):
                    for p in c:
                        px[p] = (0, 0, 0, 0)
                    cut += len(c)
        log['fist'] = fist
        log['reins_cut'] = cut
        alpha = im.getchannel('A').load()
        E = thick_mask(alpha, w, h)
        low = max(y for y in range(h) for x in range(w) if alpha[x, y])
        knee_rows = [x for (x, y) in E if low - 27 <= y <= low - 19]
        knee = max(knee_rows) + 2
        sole = max(y for y in range(h) for x in range(max(0, knee - 14), w) if alpha[x, y])
        sx = knee - 21
        f = (sole - eye) / 61
        prop = eye + 35 * f
        lows = []
        for x in range(sx + 4, sx + 12):
            y = int(round(prop))
            if not alpha[x, y]:
                continue
            while y + 1 < h and alpha[x, y + 1]:
                y += 1
            lows.append(y)
        thigh = sorted(lows)[len(lows) // 2] if lows else None
        if thigh is not None and thigh - prop <= 8:
            sy = round(thigh - 4 * f)
            how = 'thigh'
        else:
            sy = round(prop)
            how = 'robe'
        bb = im.getchannel('A').getbbox()
        dx, dy = SEAT[0] - sx, SEAT[1] - sy
        placed = (bb[0] + dx, bb[1] + dy, bb[2] + dx, bb[3] + dy)
        ok = placed[0] >= 0 and placed[1] >= 0 and placed[2] <= W and placed[3] <= H
        canvas = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        if ok:
            canvas.alpha_composite(im.crop(bb), (placed[0], placed[1]))
        name = f'{look}-{n}'
        canvas.save(os.path.join(out, name + '.png'))
        box_eye, box_sole = eye + dy, sole + dy
        scale = round(math.sqrt(TARGET_SOLE / (box_sole - box_eye) * TARGET_SEAT / (SEAT[1] - box_eye)), 2)
        log.update({'knee': knee, 'seat_in_draft': [sx, sy], 'seat_by': how, 'thigh_low': thigh, 'eye': eye, 'sole': sole,
                    'box': placed, 'inside': ok, 'row': [box_eye, box_sole], 'scale': scale})
        report[name] = log
        print(f'{name:28s} v{v} fist {fist} cut {cut:3d} knee {knee} seat {sx},{sy} ({how}) eye {eye} sole {sole} '
              f'-> box {placed} {"" if ok else "OUTSIDE"} rows {box_eye},{box_sole} scale {scale}')
json.dump(report, open(os.path.join(out, 'measures.json'), 'w'), indent=1)
