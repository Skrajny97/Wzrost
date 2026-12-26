"""An epic skin's walker or rider in its nine skin tones, to look at: the face
enlarged beside the same tone's portrait, and the figure whole. Says also whether
in every tone the skin has another colour and nothing but the skin, as its layers
tell it (art/epic/<name>.map.png).

    python3 -I tonesheet.py <name> <out.png> [walk|ride] [picture of the walk, 0-7] [left,top,right,bottom of the face]
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))))
ART = os.path.join(ROOT, 'src/client/art')
GROUND = (74, 80, 76, 255)


def shown(kind, name, box=None):
    picture = Image.open(os.path.join(ART, kind, f'{name}.png')).convert('RGBA')
    ground = Image.new('RGBA', picture.size, GROUND)
    ground.alpha_composite(picture)
    return ground.crop(box).convert('RGB') if box else ground.convert('RGB')


def other(name, ride, tones):
    """Of each tone the pixels that differ though they are no skin, and the skin that does not."""
    opened = lambda *way: np.array(Image.open(os.path.join(ROOT, *way)).convert('RGBA'))
    folder, end = ('riders', '-rider') if ride else ('walkers', '-walk')
    skin = opened('art/epic', f'{name}{end}.map.png')[..., 0] >= 254
    drawn = opened('src/client/art', folder, f'{name}.png')
    for tone in tones[1:]:
        moved = (opened('src/client/art', folder, f'{name}{tone}.png') != drawn).any(2)
        yield tone[1:], int((moved & ~skin).sum()), int((skin & ~moved).sum())


def main():
    name, out = sys.argv[1:3]
    ride = len(sys.argv) > 3 and sys.argv[3] == 'ride'
    k = int(sys.argv[4]) if len(sys.argv) > 4 else 0
    face = [int(one) for one in sys.argv[5].split(',')] if len(sys.argv) > 5 else ([36, 2, 62, 30] if ride else [58, 20, 84, 48])
    tones = [''] + [f"-{tone['id']}" for tone in json.load(open(os.path.join(ROOT, 'data/skins.json'), encoding='utf8'))['skins'] if tone.get('ramp')]
    tiles = []
    for tone in tones:
        whole = shown('riders' if ride else 'walkers', name + tone, None if ride else (128 * k, 0, 128 * k + 128, 128))
        near = whole.crop(face)
        near = near.resize((near.width * 8, near.height * 8), Image.NEAREST)
        portrait = shown('portraits', name + tone, (16, 0, 80, 72)).resize((192, 216), Image.NEAREST)
        whole = whole.resize((whole.width * 2, whole.height * 2), Image.NEAREST)
        tile = Image.new('RGB', (near.width + portrait.width + 4, near.height + whole.height + 4), (30, 30, 34))
        for part, place in ((near, (0, 0)), (portrait, (near.width + 4, 0)), (whole, (0, near.height + 4))):
            tile.paste(part, place)
        ImageDraw.Draw(tile).text((3, 2), tone[1:] or 'as drawn', fill=(255, 255, 0))
        tiles.append(tile)
    wide, high = tiles[0].width + 6, tiles[0].height + 6
    sheet = Image.new('RGB', (wide * 5, high * 2), (30, 30, 34))
    for n, tile in enumerate(tiles):
        sheet.paste(tile, (wide * (n % 5), high * (n // 5)))
    sheet.save(out)
    print(out, sheet.size)
    for tone, more, less in other(name, ride, tones):
        print(f'{tone}: {more} pixels that are no skin have another colour, {less} of the skin have the same')


if __name__ == '__main__':
    main()
