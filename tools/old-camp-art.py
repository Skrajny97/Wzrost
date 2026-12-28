"""The Chata on the old boards of the Obóz and of the Warownia, for who wears the look „Stary Obóz” (DECISIONS.md, „Stary Obóz”).

    python3 -I tools/old-camp-art.py

Its five drawings, one for each of its levels: PixelLab's sketches (art/prompts.json, kind fortress, house-1 to house-5; the ones
taken are in art/references/fortress), touched up and cut to their outline, into src/client/art/camp. And each of them in every look
the house has from outside (data/house.json, the slot of the whole house), house-<level>-<look>.png in the same folder: drawn over
the finished ones, so they only have to fit the box of the plain one, and stand where it stands.

And the ground under it: the old boards had no place left for one more building, so each of them, with the Osada and the Warownia's,
under snow and without, gets a strip of glade more below the row of the Kwatery, as the Osada's strip once came below the Magazyn's
(camp-art.js, HOME_BAND). The strip is a piece of the same picture, sewn in where the two differ least, so no pixel is new and the
seams follow the grass, the fence and the leaves: src/client/art/board-home, board-fortress-home and the same two under snow.

The look's picture on the shop's tile, src/client/art/camp-board/style-old.png, is a piece of that board taken from the game by day,
without the names: columns 96 to 342 and rows 206 to 575 of its units."""

import json
import os

import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
CLIENT = os.path.join(ROOT, 'src', 'client', 'art')
SKETCHES = os.path.join(ROOT, 'art', 'references', 'fortress')


# ---- The Chata ----

def sketch(level):
    return np.array(Image.open(os.path.join(SKETCHES, f'house-{level}.png')).convert('RGBA'))


def without_sparks(picture, smoke):
    """Single near-white pixels, left by the drawing on stones and along the roof, take the colour most of their neighbours have; the smoke (its box) stays."""
    done = picture.copy()
    rows, columns = picture.shape[:2]
    left, top, right, bottom = smoke or (0, 0, 0, 0)
    for y, x in zip(*np.where((picture[..., 3] > 0) & (picture[..., :3].min(-1) > 185))):
        if left <= x < right and top <= y < bottom:
            continue
        near = [tuple(picture[v, u]) for v in range(max(0, y - 1), min(rows, y + 2)) for u in range(max(0, x - 1), min(columns, x + 2)) if picture[v, u, 3] and picture[v, u, :3].min() <= 185]
        if near:
            done[y, x] = max(sorted(set(near)), key=near.count)
    return done


def windows_lit(picture, lit):
    """The third stage's dark windows of the ground floor, with the lit panes of the same windows from the fourth."""
    done = picture.copy()
    for (x, y, columns, rows), (to_x, to_y) in (((53, 71, 3, 8), (59, 66)), ((70, 71, 3, 7), (76, 67)), ((82, 66, 4, 5), (87, 63))):
        done[to_y:to_y + rows, to_x:to_x + columns] = lit[y:y + rows, x:x + columns]
    return done


# Where the smoke of each sketch is: left, top, right, bottom.
SMOKE = {2: (58, 0, 74, 5), 3: (60, 0, 80, 12), 4: (58, 0, 74, 16)}


def with_smoke(picture, source, smoke, by):
    """The smoke of another stage over a chimney without any, moved by [columns, rows]."""
    done = picture.copy()
    left, top, right, bottom = smoke
    for y in range(top, bottom):
        for x in range(left, right):
            if source[y, x, 3] and source[y, x, :3].min() > 130 and not done[y + by[1], x + by[0], 3]:
                done[y + by[1], x + by[0]] = source[y, x]
    return done


# The board mutes and dims its buildings (camp-art.js, BUILDING_TONE), and most of them
# were drawn brighter and in stronger colours for it than the sketches of the Chata: so
# these are made lighter, their black outlines staying black.
LIFT, COLOUR = 1.6, 1.3


def lifted(picture):
    light = 255 * (1 - (1 - picture[..., :3] / 255) ** LIFT)
    grey = (light @ np.array([0.213, 0.715, 0.072]))[..., None]
    done = picture.copy()
    done[..., :3] = np.clip(np.round(grey + COLOUR * (light - grey)), 0, 255)
    return done


