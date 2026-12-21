# Recolours the skin of the evolutions' portraits (src/client/art/portraits,
# <evolution>-<look>) to the tones of data/skins.json, one file per portrait
# and tone: <evolution>-<look>-<tone>.png next to the portrait, as
# tools/skin-tones.py does for the starting portraits. The portrait itself
# stays the tone without a ramp.
#
# The masks were made by hand, portrait by portrait (tools/evolution-tones.json),
# as the evolutions' armour, leather and bronze share the colours of skin:
#   palette + boxes  the portrait's own skin colours, inside the boxes where
#                    skin shows (left, top, right, bottom);
#   polys            outlines drawn around the skin: every warm pixel inside
#                    is skin, the dark outline is not. "hue", "sat",
#                    "satmax" and "val" (here or on one outline) say what
#                    warm is, so hair, robes and fire stay out;
#   not_boxes, not_pixels, pixels   what the rules above get wrong;
#   groups           skin recoloured on its own, between its own darkest and
#                    lightest colour (each group: a palette and boxes as
#                    above), e.g. a face redrawn later with darker shadows
#                    than the rest of the skin (marksman-male, 990.1 B), so
#                    the rest keeps its colours in every tone.
#
# The faces (#547, the author, 21.12.2026: „wystarczy po prostu oczu ust itp
# mu nie przemalowywać i innym tak samo”, „choćby i ręcznie to zrobić”): the
# eyes, brows, lips, beards, marks and the lines of the face keep the colours
# of the drawing (tools/portrait-faces.json, "keep", for every portrait, with
# the skin the masks left out of the face, "skin"). On a skin darker than
# the drawn one they go as much darker as the skin, in their own colours, so
# they do not run into it. The lists were made by tools/portrait-faces.py and
# checked face by face, by hand where it erred (the Demiurg's beard and the
# gold light on his face, the beards of the Bóg Łowów, the Dziki Władca and
# the Niepowstrzymany, the Gladiator's helmet).
# The rest of the skin keeps how much darker or lighter it is than the
# portrait's typical skin (the middle brightness of its skin, or of its
# group's), as a share: the typical skin takes the tone's middle colour, and
# a pixel drawn a fifth darker than the typical skin comes out a fifth darker
# than that, on the tone's ramp, which goes on below its shadow and above its
# light. Until then each skin
# colour kept its place between the darkest and the lightest skin colour on
# the ramp from shadow to light, so the eyes and the lines of the face took
# the tone's shadow, a light brown in the light tones, and the face ran into
# one patch („W ogóle twarze, przynajmniej w drzewku ewolucji są rozmazane”,
# „tak to jest kwestia zmiany odcienia skóry”).
#
# Faces painted by hand (#547, 3017, the author: „Syn Perunq i Demiurg
# przede wszystkim nie działają, kazałem Ci robić ręcznie jeśli brzydkie”;
# tools/portrait-hand-faces.json): for a portrait, rows of characters over
# its face from "at" [x, y], painted over every tone after the recolouring:
# '.' leaves the pixel as the tone made it, 'o' takes the drawing's own,
# '0' to '5' the tone's ramp from its darkest shading to its shine
# (ramp_points), 'K' the dark of the eyes, 'W' their white, 'R' and 'r' the
# lips (the tone's shadow and middle, reddened), and any other letter one of
# the portrait's own "colours", the same in every tone (brows, beard, paint).
#
# A portrait drawn in another skin than the plain one (the Widmo-mężczyzna's
# grey: DECISIONS.md, "Kosmetyki i pary portretów: odpowiedzi autora
# 396–418") names its drawing as "source" and the ramp of the plain skin as
# "drawnRamp": the tones come from the drawing, and the portrait file itself
# is the drawing with its skin on that ramp.
#
# Usage: python3 tools/evolution-tones.py [--ids a,b] [--mask out-dir] [--out dir]
import colorsys, json, os, sys
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORTRAITS = os.path.join(ROOT, 'src', 'client', 'art', 'portraits')


def rgb(code):
    code = code.lstrip('#')
    return tuple(int(code[i:i + 2], 16) for i in (0, 2, 4))


def lum(c):
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]


def within(box, x, y):
    return box[0] <= x < box[2] and box[1] <= y < box[3]


def warm(c, rule):
    h, s, v = colorsys.rgb_to_hsv(c[0] / 255, c[1] / 255, c[2] / 255)
    lo, hi = rule.get('hue', [0.0, 0.1])
    return lo <= h <= hi and rule.get('sat', 0.15) <= s <= rule.get('satmax', 1) and v >= rule.get('val', 0.3)


def skin_of(im, cfg):
    px = im.load()
    palette = {rgb(c) for c in cfg.get('palette', [])}
    outside = lambda x, y: any(within(b, x, y) for b in cfg.get('not_boxes', []))
    skin = set()
    for y in range(im.height):
        for x in range(im.width):
            c = px[x, y]
            if c[3] > 16 and c[:3] in palette and any(within(b, x, y) for b in cfg.get('boxes', [])) and not outside(x, y):
                skin.add((x, y))
    for poly in cfg.get('polys', []):
        rule = {**cfg, **poly} if isinstance(poly, dict) else cfg
        area = Image.new('L', im.size, 0)
        ImageDraw.Draw(area).polygon([tuple(v) for v in (poly['pts'] if isinstance(poly, dict) else poly)], fill=255, outline=255)
        inside = area.load()
        for y in range(im.height):
            for x in range(im.width):
                if inside[x, y] and px[x, y][3] > 16 and warm(px[x, y], rule) and not outside(x, y):
                    skin.add((x, y))
    skin -= {tuple(p) for p in cfg.get('not_pixels', [])}
    skin |= {tuple(p) for p in cfg.get('pixels', [])}
    return skin


