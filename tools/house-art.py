#!/usr/bin/env python3
"""The pictures of the Chata cut open (src/client/screens/house.js), made from the
artist's layers, and the plan of where each of them lies (src/client/house-plan.js).

    python3 -I tools/house-art.py [FOLDER]

FOLDER (art/references/chata/levels by default) holds the raw layers and
house.json, the artist's plan: one shape of the house for each of its five
levels ("shapes"), whole in itself, with its layers from the back to the front
(`name`, first column `x` and row `y`, `tone`; `slot` and `look`: only while that
look is worn; `room` and `since`: only from that level of the room; `when`: the
attic's chest shut or open; `place`: the trophies, the guest by the door, those
in the guest room), the boxes of its rooms, the places of the guests and of the
trophies; the `tones`, the `tiles`, the small pictures of the looks, and the
`doors`, the leaf of the door in each look of the main room's walls.

The five shapes are cuts of one scene, higher as the house grows, so the plan the
game reads has every layer once, in the rows of the whole scene, with the levels
it shows at. Each picture comes out in its tone, so the page only lays them down.
"""

import json
import os
import sys

from PIL import Image, ImageEnhance

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from scene_art import Folder, js, line  # noqa: E402

ROOT = os.path.join(HERE, '..')
SOURCE = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'art/references/chata/levels')
CLIENT = os.path.join(ROOT, 'src/client')
# How the tiles of a slot of data/house.json are called in FOLDER, and those of
# its looks that go by another name there.
TILES = {
    'house': ('house', {}),
    'main-stove': ('stove', {'stone': 'hearth'}),
    'main-walls': ('wall', {}),
    'main-window': ('window', {'plain': 'simple'}),
    'main-table': ('table', {'plain': 'bare', 'napkin': 'triangle', 'cloth': 'long', 'festive': 'red'}),
    'garden-path': ('path', {}),
    'garden-fence': ('fence', {}),
    'garden-beds': ('beds', {}),
    'garden-well': ('well', {}),
    'garden-bench': ('bench', {}),
}


def one_order(shapes, height):
    """The layers of all the shapes once each, in an order that holds in every one of them, with the levels each shows at."""
    seen, after = {}, {}
    for level, shape in shapes.items():
        lift = height - shape['height']
        row = [tuple(sorted((key, value + lift if key == 'y' else value) for key, value in one.items())) for one in shape['layers']]
        for one in row:
            seen.setdefault(one, []).append(level)
            after.setdefault(one, {})
        for one, following in zip(row, row[1:]):
            after[one][following] = True
    waits = {one: 0 for one in seen}
    for following in after.values():
        for one in following:
            waits[one] += 1
    order, ready = [], [one for one in seen if waits[one] == 0]
    while ready:
        one = ready.pop(0)
        order.append(one)
        for following in after[one]:
            waits[following] -= 1
            if waits[following] == 0:
                ready.append(following)
    if len(order) != len(seen):
        raise SystemExit('the shapes have their layers in orders that do not agree')
    for one, levels in seen.items():
        if levels != list(range(levels[0], levels[-1] + 1)):
            raise SystemExit(f'{dict(one)}: at levels {levels}, with a gap')
    return [(dict(one), seen[one][0], seen[one][-1]) for one in order]


# A door standing open, for whoever comes in or leaves (house-walk.js): how much of
# its leaf is seen from the edge, how dark, and the first column of the ground behind.
EDGE, DIMMED, OUTSIDE = 6, 0.62, 20


def open_door(folder, look, wall, box):
    """The door of a look of the walls standing open, made of the pictures the game has already: its own leaf at its hinges and the ground outside. `wall`: the layer of the entrance it is on."""
    x, y, wide, high = box
    picture = lambda name, *at: Image.open(os.path.join(folder, f'{name}.png')).convert('RGBA').crop(at)
    door = picture('ground', OUTSIDE, y, OUTSIDE + wide, y + high)
    left, top = x - wall['x'], y - wall['y']
    leaf = picture(wall['art'], left, top, left + wide, top + high).resize((EDGE, high), Image.NEAREST)
    door.paste(ImageEnhance.Brightness(leaf).enhance(DIMMED), (0, 0))
    door.paste((20, 13, 9, 255), (EDGE, 0, EDGE + 1, high))
    return {'art': f'door-open-{look}', 'x': x, 'y': y, 'slot': wall['slot'], 'look': look, 'open': True}, door


def shared(shapes, height, read):
    """What `read` gives for each thing of a shape, by its id, the same in every shape that has it."""
    found = {}
    for shape in shapes.values():
        for key, value in read(shape, height - shape['height']).items():
            if found.setdefault(key, value) != value:
                raise SystemExit(f'{key} is not in one place: {found[key]} and {value}')
    return found


