# Draws the rider mannequin (the author, 16.12.2026: "przy generowaniu nowych
# jeźdźców zawsze korzystać z makiety jeźdźca"): a grey figure of human
# proportions sitting astride a saddle that is not drawn, in the pose of the
# companions' riders, which the author accepted (1560-1569): seen exactly from
# the side, facing right, upright, the near thigh forward and level, the lower
# leg hanging straight down to one foot, the far leg hidden, both forearms
# forward with the hands together holding short reins. It is drawn at the
# size every rider should have, measured from the seat (the hip, which goes on
# the mount's saddle): the eye 35 px above it and the sole 26 px below it,
# the middle of the game's riders (tools/rider-size.json). PixelLab gets it
# beside the character's portrait as the pose, size and place of the figure
# (kind walk-starts, `rider6-<look>` in art/prompts.json), on its canvas of
# 72 x 108, so a new rider comes out in the right pose and at the right size.
# Needs Python 3 and Pillow:
#   python3 tools/rider-mannequin.py art/references/riders/mannequin-rider.png art/references/riders/mannequin-rider.json
import json, math, sys
from PIL import Image, ImageDraw

OUT = sys.argv[1]
INFO = sys.argv[2] if len(sys.argv) > 2 else None
W, H = 72, 108
OUTLINE = (38, 38, 44, 255)
NEAR = (206, 206, 210, 255)
BODY = (172, 172, 178, 255)
FAR = (112, 112, 120, 255)
REINS = (92, 64, 44, 255)

SEAT = (33, 64)       # the hip, on the saddle
EYE = 35              # the eye this far above the seat
SOLE = 26             # the sole this far below the seat

sx, sy = SEAT
head = (sx + 3, sy - EYE - 1)          # centre of the head
HEAD_RX, HEAD_RY = 6, 7
eye = (sx + 7, sy - EYE)
neck_top, neck_low = (sx + 2, sy - 29), (sx + 1, sy - 25)
shoulder = (sx + 1, sy - 23)
elbow = (sx - 2, sy - 10)
wrist = (sx + 12, sy - 12)
hand = (sx + 15, sy - 12)
knee = (sx + 17, sy + 3)
ankle = (sx + 16, sy + SOLE - 5)
heel = (sx + 13, sy + SOLE - 3)
toe = (sx + 22, sy + SOLE - 3)


def capsule(draw, a, b, width, fill):
    ax, ay = a
    bx, by = b
    dx, dy = bx - ax, by - ay
    length = math.hypot(dx, dy) or 1
    nx, ny = -dy / length * width / 2, dx / length * width / 2
    draw.polygon([(ax + nx, ay + ny), (bx + nx, by + ny), (bx - nx, by - ny), (ax - nx, ay - ny)], fill=fill)
    r = width / 2
    for (cx, cy) in (a, b):
        draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=fill)


# A layer is drawn twice: one pixel wider in the outline colour, then filled,
# so the joints of one limb merge without lines inside.
def layer(draw, shapes, fill):
    for grow, colour in ((2, OUTLINE), (0, fill)):
        for kind, *args in shapes:
            if kind == 'capsule':
                a, b, width = args
                capsule(draw, a, b, width + grow, colour)
            elif kind == 'ellipse':
                (cx, cy), rx, ry = args
                g = grow / 2
                draw.ellipse([cx - rx - g, cy - ry - g, cx + rx + g, cy + ry + g], fill=colour)
            elif kind == 'polygon':
                points, = args
                if grow:
                    draw.polygon(points, fill=colour, outline=colour, width=2)
                else:
                    draw.polygon(points, fill=colour)


im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
d = ImageDraw.Draw(im)
# The far arm, a little behind the near one and darker.
layer(d, [('capsule', (shoulder[0] + 2, shoulder[1]), (elbow[0] + 2, elbow[1] - 1), 5),
          ('capsule', (elbow[0] + 2, elbow[1] - 1), (wrist[0] + 2, wrist[1] - 1), 4),
          ('ellipse', (hand[0] + 1, hand[1] - 1), 2.5, 2.5)], FAR)
# The torso, upright, the chest a little forward of the hip, the buttock on
# the saddle behind the hip.
torso = [
    (sx - 4, sy - 24), (sx + 5, sy - 24), (sx + 7, sy - 18), (sx + 6, sy - 9),
    (sx + 6, sy + 1), (sx - 5, sy + 3), (sx - 7, sy - 2), (sx - 6, sy - 14),
]
layer(d, [('polygon', torso), ('capsule', neck_top, neck_low, 5), ('ellipse', head, HEAD_RX, HEAD_RY),
          ('polygon', [(head[0] + HEAD_RX - 1, head[1]), (head[0] + HEAD_RX + 2, head[1] + 3), (head[0] + HEAD_RX - 1, head[1] + 4)])], BODY)
d.point(eye, fill=OUTLINE)
d.point((eye[0] - 1, eye[1] - 2), fill=OUTLINE)
d.point((eye[0], eye[1] - 2), fill=OUTLINE)
# The near leg: thigh forward and level, lower leg straight down, one foot.
layer(d, [('capsule', (sx, sy), knee, 8), ('capsule', knee, ankle, 6),
          ('capsule', (heel[0] + 1, heel[1] - 1), toe, 4), ('capsule', ankle, ((ankle[0] + toe[0]) / 2, toe[1] - 1), 5)], NEAR)
# The near arm, with short reins just in front of the hands.
layer(d, [('capsule', shoulder, elbow, 6), ('capsule', elbow, wrist, 5), ('ellipse', hand, 2.5, 2.5)], NEAR)
d.line([(hand[0] + 3, hand[1]), (hand[0] + 7, hand[1] + 2)], fill=REINS, width=1)
d.line([(hand[0] + 3, hand[1] + 1), (hand[0] + 7, hand[1] + 3)], fill=REINS, width=1)
im.save(OUT)
if INFO:
    bottom = max(y for y in range(H) for x in range(W) if im.getpixel((x, y))[3])
    with open(INFO, 'w', encoding='utf8') as file:
        file.write(json.dumps({'size': [W, H], 'seat': list(SEAT), 'eye': eye[1], 'sole': bottom}) + '\n')
