#!/usr/bin/env python3
"""What the game has to know of the original's models that our files of them do not say, worked out from the originals.

    python3 tools/model-parts.py poses --converter DIR --pictures DIR FILE.lca... > src/lib/modelPoses.generated.json
    python3 tools/model-parts.py bakes --converter DIR --pictures DIR FILE.lca... > src/game/data/bakedParts.generated.json
    python3 tools/model-parts.py figures --converter DIR FILE.lca... > src/lib/rig/figures.generated.json
    python3 tools/model-parts.py colours --converter DIR --pictures DIR FILE.lca... > src/lib/modelColours.generated.json
    python3 tools/model-parts.py cloths --converter DIR --pictures DIR FILE.lca... > src/lib/modelCloths.generated.json
    python3 tools/model-parts.py moves --converter DIR --pictures DIR FILE.lca... > src/lib/movingParts.generated.json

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

`bakes`: what of the original's maps is not drawn as it lies in the file, by map.
    leftOut   what the game leaves out, by what it is: the toy figures that stand about, most of them. Their runs
    overhead  what hangs over the road before a castle's gate, and is no ground to stand on. Its runs
    setOut    what is set out on the land, by what it is: carts, engines, goods. Of each, in the file's units and axes:
        box     two corners of the box it fills once its parts are put right. Nothing else has a corner in there
        ground  how high the land is under the middle of it. Most were set out a little over it, some on the studs of a road's
                plates, which are only printed on these here

`figures`: how a minifigure hangs together, of each model that is one (or has one on a horse). By model, by bone (named as the
original's animations name them), all of it where our file has it once its parts are put right:
    at      the point the bone turns about, in the file's own units and axes
    turn    how it is turned there, against the bone's own axes: a quaternion, x y z w (left out where it is not). The
            original's animations turn it by those axes too
    parts   the numbers of its parts
    grip    of a hand: the middle of the ring its fingers make. What it holds goes through there, along the hand's height
    holds   the numbers of what it holds, or a back carries

`colours`: what the original does with the colours of a model that the converter leaves out. By model:
    under   (of the minifigures only, so far) the colour of the facets that have a picture printed on them, which the picture
            is tinted with there. By that colour: which triangles of the .obj file they are, as [part, the first of its
            triangles, how many]
    metal   the parts that mirror a picture of what is round about, in place of a colour of their own (and all they carry),
            by the colour the mirrored picture is tinted with:
        parts   their numbers (left out for a map)
        runs    the same parts in the .glb file (left out for a minifigure)

`cloths`: the flags and banners. The original has drawn each as it waves, in a round of 10 or of 30 drawings, of which our
files have the first. All of them are waves of the simplest kind: every spot goes from one side to the other and back like
the end of a pendulum, and its neighbour a little later. By model, one to a cloth, all of it in the file's own units and axes
once the parts are put right:
    parts   the number of its part (left out for a map)
    runs    the same in the .glb file
    aside   the way its spots go: a direction
    swing   how far: so much more for each unit of the way, x y z, and so much to begin with (0 where the cloth is held) ...
    most    ... but no farther than this
    phase   and how far through its round a spot is in the first drawing: the same four numbers, in radians. The spot is
            `sin(phase)` of its swing aside there, and as time goes by the phase grows: every wave runs away from where the
            cloth is held (the drawings of some are numbered the other way about)

`moves`: what moves on a model by itself: how the siege engines work, and what else goes up and down or round. By model, all of
it in the file's own units and axes once the parts are put right:
    foot    what stands on the ground right under the middle of it
    size    how wide it is, how high and how deep
    moves   what of it moves, or flies off, one after the other. Of each:
        is      a `turret`, a `crossbow` or a `beam` turns about an upright axis, and so does the `leaf` of a door or a window;
                an `arm` swings about a level one, and the `stone`, `barrel`, `bolt` or `missile` is what is thrown or shot. A
                `portcullis` is raised and lowered in its `gate`, which does not move itself: it is cut out of a castle to
                stand alone
        about   a point of that axis; of what has none, the middle of it
        axle    the way the axis of an arm goes, or that of a leaf: turned about this by a positive angle, an arm throws what
                lies on it up and over, and a leaf opens, away from its frame
        nose    the way a bolt or a missile points, and flies
        runs    its triangles in the .glb file, without those of what it carries
        carries what moves or flies off with it, each as these are (left out where there is nothing)
"""
import argparse
import json
import math
import os
import shutil
import struct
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

