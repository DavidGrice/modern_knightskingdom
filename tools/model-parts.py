#!/usr/bin/env python3
"""What the game has to know of the original's models that our files of them do not say, worked out from the originals.

    python3 tools/model-parts.py poses --converter DIR --pictures DIR FILE.lca... > src/lib/modelPoses.generated.json
    python3 tools/model-parts.py bakes --converter DIR --pictures DIR FILE.lca... > src/game/data/bakedParts.generated.json
    python3 tools/model-parts.py figures --converter DIR FILE.lca... > src/lib/rig/figures.generated.json

--converter   the folder with the converter that made our files (export_textured.py and what it needs), which lies in the
              knightskingdom repository: resources/model_files/tools
--pictures    the folder the models were converted with: the game's pictures (sprNNN_WxH.png) and creator2000.pal
              (not asked for by `figures`)
FILE.lca...   the original's models, all of them

A model is a tree of numbered parts. An .obj file names each part, beginning with its number; a .glb file has no names, but
one primitive to a material, and in each the triangles of one part after another's. So a part is told there by its runs:
[primitive, the first of its triangles, how many].

`poses`: the parts that lie the wrong way round in our files. The original turns a part about a point of its own: by a
bearing, a pitch and a roll. The converter takes the pitch and the roll for their opposites. A part with neither is where it
belongs; any other is not: the hook of a ladder points down, a lowered drawbridge up. The converter is not to be touched, so
the game puts those parts right as it loads a model (src/lib/modelPoses.ts). Two of the maps were saved while their stories
were being played, and have somebody hanging in the air: those are put where the story begins for them. By model:
    was     where our file has the first of the corners that are to be turned. A file that has it elsewhere was not made by
            this converter, or by a better one, and is to be left as it is
    turns   what puts it right, in the order it is to be done (a part's own turn before that of what carries it):
        about   the point turned about, in the file's own units and axes (eight a stud, heights growing downwards)
        turn    the turn: a quaternion, x y z w
        shift   how far the parts are moved then (left out where they are not)
        parts   the numbers of the parts it turns (left out for a map, of which there is no .obj file)
        runs    the same parts in the .glb file (left out for a minifigure, of which there is none)

`bakes`: what of the original's maps is no ground to stand on, by map: their runs.
    leftOut   what the game leaves out, by what it is: the toy figures that stand about, most of them
    overhead  what hangs over the road before a castle's gate

`figures`: how a minifigure hangs together, of each model that is one (or has one on a horse). By model, by bone (named as the
original's animations name them), all of it where our file has it once its parts are put right:
    at      the point the bone turns about, in the file's own units and axes
    turn    how it is turned there, against the bone's own axes: a quaternion, x y z w (left out where it is not). The
            original's animations turn it by those axes too
    parts   the numbers of its parts
    grip    of a hand: the middle of the ring its fingers make. What it holds goes through there, along the hand's height
    holds   the numbers of what it holds, or a back carries
"""
import argparse
import json
import math
import os
import sys
import tempfile

# What the game leaves out of a map: which part it is, and what. The figures are named as in the rig lab's layouts of the maps
# (reports/maps/template_0N_layout.json).
LEFT_OUT = {
    'template-01': {2: 'the Queen', 33: 'the King', 68: 'John of Mayne', 111: 'a halberdier'},
    'template-02': {2: 'Richard, mounted, with his lance', 81: 'Cedric, mounted, with his lance'},
    'template-03': {2: 'Princess Storm', 45: 'Cedric'},
    'template-04': {2: 'Weezil', 43: 'Gilbert', 85: 'Cedric'},
    'template-06': {
        112: 'Weezil', 153: 'Richard', 196: 'the Queen', 227: 'the King', 262: 'John of Mayne', 304: 'Gilbert',
        347: 'a guard', 394: "one of Cedric's men", 438: 'Cedric',
    },
    'template-07': {2: 'Richard', 45: 'Gilbert'},
    'challenge-4': {869: 'the shot of a cannon, which the original keeps 500 m off until it is fired'},
}
# and which parts hang over the road before the gate of a castle: its drawbridge, which is up (the one part of the map that the
# original turns by a pitch of -45 degrees and nothing else), and a banner on its pole
OVERHEAD = {
    'challenge-1': [236, 319], 'challenge-2': [33, 136], 'challenge-3': [173, 53], 'challenge-4': [174, 256],
    'challenge-5': [32, 133], 'challenge-6': [32, 123],
}
# and who hangs in the air there: Richard and Cedric at the second, Richard at the last
IN_THE_AIR = {'challenge-2': [226, 246], 'challenge-6': [369]}

