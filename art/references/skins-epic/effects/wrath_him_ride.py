"""„Gniew Niebios”, him, in the saddle: made out of his walk, so it holds the same things, smaller."""
from epic_layers import PART, SKINS, billows, gold, line, lum, skin, within
from wrath import COLLAR, cloudy, crown, eye, grey

FIGURE = dict(name='skin-wrath-of-heavens-male', kind='ride', sheet=f'{SKINS}/jezdzcy3/gniew-niebios-on.png')
HEM = [(23.4, 85.4, 4.6, 3.4), (28, 89, 4.6, 3), (18.4, 89, 4.6, 3), (17.6, 83.4, 3, 2.6), (12.6, 85, 3.6, 2.8), (15, 79.8, 4.6, 3), (10, 88.8, 4, 2.8), (5.8, 87, 4, 3.8)]
NECK = [(27, 44.6, 3.8, 3.2), (28.8, 39.6, 3.2, 2.8), (34.6, 43.4, 4.6, 3.4), (35.4, 38.4, 3.6, 2.8), (40.4, 40.6, 3, 2.6), (42, 44.4, 3.6, 3.2)]
BROW = {(x, 30) for x in range(43, 46)} | {(x, 31) for x in range(44, 47)}


def told(still):
    all_ = still['all']
    out = {**crown(within(all_, (33, 0, 60, 28)), [(35, 19), (38, 14), (44, 10), (49, 15), (52, 19)], 27, 245), **eye([(45, 32)], [(46, 32)])}
    vein = {place for place, c in within(all_, (41, 32, 47, 38), lambda c: gold(c) and c[1] > 150 and c[1] - c[2] > 44).items() if place not in out}
    out.update(line(vein, min(vein, key=lambda place: (place[1], place[0])), 'vein'))
    bolt = within(all_, (22, 50, 32, 79), lambda c: gold(c) or lum(c) > 225)
    out.update(line(bolt, min(bolt, key=lambda place: place[1]), 'lightning'))
    out.update(billows([(x, y) for x, y in within(all_, (2, 76, 33, 93), grey) if not (x > 20 and y < 82)], HEM))
    # (Not the hair before the collar, which is lighter and has no violet in it.)
    around = {place: c for place, c in within(all_, (23, 35, 46, 49), lambda c: lum(c) > 40).items() if c[2] > c[1] + 4}
    out.update(cloudy(around, NECK, 0, 47))
    out.update({place: (PART['billow'], COLLAR + len(NECK), 2 if lum(c) > 105 else 4) for place, c in within(all_, (47, 38, 53, 46), lambda c: lum(c) > 60 and not gold(c)).items()})
    out.update({(x, y): (PART['stitch'], abs(x - 46), 0) for x, y in within(all_, (43, 49, 51, 53), gold)})
    bare = {**within(all_, (38, 28, 49, 43)), **within(all_, (55, 52, 62, 59))}
    return {'all': {**out, **skin({place: c for place, c in bare.items() if place not in {*out, *BROW}})}}