# and what is set out on their land: models by themselves, on open ground. (Theirs is the measure of a minifigure, but the
# land is drawn larger than that. A castle, a road and the bridge at the third are of the land. The dragon at the fourth is
# left as it is drawn there: it is to frighten people)
SET_OUT = {
    'template-01': {158: "the King's cart"},
    'template-02': {161: 'the quintain', 198: 'the stand'},
    'template-04': {129: 'an axe cart', 226: 'a trebuchet', 409: 'a siege tower', 591: 'a catapult', 638: 'a throne'},
    'template-05': {2: 'a powder mine', 7: 'a charge', 12: 'a barrel', 556: 'a chest'},
    'template-06': {2: 'a trebuchet', 485: 'a cannon on wheels', 830: 'a cannon', 887: 'a siege tower'},
    'template-07': {78: 'a jail tower', 180: 'a jail', 238: 'a tower'},
}

# What moves on a model, a siege engine's most of all. Each thing: what it is, where its axis is, its parts, and what it carries.
# The axis goes through the middle of a joint that the original has there (which it does not show), through the middle of a part,
# or through the point that one is turned about: the number of either. What is thrown, or shot, or raised and lowered has no
# axis, and is one part.
MOVES = {
    'oc6096-4': [('arm', 23, [30, 33], ('stone', 28))],
    'oc6096-3': [('arm', 13, [7, 16, 70], ('stone', 66))],
    'oc6032': [('arm', 101, [33, 36, 38], ('stone', 31))],
    'oc6032b2': [('arm', 24, [30, 35], ('stone', 29))],
    'oc1289': [('turret', 29, [7, 11], ('arm', 26, [17, 21, 23], ('stone', 16)))],
    'oc6098-3': [('turret', 55, [17, 18, 25], ('arm', 2, [9, 12, 14], ('stone', 7)))],
    'oc6098b1': [('turret', 87, [65, 68, 94, 95, 96, 97, 109], ('arm', 9, [15, 20], ('stone', 14)))],
    'oc6096b3': [('arm', 31, [39, 56, 64], ('barrel', 36)), ('arm', 32, [48, 53, 59], ('barrel', 45))],
    'oc6096b4': [('missile', 4)],
    'c3_cannon': [('missile', 4)],
    '12_l3207401': [('missile', 10)],
    'oc4801': [('turret', 27, [8, 15, 18, 23, 38], ('bolt', 4), ('bolt', 11))],
    'oc4806b3': [('bolt', 37), ('bolt', 44)],
    'oc6032b1': [('crossbow', 16, [36], ('bolt', 32)), ('crossbow', 17, [43], ('bolt', 39))],
    'oc6098-5': [('crossbow', 24, [15], ('bolt', 11)), ('crossbow', 23, [22], ('bolt', 18))],
    'oc6098b2': [('crossbow', 163, [38], ('bolt', 33)), ('crossbow', 164, [46], ('bolt', 41))],
    # (these two point sideways, each from a pin that sticks out of the front of its brick. To shoot ahead, a crossbow swings
    # round the edge of the brick that it is nearest to there: that is a point of ours)
    'oc4806b2': [('crossbow', (88000, 28000, 16000), [62], ('bolt', 58)), ('crossbow', (24000, 28000, 16000), [69], ('bolt', 65))],
    # no engines: the quintain, the gate in the front of King Leo's castle, a door of bars, and two windows (one opens to the
    # left, one to the right)
    'oc6095-2': [('beam', 26, [10, 14, 20, 22, 24, 26, 31, 33])],
    'oc6098-2': [('gate', 71, [73], ('portcullis', 66))],
    '12_l407100': [('leaf', 2, [5])],
    '14_l453201': [('leaf', 2, [5])],
    '16_l453202': [('leaf', 2, [5])],
}

