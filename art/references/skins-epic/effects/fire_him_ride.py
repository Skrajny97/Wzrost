"""„Ostatnie Cięcie”, him, on a horse: one picture, told by its places."""
from epic_layers import SKINS
from fire import along, brand, dark, eyes, inside, seated, skin
from fire_him_walk import LINES, SKIN

FIGURE = dict(name='skin-last-cut-male', kind='ride', sheet=f'{SKINS}/round-14/finals/smierc-on-jezdziec-1-gra.png')
WAYS = [
    [(35, 22), (30, 23.5), (26, 25), (24, 24)], [(36, 26), (31, 27), (27, 29), (23, 29)], [(37, 28), (32, 29.5), (27.5, 31.5), (21, 32.5), (18, 31.5)],
    [(36, 29), (31.5, 33), (26, 34.5), (22.5, 36), (19, 37), (17, 37)], [(36, 31), (31, 35), (27, 37), (23.5, 39), (21.5, 42), (18, 43)], [(36, 32), (29, 39), (25, 43), (20.5, 48), (15.5, 49)],
]
HEAD = [(30, 19), (41, 19), (45, 22), (46, 24.6), (40, 25), (38, 24), (36, 22), (36, 25), (38, 27), (38, 34), (36, 36), (33, 37), (31, 39), (29, 40), (27, 42), (27, 52), (21, 54), (14, 50), (14, 34), (18, 29), (22, 21)]


def told(still):
    all_ = still['all']
    line = [(42, 25), (42, 26), (43, 26), (43, 27), (44, 27), (44, 28), (44, 29), (44, 30)]
    hair = {place: c for place, c in all_.items() if inside(HEAD, *place)}
    told_ = {**seated(all_), **along(hair, WAYS, 6, dark), **brand(line), **eyes([(43, 31), (43, 32), (44, 32)], [(42, 31), (42, 30), (43, 30), (42, 32), (44, 31), (43, 33), (44, 33)], [(44, 32)])}
    return {'all': {**skin({place: c for place, c in all_.items() if place not in told_}, SKIN, LINES), **told_}}
