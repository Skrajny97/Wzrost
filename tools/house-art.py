"""Brings the drawings of the Chata (the house cut open, src/client/house-art.js)
into the game: each layer in the tone the plan gives it, so that a phone paints
it as it is, and src/client/house-plan.js, which says where each layer lies and
when it shows. Run again whenever the drawings change:

    python3 -I tools/house-art.py [FOLDER]

FOLDER (art/references/chata/layers unless said otherwise) has the layers and
house.json: `art` (where each lies, by its name, and its tone), `tones`, the
`rooms`, `names` and `views` of the scene, the `places` of the trophies and the
`guest`. What a look is called there and what in data/house.json is in LOOKS; a
new room or a new slot is a few lines more in LOOKS, ORDER and ROOMS. The
guests are guest-<id>.png there; one without a picture of its own yet stands in
the clothes of a person the game has (STAND_IN).
"""
import json
import os
import sys

import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SOURCE = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'art/references/chata/layers')
CLIENT = os.path.join(ROOT, 'src/client')
OUT = os.path.join(CLIENT, 'art/house')

# A slot of data/house.json: how its layers are named in FOLDER, and each of
# its looks there. `more`: the other layers a look changes.
LOOKS = {
    'main-walls': dict(name='wall', looks=dict(logs='logs', clay='clay', white='white'), more=['entrance']),
    'main-window': dict(name='window', looks=dict(plain='simple', curtain='curtain', flowers='flowers', stained='stained')),
    'main-stove': dict(name='stove', looks=dict(stone='hearth', white='white', flowers='flowers', berries='berries', tiled='tiled')),
    'main-table': dict(name='table', looks=dict(plain='bare', napkin='triangle', cloth='long', festive='red')),
}
# The scene from the back to the front. `room`: only once that room stands, at
# its level `since` or higher; `without`: only until it does. '@wall' is where
# the trophies hang, '@guest' where the guest stands.
ORDER = [
    dict(name='ground'), dict(name='soil'), dict(name='smoke', room='main'), dict(name='shell'), dict(name='boards'),
    dict(name='attic-loft', without='hunter'), dict(name='attic-hunter', room='hunter'), dict(place='wall', room='hunter'),
    dict(slot='main-walls'), dict(name='glass-day'), dict(slot='main-window'), dict(name='lanterns', room='main'), dict(name='floor'),
    dict(name='sideboard', room='main', since=2), dict(slot='main-stove', room='main'), dict(slot='main-table', room='main'),
    dict(place='guest', room='main'), dict(name='cellar-walls', room='cellar'), dict(name='cellar', room='cellar'),
]
# The rooms of data/house.json by their names in FOLDER.
ROOMS = dict(hunter='attic', main='main', cellar='cellar')
STAND_IN = {
    'merchant': 'folk-pedlar', 'gatherer': 'folk-nawojka', 'shepherd': 'folk-przeclaw', 'huntress': 'folk-dobrochna',
    'innkeeper': 'folk-stronislawa', 'apothecary': 'folk-mikora', 'bridge-builder': 'folk-gniewko', 'envoy': 'folk-wojslaw',
}


def toned(picture, tone):
    """A picture in its tone, as the page puts a trophy into the room's (house-art.js, toned)."""
    picture = picture.convert('RGBA')
    pixels = np.array(picture).astype(float)
    own = pixels[..., :3]
    s, light, floor = tone['saturation'], tone['light'], tone.get('floor', 0)
    rows = np.array([
        [0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s],
        [0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s],
        [0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s],
    ]) * np.array(tone.get('balance', [1, 1, 1]))[:, None] * light * (1 - floor)
    after = own @ rows.T + np.array(tone.get('colour', [0.16, 0.2, 0.12])) * floor * 255
    if tone.get('lights'):
        share = lambda value: np.clip(value, 0, 1)
        lit = (share((own[..., 0] - 196) / 40) * share((own[..., 0] - own[..., 2] - 60) / 40))[..., None]
        after = after * (1 - lit) + own * lit
    pixels[..., :3] = np.clip(np.floor(after + 0.5), 0, 255)
    return Image.fromarray(pixels.astype('uint8'), 'RGBA')


def keep(picture, name):
    """Written as small as it goes: with a palette where its colours fit one, without an alpha it does not need."""
    path = os.path.join(OUT, f'{name}.png')
    clear = picture.getextrema()[3][0] < 255
    if not clear:
        picture = picture.convert('RGB')
    picture.save(path, optimize=True)
    return os.path.getsize(path)