# A part without a shape of its own, that only holds others together
GROUP = 0xFFFF
# What the original's file has of a part besides: the kind of the chunk that throws a picture on it, or has it mirror one,
# and which of its flags say so: that it is mirrored, by the part it hangs on and all that carries, and that this hides
# the part's own colours
PROJECTOR = 0x24
MIRRORED, ON_THESE_ONLY, HIDES_COLOURS = 0x4, 0x10, 0x20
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
    ask.add_argument('what', choices=['poses', 'bakes', 'figures', 'colours', 'cloths', 'moves'])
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
    elif asked.what == 'colours':
        print(table(colours_of))
    elif asked.what == 'cloths':
        print(table(cloths_of))
    elif asked.what == 'moves':
        print(table(moves_of))
    else:
        print('{\n' + ',\n'.join(f'"{what}":{table(of)}' for what, of in (
            ('leftOut', left_out_of), ('overhead', overhead_of), ('setOut', set_out_of))) + '\n}')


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


def set_out_of(name, path, pictures):
    if name not in SET_OUT:
        return None
    root, _ = tree(path)
    drawn, _ = faces(path, pictures)
    corners = corners_of(drawn, turns_in(root, []))

    def thing(what, own):
        # (a hair larger than it is: our files' numbers are good to no more)
        low, high = ([round(end(at[i] for part in own for at in corners.get(part, [])) + by, 2) for i in range(3)]
                     for end, by in ((min, -0.02), (max, 0.02)))
        others = {part for part, theirs in corners.items() if part not in own
                  and any(all(low[i] <= at[i] <= high[i] for i in range(3)) for at in theirs)}
        assert not others, (name, what, others)
        middle = [(low[0] + high[0]) / 2, (low[2] + high[2]) / 2]
        below = [y for number, _, face in drawn if number not in own for y in heights_at(middle, face) if y > high[1] - 1]
        return {'box': [low, high], 'ground': tidy(min(below), 2)}

    return {what: thing(what, numbers_in(find(number, root))) for number, what in SET_OUT[name].items()}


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


def colours_of(name, path, pictures):
    """What the original does with the colours of the model at `path` that our file of it does not say; None if that is nothing."""
    under = colours_under(path, pictures) if figure_of(name, path, pictures) else {}
    metal = metals_of(name, path, pictures)
    return {**({'under': under} if under else {}), **({'metal': metal} if metal else {})}


def colours_under(path, pictures):
    """The triangles of the .obj file of the model at `path` that have a picture on them, by the colour under it."""
    with tempfile.TemporaryDirectory() as folder:
        # without the pictures, the converter gives every facet its own colour
        shutil.copy(os.path.join(pictures, 'creator2000.pal'), folder)
        plain, colours = faces(path, folder)
    under, counted = {}, {}
    for (number, material, corners), (_, own, _) in zip(faces(path, pictures)[0], plain):
        first, count = counted.get(number, 0), len(corners) - 2
        counted[number] = first + count
        if material.startswith('tex'):
            add_run(under.setdefault(colours[own], []), number, first, count)
    return under


def metals_of(name, path, pictures):
    """The parts of the model at `path` that are of polished metal, by the colour of it: all that the game has of them."""
    root, is_map = tree(path)
    wrld = world_of(path)
    gone = [number for left_out in LEFT_OUT.get(name, []) for number in numbers_in(find(left_out, root))]
    metals = {}
    for part, on in with_parents(root):
        flags, tint = projector_of(part, wrld) or (0, None)
        if flags & MIRRORED and flags & ON_THESE_ONLY and flags & HIDES_COLOURS:
            metals.setdefault(tint, []).extend(number for number in numbers_in(on) if number not in gone)
    if not any(metals.values()):
        return {}
    _, runs = triangles(path, pictures)
    drawn = {tint: [number for number in numbers if number in runs] for tint, numbers in metals.items()}
    return {tint: {
        **({} if is_map else {'parts': numbers}), **({} if name.startswith('minifig') else {'runs': runs_of(numbers, runs)}),
    } for tint, numbers in drawn.items() if numbers}


