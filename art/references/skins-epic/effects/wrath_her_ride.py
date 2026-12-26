"""„Gniew Niebios”, her, in the saddle. The cloak and the cloud are his."""
from epic_layers import PART, SKINS, billows, gold, line, lum, skin, steps, within
from wrath import COLLAR, cloudy, crown, eye, grey
from wrath_him_ride import HEM

FIGURE = dict(name='skin-wrath-of-heavens-female', kind='ride', sheet=f'{SKINS}/jezdzcy3/gniew-niebios-ona.png')
NECK = [(28, 44.4, 3.6, 3.2), (28.6, 40, 3.2, 2.8), (33.6, 42.8, 4.2, 3.6), (34, 38, 3.6, 2.8), (38, 40, 2.6, 2.8), (39, 43.4, 2.4, 3)]
BROW = {(43, 29), (44, 29), (45, 29), (45, 30), (46, 30)} | {(x, 31) for x in range(43, 47)}
LIPS = {(46, 36), (47, 36), (48, 36), (47, 37)}
warm = lambda c: c[0] > c[2] + 30 and c[0] > c[1] + 12


def told(still):
    all_ = still['all']
    out = {**crown(within(all_, (33, 0, 60, 28)), [(36, 19), (38, 15), (43, 12), (48, 15), (51, 18)], 27, 245), **eye([(44, 32)], [(45, 32)])}
    vein = {place for place, c in within(all_, (41, 32, 46, 38), lambda c: gold(c) and c[1] > 150 and c[1] - c[2] > 44).items() if place not in out}
    out.update(line(vein, min(vein, key=lambda place: (place[1], -place[0])), 'vein'))
    bolt = within(all_, (22, 50, 32, 79), lambda c: gold(c) or lum(c) > 225)
    out.update(line(bolt, min(bolt, key=lambda place: place[1]), 'lightning'))
    out.update(billows([(x, y) for x, y in within(all_, (2, 76, 32, 93), grey) if not (x > 20 and y < 82)], HEM))
    around = {place: c for place, c in within(all_, (24, 35, 41, 49), lambda c: lum(c) > 40).items() if c[2] > c[1] + 4}
    out.update(cloudy(around, NECK, 0, 47))
    behind = {place: c for place, c in within(all_, (49, 37, 53, 46), lambda c: 60 < lum(c) < 170).items() if c[2] > c[1] + 4}
    out.update({place: (PART['billow'], COLLAR + len(NECK), 2 if lum(c) > 105 else 4) for place, c in behind.items()})
    # The gold of her gown: from the neck down the breast, and then the flowers.
    trim = within(all_, (42, 43, 51, 55), lambda c: gold(c) and c[1] - c[2] > 60)
    out.update({(x, y): (PART['stitch'], max(0, y - 44), 0) for x, y in trim})
    flowers = within(all_, (34, 77, 45, 91), gold)
    out.update({place: (PART['stitch'], 34 + round(way), 0) for place, way in steps(flowers, min(flowers, key=lambda place: place[1]), 2).items()})
    bare = {**within(all_, (41, 28, 50, 47), warm), **within(all_, (55, 56, 62, 62), warm)}
    # (Not the reins.)
    reins = {(61, 60), (61, 61)}
    return {'all': {**out, **skin({place: c for place, c in bare.items() if place not in {*out, *BROW, *LIPS, *reins}})}}
