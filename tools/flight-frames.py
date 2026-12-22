"""Puts a flying mount together, frame by frame, for its sheet
(tools/mount-trots.py, "flight" of a mount's "trot" in art/mounts.json): the
dragon.

Its body is the accepted drawing without its wings, alive: the neck, the head,
the tail, the legs and the belly bend with the flight (tools/flight-rig.py).
Its wings are drawn anew for each pose of an even stroke
(tools/mount-flight.py, PixelLab), each alone on its own layer: the far one
behind the body, the near one in front of it, both under the rider.

  "body": the drawing without its wings; "mouth": the same with its jaws
      half open and open,
  "loop", "stroke", "down": the frames of the loop and of one stroke, and how
      much of a stroke is its way down,
  "near", "far": each wing's {"colours": the picture whose colours it keeps
      to, "sets": [[first pose, last pose, draft, the pose its first frame
      is], ...]}; the far one goes "behind" the near one by so many frames,
  "seat": the saddle in the drawing, "row": the saddle's row in the sheet
      as the dragon neither rises nor sinks,
  "cell": [left, width]: the columns of the drawing in the sheet; "box": those
      the mount takes among others (its wings and tail reach over them),
  "breath": the burst of fire: {"draft", "at": where that picture lies on the
      drawing, "past": the column it starts at, "from": the loop's frame it
      starts in, "order": its frames, "loose": the place in the order from
      which the smoke stays behind, "drift": how it moves then},
  "shadow": [width, height]: on the path, wider the lower it flies: a strip of
      its own, so the light of an aura about the mount leaves it dark.
"""
import importlib.util
import math
import os

from PIL import Image

RIDE_BOTTOM = 18    # styles.css --ride-bottom
SCENE = 192
DARK = (14, 6, 9, 255)
CLEAR = (0, 0, 0, 0)
SIDES = ((1, 0), (-1, 0), (0, 1), (0, -1))


def light(c):
    return 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]


def parts(im):
    """The pieces of a picture that touch, the biggest first."""
    px, (W, H), seen, found = im.load(), im.size, set(), []
    for y in range(H):
        for x in range(W):
            if px[x, y][3] and (x, y) not in seen:
                part, todo = [], [(x, y)]
                seen.add((x, y))
                while todo:
                    cx, cy = todo.pop()
                    part.append((cx, cy))
                    for dx in (-1, 0, 1):
                        for dy in (-1, 0, 1):
                            n = (cx + dx, cy + dy)
                            if 0 <= n[0] < W and 0 <= n[1] < H and n not in seen and px[n][3]:
                                seen.add(n)
                                todo.append(n)
                found.append(part)
    return sorted(found, key=len, reverse=True)


def clean(wing, colours):
    """A draft of a wing in the drawing's own colours, one piece, with a dark
    outline all around."""
    W, H = wing.size
    allowed = [c[:3] for _, c in colours.getcolors(1 << 16) if c[3]]
    nearest, src = {}, wing.load()
    out = Image.new('RGBA', (W, H), CLEAR)
    px = out.load()
    for y in range(H):
        for x in range(W):
            r, g, b, a = src[x, y]
            if a < 128:
                continue
            if (r, g, b) not in nearest:
                nearest[r, g, b] = min(allowed, key=lambda c: 2 * (c[0] - r) ** 2 + 4 * (c[1] - g) ** 2 + 3 * (c[2] - b) ** 2)
            px[x, y] = (*nearest[r, g, b], 255)
    for part in parts(out)[1:]:
        for p in part:
            px[p] = CLEAR
    clear = lambda x, y: not (0 <= x < W and 0 <= y < H) or px[x, y][3] == 0
    # A lone pixel takes the colour around it.
    kept = out.copy().load()
    for y in range(1, H - 1):
        for x in range(1, W - 1):
            if not kept[x, y][3]:
                continue
            around = [kept[x + dx, y + dy] for dx in (-1, 0, 1) for dy in (-1, 0, 1) if dx or dy]
            if kept[x, y] not in around:
                best = max(set(around), key=around.count)
                if best[3] and around.count(best) >= 4:
                    px[x, y] = best
    edge = [(x, y) for y in range(H) for x in range(W) if px[x, y][3] and light(px[x, y]) > 30 and any(clear(x + dx, y + dy) for dx, dy in SIDES)]
    for p in edge:
        px[p] = DARK
    return out


