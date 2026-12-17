"""Puts the head of a pet's start frame into one frame of its PixelLab
animation, so the face stays the same in every frame when PixelLab redraws
it (the dog's trot, #406: every animation changed the open mouth, the
tongue and the eye between frames). The block of the start frame right of
X0 and above Y1 (the head with its collar) replaces the same block of the
frame, moved down by DY pixels so the head bobs with the trot; one more row
of the start frame under the block, from CHEST_X0 to CHEST_X1, covers the
frame's own collar where it sat lower. Needs Python 3 and Pillow:
  python3 tools/pet-head-paste.py START FRAME OUT X0 Y1 DY CHEST_X0 CHEST_X1
The dog: python3 tools/pet-head-paste.py art/references/pets/dog-trot.png
  FRAME-clean.png OUT 34 31 DY 40 52, with DY 1, 1, 1, 0, 0, 0, 0, 1 for the
  frames 2 to 9 of the animation 326363616 (the frames first go through
  tools/walk-palette.py)."""
import sys
from PIL import Image

start, frame, out = sys.argv[1:4]
x0, y1, dy, chest_x0, chest_x1 = (int(v) for v in sys.argv[4:9])
head = Image.open(start).convert('RGBA')
im = Image.open(frame).convert('RGBA')
w, h = im.size
px, src = im.load(), head.load()
for y in range(min(h, y1 + dy + 1)):
    for x in range(x0, w):
        px[x, y] = (0, 0, 0, 0)
for y in range(y1 + 1):
    if 0 <= y + dy < h:
        for x in range(x0, w):
            px[x, y + dy] = src[x, y]
if y1 + 1 < h and y1 + 1 + dy < h:
    for x in range(chest_x0, min(chest_x1, w)):
        px[x, y1 + 1 + dy] = src[x, y1 + 1]
im.save(out)