# A part without a shape of its own, that only holds others together
GROUP = 0xFFFF
# The parts of a minifigure are known by their sizes, in thousandths, give or take two: first a man's, then a skeleton's
TORSOS = [16000, 12800, 8000], [12800, 12800, 4800]
ARMS = [3900, 7900, 10400], [6400, 6400, 13000]
HANDS = [8000, 6400, 8000], [6400, 6400, 6200]
LEGS, FEET = ([8000, 12000, 8000],), ([8000, 3200, 8000],)
# where the ring of a hand's fingers is, from the point the hand turns about
GRIPS = [0, 1100, -4000], [0, 0, -4200]
# how high over its torso a head turns about
NECK = 1000


def main():
    ask = argparse.ArgumentParser(usage='see the head of this file')
    ask.add_argument('what', choices=['poses', 'bakes', 'figures'])
    ask.add_argument('--converter', required=True)
    ask.add_argument('--pictures')
    ask.add_argument('models', nargs='+')
    asked = ask.parse_args()
    if not asked.pictures and asked.what != 'figures':
        ask.error('--pictures is needed')
    sys.path.insert(0, asked.converter)

    def table(work_out):
        """What `work_out` finds of each of the models, a line to each; nothing of one it finds nothing in."""
        rows = []
        for path in sorted(asked.models, key=os.path.basename):
            name = os.path.splitext(os.path.basename(path))[0]
            found = work_out(name, path, asked.pictures)
            if found:
                rows.append(f'{json.dumps(name)}:{json.dumps(found, separators=(",", ":"))}')
        return '{\n' + ',\n'.join(rows) + '\n}'

    if asked.what == 'poses':
        print(table(poses_of))
    elif asked.what == 'figures':
        print(table(figure_of))
    else:
        print('{\n"leftOut":' + table(left_out_of) + ',\n"overhead":' + table(overhead_of) + '\n}')


# ---- what is wanted of a model ----

def poses_of(name, path, pictures):
    """What puts the model at `path` right; None if nothing in it lies wrong."""
    root, is_map = tree(path)
    turns = turns_in(root, IN_THE_AIR.get(name, []))
    if not turns:
        return None
    first, runs = triangles(path, pictures)
    was, table = None, []
    for point, put_right, shift, numbers in turns:
        drawn = [number for number in numbers if number in runs]
        if not drawn:
            continue
        was = was or first[drawn[0]]
        table.append({
            'about': in_file(point), 'turn': quaternion(put_right), **({'shift': in_file(shift)} if any(shift) else {}),
            **({} if is_map else {'parts': drawn}), **({} if name.startswith('minifig') else {'runs': runs_of(drawn, runs)}),
        })
    return {'was': was, 'turns': table} if table else None


def left_out_of(name, path, pictures):
    return name in LEFT_OUT and dict(zip(LEFT_OUT[name].values(), parts_of([[number] for number in LEFT_OUT[name]], path, pictures)))


def overhead_of(name, path, pictures):
    return name in OVERHEAD and parts_of([OVERHEAD[name]], path, pictures)[0]


def parts_of(lists, path, pictures):
    """For each of the lists of parts of the map at `path`: the runs of these, and of all they carry."""
    root, _ = tree(path)
    _, runs = triangles(path, pictures)
    return [runs_of([carried for number in numbers for carried in numbers_in(find(number, root))], runs) for numbers in lists]