def cloths_of(name, path, pictures):
    """The flags and banners of the model at `path`, and how each waves."""
    from export_obj import mat_vec
    root, is_map = tree(path)
    shapes = shapes_of(path)
    waving = [(part, point, turned, wave) for part, point, turned in places_in(root).values()
              if part['type'] != GROUP and (wave := wave_of(shapes[part['type'] + 1], part['size']))]
    if not waving:
        return None
    _, runs = triangles(path, pictures)

    def cloth(part, point, turned, wave):
        def across_file(slope, begin):
            """What is `slope` x v + `begin` for a spot v of the part, for the same spot in our file."""
            way = mat_vec(turned, slope)
            begin += sum(slope[i] * part.get('rot', {}).get('center', [0, 0, 0])[i] - way[i] * point[i] for i in range(3))
            return [*(tidy(v * 1000, 5) for v in (way[0], -way[1], way[2])), tidy(begin, 5)]

        aside, swing, most, phase = wave
        return {
            **({} if is_map else {'parts': [part['number']]}), 'runs': runs_of([part['number']], runs),
            'aside': [tidy(v, 5) for v in (lambda way: (way[0], -way[1], way[2]))(mat_vec(turned, aside))],
            'swing': [tidy(v / 1000, 5) for v in across_file(*swing)], 'most': tidy(most / 1000, 4), 'phase': across_file(*phase),
        }

    return [cloth(*found) for found in waving]


def moves_of(name, path, pictures):
    """What moves on the model at `path`; None if nothing does."""
    from export_obj import mat_vec
    if name not in MOVES:
        return None
    root, _ = tree(path)
    placed = places_in(root)
    _, runs = triangles(path, pictures)
    corners = corners_of(faces(path, pictures)[0], turns_in(root, []))

    def box(numbers):
        return [[end(at[i] for number in numbers for at in corners[number]) for i in range(3)] for end in (min, max)]

    def middle(low, high):
        return [(low[i] + high[i]) / 2 for i in range(3)]

    def axis(of):
        """A point of the axis that `of` gives, and the way it goes: a joint's goes along it, and a part is pitched about its
        own first side."""
        if not isinstance(of, int):
            return in_file(of), None
        part, point, turned = placed[of]
        along = 0 if part['children'] else part['size'].index(max(part['size']))
        return (in_file(point if 'rot' in part else add(point, mat_vec(turned, [size / 2 for size in part['size']]))),
                in_file(mat_vec(turned, [1000 * (i == along) for i in range(3)])))

    def moving(what, *of):
        if len(of) == 1:
            _, _, turned = placed[of[0]]
            nose = {'nose': [tidy(v, 4) for v in (lambda way: (way[0], -way[1], way[2]))(mat_vec(turned, [0, 0, 1]))]}
            return {
                'is': what, 'about': [tidy(v, 3) for v in middle(*box(of))], **(nose if what in ('bolt', 'missile') else {}),
                'runs': runs_of(of, runs),
            }
        (about, axle), parts, *carried = axis(of[0]), *of[1:]
        if what == 'arm':
            # what it is to throw lies on one side of the axle, and is to go up from there
            to = [at - about[i] for i, at in enumerate(middle(*box([carried[0][1]])))]
            if to[2] * axle[0] - to[0] * axle[2] < 0:
                axle = [-v for v in axle]
        elif what == 'leaf':
            # its frame is on one side of it, and it opens to the other
            leaf, frame = ([at - about[i] for i, at in enumerate(middle(*box(of)))] for of in (parts, set(corners) - set(parts)))
            if axle[1] * (leaf[2] * frame[0] - leaf[0] * frame[2]) > 0:
                axle = [-v for v in axle]
        return {
            'is': what, 'about': about, **({'axle': [tidy(v, 4) for v in axle]} if what in ('arm', 'leaf') else {}),
            'runs': runs_of(parts, runs), **({'carries': [moving(*more) for more in carried]} if carried else {}),
        }

    low, high = box(corners)
    return {
        'foot': [tidy(v, 3) for v in (middle(low, high)[0], high[1], middle(low, high)[2])],
        'size': [tidy(high[i] - low[i], 3) for i in range(3)], 'moves': [moving(*one) for one in MOVES[name]],
    }


