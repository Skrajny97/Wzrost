# Recolours the skin of every portrait (src/client/art/portraits, the
# starting ones and the evolutions') to the tones of data/skins.json, one file
# per portrait and tone: <name>-<tone>.png next to the drawing. The drawing
# itself is only the source; the game always shows a tone.
#
# What each pixel is stands in tools/portrait-masks/<name>.txt, one letter per
# pixel (96 columns, 128 rows, a row's trailing dots left out), checked
# portrait by portrait in every tone:
#   .  not skin: hair, cloth, metal, the whites and the light of the eyes
#   s  skin, with all its shading (the side of the nose, the hollow of a
#      cheek, the jaw, the neck's shadow, a dark rim around an arm)
#   t  skin drawn apart from the rest, with a typical brightness of its own
#      (a face redrawn later, a hand in deep shadow)
#   k  what is drawn on the face and keeps the drawing's colours: brows, the
#      dark of the eyes, beards, strands of hair, war paint, scars
#   l  lips
# Lines before the rows, starting with '#', may set "shade 0.7": the skin of a
# face drawn in shadow (under a hood, under horns) comes out at 0.7 of the
# tone's brightness.
#
# How the skin is coloured (#547, the author, 21–22.12.2026: „w grze tej
# twarzy nie ma dosłownie jest rozmazana”, „wystarczy po prostu oczu ust itp
# mu nie przemalowywać”, „wyglądali lepiej w oryginale tylko mieli popsute
# cieniowanie”): the typical skin (TYPICAL below) takes the
# tone's middle colour, and every other pixel stays as much darker or lighter
# than that as in the drawing (a little less on a darker tone, see SPREAD), on
# the tone's ramp, which goes on below its shadow and above its light. When the
# lightest skin would pass the ramp's end, all the lights are pressed together
# evenly, so none of them runs into its neighbour. Shading always takes the
# tone's hue: until 22.12.2026 the lines of the face kept the drawing's brown,
# which stood as brown patches on the grey, yellow and golden faces.
# Brows, eyes and beards keep their colours, darker by the root of what the
# skin is darker, and lips take the tone's shading, reddened.
#
# Faces painted by hand (tools/portrait-hand-faces.json) go on top: rows of
# characters from "at" [x, y]: '.' leaves the pixel, 'o' takes the drawing's
# own, '0' to '5' the tone's ramp from its darkest shading to its shine, 'K'
# the dark of the eyes, 'W' their white, 'R' and 'r' the lips, any other letter
# one of the portrait's own "colours", the same in every tone.
#
# A portrait drawn in another skin than the plain one (SOURCES, the
# Widmo-mężczyzna's grey) names its drawing and the ramp of the plain skin: the
# tones come from the drawing, and the portrait file is the drawing with its
# skin on that ramp.
#
# Usage: python3 tools/portrait-tones.py [--ids a,b] [--out dir]
import json, os, re, sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORTRAITS = os.path.join(ROOT, 'src', 'client', 'art', 'portraits')
MASKS = os.path.join(ROOT, 'tools', 'portrait-masks')
CLASSES = '.stkl'
SOURCES = {'phantom-male': ('art/references/evolutions/phantom-male.png', ['#a87458', '#e2b090', '#f6d6bc'])}
# How much of the drawing's contrast a darker tone keeps: 1 is the same share
# of the brightness (flat on a dark skin), 0 the same step.
SPREAD = 0.75
# The typical skin: this share of the face's pixels is darker (of all the skin,
# where the face shows fewer than FACE pixels of it). A little above the middle,
# as the lit side of a face is what its tone's colour stands for, so the same
# tone looks the same on every portrait.
TYPICAL, FACE = 0.62, 24
HAND_FIXED = {'K': (28, 16, 12), 'W': (238, 230, 216)}
LIPS = (196, 72, 66)


def rgb(code):
    code = code.lstrip('#')
    return tuple(int(code[i:i + 2], 16) for i in (0, 2, 4))


def lum(c):
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]


def mix(a, b, u):
    return tuple(max(0, min(255, round(a[i] + (b[i] - a[i]) * u))) for i in range(3))


def read_mask(name, folder=None):
    """The portrait's pixels by letter, {letter: {(x, y)}}, and its settings."""
    settings, rows = {}, []
    for line in open(os.path.join(folder or MASKS, name + '.txt'), encoding='utf-8').read().split('\n'):
        if line.startswith('#'):
            words = line[1:].split()
            if len(words) == 2:
                settings[words[0]] = float(words[1])
        else:
            rows.append(line)
    pixels = {letter: set() for letter in CLASSES if letter != '.'}
    for y, row in enumerate(rows):
        for x, letter in enumerate(row):
            if letter in pixels:
                pixels[letter].add((x, y))
            elif letter != '.':
                raise ValueError(f'{name}: unknown letter {letter!r} at {x},{y}')
    return pixels, settings


def write_mask(name, pixels, settings, folder=None):
    grid = [['.'] * 96 for _ in range(128)]
    for letter, points in pixels.items():
        for x, y in points:
            grid[y][x] = letter
    lines = [f'# {key} {value:g}' for key, value in settings.items()]
    lines += [''.join(row).rstrip('.') for row in grid]
    with open(os.path.join(folder or MASKS, name + '.txt'), 'w', encoding='utf-8') as file:
        file.write('\n'.join(lines).rstrip('\n') + '\n')


