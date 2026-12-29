"""Makes the trots of the Stajnia's mounts for the Walka scene from the
PixelLab drafts (tools/animate-mounts.mjs, kept on the art-drafts branch
under art/drafts/mounts-pixellab): for each mount in art/mounts.json with a
"trot", the chosen frames side by side in src/client/art/scenes/mounts/<id>.png
and its entry in data/animations.json (walk.mounts): the frame's size, the
frames, their speed and the saddle's place in each frame, where the rider's
seat goes (art/references/riders/skeleton.json).

A "trot" in art/mounts.json:
  "draft": the drafts' name without the frame number (<id>-<stamp>-<seed>),
  "frames": the frame numbers in the loop's order (the ones that close the
            loop best: the last flows into the first),
  "seat": x, y of the saddle in the first of them, by hand; in the others it
          is found by sliding the saddle's patch over the frame
          (tools/ride-sheets.py),
  "fps": the frames a second,
  "clean": boxes [left, top, right, bottom) where reddish pixels PixelLab
           left (the steed's ears turned red) take the colour "to";
           with "match": "grey-edge" it is the saddle's greys PixelLab put
           on the mount's outline instead (the bison's legs and tail; the
           author: "Za dużo szarych pikseli") that take "to"; and specks
           cut off from the mount go in every frame;
  "dir": the drafts' folder next to DRAFTS_DIR when not that one (the
         posed walks of tools/animate-mounts-skeleton.mjs are in
         mounts-skeleton);
  "seat_in": "start" when "seat" is the saddle in the start frame
             (art/references/mounts) rather than in the first frame;
  "patch": gaps in the mount where the background shows through (the
           pony's back between its rump and saddle): boxes [left, top,
           right, bottom) of the start frame, moved in each frame with the
           saddle; a clear pixel in one with the mount on both sides and
           below takes the coat colour "coat" ("left": the colour of the
           mount on the gap's left, not its outline), and the "outline",
           if given, where it meets the clear above ("seam": the outline
           on the gap's left, inside the mount now, takes the coat beside
           it); a deep gap fills from the bottom up. The Stajnia's picture
           takes the same patch;
  "graft": parts of a frame drawn anew from another frame of the loop:
           {"frame": n, "from": m, "box": [left, top, right, bottom),
           "shift": [x, y]}, frames counted from 1 in the loop's order;
  "own": {"keep": [[column, row], ...], "edge": "#rrggbb"}: the mount as its
         accepted drawing (the start frame) wherever it does not step: up to
         each "column" (from the one before it) everything down to "row" is
         the start frame's own, so the antlers, the head, the back and the
         saddle never shimmer; below it are the draft's legs, in the start
         frame's colours only, their outline "edge" (the stag);
  "still": {"from": n, "boxes": [[left, top, right, bottom), ...]}: the
           parts of the mount that do not move (the back, the saddle, the
           head) taken in every frame from the loop's frame n, so they
           neither nod nor shimmer (the bison; the author: "za bardzo drga
           góra-dół");
  "bob": the mount's body sinking a little with its steps (the bison; the
         author about 1893: "żubr w ogóle nie rusza ciałem"):
         {"rows": [r1, r2], "body": [px per frame], "head": {"from": x0,
         "to": x1, "bottom": y, "nod": [px per frame]}}, or for a head moved
         whole, antlers and all, its "rigid": [[from column, to column,
         bottom row], ...] in place of "from", "to" and "bottom" (the stag).
         In each frame
         everything above row r1 goes "body" pixels down (one row dropped
         at r1, then one at r2 for a second pixel, low in the legs under
         the knees), so the hooves stay on the ground and the legs bend a
         little; before that the head (the columns from x0 on, above row y)
         goes "nod" pixels down, eased in over the neck from x0 to x1. With
         "seat": [x, y], the saddle as PixelLab drew it in every frame (the
         bison's stands still), the rider sits there, sunk with the body,
         rather than where the saddle is looked for frame by frame (a pixel
         to the side now and then: the rider would shake);
  "specks": {"box": [left, top, right, bottom), "keep": share}: single
            pixels that flicker, light or red ones PixelLab put in a few of
            the loop's frames only (the bison's bridle ring and girth buckle,
            red specks by its horns; the author about 1892: "Za dużo szarych
            pikseli"), take the colour most of their neighbours have, unless
            a like pixel is near the same place (a pixel to the side, two up
            or down) in at least "keep" of the frames (three quarters when
            not given). Made before "bob", so the body's sinking keeps them
            in step;
  "flight": a flying mount put together from its body and its two wings
            (tools/flight-frames.py) instead of "draft" and "frames"; its
            saddles come with it;
  "rig": the mount's own drawing (its start, or "from") cut into parts and
         moved by the plan of that name in tools/gait-rig.py, instead of
         "draft" and "frames": the horses of the Stajnia, the Tygrys, the
         Żubr, the Renifer and the Jeleń;
  "picture": the frame of the loop (counted from 1) that is the mount's
             picture on its card in the Stajnia and the Sklep Systemu, cut
             to the mount, so the card shows the mount as it walks; "start":
             its drawing instead, as it stands.

    python3 -I tools/mount-trots.py [DRAFTS_DIR] [--ids stag]

With --ids only those mounts are made anew. A mount's entry keeps what is
set by hand beside the sheet: its "scale", "afoot", "flies", "reins" and
"hooves" (where they come down on the road; a horse in harness of
tools/gait-rig.py says it itself).

DRAFTS_DIR (art/drafts/mounts-pixellab by default) holds the drafts'
frames, e.g. after `git fetch origin art-drafts` and
`git archive FETCH_HEAD art/drafts/mounts-pixellab | tar -x`.
"""
import colorsys
import importlib.util
import json
import os
import sys
from collections import Counter, deque

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True