def wave_of(shape, size):
    """How the drawings of `shape` wave, one of them after the other: which way its spots go (the axis it is thin along),
    how far, no farther than what, and how far through they are in the first. What is so much more for each step of the way
    is given as (slope, what to begin with). None if there is but one drawing, or what is drawn is no cloth: a bat's wings
    go up and down, and forward and back besides."""
    spots = [[[p / 0x4000 * size[i] for i, p in enumerate(at)] for at in point['pos']]
             for point in shape.get('points', []) if len(point['pos']) > 1 and isinstance(point['pos'][0], list)]
    if not spots:
        return None
    moves = [max(max(at[i] for at in spot) - min(at[i] for at in spot) for spot in spots) for i in range(3)]
    thin, = [i for i in range(3) if moves[i] == max(moves)][:1]
    if sum(move > size[thin] / 100 for move in moves) > 1:
        return None
    rounds = len(spots[0])
    middle = size[thin] / 2

    def swung(spot):
        """How far `spot` goes to either side, and how far through that it begins."""
        ahead, now = (2 / rounds * sum((at[thin] - middle) * turn(2 * math.pi * k / rounds) for k, at in enumerate(spot))
                      for turn in (math.cos, math.sin))
        return math.hypot(ahead, now), math.atan2(ahead, now)

    found = [(spot[0], *swung(spot)) for spot in spots]
    most = max(far for _, far, _ in found)
    flat = [i for i in range(3) if i != thin]
    held = [at for at, far, _ in found if far < most / 100]
    # it is held along one of its edges
    along = next(i for i in flat if max(at[i] for at in held) - min(at[i] for at in held) < size[i] / 100)
    edge = held[0][along]
    nearest = min((abs(at[along] - edge), far, at[along]) for at, far, _ in found if far > most / 100)
    swing = [nearest[1] / (nearest[2] - edge) if i == along else 0 for i in range(3)]
    # from one spot to the next one, by each of its two ways, the phase changes by less than half a round
    phase = [0, 0, 0]
    for i in flat:
        steps = [(abs(b[0][i] - a[0][i]), (b[2] - a[2] + math.pi) % (2 * math.pi) - math.pi, b[0][i] - a[0][i])
                 for a in found for b in found if min(a[1], b[1]) > most / 100
                 and abs(b[0][i] - a[0][i]) > size[i] / 100 and all(abs(b[0][j] - a[0][j]) < size[j] / 100 for j in flat if j != i)]
        shortest = min(steps)[0]
        near = [change / step for far, change, step in steps if far < shortest * 1.1]
        phase[i] = sum(near) / len(near)
    begin = [far_through - sum(phase[i] * at[i] for i in flat) for at, far, far_through in found if far > most / 100]
    begin = math.atan2(sum(map(math.sin, begin)), sum(map(math.cos, begin)))
    if phase[along] * swing[along] > 0:  # the same in the first drawing, and the other way about from there
        phase, begin = [-of for of in phase], math.pi - begin
    for at, far, _ in found:  # it is as it says, or the shape is no such cloth
        says = min(most, sum(swing[i] * at[i] for i in flat) - swing[along] * edge)
        spot = middle + says * math.sin(sum(phase[i] * at[i] for i in flat) + begin)
        assert abs(far - says) < most / 50 and abs(at[thin] - spot) < most / 25, (at, far, says, spot)
    return [float(i == thin) for i in range(3)], (swing, -swing[along] * edge), most, (phase, begin)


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


def shapes_of(path):
    """The shapes of the model at `path`. A part has the one after the number it gives."""
    import lca_parser
    from export_template import parse_template
    header, _ = lca_parser.split_container(open(path, 'rb').read())
    return (parse_template if header.get('category') == 'User' else lca_parser.parse_lca)(path)['shp']['shapes']


def world_of(path):
    """The bytes of the file at `path` that say what stands in it, where the parts say (by `offset`) that they are."""
    import lca_parser
    return lca_parser.split_container(open(path, 'rb').read())[1]['WRLD']


def with_parents(part, on=None):
    """`part` and all it carries, each with the part it hangs on."""
    yield part, on
    for child in part['children']:
        yield from with_parents(child, part)