def houses():
    drawings = {level: without_sparks(sketch(level), SMOKE.get(level)) for level in range(1, 6)}
    drawings[3] = windows_lit(drawings[3], drawings[4])
    drawings[5] = with_smoke(drawings[5], drawings[4], SMOKE[4], (12, 1))
    for level, drawing in drawings.items():
        image = Image.fromarray(lifted(drawing))
        image = image.crop(image.getchannel('A').getbbox())
        image.save(os.path.join(CLIENT, 'camp', f'house-{level}.png'), optimize=True)
        print(f'camp/house-{level}.png', image.size)


def looks():
    slots = json.load(open(os.path.join(ROOT, 'data', 'house.json'), encoding='utf8'))['slots']
    for look in next(slot for slot in slots if 'room' not in slot)['looks'][1:]:
        for level in range(1, 6):
            name = f"house-{level}-{look['id']}.png"
            image = Image.open(os.path.join(SKETCHES, name)).convert('RGBA')
            if image.size != Image.open(os.path.join(CLIENT, 'camp', f'house-{level}.png')).size:
                raise SystemExit(f'{name}: another size than the plain one')
            image.save(os.path.join(CLIENT, 'camp', name), optimize=True)
            print(f'camp/{name}', image.size)


# ---- The ground ----

# The strip's rows, the row of the picture it comes in at, and how many rows around that one a seam may wander through.
ROWS, CUT, OVER = 96, 412, 22
# Which row of each picture the strip starts from: one of those which fit best, without the stones that stand out.
GROUNDS = {
    ('board-tall', 'board-home', 'camp-1'): 316,
    ('board-tall', 'board-home', 'camp-2'): 170,
    ('board-tall', 'board-home', 'camp-3'): 286,
    ('board-tall-winter', 'board-home-winter', 'camp-1'): 316,
    ('board-tall-winter', 'board-home-winter', 'camp-2'): 316,
    ('board-tall-winter', 'board-home-winter', 'camp-3'): 317,
    ('board-fortress', 'board-fortress-home', 'fortress'): 316,
    ('board-fortress-winter', 'board-fortress-home-winter', 'fortress'): 316,
}


def seam(over, under):
    """The way from the left to the right along which two strips differ least: for each column the row where `over` ends."""
    differ = ((over.astype(float) - under.astype(float)) ** 2).sum(-1)
    rows, columns = differ.shape
    cost = differ[:, 0].copy()
    came = np.zeros((rows, columns), int)
    for x in range(1, columns):
        least = np.full(rows, np.inf)
        for step in (-2, -1, 0, 1, 2):
            moved = np.full(rows, np.inf)
            low, high = max(0, -step), min(rows, rows - step)
            moved[low:high] = cost[low + step:high + step] + abs(step) * 60
            better = moved < least
            least[better] = moved[better]
            came[better, x] = (np.arange(rows) + step)[better]
        cost = least + differ[:, x]
    way = np.zeros(columns, int)
    row = int(cost.argmin())
    for x in range(columns - 1, -1, -1):
        way[x] = row
        row = came[row, x]
    return way


def sewn(over, under):
    done = under.copy()
    stays = np.arange(over.shape[0])[:, None] < seam(over, under)[None, :]
    done[stays] = over[stays]
    return done


def grounds():
    half = OVER // 2
    for (source, target, name), start in GROUNDS.items():
        ground = np.array(Image.open(os.path.join(CLIENT, source, f'{name}.png')).convert('RGB'))
        strip = ground[start - half:start + ROWS + half]
        around = ground[CUT - half:CUT + half]
        done = np.concatenate([ground[:CUT - half], sewn(around, strip[:OVER]), strip[OVER:-OVER], sewn(strip[-OVER:], around), ground[CUT + half:]])
        assert done.shape[0] == ground.shape[0] + ROWS
        os.makedirs(os.path.join(CLIENT, target), exist_ok=True)
        Image.fromarray(done).save(os.path.join(CLIENT, target, f'{name}.png'), optimize=True)
        print(f'{target}/{name}.png', done.shape[1::-1])


if __name__ == '__main__':
    houses()
    looks()
    grounds()
