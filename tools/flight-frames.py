"""Puts a flying mount together, frame by frame, for its sheet
(tools/mount-trots.py, "flight" of a mount's "trot" in art/mounts.json): the
dragon.

Its body is the accepted drawing without its wings, the same pixels in every
frame, moved as a whole: so its dense scales never shimmer. Only the wings are
drawn anew for each pose of the beat (tools/mount-flight.py, PixelLab), each
alone on its own layer: the far one behind the body, the near one in front of
it, both under the rider.

  "body": the drawing without its wings,
  "near", "far": the drafts of each wing ({"draft", "colours"}: its name
      without the frame's number, and the picture whose colours it keeps to;
      "but": {"7": name}, a pose better drawn in another of them),
  "poses": the pose of the beat in each frame of the loop (from 1),
  "high": how high the saddle is over the scene's bottom in each frame: the
      body rises with the downstroke and sinks softly in the glide,
  "seat": the saddle in the drawing, "left", "width": the columns kept,
  "head": [column, row]: from this column on, all above the row (the head
      with its horns) follows the body a frame later, by a pixel,
  "tail": [column, end]: from "column" to its "end" the tail follows two
      frames later, more and more, by up to three pixels,
  "legs": [[from, to, row], ...]: below the row, between the columns, the legs
      trail a frame behind, by a pixel,
  "flex": the pixels the wings' tips give in each frame ("ends": from where
      to where on each wing, [near, far]), so they live in the glide too,
  "shadow": [width, height]: on the path, wider the lower it flies: a strip of
      its own, so the light of an aura about the mount leaves it dark.
"""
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


def shift(im, box, by, towards):
    """The part of `im` in box [left, top, right, bottom) moved `by` pixels
    down (up when less than 0), the row next to its fixed side ("top" or
    "bottom") drawn twice or left out, so nothing opens between them."""
    if not by:
        return
    left, top, right, bottom = box
    px, src = im.load(), im.copy().load()
    for x in range(max(0, left), min(im.width, right)):
        for y in range(top, bottom):
            if towards == 'bottom':       # fixed below, moves above
                at = y - by if y - by < bottom else bottom - 1
            else:                         # fixed above, moves below
                at = y - by if y - by >= top else top
            px[x, y] = src[x, at] if 0 <= at < im.height else CLEAR


def limited(value, most):
    return max(-most, min(most, value))


def give(im, start, end, by, power=1.5):
    """The columns from `start` to `end` moved down more and more, by up to
    `by` pixels at the end."""
    if not by:
        return im
    out = im.copy()
    src, px = im.load(), out.load()
    for x in range(end, start):
        step = round(by * ((start - x) / (start - end)) ** power)
        if step:
            for y in range(im.height):
                px[x, y] = src[x, y - step] if 0 <= y - step < im.height else CLEAR
    return out


def body(drawing, rule, down, at):
    """The body in frame `at`, its head, tail and legs a little behind it."""
    out = drawing.copy()
    behind = lambda frames: down[at - frames] - down[at]
    W, H = out.size
    if rule.get('head'):
        column, row = rule['head']
        shift(out, (column, 0, W, row), limited(behind(1), 1), 'bottom')
    if rule.get('tail'):
        out = give(out, *rule['tail'], limited(behind(2), 3))
    for left, right, row in rule.get('legs', []):
        shift(out, (left, row, right, H), limited(behind(1), 1), 'top')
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
    """The loop's frames, the saddle in each and its shadow in each. `load`
    opens a picture of the repository, `draft` a draft's frame."""
    drawing = load(rule['body'])
    wing = lambda one: {n: clean(draft(one.get('but', {}).get(str(n), one['draft']), n), load(one['colours'])) for n in set(rule['poses'])}
    near, far = wing(rule['near']), wing(rule['far'])
    seat_x, seat_y = rule['seat']
    high, W = rule['high'], drawing.width
    # The rows of the frame go from the scene's top to the ride's bottom.
    height = SCENE - 1 - RIDE_BOTTOM
    down = [SCENE - 1 - value - seat_y for value in high]
    out, seats, shadows = [], [], []
    for at, pose in enumerate(rule['poses']):
        whole = Image.new('RGBA', drawing.size, CLEAR)
        flex = rule['flex'][at] if rule.get('flex') else 0
        whole.alpha_composite(give(far[pose], *rule['ends'][1], flex, 1) if flex else far[pose])
        whole.alpha_composite(body(drawing, rule, down, at))
        whole.alpha_composite(give(near[pose], *rule['ends'][0], flex, 1) if flex else near[pose])
        frame = Image.new('RGBA', (W, height), CLEAR)
        by = down[at]
        frame.alpha_composite(whole.crop((0, max(0, -by), W, min(drawing.height, height - by))), (0, max(0, by)))
        frame = frame.crop((rule['left'], 0, rule['left'] + rule['width'], height))
        shadows.append(shadow(*rule['shadow'], high[at], min(high), max(high)))
        out.append(frame)
        seats.append((seat_x - rule['left'], seat_y + by))
    return out, seats, shadows
