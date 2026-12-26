"""„Zmierzchnica”, her, on foot."""
import sys

from epic_layers import PART, within
from moth import feelers, lower, upper
from moth_hair import WALK, hair
from mountain_moth import skin, walk

FIGURE = walk('skin-moth-female', 'zmierzchnica-ona', 'moth-female', 'walk_mf')
# Her cheek, chin and throat under the mask, and the lobe of her ear among the hair;
# the lips are painted.
SKIN = {'df9173', 'f1af8c', 'fdcca7', 'fccaa4', 'ed9d79', 'cc7c61', 'db8465', '974535', 'a34a3c', 'd18a6a', '73372a', '6a2f24', '732921', 'c36a55', 'fdc099', 'b5654f', 'c9785c'}


def told(still):
    above, ring = upper(still['upper'], still['ring'])
    return {
        'upper': above, 'ring': ring, 'lower': lower(still['lower']),
        # (The crown of her head is drawn with the face.)
        'face': {**hair(within(still['face'], (62, 16, 76, 22)), WALK), **skin(still['face'], (65, 33, 74, 43), SKIN), (69, 29): (PART['eyes'], 0, 0), (69, 30): (PART['eyes'], 1, 0)},
        'hair': {**hair(still['hair'], WALK), **skin(still['hair'], (60, 31, 62, 33), SKIN)},
    }


def rest(k, picture, untraced):
    return feelers(sys.modules['walk_mf'], k, untraced)
