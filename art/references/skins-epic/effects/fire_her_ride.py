"""„Ostatnie Cięcie”, her, on a horse: one picture, told by its places."""
from epic_layers import SKINS
from fire import along, brand, dark, eyes, inside, seated, skin
from fire_her_walk import LINES, SKIN

FIGURE = dict(name='skin-last-cut-female', kind='ride', sheet=f'{SKINS}/round-15/finals/smierc-ona-jezdziec-1-gra.png')
WAYS = [
    [(39, 23), (36, 27), (33, 30.5), (31, 34), (28.5, 37), (23, 38.5), (18.5, 40.4), (15.5, 42.5), (14, 47)],
    [(39, 25), (36.5, 34), (33, 37), (29, 39.5), (24, 42.5), (20.5, 46.5), (19.5, 52), (18.5, 58), (17, 62), (14, 66), (10.5, 68.5), (7, 66.5), (5.5, 64)],
    [(39, 25), (33, 37), (24, 42.5), (18.5, 47.5), (16.5, 52), (15, 57), (13, 60)], [(39, 28), (35, 38), (28, 42), (25, 44.5), (22.5, 50), (22, 57), (20.5, 63), (17, 67.5)],
    [(39, 30), (30, 44), (25.5, 50), (24.5, 56), (23.5, 62), (20, 66)], [(39, 32), (32, 48), (28, 53), (26.5, 59), (25.5, 63)],
]
HEAD = [(37, 20), (47, 22), (48, 26), (42, 25.4), (40.4, 27), (40, 33), (39, 40), (36, 41), (33, 42), (31, 43), (31, 48), (33, 54), (34, 58), (30, 60), (26, 68), (22, 71), (4, 71), (4, 62), (12, 56), (13, 42), (28, 30)]


def told(still):
    all_ = still['all']
    line = [(44, 26), (44, 27), (45, 27), (45, 28), (45, 29)]
    hair = {place: c for place, c in all_.items() if inside(HEAD, *place)}
    told_ = {**seated(all_), **along(hair, WAYS, 7, dark), **brand(line), **eyes([(44, 31), (45, 31), (45, 32)], [(43, 30), (44, 30), (45, 30), (43, 31), (46, 31), (44, 32), (46, 32)], [(45, 32)])}
    return {'all': {**skin({place: c for place, c in all_.items() if place not in told_}, SKIN, LINES), **told_}}
