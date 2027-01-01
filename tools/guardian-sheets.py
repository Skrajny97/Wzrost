#!/usr/bin/env python3
"""Puts the drawn motions of the Opiekunowie Grodu (tools/animate-mounts.mjs,
kind guardians-animate) into the game's files: nine frames of one size side by
side, played there and back, or, of an entry with `loop`, all its frames in rows of
eight, played round and round (styles.css, .keeper-moving; the author, 31.12.2026:
„niezapętlone animacje”).

Each entry of art/guardians.json with `run` (its time and its seed) is read
from the drafts. Every pixel takes the nearest colour of the start frame, so no
frame flashes in a colour of its own; `whole` keeps only the largest piece of a
frame (no stray sparks), `clear` empties boxes [frame, left, top, right, bottom]
of the canvas, `order` names the frames of the run to take, one after another,
`gem` turns a sparkle of five pixels in a box [left, top, right, bottom] into a
square stone, as it reads as a cross, `settle` lets a beast that lies down in the air
down on the ground from that frame of the sheet on, `level` brings a shell that swells back to
the height of the start, row by row, and `rock` tilts an egg from side to side, its
rows moved by whole pixels and its foot staying.
The frame's box holds all nine, the creature's middle in the middle of it and
the lowest pixel of all at its foot, or is as large as `box` says ([width,
height]); `sink` cuts rows off the foot of a tall egg, which the nest hides anyway.
Prints the sizes for data/keeper.json.

  python3 tools/guardian-sheets.py --drafts <folder with the frames> --out <folder> [ids…]

The entries with `fight` are the moves of the Sunday's fight (<form>-attack, -special,
-hurt, -fall), cut as close as they are drawn, in one row of as many frames as `order`
names (nine without it); `lands` is the place in that row of the frame in which the blow
lands. `--moves <file>` writes where each stands (src/client/keeper-moves.js): the ground
of a form is the middle of its start drawing and the row under its feet, in every sheet of
its own; `mouth` of a form is a point of its start drawing's canvas. Those with `effect`
are what a move sends (fx-<name>, src/client/keeper-powers.js, POWER_DRAWINGS), cut the
same way.
"""
import argparse
import json
import os
import pathlib
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
FRAMES = 9
ROW = 8
MOVES = ('attack', 'special', 'hurt', 'fall')
HEAD = '''// Where the sheets of the Opiekunowie's fight stand (keeper-stage.js), written by
// tools/guardian-sheets.py --moves. `idle`: the ground of the form in the sheet it stands
// in at home, the middle of its body and the row under its feet; `mouth`: from there on
// and up; a move: the width and the height of its frame and the same ground in it, and, of
// one that has not nine frames, how many it has and in which of them its blow lands.
export const KEEPER_MOVES = {
'''
# How far the top of an egg leans in each frame: it lies still, then rocks.
ROCK = [0, 0, 0, 1, 3, 1, -1, -3, -1]


STAGES = ('baby', 'young', 'adult', 'elder')
FACE = 62
FACES_HEAD = '''// Written by tools/guardian-sheets.py --faces: where the head of each form of an Opiekun
// is on its standing sheet (the left upper corner of a square of FACE pixels), for the
// medallions of its fights (keeper-hud.js).

export const FACE = 62;
export const KEEPER_FACES = {
'''


def lab(colours):
    """Colours (n × 3, 0–255) in OKLab."""
    c = np.asarray(colours, float) / 255
    c = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    lms = np.cbrt(c @ np.array([[0.4122214708, 0.2119034982, 0.0883024619], [0.5363325363, 0.6806995451, 0.2817188376], [0.0514459929, 0.1073969566, 0.6299787005]]))
    return lms @ np.array([[0.2104542553, 1.9779984951, 0.0259040371], [0.7936177850, -2.4285922050, 0.7827717662], [-0.0040720468, 0.4505937099, -0.8086757660]])


def biggest(solid):
    """The largest piece of what is drawn, pixels touching also by a corner."""
    left = solid.copy()
    best = np.zeros_like(solid)
    while left.any():
        seed = np.zeros_like(solid)
        y, x = np.argwhere(left)[0]
        seed[y, x] = True
        while True:
            wide = seed.copy()
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    wide |= np.roll(np.roll(seed, dy, 0), dx, 1)
            wide &= left
            if (wide == seed).all():
                break
            seed = wide
        left &= ~seed
        if seed.sum() > best.sum():
            best = seed
    return best


def ground_of(path):
    """The middle column and the row under the feet of a start drawing."""
    solid = np.array(Image.open(os.path.join(ROOT, path)).convert('RGBA'))[..., 3] > 127
    rows, columns = np.where(solid.any(1))[0], np.where(solid.any(0))[0]
    return int(columns[0] + columns[-1] + 1) // 2, int(rows[-1]) + 1


