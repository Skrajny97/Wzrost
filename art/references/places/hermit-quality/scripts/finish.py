"""The two pictures of the Pustelnik's „Losowanie jakości” as the game would have them, out of
PixelLab's drafts: the room with the hourglass without the white bars over and under it and
without the few grains of sand painted under the neck, outside the glass, and the square of it
without the line round its edge. And the square of „Obniżanie poziomu”, the page beside it: another
draft of the same square turned round, so that the fine axe runs back into the plain one.
finish.py <folder>: quality-room.png, hermit-quality.png and hermit-level.png."""
import pathlib
import sys

from PIL import Image

HERE = pathlib.Path(__file__).parent.parent
OUT = pathlib.Path(sys.argv[1])
# Row by row, the grains' columns and the column of the same stone they take the colour of.
GRAINS = {62: (83, 83, 82), 63: (82, 83, 81), 64: (83, 83, 82), 65: (83, 83, 82), 66: (84, 85, 83), 67: (84, 85, 83), 68: (83, 85, 82), 69: (83, 85, 82), 70: (84, 84, 82), 71: (84, 84, 87), 72: (84, 84, 86), 73: (84, 84, 85)}


def save(picture, name):
    colours = picture.getcolors(256)
    (picture.quantize(len(colours)) if colours else picture).save(OUT / name, optimize=True)
    again = Image.open(OUT / name).convert('RGB')
    assert again.tobytes() == picture.tobytes(), name
    print(name, picture.size, len(picture.getcolors(100000)), 'kolorów')


room = Image.open(HERE / 'drafts' / 'hermit-quality-room-20270101T1530-2109201787-0.png').convert('RGB').crop((0, 8, 168, 104))
for y, (first, last, stone) in GRAINS.items():
    for x in range(first, last + 1):
        room.putpixel((x, y), room.getpixel((stone, y)))
save(room, 'quality-room.png')
save(Image.open(HERE / 'drafts' / 'hermit-quality-20270101T1533-1530688465-3.png').convert('RGB').crop((1, 1, 127, 127)), 'hermit-quality.png')
save(Image.open(HERE / 'drafts' / 'hermit-quality-20270101T1533-1530688465-2.png').convert('RGB').crop((1, 1, 127, 127)).transpose(Image.Transpose.FLIP_LEFT_RIGHT), 'hermit-level.png')
