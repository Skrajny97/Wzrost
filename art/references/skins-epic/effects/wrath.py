"""„Gniew Niebios” as he was drawn anew: what lives in his layers and what of them
is skin (epic_layers.py says how), for the light of src/client/epic-storm.js.

    python3 wrath.py <folder of walk.py and what it needs> him <the accepted sheet.png> [look.png]
"""
import importlib
import os
import sys

from epic_layers import PART, Pictures, alike, billows, gold, line, looked, lum, marked, mark, skin, spikes, traced, within, written

# The cloak with its cloud, the collar and the hair are one drawing for him and her.
# The billows, from where the bolt goes into the cloud to its tail; and round the
# neck, from behind to the front, the last one on the far shoulder.
HEM = [(38, 110.5, 5.6, 4), (43.5, 116, 5.4, 4), (32, 116, 5.6, 4), (30, 108, 3.6, 3.2), (25, 110, 4.4, 3.4), (27, 103.5, 5.4, 3.6), (21.5, 115.5, 4.8, 3.8), (16, 111.6, 3.6, 3.2), (11, 116.6, 3.4, 2.8)]
NECK = [(46, 46.4, 4.6, 3.8), (48, 40, 3.8, 3.4), (55, 45, 5.6, 4.2), (56.4, 38.4, 4.4, 3.6), (63.2, 40.4, 3.6, 3), (66, 45.4, 5, 3.8)]
FAR = [(78.4, 45, 3.6, 3.6)]
COLLAR = 16


def cloak(layer):
    bolt = within(layer, (39, 54, 53, 97), lambda c: gold(c) or lum(c) > 225)
    grey = within(layer, (8, 100, 52, 122), lambda c: c[2] - c[1] <= 44 and lum(c) > 40 and not gold(c))
    # (Not the cloth's own light folds, which are nearly as grey.)
    cloud = {(x, y) for x, y in grey if not (31 < x < 41 and y < 107) and not (x >= 45 and y < 111)}
    return {**line(bolt, min(bolt, key=lambda place: place[1]), 'lightning'), **billows(cloud, HEM)}


def collar(layer):
    return billows([place for place, c in layer.items() if lum(c) > 40 and place[1] <= 50], NECK, COLLAR)


def far_collar(layer):
    cloud = [place for place, c in layer.items() if lum(c) > 40 and place[1] <= 48]
    return {**billows(cloud, FAR, COLLAR + len(NECK)), **{place: (PART['stitch'], 9, 0) for place, c in layer.items() if gold(c)}}


def his_head(layer):
    out = spikes({place for place, c in layer.items() if place[1] <= 25 and (gold(c) or lum(c) > 225)}, [(58, 14), (62, 8), (70, 2), (77, 8), (80, 13)], 25)
    white, iris = (71, 31), (72, 31)
    vein = {place: c for place, c in within(layer, (67, 29, 74, 38), lambda c: gold(c) and c[1] > 150 and c[2] < 180 and c[1] - c[2] > 40).items() if place not in (white, iris)}
    out.update(line(vein, min(vein, key=lambda place: place[1]), 'vein'))
    out.update({white: (PART['eyes'], 0, 0), iris: (PART['eyes'], 1, 0)})
    # The lashes over the eye are dark and warm too, and no skin.
    face = {place: c for place, c in within(layer, (62, 26, 77, 46)).items() if place not in out and not (place[1] == 30 and 70 <= place[0] < 74)}
    # (The collar behind his chin is drawn with the head.)
    out.update({place: (PART['billow'], COLLAR + len(NECK), 2 if lum(c) > 120 else 4) for place, c in face.items() if place[0] >= 74 and place[1] >= 38 and lum(c) > 60 and c[2] >= c[0]})
    return {**out, **skin({place: c for place, c in face.items() if place not in out})}


def his_robe(layer):
    return {**line(within(layer, (64, 49, 73, 64), gold), (70, 54), 'stitch'), **{place: (PART['stitch'], 8, 0) for place in within(layer, (75, 50, 78, 57), gold)}}


def him(walk):
    parts = walk.parts('A')
    (robe, far_robe, _), (front, lining), rest = parts['robe'], parts['cloak'], parts['still']
    still = {'arm': parts['arm'], 'robe': robe, 'far robe': far_robe, 'cloak': front, 'lining': lining, 'hair': rest['hair'], 'head': rest['head'], 'collar': rest['near'], 'far collar': rest['farc'], 'under': rest['under']}
    for name, layer in still.items():
        marked(layer, name)
    # (The far hand is the near one, darker, and so is the far leg.)
    walk.dim, legs = alike(walk.dim), walk.legs
    walk.legs = lambda k: {n: {place: mark(c, (f'leg {n}', *place)) for place, c in layer.items()} for n, layer in legs(k).items()}
    numbers = {'arm': skin(within(still['arm'], (57, 76, 72, 87))), 'robe': his_robe(robe), 'cloak': cloak(front), 'head': his_head(rest['head']), 'collar': collar(rest['near']), 'far collar': far_collar(rest['farc'])}
    return [walk.frame('A', k, parts) for k in range(8)], still, numbers


BOXES = [('cloak', (6, 50, 54, 124)), ('collar', (40, 34, 74, 56)), ('head', (54, 0, 84, 48)), ('robe', (60, 46, 82, 66)), ('arm', (50, 66, 72, 88)), ('far collar', (72, 38, 84, 54))]

if __name__ == '__main__':
    folder, who, sheet = sys.argv[1:4]
    sheet, look = os.path.abspath(sheet), os.path.abspath(sys.argv[4]) if len(sys.argv) > 4 else None
    sys.path.insert(0, os.path.abspath(folder))
    os.chdir(folder)
    walk = importlib.import_module('walk')
    walk.Image = Pictures()
    frames, still, numbers = {'him': him}[who](walk)
    from PIL import Image
    accepted = Image.open(sheet).convert('RGBA')
    assert all(list(accepted.crop((128 * k, 0, 128 * k + 128, 128)).get_flattened_data()) == list(one.image.get_flattened_data()) for k, one in enumerate(frames)), 'the layers do not make the accepted sheet'
    if look:
        looked(look, still, numbers, BOXES)
    written('skin-wrath-of-heavens-male', 'walk', sheet, [traced(one) for one in frames], numbers)