def load_module(name, file):
    spec = importlib.util.spec_from_file_location(name, os.path.join(ROOT, 'tools', file))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


ride = load_module('ride_sheets', 'ride-sheets.py')
walk = load_module('walk_tones', 'walk-tones.py')
flight = load_module('flight_frames', 'flight-frames.py')
stroll = load_module('walk_rig', 'walk-rig.py')
gait = load_module('gait_rig', 'gait-rig.py')
rift = load_module('rift_rig', 'rift-rig.py')


def clean(frame, rules):
    px = frame.load()
    W, H = frame.size
    seen, parts = set(), []
    for y in range(H):
        for x in range(W):
            if px[x, y][3] >= 40 and (x, y) not in seen:
                todo, part = deque([(x, y)]), []
                seen.add((x, y))
                while todo:
                    cx, cy = todo.popleft()
                    part.append((cx, cy))
                    for dx in (-1, 0, 1):
                        for dy in (-1, 0, 1):
                            n = (cx + dx, cy + dy)
                            if 0 <= n[0] < W and 0 <= n[1] < H and n not in seen and px[n][3] >= 40:
                                seen.add(n)
                                todo.append(n)
                parts.append(part)
    parts.sort(key=len, reverse=True)
    for part in parts[1:]:
        for p in part:
            px[p] = (0, 0, 0, 0)
    for rule in rules:
        x0, y0, x1, y1 = rule['box']
        to = walk.rgb(rule['to'])
        if rule.get('match') == 'grey-edge':
            # Found first and coloured after, so one pixel's change does not
            # decide its neighbour's.
            edge = [(x, y) for y in range(y0, y1) for x in range(x0, x1) if grey_edge(px, x, y, W, H)]
            for p in edge:
                px[p] = (*to, 255)
            continue
        for y in range(y0, y1):
            for x in range(x0, x1):
                r, g, b, a = px[x, y]
                if a < 40:
                    continue
                h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
                if (h < 0.06 or h > 0.92) and s > 0.3 and l > 0.1:
                    px[x, y] = (*to, 255)
    return frame


