"""Where the walks and rides of „Duch Gór”, him, and „Zmierzchnica”, him and her, as
they were drawn anew, lie: their programs in the folder they were made in (SKINS)
or, once that is gone, beside this one in skins-epic/mountain-moth-2/."""
import os

from epic_layers import SKINS


def there(*ways):
    return next((way for way in ways if os.path.exists(way)), ways[-1])


def walk(name, picture, folder, module):
    return dict(
        name=name, kind='walk', module=module, parts='layers',
        sheet=there(f'{SKINS}/reszta-gm/out/{picture}-chod-gra.png', f'{SKINS}/mountain-moth-2/{folder}/finals/{picture}-chod-gra.png'),
        scripts=there(f'{SKINS}/reszta-gm', f'{SKINS}/mountain-moth-2/scripts'),
    )


def ride(name, picture, folder):
    return dict(name=name, kind='ride', sheet=there(f'{SKINS}/jezdzcy3/{picture}.png', f'{SKINS}/mountain-moth-2/{folder}/finals/{picture}-jezdziec-gra.png'))


def skin(layer, box, shades, *, but=()):
    """The skin of a face by its own shades: what is warm round it (a mask of bone, a
    golden hem, brown leather, a painted lip) is none, and neither are lashes."""
    from epic_layers import DEEPEST, LINE, SKIN, shade, within
    return {place: (SKIN if shade(c) >= DEEPEST else LINE, 0, 0) for place, c in within(layer, box, lambda c: '%02x%02x%02x' % tuple(c[:3]) in shades).items() if place not in but}
