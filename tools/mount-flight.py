"""Writes the wing beats of a flying mount (the dragon) as skeletons, frame by
frame, for PixelLab to draw its wings in each pose
(tools/animate-mounts-skeleton.mjs).

The estimate step (art/drafts/mounts-skeleton/<id>-skeleton.json, PixelLab's
estimate-custom-skeleton) gives the mount's own rig. Its wings' joints are
set by hand here (WINGS, in pixels of the start frame) and move as wings do;
the rest of the body keeps still: what is not a wing stays the accepted
drawing in the game, moved by whole pixels (tools/flight-frames.py).

A wing is a sheet fixed at the shoulder: in the start frame it is held up
(TOP degrees), so its height there is its span and its length back its
chord. At another angle of the beat the span turns from up to out, towards
the viewer (near) or away (far), seen from a little above (VIEW degrees), so
the near wing flattens before the far one does. The hand (the wrist and the
fingers) goes a frame behind the arm, and the wing folds on its way up.

A wing drawn alone ("of" the mount whose skeleton it has, "part": near or
far) has only its own joints, the shoulder its root: so nothing of the body
shows through its membrane. Its start frame may show it in another pose
than the mount's ("first": that pose's number in BEAT, counted from 1).

    python3 -I tools/mount-flight.py SKELETONS_DIR [--ids dragon,dragon-wing]

Writes the mount's entry in art/mount-gaits.json, with its `rig`.
"""
import json
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOP, VIEW = 80, 24
WINGS = {
    'near': {
        'wing_near_shoulder': (95, 84), 'wing_near_elbow': (74, 65), 'wing_near_wrist': (73, 30),
        'wing_near_finger_1': (10, 25), 'wing_near_finger_2': (24, 48), 'wing_near_finger_3': (36, 68), 'wing_near_finger_4': (51, 80),
    },
    'far': {
        'wing_far_shoulder': (113, 78), 'wing_far_elbow': (99, 63), 'wing_far_wrist': (102, 30),
        'wing_far_finger_1': (52, 15), 'wing_far_finger_2': (76, 40), 'wing_far_finger_3': (79, 55),
    },
}
# The beat: the arm's angle in degrees (90 up, 0 level, below 0 down), the
# hand's, and how far the wing is folded (1 = spread).
BEAT = [
    # the glide
    (58, 56, 1.0),
    # up from it, the top, down hard to the bottom
    (64, 60, 1.0), (74, 66, 1.0), (80, 76, 1.0), (70, 80, 1.0), (42, 66, 1.0), (4, 40, 1.0), (-30, 2, 1.0), (-50, -36, 1.0),
    # up again, folded, and out into the glide
    (-42, -60, 0.93), (-14, -58, 0.85), (20, -24, 0.83), (46, 40, 0.92),
    # between the sixth and the seventh, and between the last two
    (24, 52, 1.0), (34, 4, 0.87),
]


# One even stroke of STROKE poses ("stroke": the "from" and "to" of those a
# mount's entry has, as PixelLab draws at most fifteen at a time): down in DOWN
# of its time, up slower, eased at both ends. The hand goes LAG of the stroke
# behind the arm and each finger a little more, the farther from the leading
# edge the later, so the tips trail and bend; the wing reaches forward on its
# way down and draws in, folded, on its way up. PixelLab draws the first and
# the last pose of a set too near its start frame: the sets overlap there.
STROKE, DOWN = 30, 0.45
ARM, HAND = (76, -46), (86, -64)
LAG, FINGER_LAG = 0.07, (0.03, 0.045, 0.06, 0.075)
FOLD, REACH = 0.2, 7


def eased(phase, top, bottom):
    """The angle at this phase of the stroke, 0 at the top."""
    phase %= 1
    part = phase / DOWN if phase < DOWN else 1 + (phase - DOWN) / (1 - DOWN)
    return bottom + (top - bottom) * (1 + math.cos(math.pi * part)) / 2


def stroke(joints, side, number):
    """The joints of a wing in pose `number` (from 1) of the stroke."""
    prefix, phase = f'wing_{side}_', (number - 1) / STROKE
    s, e, w = (joints[prefix + n] for n in ('shoulder', 'elbow', 'wrist'))
    up = max(0.0, math.sin(math.pi * ((phase % 1) - DOWN) / (1 - DOWN))) if phase % 1 > DOWN else 0.0
    down = math.sin(math.pi * (phase % 1) / DOWN) if phase % 1 < DOWN else 0.0
    spread, forward = 1 - FOLD * up, REACH * (down - 0.6 * up)
    k = lambda angle: height(angle, side) / height(TOP, side) * spread
    ka, kh = k(eased(phase, *ARM)), k(eased(phase - LAG * 0.5, *ARM))
    elbow = (s[0] + (e[0] - s[0]) + forward * 0.35, s[1] + (e[1] - s[1]) * ka)
    wrist = (elbow[0] + (w[0] - e[0]) + forward * 0.65, elbow[1] + (w[1] - e[1]) * kh)
    out = {prefix + 'shoulder': s, prefix + 'elbow': elbow, prefix + 'wrist': wrist}
    for name, tip in joints.items():
        if '_finger_' in name:
            lag = LAG + FINGER_LAG[int(name[-1]) - 1]
            out[name] = (wrist[0] + (tip[0] - w[0]) * (1 - 0.16 * up), wrist[1] + (tip[1] - w[1]) * k(eased(phase - lag, *HAND)))
            # A tip far behind the wrist's height bends towards the way it
            # comes from: down in the way up, up in the way down.
            bend = (eased(phase - lag - 0.05, *HAND) - eased(phase - lag, *HAND)) / 22
            out[name] = (out[name][0], out[name][1] - bend * abs(tip[0] - w[0]) * 0.16)
    return out


