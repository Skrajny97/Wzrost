#!/usr/bin/env python3
"""The pictures of the camp's new board (src/client/camp-board.js), made from the
artist's raw drawings, and the plan of where each of them stands
(src/client/camp-board-plan.js).

    python3 -I tools/camp-board-art.py [FOLDER]

FOLDER (art/references/camp5/board by default) holds the drawings and board.json,
the artist's plan: the size of the board without the Warownia and with it, the
middle and the foot of each building (`places`) and of those that stand elsewhere
once the camp is a Warownia (`stronghold`), how many rows higher its first
looks stand (`lift`, but not for those in `flat`) and a few of them moved
(`moved`), the looks (`looks`), the scaffold before each of them (`scaffolds`), the
decorations' places, where a picture shines (`glows`), which buildings have windows,
lamps and fires (`shines`, `fires`: scene_art.py finds them), the tones of the ground and
of what stands on it, those of winter with its string of lights, and the looks of
the whole camp (`skins`), each a folder of its own with its own tones.

Each picture comes out in its tone, under the name it has there: one of winter with
-snow, one of a look of the camp after that look's name. So a drawing made anew
under the same name costs one run of this script.
"""

import json
import os
import sys

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from scene_art import Folder, js, line, lit_up, shining, toned  # noqa: E402

ROOT = os.path.join(HERE, '..')
SOURCE = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'art/references/camp5/board')
CLIENT = os.path.join(ROOT, 'src/client')
GROUNDS = ['ground-young', 'ground-middle', 'ground-camp', 'ground-fort']
# The looks of the whole camp on their cards (camp-decorations.js), each a piece of
# this camp of the artist's.
STYLES = {'plain': 'oboz', 'future': 'oboz-przyszlosci'}
PIECE = (174, 222, 366, 510)


def opened(name):
    path = os.path.join(SOURCE, f'{name}.png')
    return Image.open(path) if os.path.exists(path) else None