def projector_of(part, wrld):
    """The flags of the picture that is thrown, or mirrored, from `part`, and the colour it is tinted with, if there is one."""
    if not any(kind == PROJECTOR for kind, _ in part['chunks'].get('other', [])):
        return None
    at = part['offset']
    while struct.unpack_from('<H', wrld, at)[0] != PROJECTOR:
        at += struct.unpack_from('<H', wrld, at + 2)[0]
    return struct.unpack_from('<I', wrld, at + 8)[0], wrld[at + 64:at + 67].hex()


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

def faces(path, pictures):
    """The faces of our .obj file of the model at `path`, in its order: (the number of the part, the name of the material, the
    corners). (The .glb file has a triangle for each corner but two.) And the materials' colours."""
    import export_textured
    with tempfile.TemporaryDirectory() as folder:
        written, _ = export_textured.export_textured(path, folder, tex_dir=pictures)
        shape, materials = (open(written.replace('.obj', kind)).read().splitlines() for kind in ('.obj', '.mtl'))
    corners, found, colours = [], [], {}
    number = material = None
    for line in shape:
        word, *rest = line.split() or ['']
        if word == 'v':
            corners.append([float(v) for v in rest])
        elif word == 'o':
            number = int(rest[0].split('_')[0])
        elif word == 'usemtl':
            material = rest[0]
        elif word == 'f':
            found.append((number, material, [corners[int(one.split('/')[0]) - 1] for one in rest]))
    for line in materials:
        word, *rest = line.split() or ['']
        if word == 'newmtl':
            material = rest[0]
        elif word == 'Kd':
            colours[material] = bytes(round(255 * float(v)) for v in rest).hex()
    return found, colours


def triangles(path, pictures):
    """By the number of a part: the first corner our files have of it, and its runs in the .glb file: that has one primitive
    to a material, in the order in which the parts first use them."""
    first, runs = {}, {}
    materials, counted = {}, {}
    for number, name, corners in faces(path, pictures)[0]:
        material = materials.setdefault(name, len(materials))
        start, count = counted.get(material, 0), len(corners) - 2
        counted[material] = start + count
        first.setdefault(number, corners[0])
        runs.setdefault(number, []).append([material, start, count])
    return first, runs


def corners_of(drawn, turns):
    """By the number of a part: where the corners of its faces, of those `drawn`, are once these turns are done, in our files'
    units and axes."""
    from export_obj import mat_vec
    corners = {}
    for number, _, face in drawn:
        corners.setdefault(number, set()).update((x, -y, z) for x, y, z in face)
    for point, put_right, shift, numbers in turns:
        about = [v / 1000 for v in point]
        for number in numbers:
            corners[number] = {tuple(add(add(mat_vec(put_right, add(at, [-v for v in about])), about), [v / 1000 for v in shift]))
                               for at in corners.get(number, [])}
    return {number: [(x, -y, z) for x, y, z in those] for number, those in corners.items()}


def heights_at(spot, face):
    """How high `face` is over the spot (x, z), if it is there: once for each of its triangles that is."""
    (ax, ay, az), *rest = face
    for (bx, by, bz), (cx, cy, cz) in zip(rest, rest[1:]):
        area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az)
        if abs(area) < 1e-6:  # it stands upright
            continue
        b = ((spot[0] - ax) * (cz - az) - (cx - ax) * (spot[1] - az)) / area
        c = ((bx - ax) * (spot[1] - az) - (spot[0] - ax) * (bz - az)) / area
        if min(b, c, 1 - b - c) >= 0:
            yield ay + b * (by - ay) + c * (cy - ay)


def runs_of(numbers, runs):
    """The runs of all these parts, those that follow one another made one, in the order their materials come up."""
    by_material = {}
    for number in numbers:
        for material, start, count in runs.get(number, []):
            add_run(by_material.setdefault(material, []), material, start, count)
    return [run for of in by_material.values() for run in of]


def add_run(runs, of, start, count):
    """Adds these triangles to `runs`: to the last of them, if they follow it."""
    if runs and runs[-1][0] == of and runs[-1][1] + runs[-1][2] == start:
        runs[-1][2] += count
    else:
        runs.append([of, start, count])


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