def grey_edge(px, x, y, W, H):
    """A grey like the saddle's (not the black of the outline) on the
    mount's outline: a pixel next to a clear one."""
    r, g, b, a = px[x, y]
    if a < 40 or max(r, g, b) - min(r, g, b) > 16 or not 45 <= max(r, g, b) < 150:
        return False
    return any(not (0 <= x + dx < W and 0 <= y + dy < H) or px[x + dx, y + dy][3] < 40
               for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))


def patch(frame, rules, shift):
    px = frame.load()
    W, H = frame.size
    opaque = lambda x, y: 0 <= x < W and 0 <= y < H and px[x, y][3] >= 128
    dx, dy = shift
    original = frame.copy()
    drawn = original.load()
    for rule in rules:
        x0, y0, x1, y1 = rule['box']
        x0, y0, x1, y1 = x0 + dx, y0 + dy, x1 + dx, y1 + dy

        def coat(x, y):
            # "left": the coat of the mount's part on the left of the gap
            # (the rump's piebald goes on under the saddle), not its outline.
            if rule['coat'] == 'left':
                for k in range(1, x - x0 + 4):
                    if 0 <= x - k < W:
                        r, g, b, a = drawn[x - k, y]
                        if a >= 128 and r * 299 + g * 587 + b * 114 >= 30000:
                            return (r, g, b)
                return walk.rgb(rule.get('fallback', '6c3820'))
            return walk.rgb(rule['coat'])

        filled = []
        # A gap deeper than a few pixels (the pony's back behind the
        # saddle) fills from the bottom up: each pass fills what has the
        # mount on both sides and below, the pixels filled before counting.
        while True:
            found = []
            for y in range(max(0, y0), min(H, y1)):
                for x in range(max(0, x0), min(W, x1)):
                    if opaque(x, y):
                        continue
                    left = any(opaque(x - k, y) for k in range(1, x - x0 + 4))
                    right = any(opaque(x + k, y) for k in range(1, x1 - x + 4))
                    below = any(opaque(x, y + k) for k in range(1, 6))
                    if left and right and below:
                        found.append((x, y))
            if not found:
                break
            for (x, y) in found:
                px[x, y] = (*coat(x, y), 255)
            filled += found
        if rule.get('seam'):
            # The outline of the part on the gap's left (the rump's edge)
            # is inside the mount now: it takes the coat next to it.
            dark = lambda p: p[3] >= 128 and p[0] * 299 + p[1] * 587 + p[2] * 114 < 30000
            for (x, y) in filled:
                if x >= 2 and dark(drawn[x - 1, y]) and drawn[x - 2, y][3] >= 128 and not dark(drawn[x - 2, y]):
                    px[x - 1, y] = drawn[x - 2, y][:3] + (255,)
        if rule.get('outline'):
            line = walk.rgb(rule['outline'])
            for (x, y) in filled:
                if not opaque(x, y - 1):
                    px[x, y] = (*line, 255)
    return frame


def graft(frame, source, rule):
    """A part of the loop's frame `frame` drawn anew from another one: the
    box [left, top, right, bottom) of `frame` cleared, and `source`'s box
    put there moved by "shift" [x, y] (the tiger's first frame lost the
    black tip of its tail; the author: "ma ucięty odrobinę ogon")."""
    left, top, right, bottom = rule['box']
    dx, dy = rule.get('shift', [0, 0])
    out = frame.copy()
    px = out.load()
    for y in range(top, bottom):
        for x in range(left, right):
            px[x, y] = (0, 0, 0, 0)
    part = source.crop((left, top, right, bottom))
    out.alpha_composite(part, (left + dx, top + dy))
    return out


def speck(pixel):
    """A light pixel (a buckle's or a ring's grey) or a red one."""
    r, g, b, a = pixel
    if a < 128:
        return False
    _, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
    return (s < 0.3 and v > 0.5) or (r > 110 and r > 1.6 * g and r > 1.6 * b)


