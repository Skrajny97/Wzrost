"""Gives every rider the same size on its mount (the author, 16.12.2026:
"przeskaluj proporcje tak, by wszystkie postaci były tej samej wielkości"
and "te proporcje zachowac na później").

A rider is drawn on its mount at its look's scale, walk.rider.scales in
data/animations.json (scenes.js ride). The riders were drawn at different
sizes, so the scale evens them out: on screen every rider's eye is to be
target.eyeToSeat px above the saddle and the sole of its foot
target.eyeToSole px below the eye (tools/rider-size.json). A figure drawn
with other proportions than the target (a long body on short legs) cannot
meet both, so its scale is the middle of the two (their geometric mean):

    scale = sqrt(eyeToSole / (sole - eye) * eyeToSeat / (seat - eye))

where eye and sole are the rows of the eye and of the sole of the foot on
the rider's picture (tools/rider-size.json, looks) and seat is the row of
its box's seat, the hip on the saddle (walk.rider, or walk.rider.large for
the looks it lists and for the companions).

    python3 tools/rider-size.py           # each rider's scale; the ones that differ from data/animations.json marked
    python3 tools/rider-size.py --write   # writes the scales into data/animations.json

A rider drawn on the rider mannequin (tools/rider-mannequin.py,
art/prompts.json walk-starts rider6-*) has that size in its picture itself:
tools/rider-place.py puts it on the large box and measures it, and
tools/rider-bake.py scales it about the saddle by whole rows and columns, so
it goes into tools/rider-size.json baked, not looks, on the large box
(walk.rider.large), and is drawn at scale 1: the browser resamples nothing.
"""
import json
import math
import os
import re
import sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SIZES = os.path.join(ROOT, 'tools', 'rider-size.json')
ANIMATIONS = os.path.join(ROOT, 'data', 'animations.json')


def scales():
    sizes = json.load(open(SIZES, encoding='utf8'))
    rider = json.load(open(ANIMATIONS, encoding='utf8'))['walk']['rider']
    large = set(rider['large']['ids'])
    target = sizes['target']
    out = {}
    for look in sizes.get('baked', []):
        if look not in large and not look.startswith('companion-'):
            sys.exit(f'{look}: baked, but not on the large box (walk.rider.large.ids)')
        out[look] = 1
    for look, (eye, sole) in sorted(sizes['looks'].items()):
        box = rider['large'] if look in large or look.startswith('companion-') else rider
        seat = box['seat'][1]
        out[look] = round(math.sqrt(target['eyeToSole'] / (sole - eye) * target['eyeToSeat'] / (seat - eye)), 2)
    return dict(sorted(out.items())), rider.get('scales', {})


def main():
    wanted, current = scales()
    if '--write' in sys.argv[1:]:
        text = open(ANIMATIONS, encoding='utf8').read()
        body = ', '.join(f'{json.dumps(look)}: {scale}' for look, scale in wanted.items())
        found = re.findall(r'"scales": \{[^{}]*\}', text)
        if len(found) != 1:
            sys.exit('data/animations.json: walk.rider.scales not found once')
        text = text.replace(found[0], '"scales": { ' + body + ' }')
        open(ANIMATIONS, 'w', encoding='utf8').write(text)
        print(f'{len(wanted)} scales written to data/animations.json')
        return
    for look, scale in wanted.items():
        mark = '' if current.get(look) == scale else f'  (data/animations.json: {current.get(look)})'
        print(f'{look:34} {scale:.2f}{mark}')
    stray = sorted(set(current) - set(wanted))
    if stray:
        print('scales without a row in tools/rider-size.json:', ' '.join(stray))


main()