def figure_of(name, path, pictures):
    """The bones of the minifigure at `path`; None if it is none."""
    from export_obj import mat_vec
    root, is_map = tree(path)
    placed = {} if is_map else places_in(root)
    torso = next((part for part, _, _ in placed.values() if is_of_size(part, *TORSOS) and len(limbs(part, ARMS)) == 2), None)
    if not torso:
        return None
    hips = next(part for part, _, _ in placed.values() if torso in part['children'])
    bones = {'hips': hips, 'body': torso}
    # the original's x grows to the figure's left
    bones['rightarm'], bones['leftarm'] = sorted(limbs(torso, ARMS), key=lambda arm: arm['pos'][0])
    # what stands on the torso, and not at its back
    bones['head'] = next(part for part in torso['children'] if is_shown(part) and part['pos'][1] == torso['size'][1])
    for side in ('left', 'right'):
        bones[side + 'hand'], = limbs(bones[side + 'arm'], HANDS)
    if limbs(hips, LEGS):  # (a gown has none)
        bones['rightleg'], bones['leftleg'] = sorted(limbs(hips, LEGS), key=lambda leg: leg['pos'][0])
        for side in ('left', 'right'):
            bones[side + 'foot'], = limbs(bones[side + 'leg'], FEET)
    numbers_of_bones = [bone['number'] for bone in bones.values()]

    def drawn_in(part):
        """The parts at and below `part` that have a shape, as far as the next bones."""
        own = [part] if part['type'] != GROUP else []
        return own + [p for child in part['children'] if is_shown(child) and child['number'] not in numbers_of_bones for p in drawn_in(child)]

    def bone_of(name_of_bone, bone):
        _, point, turned = placed[bone['number']]
        drawn = drawn_in(bone)
        # a hand and a torso may hold or carry something, which is of another size than they are; all on a head is worn
        own = [p for p in drawn if name_of_bone == 'head' or is_of_size(p, bone['size'])]
        held = [p for p in drawn if p not in own]
        if name_of_bone == 'head':
            # each turns about the same point here, so that any head sits on any torso. In the files the King's, the Queen's
            # and Princess Storm's are a little off it, the Queen's beside her neck
            _, base, along = placed[torso['number']]
            middle = [torso['size'][0] / 2, torso['size'][1] + NECK, torso['size'][2] / 2]
            point = add(base, mat_vec(along, [middle[i] - torso['rot']['center'][i] for i in range(3)]))
        grip = next((grip for size, grip in zip(HANDS, GRIPS) if name_of_bone.endswith('hand') and is_of_size(bone, size)), None)
        return {
            'at': in_file(point), **({'turn': quaternion(turned)} if angle(turned) > 1e-5 else {}),
            'parts': [p['number'] for p in own],
            **({'grip': in_file(add(point, mat_vec(turned, grip)))} if grip else {}),
            **({'holds': [p['number'] for p in held]} if held else {}),
        }

    return {name_of_bone: bone_of(name_of_bone, bone) for name_of_bone, bone in bones.items()}


def limbs(part, sizes):
    """The children of `part` that are of one of these sizes and turn about a point of their own."""
    return [child for child in part['children'] if is_shown(child) and 'rot' in child and is_of_size(child, *sizes)]


def is_of_size(part, *sizes):
    return any(all(abs(a - b) <= 2 for a, b in zip(part['size'], size)) for size in sizes)


def places_in(root):
    """By number: each part under `root`, the point it turns about, and how it is turned, in the original's axes."""
    from export_obj import mat_identity, mat_mul, mat_vec, rot_from_brees
    placed = {}

    def follow(part, turned, moved):
        if not is_shown(part):
            return
        pitch, bearing, roll = (part.get('rot') or {}).get('brees', [0, 0, 0])
        centre = (part.get('rot') or {}).get('center', [0, 0, 0])
        point = add(mat_vec(turned, add(part['pos'], centre)), moved)
        turned = mat_mul(turned, rot_from_brees([-pitch, bearing, -roll]))
        placed[part['number']] = (part, point, turned)
        for child in part['children']:
            follow(child, turned, add(point, [-v for v in mat_vec(turned, centre)]))

    follow(root, mat_identity(), [0.0, 0.0, 0.0])
    return placed


def find(number, part):
    if part['number'] == number:
        return part
    return next((found for child in part['children'] if (found := find(number, child))), None)


# ---- the original's file ----

def tree(path):
    """The part of the model at `path` that carries all others, and whether the model is a map."""
    import export_obj
    import lca_parser
    from export_template import parse_template
    header, _ = lca_parser.split_container(open(path, 'rb').read())
    is_map = header.get('category') == 'User'
    objects = (parse_template(path) if is_map else lca_parser.parse_lca(path))['wld']['objects']
    export_obj.build_tree(objects)
    return dict(objects[0], pos=[0, 0, 0]), is_map  # the converter puts it there


def is_shown(part):
    """The converter leaves out what is hidden, and all it carries: simpler shapes for a distance, or to bump into."""
    import export_obj
    return not part['oflags'] & (export_obj.E_OFINVISIBLE | export_obj.E_OFINVISDEF)


def numbers_in(part):
    return [part['number'], *(n for child in part['children'] for n in numbers_in(child))] if is_shown(part) else []