def height(angle, side):
    """How high a point of the span stands on the picture (share of its
    length), at this angle of the beat."""
    a, v = math.radians(angle), math.radians(VIEW)
    out = math.cos(a) * math.sin(v)
    return math.sin(a) * math.cos(v) + (out if side == 'far' else -out)


def wing(joints, side, arm, hand, spread):
    prefix = f'wing_{side}_'
    s, e, w = (joints[prefix + n] for n in ('shoulder', 'elbow', 'wrist'))
    top = {k: height(TOP, side) for k in ('arm', 'hand')}
    ka, kh = height(arm, side) / top['arm'], height(hand, side) / top['hand']
    put = lambda base, frm, to, k, chord: (base[0] + (to[0] - frm[0]) * chord, base[1] + (to[1] - frm[1]) * k)
    out = {prefix + 'shoulder': s}
    # A folded wing is drawn in: shorter in its span, a little further back.
    elbow = put(s, s, e, ka * spread, 1.0)
    wrist = put(elbow, e, w, ka * spread, 1.0)
    out[prefix + 'elbow'], out[prefix + 'wrist'] = elbow, wrist
    for name, tip in joints.items():
        if '_finger_' in name:
            out[name] = put(wrist, w, tip, kh, 0.9 + 0.1 * spread)
    return out


def main():
    from PIL import Image
    args = sys.argv[1:]
    ids = args[args.index('--ids') + 1].split(',') if '--ids' in args else ['dragon']
    config = json.load(open(os.path.join(ROOT, 'art', 'mounts.json'), encoding='utf8'))
    path = os.path.join(ROOT, 'art', 'mount-gaits.json')
    data = json.load(open(path, encoding='utf8'))
    for mount_id in ids:
        mount = config['mounts'][mount_id]
        part = mount['gait'].get('part')
        found = json.load(open(os.path.join(args[0], f"{mount['gait'].get('of', mount_id)}-skeleton.json"), encoding='utf8'))
        w, h = Image.open(os.path.join(ROOT, mount['start'])).size
        rig = [joint for joint in found['rig']]
        for name in (n for side in WINGS.values() for n in side):
            if not any(joint['name'] == name for joint in rig):
                side = name.split('_')[1]
                rig.append({'name': name, 'parent': f'wing_{side}_wrist', 'side': side, 'estimate': None})
        if part:
            rig = [{**joint, 'parent': None} if joint['name'] == f'wing_{part}_shoulder' else joint for joint in rig if joint['name'] in WINGS[part]]
        base = {point['label']: (point['x'] * w, point['y'] * h) for point in found['keypoints']}
        z = {point['label']: point.get('z_index', 0) for point in found['keypoints']}
        for side in WINGS.values():
            base.update(side)
        point = lambda label, xy: {'x': round(min(1, max(0, xy[0] / w)), 3), 'y': round(min(1, max(0, xy[1] / h)), 3), 'label': label, 'z_index': z.get(label, 2 if '_near_' in label else 0)}
        frames = []
        strokes = mount['gait'].get('stroke')
        for number in range(strokes['from'], strokes['to'] + 1) if strokes else []:
            pose = {**base, **stroke(WINGS[part], part, number)}
            frames.append([point(joint['name'], pose[joint['name']]) for joint in rig])
        for arm, hand, spread in [] if strokes else BEAT:
            pose = dict(base)
            for side, joints in WINGS.items():
                pose.update(wing(joints, side, arm, hand, spread))
            frames.append([point(joint['name'], pose[joint['name']]) for joint in rig])
        if mount['gait'].get('first'):
            rested = dict(base)
            for side, joints in WINGS.items():
                rested.update(wing(joints, side, *BEAT[mount['gait']['first'] - 1]))
            start = [point(joint['name'], rested[joint['name']]) for joint in rig]
        else:
            start = [point(joint['name'], base[joint['name']]) for joint in rig]
        data['mounts'][mount_id] = {'template': mount['gait']['template'], 'action': mount['gait']['action'], 'rig': rig, 'first': start, 'frames': frames}
        print(mount_id, 'flight', len(frames), 'frames,', len(rig), 'joints')
    with open(path, 'w', encoding='utf8') as file:
        file.write('{\n')
        file.write(f' "$comment": {json.dumps(data["$comment"], ensure_ascii=False)},\n')
        file.write(' "mounts": {\n')
        items = list(data['mounts'].items())
        for n, (key, value) in enumerate(items):
            file.write(f'  {json.dumps(key)}: {json.dumps(value, ensure_ascii=False)}' + (',' if n < len(items) - 1 else '') + '\n')
        file.write(' }\n}\n')


if __name__ == '__main__':
    main()