def shadow(width, height, high, least, most):
    """The mount's shadow on the path, narrower the higher it flies."""
    frame = Image.new('RGBA', (width, height), CLEAR)
    px = frame.load()
    lower = (most - high) / max(1, most - least)
    wide = round(width * (0.88 + 0.12 * lower))
    for step, (share, alpha) in enumerate(((1, 70), (0.72, 56))):
        w, h = wide * share, height - 2 * step
        for row in range(h):
            k = (row + 0.5 - h / 2) / (h / 2)
            half = int(w / 2 * (1 - k * k) ** 0.5)
            for x in range(width // 2 - half, width // 2 + half):
                px[x, step + row] = (6, 4, 8, px[x, step + row][3] + alpha)
    return frame


def save_indexed(sheet, path):
    """The sheet with a palette, the half-clear shades of its shadow among its
    colours."""
    colours = sorted({colour for _, colour in sheet.getcolors(1 << 20)}, key=lambda c: (c[3] == 255, c))
    colours = [CLEAR] + [c for c in colours if c[3]]
    if len(colours) > 256:
        raise ValueError(f'{len(colours)} colours, no palette holds them')
    place = {colour: at for at, colour in enumerate(colours)}
    out = Image.new('P', sheet.size)
    out.putdata([place[colour if colour[3] else CLEAR] for colour in sheet.getdata()])
    out.putpalette([part for colour in colours for part in colour[:3]])
    out.save(path, optimize=True, transparency=bytes(colour[3] for colour in colours))


def frames(rule, load, draft):
    """The loop: its frames, the saddle in each, its shadow in each and its
    breath. `load` opens a picture of the repository, `draft` a draft's
    frame."""
    spec = importlib.util.spec_from_file_location('flight_rig', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'flight-rig.py'))
    rig = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(rig)
    margin = (24, 28, 20)
    bodies = [rig.Body(load(path), margin) for path in (rule['body'], *rule['mouth'])]

    def wing(one):
        colours = load(one['colours'])
        return {n: clean(draft(name, n - first + 1), colours) for start, end, name, first in one['sets'] for n in range(start, end + 1)}

    near, far = wing(rule['near']), wing(rule['far'])
    loop, stroke, breath = rule['loop'], rule['stroke'], rule['breath']
    pose_of = lambda frame: frame % stroke + 1
    height = SCENE - 1 - RIDE_BOTTOM
    left, width = rule['cell']
    seat = rule['seat']
    drop = rule['row'] - seat[1]
    fire = fires(breath, load, draft)
    # The jaws: half open for a frame on either side of the burst.
    burst = range(breath['from'] - 1, breath['from'] + breath['loose'])
    out, seats, highs, puffs, held = [], [], [], [], None
    for at in range(loop):
        pose = rig.flight(at, stroke, rule['down'], loop)
        jaws = 0 if at not in burst else 1 if at in (burst[0], burst[-1]) else 2
        layers, moved = bodies[jaws].draw(pose), lambda point: bodies[0].moved(pose, point)
        body = rig.unpacked(rig.stacked(layers))
        whole = Image.new('RGBA', body.size, CLEAR)
        put = lambda picture, dx, dy: whole.alpha_composite(picture, (margin[0] + dx, margin[1] + dy))
        put(far[pose_of(at - rule['far']['behind'])], *moved(rule['far']['root']))
        whole.alpha_composite(body)
        put(near[pose_of(at)], *moved(rule['near']['root']))
        corner = (margin[0] + left, margin[1] - drop)
        frame = whole.crop((*corner, corner[0] + width, corner[1] + height))
        out.append(frame)
        dx, dy = moved(seat)
        seats.append((seat[0] - left + dx, rule['row'] + dy))
        highs.append(SCENE - 1 - (rule['row'] + pose['bob']))
        # The fire leaves the mouth, wherever that is, and its smoke stays
        # where it was while the dragon flies on; both behind the head.
        number = at - breath['from']
        if 0 <= number < len(fire):
            if number < breath['loose']:
                held = bodies[0].moved(pose, breath['mouth'])
            late = max(0, number - breath['loose'] + 1)
            puff = Image.new('RGBA', (width + breath['room'], height), CLEAR)
            x = breath['at'][0] + held[0] + round(late * breath['drift'][0]) - left
            y = breath['at'][1] + held[1] + round(late * breath['drift'][1]) + drop
            puff.paste(fire[number], (x, y))
            own, over = puff.load(), frame.load()
            for py in range(height):
                for px in range(width):
                    if over[px, py][3]:
                        own[px, py] = CLEAR
            puffs.append(puff)
    boxes = [puff.getbbox() for puff in puffs if puff.getbbox()]
    box = (min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes))
    shadows = [shadow(*rule['shadow'], high, min(highs), max(highs)) for high in highs]
    return out, seats, shadows, {'from': breath['from'], 'x': box[0], 'y': box[1], 'frames': [puff.crop(box) for puff in puffs]}


def fires(breath, load, draft):
    """The burst alone, cut from the frames of a head breathing it: all that is
    not the head, past the column the mouth ends at, in the colours of fire
    and smoke."""
    out, rest = {}, load(breath['head']).load()
    for number in sorted(set(breath['order'])):
        im = draft(breath['draft'], number).copy()
        px = im.load()
        for y in range(im.height):
            for x in range(im.width):
                r, g, b, a = px[x, y]
                smoke = max(r, g, b) - min(r, g, b) < 40 and light((r, g, b)) > 40
                flame = r > 170 and (b < 75 or light((r, g, b)) > 190)
                near_head = any(0 <= x + dx < im.width and 0 <= y + dy < im.height and rest[x + dx, y + dy][3] for dx in (-1, 0, 1) for dy in (-1, 0, 1))
                # Beside the head only what is bright enough to be no scale of it.
                if a < 128 or x < breath['past'] or not (smoke or flame) or (near_head and not (r > 235 and g > 200)):
                    px[x, y] = CLEAR
                else:
                    px[x, y] = (r, g, b, 255)
        for part in parts(im)[1:]:
            if len(part) < 14 and min(x for x, _ in part) < breath['past'] + 18:
                for p in part:
                    px[p] = CLEAR
        out[number] = im
    return [out[number] for number in breath['order']]