def turns_in(root, in_the_air):
    """The turns that put the parts under `root` right, and those of these numbers on the ground where they begin, in the
    original's axes: (about, turn, shift, the numbers of the parts)."""
    from export_obj import mat_identity, mat_mul, mat_vec, rot_from_brees
    turns = []

    def follow(part, placed, moved):
        """`placed` and `moved`: the turn and the shift the converter gives whatever carries `part`."""
        if not is_shown(part):
            return
        pitch, bearing, roll = (part.get('rot') or {}).get('brees', [0, 0, 0])
        centre = (part.get('rot') or {}).get('center', [0, 0, 0])
        point = add(mat_vec(placed, add(part['pos'], centre)), moved)
        taken = mat_mul(placed, rot_from_brees([pitch, bearing, roll]))
        meant = mat_mul(placed, rot_from_brees([-pitch, bearing, -roll]))
        for child in part['children']:
            follow(child, taken, add(point, [-v for v in mat_vec(taken, centre)]))
        put_right, shift = mat_mul(meant, transposed(taken)), [0, 0, 0]
        if part['number'] in in_the_air:
            begins = part['chunks']['initpos']
            shift = mat_vec(placed, [begins[0] - part['pos'][0], -part['pos'][1], begins[2] - part['pos'][2]])
        if angle(put_right) > 1e-5 or any(shift):
            turns.append((point, put_right, shift, numbers_in(part)))

    follow(root, mat_identity(), [0.0, 0.0, 0.0])
    return turns


# ---- our files of it ----

def triangles(path, pictures):
    """By the number of a part: the first corner our files have of it, and its runs in the .glb file: that has one primitive
    to a material, in the order in which the parts first use them."""
    import export_textured
    with tempfile.TemporaryDirectory() as folder:
        written, _ = export_textured.export_textured(path, folder, tex_dir=pictures)
        lines = open(written).read().splitlines()
    corners, first, runs = [], {}, {}
    materials, counted = {}, []
    number = material = None
    for line in lines:
        word, *rest = line.split() or ['']
        if word == 'v':
            corners.append([float(v) for v in rest])
        elif word == 'o':
            number = int(rest[0].split('_')[0])
        elif word == 'usemtl':
            material = materials.setdefault(rest[0], len(materials))
            if material == len(counted):
                counted.append(0)
        elif word == 'f':
            first.setdefault(number, corners[int(rest[0].split('/')[0]) - 1])
            runs.setdefault(number, []).append([material, counted[material], len(rest) - 2])
            counted[material] += len(rest) - 2
    return first, runs


def runs_of(numbers, runs):
    """The runs of all these parts, those that follow one another made one, in the order their materials come up."""
    by_material = {}
    for number in numbers:
        for material, start, count in runs.get(number, []):
            of = by_material.setdefault(material, [])
            if of and of[-1][1] + of[-1][2] == start:
                of[-1][2] += count
            else:
                of.append([material, start, count])
    return [run for of in by_material.values() for run in of]


# ---- sums ----

def add(a, b):
    return [a[i] + b[i] for i in range(3)]


def transposed(m):
    return [[m[j][i] for j in range(3)] for i in range(3)]


def angle(m):
    return math.acos(max(-1.0, min(1.0, (m[0][0] + m[1][1] + m[2][2] - 1) / 2)))


def quaternion(m):
    """The turn `m`, of the original's axes, as a quaternion in our files': their second axis is the other way round, which
    turns the first and the third of the quaternion about."""
    diagonal = [m[0][0], m[1][1], m[2][2]]
    squares = [1 + sum(diagonal[i] if i == k else -diagonal[i] for i in range(3)) for k in range(3)] + [1 + sum(diagonal)]
    largest = max(range(4), key=lambda i: squares[i])
    big = 2 * math.sqrt(squares[largest])
    x, y, z, w = {
        0: [big / 4, (m[0][1] + m[1][0]) / big, (m[0][2] + m[2][0]) / big, (m[2][1] - m[1][2]) / big],
        1: [(m[0][1] + m[1][0]) / big, big / 4, (m[1][2] + m[2][1]) / big, (m[0][2] - m[2][0]) / big],
        2: [(m[0][2] + m[2][0]) / big, (m[1][2] + m[2][1]) / big, big / 4, (m[1][0] - m[0][1]) / big],
        3: [(m[2][1] - m[1][2]) / big, (m[0][2] - m[2][0]) / big, (m[1][0] - m[0][1]) / big, big / 4],
    }[largest]
    return [tidy(v, 7) for v in (-x, y, -z, w)]


def in_file(point):
    """A point of the original's in our files' units and axes."""
    return [tidy(v / 1000, 4) for v in (point[0], -point[1], point[2])]


def tidy(value, places):
    """`value` with so many decimals, a whole number without any"""
    value = round(value, places)
    return int(value) if value == int(value) else value


if __name__ == '__main__':
    main()
