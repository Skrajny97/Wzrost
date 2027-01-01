"""The hourglass' room as the game would have it, out of PixelLab's draft: without the white
bars over and under it, and without the few grains of sand painted under the neck, outside
the glass. room.py <out.png>"""
import pathlib
import sys

from PIL import Image

HERE = pathlib.Path(__file__).parent.parent
draft = Image.open(HERE / 'drafts' / 'hermit-quality-room-20270101T1530-2109201787-0.png').convert('RGB')
room = draft.crop((0, 8, 168, 104))
# Row by row, the grains' columns and the column of the same stone they take the colour of.
GRAINS = {62: (83, 83, 82), 63: (82, 83, 81), 64: (83, 83, 82), 65: (83, 83, 82), 66: (84, 85, 83), 67: (84, 85, 83), 68: (83, 85, 82), 69: (83, 85, 82), 70: (84, 84, 82), 71: (84, 84, 87), 72: (84, 84, 86), 73: (84, 84, 85)}
for y, (first, last, stone) in GRAINS.items():
    for x in range(first, last + 1):
        room.putpixel((x, y), room.getpixel((stone, y)))
out = pathlib.Path(sys.argv[1])
room.save(out, optimize=True)
print(out, room.size, len(room.getcolors(100000)), 'kolorów')
