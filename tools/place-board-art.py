#!/usr/bin/env python3
"""The pictures of a board of places (src/client/place-board.js), made from the
artist's raw drawings, and the plan of where each of them stands.

    python3 -I tools/place-board-art.py osada
    python3 -I tools/place-board-art.py grod

BOARDS says for each board the folder of its drawings with board.json, the artist's
plan: the size of the board (`width`, `height`) and the columns that must be seen
(`narrow`), the middle and the foot of each place (`places`) and where the dot of
something waiting stands in its picture (`dots`), what stands between them
(`props`, some turned round) and the `torches`, which of them have windows, lamps and
fires (`shines`, `fires`: scene_art.py finds them), the tones of the ground and of what
stands on it, in summer and in winter, and how the colours are calmed (`calm`) and
turned grey (`grey`) after them (art/references/osada/WHERE.md, „Colours”). On the
gród's ground the walls have a tone of their own (`stone`, under its mask), and its
plan says besides where each section of a siege lies (`siege`).

Each picture comes out finished: a place under its id, with -snow in winter and with
-grey where its board shows places that have not opened yet. So a drawing made anew
under the same name costs one run of this script.
"""

import json
import os
import sys

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from scene_art import Folder, js, line, lit_up, toned  # noqa: E402

ROOT = os.path.join(HERE, '..')
CLIENT = os.path.join(ROOT, 'src/client')
# Each board: its drawings, the folder of its pictures in the game (its plan bears
# the same name), what the plan is called there and whose board it is.
BOARDS = {
    'osada': ('art/references/osada/board', 'osada-board', 'OSADA', "the Osada's new board"),
    'grod': ('art/references/grod/board', 'guild-court', 'COURT', "the new board of the guild's gród"),
}
# The flame of a burning torch keeps its colours: so many rows from its top.
FLAME = 14


def luma(pixels, weights):
    return (pixels[..., :3] * weights).sum(-1, keepdims=True)


def rounded(image, own):
    pixels = np.array(image).astype(float)
    pixels[..., :3] = np.clip(np.floor(own + 0.5), 0, 255)
    return Image.fromarray(pixels.astype('uint8'), 'RGBA')


def calmed(image, calm):
    """Its strongest colours brought down to those around them: how far a pixel is from grey, `below` the `knee` a little less, over it by `above`."""
    own = np.array(image).astype(float)[..., :3] / 255
    chroma = own.max(-1, keepdims=True) - own.min(-1, keepdims=True)
    after = np.where(chroma <= calm['knee'], calm['below'] * chroma, calm['below'] * calm['knee'] + calm['above'] * (chroma - calm['knee']))
    grey = luma(own, [0.299, 0.587, 0.114])
    return rounded(image, 255 * (calm['light'] * grey + (own - grey) * np.divide(after, chroma, out=np.zeros_like(chroma), where=chroma > 0)))


def greyed(image, grey):
    """A place not open yet."""
    own = np.array(image).astype(float)
    return rounded(image, np.repeat(grey['light'] * luma(own, [0.3, 0.59, 0.11]) + grey['add'], 3, -1))


