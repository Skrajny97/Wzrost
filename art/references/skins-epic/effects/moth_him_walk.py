"""„Zmierzchnica”, him, on foot."""
import sys

from epic_layers import LINE, PART
from moth import feelers, lower, upper
from mountain_moth import skin, walk

FIGURE = walk('skin-moth-male', 'zmierzchnica-on', 'moth-male', 'walk_mm')
# His chin, cheek and throat under the mask; the brown leather of the hood beside
# them is as warm and none of them.
SKIN = {'ba7657', 'b06d51', 'e2a07d', 'cb8e71', '93503c', '693928', '995c43', '8a4a3a'}


def told(still):
    above, ring = upper(still['upper'], still['ring'])
    return {
        'upper': above, 'ring': ring, 'lower': lower(still['lower']),
        # (The last pixel of the line under his chin has the shade of the leather.)
        'head': {**skin(still['head'], (64, 31, 76, 43), SKIN), (72, 38): (LINE, 0, 0), (70, 28): (PART['eyes'], 0, 0), (69, 28): (PART['eyes'], 1, 0)},
    }


def rest(k, picture, untraced):
    return feelers(sys.modules['walk_mm'], k, untraced)