def frames_of(entry):
    """How many frames the sheet of a move has."""
    return len(entry['order']) if 'order' in entry else FRAMES


def sheet_of(entry, name, drafts):
    # (PixMiniMax gives its first frame back before the ones it has drawn.)
    loose = entry.get('fight') or entry.get('effect')
    drawn = entry['frames'] + 1 if loose and entry.get('model') == 'minimax' else FRAMES
    count = entry['frames'] if entry.get('loop') else drawn
    frames = [np.array(Image.open(os.path.join(drafts, f'{name if "draft" not in entry else entry["draft"]}-{entry["run"]}-{i + 1}.png')).convert('RGBA')) for i in range(count)]
    frames = [frames[number - 1].copy() for number in entry.get('order', range(1, count + 1))]
    start = np.array(Image.open(os.path.join(ROOT, entry['start'])).convert('RGBA'))
    palette = np.unique(start[start[..., 3] > 127][:, :3], axis=0)
    known = lab(palette)
    for number, frame in enumerate(frames, 1):
        solid = frame[..., 3] > 127
        for which, left, top, right, bottom in entry.get('clear', []):
            if which == number:
                solid[top:bottom, left:right] = False
        if entry.get('whole'):
            solid = biggest(solid)
        colours, where = np.unique(frame[solid][:, :3], axis=0, return_inverse=True)
        nearest = palette[((lab(colours)[:, None] - known[None]) ** 2).sum(-1).argmin(1)]
        frame[:] = 0
        frame[solid] = np.concatenate([nearest[where.ravel()], np.full((int(solid.sum()), 1), 255, np.uint8)], 1)
        for left, top, right, bottom, *dark in entry.get('gem', []):
            tone = palette[((lab([dark]) - known) ** 2).sum(-1).argmin()]
            bright = (frame[..., 1] > 170) & (frame[..., 0] < 120) & (frame[..., 3] > 0)
            for y in range(top, bottom):
                for x in range(left, right):
                    corners = [(y - 1, x - 1), (y - 1, x + 1), (y + 1, x - 1), (y + 1, x + 1)]
                    if bright[y, x] and bright[y - 1, x] and bright[y + 1, x] and bright[y, x - 1] and bright[y, x + 1] and sum(bright[c] for c in corners) < 3:
                        for corner in corners:
                            frame[corner] = [*tone, 255]
        if entry.get('settle') and number >= entry['settle']:
            down = ground_of(entry['start'])[1] - 1 - int(np.where(biggest(solid).any(1))[0][-1])
            frame[:] = np.roll(frame, down, 0)
            solid = frame[..., 3] > 0
        if entry.get('level'):
            rows, whole = np.where(solid.any(1))[0], np.where((start[..., 3] > 127).any(1))[0]
            source = np.rint(np.linspace(rows[0], rows[-1], whole[-1] - whole[0] + 1)).astype(int)
            level = np.zeros_like(frame)
            level[whole[0]:whole[-1] + 1] = frame[source]
            frame[:] = level
            solid = frame[..., 3] > 0
        if entry.get('rock'):
            rows = np.where(solid.any(1))[0]
            for y in range(rows[0], rows[-1] + 1):
                frame[y] = np.roll(frame[y], round(ROCK[number - 1] * (rows[-1] - y) / (rows[-1] - rows[0])), 0)
    drawn = np.logical_or.reduce([f[..., 3] > 0 for f in frames])
    rows, columns = np.where(drawn.any(1))[0], np.where(drawn.any(0))[0]
    across, foot = ground_of(entry['start'])
    if loose:
        top, bottom, left, right = rows[0], rows[-1] + 1, columns[0], columns[-1] + 1
        return np.concatenate([f[top:bottom, left:right] for f in frames], 1), (across - int(left), foot - int(top))
    middle = drawn.shape[1] / 2
    half = int(max(middle - columns[0], columns[-1] + 1 - middle))
    top, bottom = rows[0], rows[-1] + 1 - entry.get('sink', 0)
    if 'box' in entry:
        assert 2 * half <= entry['box'][0] and bottom - top <= entry['box'][1], (name, 2 * half, bottom - top)
        half, top = entry['box'][0] // 2, bottom - entry['box'][1]
    left = int(middle) - half
    cut = [f[top:bottom, left:left + 2 * half] for f in frames]
    if entry.get('loop'):
        return np.concatenate([np.concatenate(cut[at:at + ROW], 1) for at in range(0, len(cut), ROW)], 0), (across - left, foot - int(top))
    return np.concatenate(cut, 1), (across - left, foot - int(top))