def drawn_in(plan, art, skin):
    """All of one look of the camp: its pictures written, and its part of the plan."""
    plain = skin == 'own'
    own = dict(folder='', tones=plan['tones'], moved=plan['moved'], scaffolds=plan['scaffolds']) if plain else plan['skins'][skin]
    prefix = '' if plain else f'{skin}-'
    winter = plan['winter']
    shines = {}

    def save(name, tone='building'):
        """The picture in its tone. Winter lays snow over the camp's own look, a twin of each picture; over another look only its lights."""
        image = opened(own['folder'] + name) or opened(name)
        if image is None:
            raise SystemExit(f"no drawing of {own['folder']}{name}")
        art.keep(image, own['tones'][tone], prefix + name, f'{skin} {tone}')
        if plain:
            twin = opened(name + winter['suffix'])
            if twin is None or twin.size != image.size:
                raise SystemExit(f'{name}: no drawing under the snow of the same size')
            art.keep(twin, winter['tones'][tone], f'{name}-snow', f'winter {tone}')
        return image

    def shine(name, image):
        """What shines in a building's picture. The camp of the future glows warm in one place and blue in another, and has all of its own drawn so."""
        if plain:
            for key, drawn in ((name, image), (f'{name}-snow', opened(name + winter['suffix']))):
                shines[key] = lit_up(drawn, name, plan)
        else:
            shines[prefix + name] = shining(image)
            shines[f'{prefix}{name} cold'] = lit_up(image, name, plan, cold=True, every=True)

    def box(name, image, middle, foot, up=0):
        across, down = own['moved'].get(name, [0, 0])
        return [middle + across - image.width // 2, foot + down - up - image.height, image.width, image.height]

    def glow(name, at):
        light = plan['glows'].get(own['folder'] + name)
        return light and [at[0] + light['x'], at[1] + light['y'], light['r'], light['color']]

    for ground in GROUNDS:
        save(ground, 'ground')
    plot = save('plot')
    scaffolds = sorted(own['scaffolds']['sizes'])
    before = lambda name: scaffolds.index(own['scaffolds']['before'][name]) + 1
    frames = [[image.width, image.height] for image in map(save, scaffolds)]
    looks, fires = {}, []
    for building, of in plan['looks'].items():
        middle, foot = plan['places'][building]
        boxes = [[*box('plot', plot, middle, foot, plan['lift'][0]), before('plot')] if of[0]['level'] > 0 else None]
        for at, look in enumerate(of, 1):
            name = look['src']
            image = save(name)
            shine(name, image)
            boxes.append(box(name, image, middle, foot, 0 if name in plan['flat'] else plan['lift'][at]))
            if look['level'] > 0:
                boxes[-1].append(before(name))
            if building == plan['outside']['building']:
                for other in plan['outside']['looks']:
                    if not plain and opened(f"{own['folder']}{name}-{other}") is None:
                        raise SystemExit(f"no drawing of {own['folder']}{name}-{other}: what changes on a building from outside shows in every look of the camp")
                    if save(f'{name}-{other}').size != image.size:
                        raise SystemExit(f"{own['folder']}{name}-{other}: another size than the plain one")
            if building == 'campfire':
                fires.append(glow(name, boxes[-1]))
        looks[building] = boxes

    # The decorations as the artist has laid them out, each at a place of its
    # own on every board: what hangs from the string has only its layout there.
    state = next(one for one in plan['states'].values() if one.get('skin', 'own') == skin and any(thing['src'] == own['folder'] + 'string' for thing in one['things']))
    laid = {thing['src'][len(own['folder']):]: [thing['x'], thing['y']] for thing in state['things'] if thing['src'].startswith(own['folder'])}
    decorations, glows = {}, {}
    for name, of in plan['decorations'].items():
        parts = [name, f'{name}-right'] if 'pair' in of else [name]
        spots = of.get('pair') or [of.get('at')]
        decorations[name] = []
        for part, spot in zip(parts, spots):
            image = save(part)
            # A building's foot is the row under it, a decoration's its own last one.
            at = box(part, image, spot[0], spot[1] + 1) if spot else [*laid[part], image.width, image.height]
            if at[:2] != laid[part]:
                raise SystemExit(f"{own['folder']}{part}: laid out at {laid[part]}, planned at {at[:2]}")
            decorations[name].append([part, *at])
            if glow(part, at):
                glows.setdefault(name, []).append(glow(part, at))

    # The string the podłaźniczka hangs on, and winter's, which has the lights.
    strings = {}
    for name, source, tones, at in (
        ('string', own['folder'] + 'string', own['tones'], laid['string']),
        ('lights', own.get('winter', {}).get('lights') or f"lights{winter['suffix']}", winter['tones'] if plain else own['tones'], [winter['lights']['x'], winter['lights']['y']]),
    ):
        image = opened(source)
        art.keep(image, tones['building'], prefix + name, name)
        strings[name] = [*at, image.width, image.height]
    return dict(looks=looks, scaffolds=frames, decorations=decorations, fires=fires, glows=glows, shines={name: of for name, of in shines.items() if of}, **strings)


def piece_of(plan, name):
    """The middle of a camp laid out by the artist, with the house and the campfire, for the card that offers its look."""
    state = plan['states'][name]
    tones = plan['skins'][state['skin']]['tones'] if 'skin' in state else plan['tones']
    whole = toned(opened(state['ground']), tones['ground'])
    for thing in state['things']:
        whole.alpha_composite(toned(opened(thing['src']), tones['building']), (thing['x'], thing['y']))
    return whole.crop(PIECE)


def main():
    plan = json.load(open(os.path.join(SOURCE, 'board.json')))
    art = Folder(os.path.join(CLIENT, 'art/camp-board'))
    skins = {skin: drawn_in(plan, art, skin) for skin in ['own', *plan['skins']]}
    for look, state in STYLES.items():
        art.keep(piece_of(plan, state), None, f'style-{look}', 'painted')
    # The cards of „Stary Obóz” and „Stary obóz przyszłości” are old-camp-art.py's.
    art.close(['style-old', 'style-old-future'])
    lights = plan['winter']['lights']
    lamps = [[lights['x'] + x, lights['y'] + y, colour] for x, y, colour in lights['lamps']]
    named = lambda name: js(name) if '-' in name else name
    out = [
        "// Where everything on the camp's new board stands (camp-board.js), in the pixels",
        "// of its drawings. Written by tools/camp-board-art.py from the artist's own plan:",
        '// change it there.',
        '',
        'export const CAMP = {',
        f"  width: {plan['width']},",
        '  // The columns that must be seen, with every place on them.',
        f"  narrow: {plan['narrow']},",
        "  // Its rows, and with the Warownia's below the camp's.",
        f"  heights: {line(dict(camp=plan['heights']['camp'], fortress=plan['heights']['stronghold']))},",
        "  // The ground at each look of the camp's level, the Warownia's last.",
        f'  grounds: {js(GROUNDS)},',
        '  // The looks of the house from outside, but the plain one, each in every look of the camp.',
        f"  outside: {js(plan['outside']['looks'])},",
        "  // The lamps on winter's string: the middle of each and its colour.",
        f'  lamps: {js(lamps)},',
        "  // How far from its place in the camp a building stands in the Warownia, whose own",
        '  // buildings take the places at the top: [columns, rows].',
        f"  stronghold: {line({name: [at - was for at, was in zip(place, plan['places'][name])] for name, place in plan['stronghold'].items()})},",
        "  // The camp's own look and each look of the whole camp. `looks`: the boxes of",
        '  // a building [first column, first row, columns, rows, its scaffold], first of',
        '  // its empty place (null: it has none), then of each of its looks; its name lies',
        '  // under the middle. `scaffolds`: the columns and rows of the first, the second',
        "  // and the third, which stands before a building with its middle and its foot.",
        '  // `decorations`: the pictures of each, with their boxes. `fires`: what burns in',
        '  // each look of the campfire, `glows`: what shines in a decoration at night:',
        '  // [column, row, radius, colour]. `string`: what the podłaźniczka hangs on;',
        "  // `lights`: winter's, in its place, behind the fire. `shines`: the windows, the lamps",
        "  // and the fires of a building's picture, for the light on the board (board-light.js):",
        '  // [column, row, how many pixels, 1 for a fire]; under a name with „cold” what glows',
        '  // blue.',
        '  skins: {',
    ]
    for skin, of in skins.items():
        out += [f'    {skin}: {{', '      looks: {']
        out += [f'        {named(name)}: {js(boxes)},' for name, boxes in of['looks'].items()]
        out += ['      },', f"      scaffolds: {js(of['scaffolds'])},", '      decorations: {']
        out += [f'        {named(name)}: {js(parts)},' for name, parts in of['decorations'].items()]
        out += ['      },', f"      fires: {js(of['fires'])},", f"      glows: {line(of['glows'])},", '      shines: {', *(f'        {js(name)}: {js(spots)},' for name, spots in of['shines'].items()), '      },', f"      string: {js(of['string'])},", f"      lights: {js(of['lights'])},", '    },']
    out += ['  },', '};', '']
    with open(os.path.join(CLIENT, 'camp-board-plan.js'), 'w', encoding='utf8') as file:
        file.write('\n'.join(out))
    print(f'{len(art.written)} pictures, {art.size // 1024} kB')


main()