def main():
    plan = json.load(open(os.path.join(SOURCE, 'house.json')))
    shapes = {int(level): shape for level, shape in plan['shapes'].items()}
    height = max(shape['height'] for shape in shapes.values())
    top = len(shapes)
    art = Folder(os.path.join(CLIENT, 'art/house'))
    save = lambda source, tone, name: art.keep(Image.open(os.path.join(SOURCE, f'{source}.png')), plan['tones'].get(tone), name, tone)

    layers = []
    for one, first, last in one_order(shapes, height):
        layer = {}
        if 'place' in one:
            layer['place'] = {'wall': 'wall', 'guest': 'door', 'sleepers': 'beds'}[one['place']]
        else:
            save(one['name'], one.get('tone'), one['name'])
            layer.update(art=one['name'], x=one['x'], y=one['y'])
        layer.update({key: one[key] for key in ('slot', 'look', 'room', 'since') if key in one})
        if 'when' in one:
            layer['searched'] = one['when'] == 'open'
        if first > 1:
            layer['from'] = first
        if last < top:
            layer['to'] = last
        layers.append(layer)
    # An open door stands on the wall, behind the guest who waits by it.
    for look, box in plan['doors'].items():
        layer, door = open_door(art.path, look, next(one for one in layers if one.get('art') == f'entrance-{look}'), box)
        art.keep(door, None, layer['art'])
        layers.insert(next(at for at, one in enumerate(layers) if one.get('place') == 'door'), layer)

    tiles = {}
    for slot, (short, other) in TILES.items():
        for look in sorted({one['look'] for one in layers if one.get('slot') == slot} | set(other)):
            name = f"{short}-{other.get(look, look)}"
            tile = plan['tiles'][name]
            save(f'tile-{name}', tile['tone'], f'{slot}-{look}-tile')
            tiles.setdefault(slot, [0, 0])
            tiles[slot] = [max(tiles[slot][0], tile['w']), max(tiles[slot][1], tile['h'])]
    for guest in plan['folk']:
        save(f'guest-{guest}', 'room', f'guest-{guest}')
    art.close()

    lifted = lambda box, lift: [box[0], box[1] + lift, *box[2:]]
    rooms = shared(shapes, height, lambda shape, lift: {
        room: {key: lifted(value, lift) for key, value in one.items()} for room, one in shape['rooms'].items()
    })
    guests = shared(shapes, height, lambda shape, lift: {
        at: dict(x=one['x'], foot=one['foot'] + lift, box=lifted(one['box'], lift)) for at, one in enumerate(shape['guests'])
    })
    wall = shared(shapes, height, lambda shape, lift: {at: lifted(place, lift) for at, place in enumerate(shape.get('places', []))})
    sleeps = min(level for level, shape in shapes.items() if len(shape['guests']) > 1)

    first_shape = shapes[1]
    out = [
        '// Where everything in the Chata cut open lies (house-art.js), in the pixels of its',
        '// drawings: one scene, of which each level of the house shows more. Written by',
        "// tools/house-art.py from the artist's own plan: change it there.",
        '',
        'export const HOUSE = {',
        f"  width: {first_shape['width']},",
        f'  height: {height},',
        '  // The columns of the house with its walls, and those of its rooms alone.',
        f"  narrow: {first_shape['narrow']},",
        f"  least: {first_shape['least']},",
        '  // The first row of the scene shown at each level of the house.',
        f"  tops: {js([height - shapes[level]['height'] for level in sorted(shapes)])},",
        '  // From the back to the front, each picture (`art`) with its first column and row.',
        '  // `from` and `to`: the levels of the house it shows at; `slot` and `look`: only',
        '  // while that look is on; `room` and `since`: only from that level of the room;',
        '  // `searched`: only once the attic has been searched this week, or only before;',
        '  // `open`: only while somebody comes in or leaves (house-walk.js).',
        '  // `place`: where the trophies hang, the guest by the door stands, and those who',
        '  // stayed for the night.',
        '  layers: [',
        *[f'    {line(one)},' for one in layers],
        '  ],',
        "  // Each room: what a finger opens, the middle of its name's plate, and its piece of",
        '  // the scene for a window: the middle column, the first row, the rows and the first',
        '  // column that window may show.',
        '  rooms: {',
        *[f'    {room}: {line(one)},' for room, one in rooms.items()],
        '  },',
        '  // The guests: the first column of a place, the row under the feet and what a',
        '  // finger opens; the first by the door, the others in the guest room, from the',
        '  // level `sleeps` of the house on.',
        '  guests: [',
        *[f'    {line(guests[at])},' for at in sorted(guests)],
        '  ],',
        f'  sleeps: {sleeps},',
        "  // The middles of the places on the hunter's wall.",
        f'  wall: {js([wall[at] for at in sorted(wall)])},',
        "  // The largest of the small pictures of a slot's looks.",
        '  tiles: {',
        *[f"    '{slot}': {js(of)}," for slot, of in tiles.items()],
        '  },',
        '  // The tone of the rooms, for what the game draws elsewhere: the trophies.',
        f"  tone: {line(plan['tones']['room'])},",
        '};',
        '',
    ]
    with open(os.path.join(CLIENT, 'house-plan.js'), 'w', encoding='utf8') as file:
        file.write('\n'.join(out))
    print(f'{len(layers)} layers, {len(art.written)} pictures, {art.size // 1024} kB')


main()