def make(one):
    """Draws one sheet into its file; its name, the size of a frame and where its ground is."""
    name, entry, drafts, out = one
    drawn, ground = sheet_of(entry, name, drafts)
    sheet = Image.fromarray(drawn)
    colours = sheet.getcolors(1 << 16)
    file = os.path.join(out, f'{name}.png')
    if len(colours) > 255:
        sheet.save(file, optimize=True)
    else:
        table = sorted(c[1] for c in colours)
        table.sort(key=lambda c: c[3] > 0)
        index = {c: i for i, c in enumerate(table)}
        flat = Image.new('P', sheet.size)
        flat.putpalette(sum((list(c[:3]) for c in table), []))
        uniq, back = np.unique(np.array(sheet).reshape(-1, 4), axis=0, return_inverse=True)
        flat.putdata(np.array([index[tuple(int(v) for v in u)] for u in uniq])[back.ravel()].tolist())
        flat.save(file, optimize=True, transparency=0)
    if entry.get('loop'):
        return name, [sheet.width // ROW, sheet.height // (entry['frames'] // ROW)], ground
    return name, [sheet.width // (frames_of(entry) if entry.get('fight') or entry.get('effect') else FRAMES), sheet.height], ground


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--drafts', required=True)
    parser.add_argument('--out', required=True)
    parser.add_argument('--moves')
    parser.add_argument('--faces')
    parser.add_argument('ids', nargs='*')
    args = parser.parse_args()
    entries = json.load(open(os.path.join(ROOT, 'art', 'guardians.json'), encoding='utf8'))['guardians']
    sizes, grounds = {}, {}
    chosen = [(name, entry, args.drafts, args.out) for name, entry in entries.items() if 'run' in entry and (not args.ids or name in args.ids)]
    with ProcessPoolExecutor() as several:
        for name, size, ground in several.map(make, chosen):
            sizes[name], grounds[name] = size, ground
    if args.moves:
        write_moves(args.moves, entries, sizes, grounds)
    if args.faces:
        write_faces(args.faces, entries, pathlib.Path(args.out))
    print(json.dumps(sizes))


def face_of(sheet, size):
    """The left upper corner of a square of FACE pixels round the head of a form: the beasts look to the
    right, so it is the top of their right third; an entry's `face` moves it by hand."""
    width, height = size
    solid = np.array(sheet.crop((0, 0, width, height)))[..., 3] > 127
    columns = np.where(solid.any(0))[0]
    right, wide = columns.max(), columns.max() - columns.min() + 1
    top = np.where(solid[:, max(0, right - int(max(34, wide * 0.36))) : right + 1].any(1))[0].min()
    x = -((FACE - width) // 2) if width < FACE else min(max(0, right - FACE + 6), width - FACE)
    y = height - FACE if height < FACE else min(max(0, top - 3), height - FACE)
    return int(x), int(y)


def write_faces(path, entries, folder):
    lines = {}
    for name, entry in entries.items():
        kind, _, stage = name.rpartition('-')
        if stage not in STAGES or entry.get('fight') or not (folder / f'{name}.png').exists():
            continue
        sheet = Image.open(folder / f'{name}.png').convert('RGBA')
        columns, rows = (8, 3) if entry.get('loop') and 'run' in entry else (9, 1)
        x, y = face_of(sheet, (sheet.width // columns, sheet.height // rows))
        dx, dy = entry.get('face', (0, 0))
        lines.setdefault(kind, {})[stage] = f"'{name}': [{x + dx}, {y + dy}],"
    body = '\n'.join('  ' + ' '.join(forms[stage] for stage in STAGES if stage in forms) for forms in lines.values())
    pathlib.Path(path).write_text(FACES_HEAD + body + '\n};\n', encoding='utf8')


def write_moves(path, entries, sizes, grounds):
    lines = []
    for form, entry in entries.items():
        moves = {move: f'{form}-{move}' for move in MOVES if f'{form}-{move}' in sizes}
        if not moves or form not in grounds:
            continue
        across, foot = ground_of(entry['start'])
        parts = [f'idle: [{grounds[form][0]}, {grounds[form][1]}]']
        if 'mouth' in entry:
            parts.append(f"mouth: [{entry['mouth'][0] - across}, {foot - entry['mouth'][1]}]")
        beat = lambda one: (frames_of(one), one.get('lands', 4)) if frames_of(one) != FRAMES else ()
        parts += [f'{move}: [{", ".join(str(number) for number in (*sizes[name], *grounds[name], *beat(entries[name])))}]' for move, name in moves.items()]
        lines.append(f"  '{form}': {{ {', '.join(parts)} }},")
    with open(path, 'w', encoding='utf8') as file:
        file.write(HEAD + '\n'.join(lines) + '\n};\n')


if __name__ == '__main__':
    main()
