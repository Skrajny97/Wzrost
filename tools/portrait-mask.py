# Looks at and corrects a portrait's mask (tools/portrait-masks/<name>.txt, the
# letters are explained in tools/portrait-tones.py).
#
#   show <name> [--box l,t,r,b | --full] [--scale 12] --out file.png
#       the drawing with a ruler, the mask over it (s magenta, t orange, k
#       cyan, l red) and all eight tones. The box is the head by default;
#       --full shows the whole figure.
#   grid <name> --box l,t,r,b
#       the same place as text: every pixel's letter, then every pixel's
#       colour as a letter of its own with a list of the colours (their
#       brightness, hue and what they are now).
#   set <name> <letter> <place> [<place> …] [--colour hex,hex] [--was letters]
#       gives pixels a letter ('.' takes them out). A place is x,y or
#       x1-x2,y or x,y1-y2 or x1-x2,y1-y2, both ends counted. With --colour only
#       pixels of these colours, with --was only pixels with one of these letters.
#   shade <name> <number>
#       how much of the tone's brightness the skin takes (1: all of it).
#
# Usage: python3 tools/portrait-mask.py show warrior-male --out /tmp/a.png
import colorsys, importlib.util, os, sys
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location('portrait_tones', os.path.join(ROOT, 'tools', 'portrait-tones.py'))
tones = importlib.util.module_from_spec(spec)
spec.loader.exec_module(tones)
OVER = {'s': (255, 0, 255), 't': (255, 140, 0), 'k': (0, 220, 255), 'l': (255, 0, 0)}
GROUND = (52, 46, 60, 255)


def option(name, value=None):
    return sys.argv[sys.argv.index(name) + 1] if name in sys.argv else value


def box_of(name):
    if '--full' in sys.argv:
        return 0, 0, 96, 128
    if option('--box'):
        return tuple(int(v) for v in option('--box').split(','))
    x, y = tones.face_centre(name)
    return max(0, x - 13), max(0, y - 14), min(96, x + 14), min(128, y + 14)


def panel(im, box, scale, label, ruler=False):
    left = 20 if ruler else 0
    cut = Image.new('RGBA', (box[2] - box[0], box[3] - box[1]), GROUND)
    cut.alpha_composite(im.crop(box))
    big = cut.resize((cut.width * scale, cut.height * scale), Image.NEAREST).convert('RGB')
    out = Image.new('RGB', (big.width + left, big.height + 26), (14, 14, 18))
    out.paste(big, (left, 26))
    draw = ImageDraw.Draw(out)
    draw.text((left + 2, 0), label, fill=(255, 220, 120))
    if ruler:
        for x in range(box[0], box[2]):
            if x % 5 == 0:
                draw.text((left + (x - box[0]) * scale, 13), str(x), fill=(200, 200, 200))
                draw.line([(left + (x - box[0]) * scale, 26), (left + (x - box[0]) * scale, out.height)], fill=(90, 90, 100))
        for y in range(box[1], box[3]):
            if y % 5 == 0:
                draw.text((0, 26 + (y - box[1]) * scale), str(y), fill=(200, 200, 200))
                draw.line([(left, 26 + (y - box[1]) * scale), (out.width, 26 + (y - box[1]) * scale)], fill=(90, 90, 100))
    return out