def main():
    plan = json.load(open(os.path.join(SOURCE, 'house.json')))
    art, tones = plan['art'], plan['tones']
    os.makedirs(OUT, exist_ok=True)
    size = 0

    def layer(source, name, **when):
        nonlocal size
        at = art[source]
        size += keep(toned(Image.open(os.path.join(SOURCE, f'{source}.png')), tones[at['tone']]), name)
        return dict(art=name, x=at['x'], y=at['y'], **when)

    layers = []
    for one in ORDER:
        when = {key: one[key] for key in ('room', 'since', 'without') if key in one}
        if 'place' in one:
            layers.append(dict(place=one['place'], **when))
        elif 'name' in one:
            layers.append(layer(one['name'], one['name'], **when))
        else:
            slot = one['slot']
            kind = LOOKS[slot]
            for look, there in kind['looks'].items():
                for extra in kind.get('more', []):
                    layers.append(layer(f'{extra}-{there}', f'{slot}-{look}-{extra}', slot=slot, look=look, **when))
                if f"{kind['name']}-{there}" in art:
                    layers.append(layer(f"{kind['name']}-{there}", f'{slot}-{look}', slot=slot, look=look, **when))
    tiles = {}
    for slot, kind in LOOKS.items():
        for look, there in kind['looks'].items():
            tile = f"tile-{kind['name']}-{there}"
            size += keep(toned(Image.open(os.path.join(SOURCE, f'{tile}.png')), tones[art[tile]['tone']]), f'{slot}-{look}-tile')
            tiles[slot] = [art[tile]['w'], art[tile]['h']]
    for guest, folk in STAND_IN.items():
        own = os.path.join(SOURCE, f'guest-{guest}.png')
        picture = Image.open(own if os.path.exists(own) else os.path.join(CLIENT, f'art/brotherhoods-huts/{folk}.png')).convert('RGBA')
        size += keep(toned(picture.crop(picture.getbbox()), tones['room']), f'guest-{guest}')

    # What is no longer drawn goes only now: a server that watches the folder
    # (npm run dev) stops when a picture it is about to read is gone.
    written = {f"{one['art']}.png" for one in layers if 'art' in one} | {f'{slot}-{look}-tile.png' for slot, kind in LOOKS.items() for look in kind['looks']} | {f'guest-{guest}.png' for guest in STAND_IN}
    for old in set(os.listdir(OUT)) - written:
        os.remove(os.path.join(OUT, old))

    text = lambda value: json.dumps(value, ensure_ascii=False).replace('{"', '{ "').replace('"}', '" }').replace("'", "\\'").replace('"', "'")

    def line(value):
        return '{ ' + ', '.join(f"{key}: {text(item)}" for key, item in value.items()) + ' }'

    rooms = {
        room: dict(box=plan['rooms'][there], plate=plan['names'][there], view=plan['views'][there]) for room, there in ROOMS.items()
    }
    guest = dict(x=plan['guest']['x'], foot=plan['guest']['foot'], box=plan['rooms']['guest'], view=plan['views']['guest'])
    room_tone = '{ ' + ', '.join(f"{key}: {'true' if item is True else text(item)}" for key, item in tones['room'].items()) + ' }'
    out = [
        '// Where everything in the Chata cut open lies (house-art.js), in the pixels of',
        '// its drawings. Written by tools/house-art.py from the drawings\' own plan: change',
        '// it there.',
        '',
        'export const HOUSE = {',
        f"  width: {plan['width']},",
        f"  height: {plan['height']},",
        '  // The columns of the house itself, without the forest at its sides.',
        f"  narrow: {plan['narrow']},",
        '  // From the back to the front, each picture (`art`) with its first column and row.',
        '  // `room`: only once that room stands, at its level',
        '  // `since` or higher; `without`: only until it does; `slot` and `look`: only while',
        '  // that look is on. `place`: where the trophies hang and the guest stands.',
        '  layers: [',
        *[f'    {line(one)},' for one in layers],
        '  ],',
        '  // Each room: what a finger opens, the middle of its name\'s plate, and its piece of',
        '  // the scene for a window: the middle column, the first row, the rows.',
        '  rooms: {',
        *[f'    {room}: {line(one)},' for room, one in rooms.items()],
        '  },',
        '  // The guest\'s first column and the row under his feet; the last number of `view`:',
        '  // the first column his window may show.',
        f'  guest: {line(guest)},',
        '  // The middles of the places on the hunter\'s wall.',
        f"  wall: {text(plan['places'])},",
        '  // The size of the small pictures of a slot\'s looks.',
        '  tiles: {',
        *[f"    '{slot}': {text(size_)}," for slot, size_ in tiles.items()],
        '  },',
        '  // The tone of the rooms, for what the game draws elsewhere: the trophies.',
        f'  tone: {room_tone},',
        '};',
        '',
    ]
    with open(os.path.join(CLIENT, 'house-plan.js'), 'w', encoding='utf8') as file:
        file.write('\n'.join(out))
    print(f'{len(layers)} layers, {len(os.listdir(OUT))} pictures, {size // 1024} kB')


main()
