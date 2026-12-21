# Finds, on every portrait, the pixels of the face that keep the colours of
# the drawing in every skin tone (tools/evolution-tones.py and
# tools/skin-tones.py) and writes them to tools/portrait-faces.json:
#   keep  the eyes, brows, lips, beards, marks and lines of the face: pixels
#         of the skin near the face's middle (art.js, `faceCentres`) much
#         darker than its typical skin, or redder, and warm pixels the skin
#         closes around on three sides (freckles, a strand on a cheek);
#   skin  skin of the face the masks left out: light, close to the face's
#         own colours and next to its skin on two sides, so it no longer
#         stays light on a dark tone.
# The author (#547, 21.12.2026): „wystarczy po prostu oczu ust itp mu nie
# przemalowywać i innym tak samo”, „choćby i ręcznie to zrobić”. The lists
# were checked face by face; where the rules erred they are set by hand
# below (NO_SKIN, the Demiurg).
#
# Usage: python3 tools/portrait-faces.py
import colorsys, importlib.util, json, os, subprocess
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORTRAITS = os.path.join(ROOT, 'src', 'client', 'art', 'portraits')


def tool(name):
    spec = importlib.util.spec_from_file_location(name.replace('-', '_'), os.path.join(ROOT, 'tools', name + '.py'))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


evolutions, starting = tool('evolution-tones'), tool('skin-tones')
lum = evolutions.lum
# A face pixel darker than this share of the typical skin is a feature, as
# is one this much more saturated (lips, blush) and not lighter.
DARK, RED = 0.72, 0.14
# The face's skin the masks left out: at least this share of the typical
# skin's brightness and at most this far from one of its colours.
LIGHT, NEAR = 0.6, 60
# Faces drawn dark (typical skin below this brightness) take no more skin:
# their beards come close to the skin's colours.
DARK_FACE = 120
# Faces whose beard or helmet the rule for missing skin took (checked by eye).
NO_SKIN = {'gladiator-male', 'wild-lord-male'}


def warm(c):
    h, s, _ = colorsys.rgb_to_hsv(*(v / 255 for v in c))
    return (h <= 0.13 or h >= 0.94) and s >= 0.15


def saturation(c):
    return colorsys.rgb_to_hsv(*(v / 255 for v in c))[1]


def skin_of(name, masks):
    if name in masks:
        cfg = masks[name]
        im = Image.open(os.path.join(ROOT, cfg['source']) if 'source' in cfg else os.path.join(PORTRAITS, name + '.png')).convert('RGBA')
        skin = evolutions.skin_of(im, cfg)
        for group in cfg.get('groups', []):
            skin |= evolutions.skin_of(im, group)
        return im, skin
    im = Image.open(os.path.join(PORTRAITS, name + '.png')).convert('RGBA')
    return im, set(starting.skin_pixels(im, name)[1])


def sides(x, y):
    return ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1))


def face_of(name, im, skin, cx, cy):
    face = [p for p in skin if cx - 8 <= p[0] <= cx + 8 and cy - 11 <= p[1] <= cy + 8]
    if not face:
        return set(), set()
    levels = sorted(lum(im.getpixel(p)[:3]) for p in face)
    typical = levels[len(levels) // 2]
    sats = sorted(saturation(im.getpixel(p)[:3]) for p in face)
    middle_sat = sats[len(sats) // 2]
    keep = set()
    for p in face:
        c = im.getpixel(p)[:3]
        if lum(c) < DARK * typical or (saturation(c) > middle_sat + RED and lum(c) < 0.97 * typical):
            keep.add(p)
    around = [(x, y) for y in range(cy - 12, cy + 11) for x in range(cx - 9, cx + 10)]
    more = set()
    if typical >= DARK_FACE and name not in NO_SKIN:
        palette = {im.getpixel(p)[:3] for p in face if p not in keep}
        near = lambda c: min(sum((u - v) ** 2 for u, v in zip(c, f)) ** 0.5 for f in palette)
        grew = True
        while grew:
            grew = False
            for x, y in around:
                c = im.getpixel((x, y))
                if (x, y) in skin or (x, y) in more or c[3] < 16 or not warm(c[:3]):
                    continue
                if lum(c[:3]) < LIGHT * typical or near(c[:3]) > NEAR:
                    continue
                if sum(q in skin or q in more for q in sides(x, y)) >= 2:
                    more.add((x, y))
                    grew = True
    closed = skin | more
    inside = set()
    for _ in range(2):
        for x, y in around:
            c = im.getpixel((x, y))
            if (x, y) in closed or (x, y) in inside or c[3] < 16 or not warm(c[:3]) or lum(c[:3]) < 0.3 * typical:
                continue
            if sum(q in closed or q in inside for q in sides(x, y)) >= 3:
                inside.add((x, y))
    return keep | inside, more


def main():
    masks = json.load(open(os.path.join(ROOT, 'tools', 'evolution-tones.json'), encoding='utf-8'))
    centres = json.loads(subprocess.run(
        ['node', '-e', "import('./src/client/art.js').then((m) => console.log(JSON.stringify(m.SPRITES.portraits.faceCentres)))"],
        cwd=ROOT, capture_output=True, text=True, check=True).stdout)
    out = {}
    for name in sorted(set(masks) | set(starting.BOXES)):
        im, skin = skin_of(name, masks)
        keep, more = face_of(name, im, skin, *centres[name])
        if name == 'demiurge-male':
            # The gold on his brow and cheeks is the light on his skin; below
            # the nose his beard keeps the colours of the drawing.
            more = {(x, y) for x, y in evolutions.skin_of(im, {'palette': ['#bf9862', '#a58c6b', '#a57e4e'], 'boxes': [[44, 29, 56, 38]]})} - skin
            keep |= {p for p in skin if 43 <= p[0] <= 57 and 33 <= p[1] <= 41}
        entry = {}
        if keep:
            entry['keep'] = sorted(map(list, keep))
        if more:
            entry['skin'] = sorted(map(list, more))
        if entry:
            out[name] = entry
    lines = [' %s: %s' % (json.dumps(name), json.dumps(entry, separators=(',', ':'))) for name, entry in out.items()]
    with open(os.path.join(ROOT, 'tools', 'portrait-faces.json'), 'w', encoding='utf-8') as f:
        f.write('{\n' + ',\n'.join(lines) + '\n}\n')
    print(len(out), 'faces,', sum(len(e.get('keep', [])) for e in out.values()), 'kept,', sum(len(e.get('skin', [])) for e in out.values()), 'skin')


if __name__ == '__main__':
    main()
