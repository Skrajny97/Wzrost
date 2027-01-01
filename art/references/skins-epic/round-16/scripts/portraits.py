"""The two portraits of „Ostatnie Cięcie” with the skin of their walks, and what of them
is skin, for the tones (tools/portrait-masks): the drawings of round 12 had an older,
pinker one. Only colours change, and only within the boxes of the face, the arms, the
hands and the body.

    python3 -B portraits.py

writes ../finals/ostatnie-ciecie-{on,ona}-portret.png and the two masks."""
import os

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '../../../../..'))
# His table is that of his walk (round-14/scripts/tint.py), hers that of hers
# (round-15/scripts/first.py), each with the shades only the portrait has.
HIS = {
    'e2ae92': 'f0bc96', 'cfa6a2': 'e5aa82', 'dc9e84': 'eab087', 'd0937d': 'e0a87f', 'b67a69': 'c18664', 'ae8b83': 'b58162', 'a87062': 'b47a5c', '96655b': 'a67359',
    '865a52': '88624d', '704640': '6d4a38', '633a36': '5c3629', '5d2529': '4a2c1e', '492925': '4a2c1e', '441013': '2a1810', '3d1316': '2a1810', '310c0e': '2a1810', '301a17': '2a1810',
}
HERS = {
    'cfa6a2': 'dc9c78', 'dc9e84': 'eab087', 'd0937d': 'dc9c78', 'c38a7a': 'cb8e71', 'ae8b83': 'c18664', 'b67a69': 'b47a5c', '9f6a63': 'a67359', '905b53': '88624d',
    '7d4d4a': '7e5445', '633a36': '5c3629', '5d2529': '4a2c1e', '4c3a33': '4a2c1e', '48191a': '4a2c1e', '390b0c': '2a1810', '310c0e': '2a1810',
}
# Left, top, right and bottom, both ends in: what is skin in them has one of the colours;
# `but`: places that have one and are none. `shade`: what of his face is seen is the jaw in the
# shadow of the mask, so much darker than the breast and the arms (tools/portrait-tones.py).
FIGURES = {
    'male': dict(drawing='../../round-12/smierc-1.png', final='ostatnie-ciecie-on-portret.png', table=HIS, boxes=[(50, 26, 53, 30), (44, 31, 53, 40), (17, 30, 27, 40), (28, 34, 56, 58), (20, 48, 38, 56), (68, 66, 79, 75)], but={(78, 72), (79, 72), (77, 73), (78, 73)}, lips=set(), shade=0.68),
    'female': dict(drawing='../../round-12/bogini-2.png', final='ostatnie-ciecie-ona-portret.png', table=HERS, boxes=[(43, 27, 51, 41), (20, 31, 29, 40), (25, 34, 52, 56), (50, 57, 57, 65)], but=set(), lips={(44, 29), (44, 30), (45, 30)}, shade=None),
}
H6 = lambda c: '%02x%02x%02x' % c[:3]


def made(who):
    figure = FIGURES[who]
    image = Image.open(os.path.join(HERE, figure['drawing'])).convert('RGBA')
    pixels, skin = image.load(), set()
    for left, top, right, bottom in figure['boxes']:
        for y in range(top, bottom + 1):
            for x in range(left, right + 1):
                if pixels[x, y][3] and H6(pixels[x, y]) in figure['table'] and (x, y) not in figure['but'] and (x, y) not in figure['lips']:
                    skin.add((x, y))
    for x, y in skin:
        new = figure['table'][H6(pixels[x, y])]
        pixels[x, y] = tuple(int(new[i:i + 2], 16) for i in (0, 2, 4)) + (255,)
    return image, skin


def main():
    for who, figure in FIGURES.items():
        image, skin = made(who)
        image.save(os.path.join(HERE, '../finals', figure['final']), optimize=True)
        rows = [['.'] * 96 for _ in range(128)]
        for x, y in skin:
            rows[y][x] = 's'
        for x, y in figure['lips']:
            rows[y][x] = 'k'
        with open(os.path.join(ROOT, f'tools/portrait-masks/skin-last-cut-{who}.txt'), 'w', encoding='utf-8') as file:
            if figure['shade']:
                file.write(f"# shade {figure['shade']}\n")
            file.write('\n'.join(''.join(row).rstrip('.') for row in rows).rstrip('\n') + '\n')
        print(who, len(skin), 'pixels of skin')


if __name__ == '__main__':
    main()