# The tone's ramp by brightness: below its shadow two darker steps of the
# shadow's own hue (the darkest shading), above its light a step a third of
# the way to white (the shine).
def ramp_points(ramp):
    shadow, mid, light = ramp
    deeper = tuple(round(v * 0.16) for v in shadow)
    deep = tuple(round(v * 0.5) for v in shadow)
    shine = tuple(round(v + (255 - v) * 0.3) for v in light)
    return sorted((lum(c), c) for c in (deeper, deep, shadow, mid, light, shine))


# The colour of the ramp at brightness `target`, between its two nearest
# steps; past its ends, the end.
def on_ramp(points, target):
    if target <= points[0][0]:
        return points[0][1]
    for (l0, c0), (l1, c1) in zip(points, points[1:]):
        if target <= l1:
            u = (target - l0) / (l1 - l0 or 1)
            return tuple(round(c0[i] + (c1[i] - c0[i]) * u) for i in range(3))
    return points[-1][1]


HAND_FIXED = {'K': (28, 16, 12), 'W': (238, 230, 216)}


def mix(a, b, u):
    return tuple(round(a[i] + (b[i] - a[i]) * u) for i in range(3))


def hand_paint(px, drawing, hand, points):
    colours = {key: rgb(value) for key, value in hand.get('colours', {}).items()}
    ox, oy = hand['at']
    for j, row in enumerate(hand['rows']):
        for i, ch in enumerate(row):
            if ch == '.':
                continue
            x, y = ox + i, oy + j
            if ch == 'o':
                c = drawing.getpixel((x, y))[:3]
            elif ch.isdigit():
                c = points[int(ch)][1]
            elif ch == 'R':
                c = mix(points[2][1], (150, 40, 40), 0.4)
            elif ch == 'r':
                c = mix(points[3][1], (200, 90, 80), 0.35)
            elif ch in HAND_FIXED:
                c = HAND_FIXED[ch]
            else:
                c = colours[ch]
            px[x, y] = (*c, 255)


def main():
    masks = json.load(open(os.path.join(ROOT, 'tools', 'evolution-tones.json'), encoding='utf-8'))
    faces = json.load(open(os.path.join(ROOT, 'tools', 'portrait-faces.json'), encoding='utf-8'))
    hands = json.load(open(os.path.join(ROOT, 'tools', 'portrait-hand-faces.json'), encoding='utf-8'))
    tones = [t for t in json.load(open(os.path.join(ROOT, 'data', 'skins.json'), encoding='utf-8'))['skins'] if t.get('ramp')]
    mask_dir = sys.argv[sys.argv.index('--mask') + 1] if '--mask' in sys.argv else None
    only = set(sys.argv[sys.argv.index('--ids') + 1].split(',')) if '--ids' in sys.argv else None
    out_dir = sys.argv[sys.argv.index('--out') + 1] if '--out' in sys.argv else PORTRAITS
    for name, cfg in masks.items():
        if only and name not in only:
            continue
        source = os.path.join(ROOT, cfg['source']) if 'source' in cfg else os.path.join(PORTRAITS, name + '.png')
        im = Image.open(source).convert('RGBA')
        face = faces.get(name, {})
        keep = {tuple(p) for p in face.get('keep', [])}
        skin = (skin_of(im, cfg) | {tuple(p) for p in face.get('skin', [])}) - keep
        groups = [skin_of(im, group) - keep for group in cfg.get('groups', [])]
        for group in groups:
            skin -= group
        # Each part of the skin with its typical brightness: the middle one of
        # its pixels.
        parts = []
        for pixels in [skin, *groups]:
            levels = sorted(lum(im.getpixel(p)[:3]) for p in pixels)
            if levels:
                parts.append((pixels, levels[len(levels) // 2]))

        def recoloured(ramp):
            out = im.copy()
            px = out.load()
            points, middle = ramp_points(ramp), lum(ramp[1])
            for pixels, typical in parts:
                for x, y in pixels:
                    c = px[x, y]
                    px[x, y] = (*on_ramp(points, middle * lum(c[:3]) / typical), c[3])
            # The face's own colours, as much darker as the skin where it
            # is darker than drawn.
            k = min(1, middle / parts[0][1])
            for x, y in keep:
                c = px[x, y]
                px[x, y] = (*(round(v * k) for v in c[:3]), c[3])
            if name in hands:
                hand_paint(px, im, hands[name], points)
            return out

        for tone in tones:
            recoloured([rgb(c) for c in tone['ramp']]).save(os.path.join(out_dir, f"{name}-{tone['id']}.png"), optimize=True)
        if 'drawnRamp' in cfg:
            recoloured([rgb(c) for c in cfg['drawnRamp']]).save(os.path.join(out_dir, name + '.png'), optimize=True)
        if mask_dir:
            view = im.copy()
            for p in skin.union(*groups):
                view.putpixel(p, (255, 0, 255, 255))
            view.save(os.path.join(mask_dir, name + '-mask.png'))
        print(name, len(skin) + sum(map(len, groups)), 'pixels')


if __name__ == '__main__':
    main()
