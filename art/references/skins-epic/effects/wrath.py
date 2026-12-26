"""„Gniew Niebios” as he and she were drawn anew: what lives in the layers they
share, the cloak with its cloud and the collar, for the light of
src/client/epic-storm.js. (epic_layers.py says how.)"""
from epic_layers import PART, billows, gold, line, lum, skin, spikes, within

# The billows, each a ball, from where the bolt goes into the cloud to its tail; and
# round the neck, from behind to the front, the last one on the far shoulder.
HEM = [(38, 110.5, 5.6, 4), (43.5, 116, 5.4, 4), (32, 116, 5.6, 4), (30, 108, 3.6, 3.2), (25, 110, 4.4, 3.4), (27, 103.5, 5.4, 3.6), (21.5, 115.5, 4.8, 3.8), (16, 111.6, 3.6, 3.2), (11, 116.6, 3.4, 2.8)]
COLLAR = 16


def grey(c):
    """Of the cloud and not of the violet cloak, its gold or its dark line."""
    return c[2] - c[1] <= 44 and lum(c) > 40 and not gold(c)


def cloak(layer):
    bolt = within(layer, (39, 54, 53, 97), lambda c: gold(c) or lum(c) > 225)
    # (Not the cloth's own light folds, which are nearly as grey.)
    cloud = {(x, y) for x, y in within(layer, (8, 100, 52, 122), grey) if not (31 < x < 41 and y < 107) and not (x >= 45 and y < 111)}
    return {**line(bolt, min(bolt, key=lambda place: place[1]), 'lightning'), **billows(cloud, HEM)}


def cloudy(layer, balls, first, low):
    """The billows of a collar, down to the row `low`."""
    return billows([place for place, c in layer.items() if lum(c) > 40 and place[1] <= low], balls, COLLAR + first)


def crown(layer, tips, foot, white=225):
    """(Between its spikes his hair shows, nearly as white as they are.)"""
    return spikes({place for place, c in layer.items() if place[1] <= foot and (gold(c) or lum(c) > white)}, tips, foot)


def eye(white, iris):
    return {**{place: (PART['eyes'], 0, 0) for place in white}, **{place: (PART['eyes'], 1, 0) for place in iris}}


def sewn(layer, box, middle, wanted=gold):
    """Gold on the cloth: how far along it from its middle."""
    return line(within(layer, box, wanted), middle, 'stitch')


def face(layer, box, *, but):
    return skin({place: c for place, c in within(layer, box).items() if place not in but})