# The tone's ramp by brightness: below its shadow two darker steps of the
# shadow's own hue (the darkest shading), above its light a step a third of
# the way to white (the shine).
def ramp_points(ramp):
    shadow, middle, light = ramp
    deeper = tuple(round(v * 0.16) for v in shadow)
    deep = tuple(round(v * 0.5) for v in shadow)
    shine = tuple(round(v + (255 - v) * 0.3) for v in light)
    return sorted((lum(c), c) for c in (deeper, deep, shadow, middle, light, shine))


def on_ramp(points, target):
    """The colour of the ramp at a brightness, between its two nearest steps."""
    if target <= points[0][0]:
        return points[0][1]
    for (l0, c0), (l1, c1) in zip(points, points[1:]):
        if target <= l1:
            return mix(c0, c1, (target - l0) / (l1 - l0 or 1))
    return points[-1][1]


def usual(levels):
    return sorted(levels)[int(len(levels) * TYPICAL)]


def shader(levels, typical, middle, top):
    """Brightness in the drawing -> brightness in the tone, for one part."""
    k = middle / typical
    step = k ** SPREAD if k < 1 else k
    highest = middle + (max(levels) - typical) * step
    press = (top - middle) / (highest - middle) if highest > top > middle else 1

    def shade(level):
        if level >= typical:
            return middle + (level - typical) * step * press
        # Down to black in black: the step fades into the share.
        low = level / typical
        return middle * low + (middle + (level - typical) * step - middle * low) * low if step > k else middle * low
    return shade


def hand_paint(px, drawing, hand, points):
    colours = {key: rgb(value) for key, value in hand.get('colours', {}).items()}
    ox, oy = hand['at']
    for j, row in enumerate(hand['rows']):
        for i, letter in enumerate(row):
            if letter == '.':
                continue
            x, y = ox + i, oy + j
            if letter == 'o':
                c = drawing.getpixel((x, y))[:3]
            elif letter.isdigit():
                c = points[int(letter)][1]
            elif letter == 'R':
                c = mix(points[2][1], (150, 40, 40), 0.4)
            elif letter == 'r':
                c = mix(points[3][1], (200, 90, 80), 0.35)
            else:
                c = HAND_FIXED.get(letter) or colours[letter]
            px[x, y] = (*c, 255)


def face_centre(name):
    """The face's middle in src/client/art.js (`faceCentres`)."""
    text = open(os.path.join(ROOT, 'src', 'client', 'art.js'), encoding='utf-8').read()
    block = text[text.index('faceCentres: {'):]
    found = re.search(r"['\s{,]" + re.escape(name) + r"'?:\s*\[(\d+),\s*(\d+)\]", block[:block.index('},')])
    return (int(found[1]), int(found[2])) if found else (50, 24)


def drawing_of(name):
    path = os.path.join(ROOT, SOURCES[name][0]) if name in SOURCES else os.path.join(PORTRAITS, name + '.png')
    return Image.open(path).convert('RGBA')


def recolour(drawing, pixels, settings, ramp, hand=None, centre=(50, 24)):
    out = drawing.copy()
    px = out.load()
    points = ramp_points(ramp)
    middle = lum(ramp[1]) * settings.get('shade', 1)
    level = lambda p: lum(drawing.getpixel(p)[:3])
    parts = [(pixels['s'], pixels['l']), (pixels['t'], set())]
    if not pixels['s']:
        parts = [(pixels['t'], pixels['l'])]
    typical = None
    for skin, lips in parts:
        if not skin:
            continue
        levels = [level(p) for p in skin]
        face = [level(p) for p in skin if abs(p[0] - centre[0]) <= 9 and -12 <= p[1] - centre[1] <= 9]
        middling = usual(face if len(face) >= FACE else levels)
        shade = shader(levels, middling, middle, points[-1][0])
        typical = typical or middling
        for p in skin:
            px[p] = (*on_ramp(points, shade(level(p))), px[p][3])
        for p in lips:
            c = on_ramp(points, shade(level(p)))
            red = tuple(v * lum(c) / lum(LIPS) for v in LIPS)
            px[p] = (*mix(c, red, 0.32), px[p][3])
    if typical:
        dim = min(1, middle / typical) ** 0.5
        for p in pixels['k']:
            px[p] = (*(round(v * dim) for v in px[p][:3]), px[p][3])
    if hand:
        hand_paint(px, drawing, hand, points)
    return out


def tones():
    return [t for t in json.load(open(os.path.join(ROOT, 'data', 'skins.json'), encoding='utf-8'))['skins'] if t.get('ramp')]


def hands():
    return json.load(open(os.path.join(ROOT, 'tools', 'portrait-hand-faces.json'), encoding='utf-8'))


def main():
    option = lambda name: sys.argv[sys.argv.index(name) + 1] if name in sys.argv else None
    names = sorted(f[:-4] for f in os.listdir(MASKS) if f.endswith('.txt'))
    if option('--ids'):
        names = [name for name in names if name in option('--ids').split(',')]
    out, painted = option('--out') or PORTRAITS, hands()
    for name in names:
        drawing = drawing_of(name)
        pixels, settings = read_mask(name)
        centre = face_centre(name)
        for tone in tones():
            recolour(drawing, pixels, settings, [rgb(c) for c in tone['ramp']], painted.get(name), centre).save(os.path.join(out, f"{name}-{tone['id']}.png"), optimize=True)
        if name in SOURCES:
            recolour(drawing, pixels, settings, [rgb(c) for c in SOURCES[name][1]], None, centre).save(os.path.join(out, name + '.png'), optimize=True)
        print(name, sum(map(len, pixels.values())), 'pixels')


if __name__ == '__main__':
    main()