def specks(frames, rule):
    """The loop's frames with the flickering specks of "specks" gone (see
    the top of this file)."""
    x0, y0, x1, y1 = rule['box']
    need = rule.get('keep', 0.75) * len(frames)
    W, H = frames[0].size
    drawn = [frame.load() for frame in frames]
    marks = [{(x, y) for y in range(max(0, y0 - 2), min(H, y1 + 2)) for x in range(max(0, x0 - 1), min(W, x1 + 1))
              if speck(px[x, y])} for px in drawn]
    out = []
    for frame, px, mark in zip(frames, drawn, marks):
        frame = frame.copy()
        put = frame.load()
        for (x, y) in sorted(mark):
            if not (x0 <= x < x1 and y0 <= y < y1):
                continue
            near = sum(any((x + dx, y + dy) in other for dx in (-1, 0, 1) for dy in (-2, -1, 0, 1, 2)) for other in marks)
            if near >= need:
                continue
            # The colour most of its neighbours have, specks and the clear
            # around the mount aside.
            around = Counter(px[x + dx, y + dy] for dx in (-1, 0, 1) for dy in (-1, 0, 1)
                             if (dx or dy) and 0 <= x + dx < W and 0 <= y + dy < H
                             and (x + dx, y + dy) not in mark and px[x + dx, y + dy][3] >= 128)
            if around:
                put[x, y] = around.most_common(1)[0][0]
        out.append(frame)
    return out


def light(pixel):
    return 0.3 * pixel[0] + 0.59 * pixel[1] + 0.11 * pixel[2]


def own(frame, start, rule):
    """The mount as its accepted drawing where it does not step, the draft's
    legs below in the drawing's colours ("own", see the top of this file)."""
    W, H = frame.size
    out = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    px, drawn, kept = out.load(), frame.load(), start.load()
    colours = [colour[:3] for _, colour in start.getcolors(W * H) if colour[3]]
    nearest = {}
    bottom = [next(row for column, row in rule['keep'] if x < column) for x in range(W)]
    for y in range(H):
        for x in range(W):
            if y <= bottom[x]:
                px[x, y] = kept[x, y]
            elif drawn[x, y][3] >= 128:
                r, g, b = drawn[x, y][:3]
                if (r, g, b) not in nearest:
                    nearest[r, g, b] = min(colours, key=lambda c: 2 * (c[0] - r) ** 2 + 4 * (c[1] - g) ** 2 + 3 * (c[2] - b) ** 2)
                px[x, y] = (*nearest[r, g, b], 255)
    clear = lambda x, y: not (0 <= x < W and 0 <= y < H) or px[x, y][3] == 0
    edge = [(x, y) for x in range(W) for y in range(bottom[x] + 1, H)
            if px[x, y][3] and light(px[x, y]) > 38
            and any(clear(x + dx, y + dy) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))]
    for p in edge:
        px[p] = (*walk.rgb(rule['edge']), 255)
    return clean(out, [])


def sink(frame, column, top, bottom, by):
    """Column `column` of `frame` from row `top` to row `bottom` moved `by`
    pixels down: the rows it moves over are lost, the ones it leaves clear."""
    if by <= 0:
        return
    px = frame.load()
    for y in range(bottom - 1, top - 1, -1):
        px[column, y + by] = px[column, y]
    for y in range(top, top + by):
        px[column, y] = (0, 0, 0, 0)


def bob(frame, rule, index):
    """The frame `index` of the loop with the body and the head sunk as
    "bob" says (see the top of this file)."""
    out = frame.copy()
    W, H = out.size
    head = rule.get('head')
    nod = head['nod'][index] if head else 0
    if nod and head.get('rigid'):
        for x0, x1, bottom in head['rigid']:
            for x in range(x0, x1):
                sink(out, x, 0, bottom, nod)
    elif nod:
        x0, x1 = head['from'], head['to']
        for x in range(x0, W):
            share = min(1, (x - x0) / max(1, x1 - x0))
            sink(out, x, 0, head['bottom'], int(nod * share + 0.5))
    for row in rule['rows'][:rule['body'][index]]:
        for x in range(W):
            sink(out, x, 0, row, 1)
    return out


