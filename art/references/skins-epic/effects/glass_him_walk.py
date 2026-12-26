"""„Żywy Witraż”, him, on foot."""
import sys

from bird import spans
from epic_layers import PART, SKINS, within
from glass import blade, gilt, glow, panes, red, shards, told_panes, warm, ways

FIGURE = dict(name='skin-living-glass-male', kind='walk', sheet=f'{SKINS}/reszta-bw/out/zywy-witraz-on-chod-gra.png', scripts=f'{SKINS}/reszta-bw', module='glasswalk')
# The blades of the cloak from behind to the front, all from one place at the shoulder.
BLADES, SHOULDER = ('g8', 'g9', 'g7', 'g1', 'g6', 'g2', 'g5', 'g3', 'g4'), (50.6, 49.4)
# The shards of the near shoulder from above, those behind his ear, and the spikes of the crown, root to tip.
SHARDS = [
    [(65.4, 38.5), (60, 32.8), (55.4, 28)], [(64.5, 41.4), (57, 38), (50, 36), (42.4, 34)], [(64.5, 44.2), (57, 44.3), (50, 44.4), (40.6, 44.8)],
    [(63, 46.4), (56, 48), (49.5, 50.2), (42.8, 53.8)], [(63, 47), (60, 49.6), (56.8, 53.6), (52.2, 59.4)],
]
BEHIND = [[(64, 25.5), (60.4, 18.6), (56.6, 11.6)], [(63.4, 31), (58, 25.4), (53.2, 19.4)]]
CROWN = [[(65.5, 25), (64.2, 16), (63.4, 9.6)], [(69, 25), (68.7, 15), (68.4, 7)], [(74.3, 25), (74.4, 14), (74.6, 2)], [(76.6, 25.4), (78, 20), (79, 15)]]
NECK = {40: (69, 72), 41: (69, 72)}


def told(still):
    chest = {**still['P.torso'], **still['P.breast']}
    coat, strip = still['P.coat'], still['P.strip']
    sheet = {'chest': panes(chest, 10), 'coat': panes(coat, 40), 'strip': panes(strip, 70)}
    far = ways(sheet.values(), sheet['chest'][70, 50][1])
    arm = panes({place: c for place, c in still['A.src'].items() if place[1] < 77}, 80)
    # (The light comes to the sleeve over the shoulder, not from the coat it hangs before.)
    far.update(ways([arm], arm[57, 45][1], 3))
    mask = panes({place: c for place, c in within(still['P.head'], (62, 25, 79, 35)).items()}, 110)
    eye = glow(within(still['P.head'], (68, 26, 76, 33)))
    parts = {f'BL.{name}.0': blade(still[f'BL.{name}.0'], SHOULDER, n) for n, name in enumerate(BLADES, 1)}
    chest_ = told_panes(sheet['chest'], far)
    return {
        **parts,
        'P.torso': {place: one for place, one in chest_.items() if place in still['P.torso']}, 'P.breast': {place: one for place, one in chest_.items() if place in still['P.breast']},
        'P.coat': told_panes(sheet['coat'], far), 'P.strip': told_panes(sheet['strip'], far),
        'A.src': {**told_panes(arm, far), **warm(within(still['A.src'], (57, 77, 67, 89)))},
        'P.paul': shards(within(still['P.paul'], (0, 0, 128, 128), red), SHARDS, 130, 'ruby'),
        'P.crown': {**shards(within(still['P.crown'], (40, 0, 64, 40), red), BEHIND, 140, 'ruby'), **shards(within(still['P.crown'], (62, 0, 82, 30), gilt), CROWN, 145, 'topaz')},
        'P.head': {**{place: (PART[kind], number, 3) for place, (kind, number) in mask.items() if place not in eye}, **eye, **warm(within(still['P.head'], (66, 34, 77, 41)))},
        'P.neck': warm(still['P.neck']), 'P.collar': warm(spans(still['P.collar'], NECK)),
    }


def rest(k, picture, untraced):
    """The far hand: his program darkens that arm with colours of its own, so its skin is looked up where the arm was turned."""
    walk, kf = sys.modules['glasswalk'], (k + 4) % 8
    if kf not in (3, 4, 5):
        return {}
    turned = walk.A.turn(kf, (walk.SH[0] + 4, walk.SH[1]))
    skin = warm(within(walk.A.src, (57, 77, 67, 89)))
    out = {}
    for place, name in untraced.items():
        source = getattr(turned.get(place), 'source', None) if name == 'far-arm' else None
        if source and tuple(source[1:]) in skin:
            out[place] = skin[tuple(source[1:])]
    return out