def main(board):
    source, folder, constant, whose = BOARDS[board]
    source = os.path.join(ROOT, source)
    with open(os.path.join(source, 'board.json'), encoding='utf-8') as file:
        plan = json.load(file)
    winter = plan['winter']
    stone = plan.get('stone')
    art = Folder(os.path.join(CLIENT, 'art', folder))
    sizes = {}
    shines = {}

    def opened(name):
        image = Image.open(os.path.join(source, f'{name}.png')).convert('RGBA')
        if sizes.setdefault(name.removesuffix(winter['suffix']), image.size) != image.size:
            raise SystemExit(f'{name}: another size than in summer')
        return image

    def save(name, tone='building', snow=True, grey=False, flame=0):
        for suffix, tones in [('', plan['tones'])] + ([(winter['suffix'], winter['tones'])] if snow else []):
            image = toned(opened(name + suffix), tones[tone])
            if tone == 'ground' and stone:
                walls = toned(opened(name + suffix), stone['winter' if suffix else 'tone'])
                image.paste(walls, (0, 0), Image.open(os.path.join(source, f"{stone['mask']}.png")).convert('L'))
            if tone == 'building':
                calm = calmed(image, plan['calm'])
                calm.paste(image.crop((0, 0, image.width, flame)), (0, 0))
                image = calm
            art.keep(image, None, name + suffix, tone)
            shines[name + suffix] = lit_up(opened(name + suffix), name, plan)
            if grey:
                art.keep(greyed(image, plan['grey']), None, name + plan['grey']['suffix'] + suffix, tone)

    def box(name, middle, foot):
        width, height = sizes[name]
        return [middle - width // 2, foot - height, width, height]

    save('ground', 'ground')
    if sizes['ground'] != (plan['width'], plan['height']):
        raise SystemExit(f"the ground is {sizes['ground']}, the plan {plan['width']} x {plan['height']}")
    for name in plan['places']:
        save(name, grey='grey' in plan)
    for name in dict.fromkeys(prop['art'] for prop in plan['props']):
        save(name)
    torch = plan.get('torch')
    if torch:
        save(torch['lit'], snow=False, flame=FLAME)
        save(torch['unlit'])
    art.close()

    out = [
        f'// Where everything on {whose} stands (place-board.js), in the pixels of its drawings.',
        f'// Written by tools/place-board-art.py {board} out of the artist\'s plan; nothing here is',
        '// changed by hand.',
        '',
        f'export const {constant} = {{',
        f"  width: {plan['width']},",
        f"  height: {plan['height']},",
        '  // The columns that must be seen, with every place on them.',
        f"  narrow: {plan['narrow']},",
        f"  art: '/art/{folder}/',",
        '  // The box of each place [first column, first row, columns, rows], and in it the',
        '  // point where the dot of something waiting stands.',
        '  places: {',
        *(f"    {name if name.isidentifier() else js(name)}: {line(dict(box=box(name, *at), dot=plan['dots'][name]))}," for name, at in plan['places'].items()),
        '  },',
        '  // What stands between them, a picture turned round where it says so.',
        '  props: [',
        *(f"    {line(dict(art=prop['art'], box=box(prop['art'], *prop['at']), **({'turned': True} if prop.get('turned') else {})))}," for prop in plan['props']),
        '  ],',
    ]
    out += [
        "  // The windows, the lamps and the fires of a picture, for the light on the board",
        '  // (board-light.js): [column, row, how many pixels, 1 for a fire].',
        '  shines: {',
        *(f'    {js(name)}: {js(spots)},' for name, spots in shines.items() if spots),
        '  },',
    ]
    if torch:
        out += [
            '  // The torches: the box of each, burning and put out.',
            '  torches: [',
            *(f"    {line({'lit': box(torch['lit'], *at), 'unlit': box(torch['unlit'], *at)})}," for at in plan['torches']),
            '  ],',
        ]
    if 'siege' in plan:
        field = plan['siege'].pop('field')
        out += [
            "  // A siege on it (guild-siege.js): the rows of the board its field shows, and each",
            "  // section, a wall's line, a ring's ground, the gatehouse's box or the hall where it",
            '  // stands, with the place of its name.',
            '  siege: {',
            f"    top: {field['top']},",
            f"    bottom: {field['bottom']},",
            '    sections: {',
            *(f"      {name if name.isidentifier() else js(name)}: {line(section)}," for name, section in plan['siege'].items()),
            '    },',
            '  },',
        ]
    out += ['};', '']
    with open(os.path.join(CLIENT, f'{folder}-plan.js'), 'w', encoding='utf-8') as file:
        file.write('\n'.join(out))
    print(f'{len(art.written)} pictures, {art.size // 1024} KB, and src/client/{folder}-plan.js')


if len(sys.argv) != 2 or sys.argv[1] not in BOARDS:
    raise SystemExit(f"Which board: {', '.join(BOARDS)}?")
main(sys.argv[1])