def show(name):
    box = box_of(name)
    scale = int(option('--scale', 5 if '--full' in sys.argv else 12))
    drawing = tones.drawing_of(name)
    pixels, settings = tones.read_mask(name)
    over = drawing.copy()
    for letter, points in pixels.items():
        for p in points:
            c = drawing.getpixel(p)
            over.putpixel(p, (*tones.mix(c[:3], OVER[letter], 0.6), c[3]))
    first = [panel(drawing, box, scale, f'{name}: drawing', True), panel(over, box, scale, 'mask: s magenta, t orange, k cyan, l red', True)]
    small = max(1, scale * 2 // 3) if '--full' not in sys.argv else scale
    hand = tones.hands().get(name)
    rest = [panel(tones.recolour(drawing, pixels, settings, [tones.rgb(c) for c in tone['ramp']], hand, tones.face_centre(name)), box, small, tone['id']) for tone in tones.tones()]
    rows = [first, rest[:4], rest[4:]]
    width = max(sum(p.width + 6 for p in row) for row in rows)
    out = Image.new('RGB', (width, sum(row[0].height + 6 for row in rows)), (14, 14, 18))
    y = 0
    for row in rows:
        x = 0
        for p in row:
            out.paste(p, (x, y))
            x += p.width + 6
        y += row[0].height + 6
    out.save(option('--out', f'{name}-mask.png'))


def grid(name):
    left, top, right, bottom = box_of(name)
    drawing = tones.drawing_of(name)
    pixels, settings = tones.read_mask(name)
    letter = {p: key for key, points in pixels.items() for p in points}
    signs = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz!@#$%&*+=?<>/^~|:;'
    counts, uses = {}, {}
    for y in range(top, bottom):
        for x in range(left, right):
            c = drawing.getpixel((x, y))
            if c[3] > 16:
                counts[c[:3]] = counts.get(c[:3], 0) + 1
                uses.setdefault(c[:3], {}).setdefault(letter.get((x, y), '.'), 0)
                uses[c[:3]][letter.get((x, y), '.')] += 1
    order = sorted(counts, key=tones.lum)
    sign = {c: signs[i] if i < len(signs) else '_' for i, c in enumerate(order)}
    head = '    ' + ''.join(str(x // 10 % 10) for x in range(left, right)) + '   ' + ''.join(str(x // 10 % 10) for x in range(left, right))
    print(name, settings or '')
    print(head)
    print('    ' + ''.join(str(x % 10) for x in range(left, right)) + '   ' + ''.join(str(x % 10) for x in range(left, right)))
    for y in range(top, bottom):
        a = ''.join(letter.get((x, y), '.') for x in range(left, right))
        b = ''.join(sign[drawing.getpixel((x, y))[:3]] if drawing.getpixel((x, y))[3] > 16 else ' ' for x in range(left, right))
        print(f'{y:3d} {a}   {b}')
    for c in order:
        h, s, v = colorsys.rgb_to_hsv(*(q / 255 for q in c))
        print(f"{sign[c]}  {'%02x%02x%02x' % c}  brightness {round(tones.lum(c)):3d}  hue {round(h * 360):3d}  saturation {round(s * 100):3d}  {counts[c]} px, now {uses[c]}")


def span(text):
    a, _, b = text.partition('-')
    return range(int(a), int(b or a) + 1)


def set_letter(name):
    letter = sys.argv[3]
    if letter not in tones.CLASSES:
        sys.exit(f'letters: {tones.CLASSES}')
    places = []
    for word in sys.argv[4:]:
        if word.startswith('--'):
            break
        places.append(word)
    colours = {tones.rgb(c) for c in option('--colour', '').split(',') if c}
    was = option('--was')
    drawing = tones.drawing_of(name)
    pixels, settings = tones.read_mask(name)
    now = {p: key for key, points in pixels.items() for p in points}
    changed = 0
    for word in places:
        xs, ys = word.split(',')
        for y in span(ys):
            for x in span(xs):
                c = drawing.getpixel((x, y))
                if c[3] <= 16 or (colours and c[:3] not in colours) or (was and now.get((x, y), '.') not in was) or now.get((x, y), '.') == letter:
                    continue
                for points in pixels.values():
                    points.discard((x, y))
                if letter != '.':
                    pixels[letter].add((x, y))
                changed += 1
    tones.write_mask(name, pixels, settings)
    print(name, changed, 'pixels changed')


def shade(name):
    pixels, settings = tones.read_mask(name)
    settings['shade'] = float(sys.argv[3])
    if settings['shade'] == 1:
        del settings['shade']
    tones.write_mask(name, pixels, settings)


if __name__ == '__main__':
    {'show': show, 'grid': grid, 'set': set_letter, 'shade': shade}[sys.argv[1]](sys.argv[2])