def fly(mount_id, rule, out_dir, layers, shadows, breath):
    """The pictures of a flying mount and what the game knows of them: its
    layers (src/client/flight.js puts them together), with the shadow under them
    all, each width of it once, and the fire over them."""
    folder = 'art/scenes/mounts'
    (cell, width), (box, box_width) = rule['cell'], rule['box']
    kinds = {picture.tobytes(): picture for picture in shadows}
    w, h = shadows[0].size
    high = layers[0]['room']
    # On the path, in the middle of the mount's place among the others.
    under = {'name': 'shadow', 'sheet': in_a_row(list(kinds.values())), 'width': w, 'height': h, 'columns': len(kinds), 'frames': len(kinds), 'unlit': True,
             'order': [list(kinds).index(picture.tobytes()) for picture in shadows], 'at': [[box - cell + (box_width - w) // 2, high - 3 - h]] * len(shadows)}
    # Over all, and only on the one in the lead: the fire and the smoke, in the
    # frames of the loop they belong to.
    puffs, (w, h) = breath['frames'], breath['frames'][0].size
    fire = {'name': 'breath', 'sheet': in_a_row(puffs), 'width': w, 'height': h, 'columns': len(puffs), 'frames': len(puffs), 'unlit': True, 'lead': True,
            'order': [at - breath['from'] if 0 <= at - breath['from'] < len(puffs) else -1 for at in range(len(shadows))], 'at': [[breath['x'], breath['y']]] * len(shadows)}
    out = {'layers': []}
    for one in (under, *layers, fire):
        name = f"{mount_id}-{one['name']}.png"
        flight.save_plain(one['sheet'], os.path.join(out_dir, name))
        out['layers'].append({'file': f'{folder}/{name}', **{key: one[key] for key in ('width', 'height', 'columns', 'frames', 'lag', 'order', 'unlit', 'lead', 'at') if key in one}})
    out['reach'] = [box - cell, cell + width - box - box_width]
    return out


def tread(mount_id, out_dir, parts, frames):
    """The sheets of a mount that walks along a long loop (tools/walk-rig.py),
    in layers as a flight's (src/client/flight.js)."""
    out = {'layers': []}
    made = []
    for number, (box, pictures) in enumerate(parts):
        name = f"{mount_id}-{'walk' if number == 0 else 'part-' + str(number)}.png"
        one = flight.layer(name, [placed(picture, box, frames[0].size) for picture in pictures], [(0, 0)] * len(frames), 0, len(parts[0][1]) // 2)
        made.append(one)
        flight.save_plain(one['sheet'], os.path.join(out_dir, name))
        out['layers'].append({'file': f'art/scenes/mounts/{name}', **{key: one[key] for key in ('width', 'height', 'columns', 'frames', 'lag', 'at')}})
    for at, frame in enumerate(frames):
        if flight.put_together(made, at, frame.size).tobytes() != frame.tobytes():
            raise ValueError(f'{mount_id}: frame {at} is not what its layers give')
    return out


def placed(picture, box, size):
    whole = Image.new('RGBA', size, (0, 0, 0, 0))
    whole.paste(picture, (box[0], box[1]))
    return whole


def in_a_row(pictures):
    w, h = pictures[0].size
    sheet = Image.new('RGBA', (w * len(pictures), h), (0, 0, 0, 0))
    for index, picture in enumerate(pictures):
        sheet.paste(picture, (index * w, 0))
    return sheet


def main():
    args = sys.argv[1:]
    only = None
    if '--ids' in args:
        at = args.index('--ids')
        only = args[at + 1].split(',')
        del args[at:at + 2]
    drafts = args[0] if args else os.path.join(ROOT, 'art', 'drafts', 'mounts-pixellab')
    config = json.load(open(os.path.join(ROOT, 'art', 'mounts.json'), encoding='utf8'))
    data_path = os.path.join(ROOT, 'data', 'animations.json')
    out_dir = os.path.join(ROOT, 'src', 'client', 'art', 'scenes', 'mounts')
    os.makedirs(out_dir, exist_ok=True)
    mounts, reins = {}, {}
    for mount_id, mount in config['mounts'].items():
        trot = mount.get('trot')
        if not trot or (only and mount_id not in only):
            continue
        folder = os.path.join(os.path.dirname(drafts), trot['dir']) if trot.get('dir') else drafts
        seats = None
        if trot.get('flight'):
            frames, seats, shadows, layers, breath = flight.frames(
                trot['flight'],
                lambda path: Image.open(os.path.join(ROOT, path)).convert('RGBA'),
                lambda draft, n: Image.open(os.path.join(folder, f'{draft}-{n}.png')).convert('RGBA'),
            )
        if trot.get('walk'):
            # The steed of the Szczelina has a rig of its own (tools/rift-rig.py).
            rig = rift if trot['walk']['rig'] in rift.PLANS else stroll
            # A rig may take a drawing of its own: the start without what the rig
            # draws by itself (the bear's glowing crescent).
            frames, seats, parts = rig.frames(trot['walk'], Image.open(os.path.join(ROOT, trot['walk'].get('drawing', mount['start']))).convert('RGBA'))
        if trot.get('rig'):
            # The drawing it has had from the start, stepping by its plan in
            # tools/gait-rig.py, in the size it has in the game.
            start = Image.open(os.path.join(ROOT, trot.get('from', mount['start']))).convert('RGBA')
            frames, seats, room, bits = gait.frames(trot['rig'], patch(start, trot['patch'], (0, 0)) if trot.get('patch') else start)
        frames = frames if seats else [clean(Image.open(os.path.join(folder, f"{trot['draft']}-{n}.png")).convert('RGBA'), trot.get('clean', [])) for n in trot['frames']]
        if trot.get('own'):
            start = Image.open(os.path.join(ROOT, mount['start'])).convert('RGBA')
            frames = [own(frame, start, trot['own']) for frame in frames]
        for rule in trot.get('graft', []):
            frames[rule['frame'] - 1] = graft(frames[rule['frame'] - 1], frames[rule['from'] - 1], rule)
        if trot.get('still'):
            still = trot['still']
            source = frames[still['from'] - 1]
            for index in range(len(frames)):
                if index != still['from'] - 1:
                    for box in still['boxes']:
                        frames[index] = graft(frames[index], source, {'box': box})
        if trot.get('specks'):
            frames = specks(frames, trot['specks'])
        if trot.get('bob'):
            frames = [bob(frame, trot['bob'], index) for index, frame in enumerate(frames)]
        width, height = frames[0].size
        if seats:
            pass
        elif trot.get('seat_in') == 'start':
            # The posed frames (tools/animate-mounts-skeleton.mjs) are all
            # new drawings: the saddle is looked for from the start frame.
            start = Image.open(os.path.join(ROOT, mount['start'])).convert('RGBA')
            seats = ride.seats([start] + frames, tuple(trot['seat']))[1:]
        else:
            seats = ride.seats(frames, tuple(trot['seat']))
        if trot.get('bob', {}).get('seat'):
            sx, sy = trot['bob']['seat']
            seats = [(sx, sy + sunk) for sunk in trot['bob']['body']]
        if trot.get('patch') and not trot.get('rig'):
            sx, sy = trot['seat'] if trot.get('seat_in') == 'start' else seats[0]
            frames = [patch(frame, trot['patch'], (x - sx, y - sy)) for frame, (x, y) in zip(frames, seats)]
            # The Stajnia's picture is the start frame cut to the mount.
            start = Image.open(os.path.join(ROOT, mount['start'])).convert('RGBA')
            picture = patch(start.copy(), trot['patch'], (0, 0)).crop(start.getbbox())
            picture.save(os.path.join(ROOT, 'src', 'client', 'art', 'mounts', f'{mount_id}.png'), optimize=True)
        if trot.get('picture'):
            # The picture on the mount's card (the Stajnia, the Sklep Systemu)
            # is a frame of its walk ("picture", counted from 1), cut to the
            # mount, so the card shows it as it walks in the game (the
            # author: "zmienić wygląd w karcie na najnowszy, jeśli jest nowy").
            # One that flies is shown as its drawing, without the shadow
            # of its sheet.
            drawing = trot.get('flight') or trot.get('walk') or trot['picture'] == 'start'
            shown = Image.open(os.path.join(ROOT, mount['start'])).convert('RGBA') if drawing else frames[trot['picture'] - 1]
            walk.save_indexed(shown.crop(shown.getbbox()), os.path.join(ROOT, 'src', 'client', 'art', 'mounts', f'{mount_id}.png'))
        path = os.path.join(out_dir, f'{mount_id}.png')
        if not (trot.get('flight') or trot.get('walk')):
            sheet = Image.new('RGBA', (width * len(frames), height), (0, 0, 0, 0))
            for index, frame in enumerate(frames):
                sheet.alpha_composite(frame, (index * width, 0))
            walk.save_indexed(sheet, path)
        mounts[mount_id] = {
            'file': f'art/scenes/mounts/{mount_id}.png',
            'width': width,
            'height': height,
            'frames': len(frames),
            'fps': trot['fps'],
            'seats': [list(seat) for seat in seats],
        }
        if trot.get('rig') and bits:
            reins[mount_id] = {'bits': bits, 'hands': trot['hands']}
        if trot.get('rig') and any(room):
            mounts[mount_id]['reach'] = list(room)
        if trot.get('rig') and gait.falls(trot['rig'], frames):
            mounts[mount_id]['hooves'] = {'stride': len(frames), 'falls': gait.falls(trot['rig'], frames)}
        if not trot.get('flight'):
            # Where the mount is drawn in any of its frames: those riding side
            # by side keep apart by it (src/client/walk-line.js).
            boxes = [frame.getbbox() for frame in frames]
            mounts[mount_id]['drawn'] = [min(box[0] for box in boxes), max(box[2] for box in boxes)]
        if trot.get('flight'):
            mounts[mount_id] = {**fly(mount_id, trot['flight'], out_dir, layers, shadows, breath), **{key: value for key, value in mounts[mount_id].items() if key != 'file'}}
        if trot.get('walk'):
            mounts[mount_id] = {**tread(mount_id, out_dir, parts, frames), **{key: value for key, value in mounts[mount_id].items() if key != 'file'}}
        print(mount_id, len(frames), 'frames', [list(seat) for seat in seats])
    # Only walk.mounts changes, in the file's own style: an entry a line.
    text = open(data_path, encoding='utf8').read()
    start = text.index('"mounts": ', text.index('"walk"')) + len('"mounts": ')
    _, length = json.JSONDecoder().raw_decode(text[start:])
    before, _ = json.JSONDecoder().raw_decode(text[start:])
    for key, value in mounts.items():
        for extra in ('scale', 'afoot', 'flies', 'reins', 'hooves'):
            # A rig draws it in its size in the game.
            if extra in before.get(key, {}) and extra not in value and not (extra == 'scale' and config['mounts'][key]['trot'].get('rig')):
                value[extra] = before[key][extra]
        if key in reins:
            # The riders' own reins (tools/reindeer-reins.py --mount) meet these.
            value['reins'] = {**value['reins'], **reins[key]}
    # Each keeps its place among them.
    mounts = {**{key: mounts.get(key, value) for key, value in before.items()}, **mounts} if only else mounts
    lines = [f'      {json.dumps(key)}: {{ {json.dumps(value, ensure_ascii=False)[1:-1]} }}' for key, value in mounts.items()]
    block = '{\n' + ',\n'.join(lines) + '\n    }' if lines else '{}'
    open(data_path, 'w', encoding='utf8').write(text[:start] + block + text[start + length:])


if __name__ == '__main__':
    main()
