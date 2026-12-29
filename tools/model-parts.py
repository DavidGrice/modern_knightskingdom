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
    setAnew   the castles and the bridge, which the game sets down there itself, of the models that they are of
              (src/game/data/castles.ts). Their runs
    overhead  what hangs over the road before a castle's gate, and is no ground to stand on. Its runs
    setOut    what is set out on the land, by what it is: carts, engines, goods. Of each, in the file's units and axes:
        box     two corners of the box it fills once its parts are put right. Nothing else has a corner in there
        ground  how high the land is under the middle of it. Most were set out a little over it, some on the studs of a road's
                plates, which are only printed on these here
    roads     the plates that the roads are laid of, by which they are: `straight` ones and those at a `corner`. The game
              lays them anew. Of each:
        at      the middle of the under side of one that is not turned, in the file's units and axes: a straight one goes
                from the north to the south there (along the third axis), and a corner from the west (the first) to the north
        runs    its triangles
        all     and those of all of them

`figures`: how a minifigure hangs together, of each model that is one (or has one on a horse). By model, by bone (named as the
original's animations name them), all of it where our file has it once its parts are put right:
    at      the point the bone turns about, in the file's own units and axes
    turn    how it is turned there, against the bone's own axes: a quaternion, x y z w (left out where it is not). The
            original's animations turn it by those axes too
    parts   the numbers of its parts
    grip    of a hand: the middle of the ring its fingers make. What it holds goes through there, along the hand's height
    holds   the numbers of what it holds, or a back carries

`colours`: what the original does with the colours of a model that the converter leaves out, or gets wrong. By model:
    own     the colours that our files have wrong. Where nothing says how a facet is lit, the converter looks its colour up in the
            palette that comes with the model, two bytes too far on: green grass comes out navy blue. By the number of the
            mesh in the .glb file that wears it: [the name of the material in the .obj file, its true colour]
    under   the colour of the facets that have a picture printed on them, which the picture is tinted with there (left out
            where that is white, which changes nothing, and of the tops of bricks, which take the colour of their sides: the
            game knows of those by itself). By that colour, which triangles they are:
        parts   in the .obj file: [part, the first of its triangles, how many] (left out for a map)
        runs    in the .glb file (left out for a minifigure)
    metal   the parts that mirror a picture of what is round about, in place of a colour of their own (and all they carry),
            by the colour the mirrored picture is tinted with:
        parts   their numbers (left out for a map)
        runs    the same parts in the .glb file (left out for a minifigure)
    glass   what one sees through: the names its materials have in the .obj file, by the number of their mesh in the .glb file
    gems    the jewels among that, which mirror the picture on top of a colour of their own. One to a kind:
        tint    the colour the picture is tinted with
        cut     whether it is cut, every facet flat, and no polished round
        parts   the numbers of its parts (left out for a map)
        meshes  those meshes in the .glb file, which have nothing else in them (left out for a minifigure)
    bare    the facets that have no picture where all round them have one, and a colour that means nothing. Of each lot:
        mesh    the number of their mesh in the .glb file, if there is nothing else in it ...
        runs    ... or where they are in the .glb file, if there is
        like    the number of the mesh whose material they are to wear
        uv      where the corners of their triangles lie on the picture of that, one after the other (left out if it has none)
        names   the same two materials in the .obj file (left out for a map)
        parts   and the numbers of the only parts in which the one stands for the other there (left out for a map, and where
                that is so in all of them)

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
                stand alone. A `drawbridge` is down in the file, and is pulled up about its hinges
        about   a point of that axis; of what has none, the middle of it
        axle    the way the axis of an arm goes, or that of a leaf or a drawbridge: turned about this by a positive angle, an
                arm throws what lies on it up and over, a leaf opens, away from its frame, and a drawbridge goes up
        upright how far a drawbridge is turned until it stands upright, in degrees
        nose    the way a bolt or a missile points, and flies
        runs    its triangles in the .glb file, without those of what it carries
        carries what moves or flies off with it, each as these are (left out where there is nothing)
"""
import argparse
import json
import math
import os
import re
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
# and what it sets down itself, of its own files of the same models: the castles, with what stands against their walls (the
# second at the fifth is a corner of walls and towers, with powder laid to either end), and the bridge
SET_ANEW = {
    'template-01': {'the castle': [258, 344]},
    'template-03': {'the bridge': [88]},
    'template-05': {
        'the castle': [19, 105, 266, 333, 385, 440, 12, 556], 'the walls': [485, 497, 509, 516, 526, 542, 549, 2, 7],
    },
    'template-06': {'the castle': [583, 669, 830]},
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
# land is drawn larger than that. The dragon at the fourth is left as it is drawn there: it is to frighten people)
SET_OUT = {
    'template-01': {158: "the King's cart"},
    'template-02': {161: 'the quintain', 198: 'the stand'},
    'template-04': {129: 'an axe cart', 226: 'a trebuchet', 409: 'a siege tower', 591: 'a catapult', 638: 'a throne'},
    'template-06': {2: 'a trebuchet', 485: 'a cannon on wheels', 887: 'a siege tower'},
    'template-07': {78: 'a jail tower', 180: 'a jail', 238: 'a tower'},
}
# and the plates of their roads: the first of each kind is one that is not turned
ROADS = {
    'template-01': {'straight': [505, 513, 521]},
    'template-03': {'straight': [181, 189, 173, 197], 'corner': [205, 215, 225]},
}

# What is bare on a model: its material, and the one of those round it that it is to wear, and the one part of the model where
# that is so, if other parts wear the first for good. (On the hills of the maps they shine out, a very pale pink; the one at the
# second is a dark green. The horses have one on one side of the neck, as light as the rest of the head is under its picture.)
BARE = {
    'template-01': [('glit056', 'tex185'), ('glit034_s50t0', 'glit038_s50t0', 210)], 'template-02': [('pal031', 'tex184')],
    'template-04': [('glit056', 'tex184')], 'template-08': [('glit056', 'tex186')],
    'l7339200': [('glit034_s50t0', 'glit074_s50t0')], 'l7339212': [('glit034_s50t0', 'glit038_s50t0')],
    'oc6095b3': [('glit034_s50t0', 'glit038_s50t0', 53)],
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
    # no engines: the drawbridge of King Leo's castle and the gate behind it, the quintain, a door of bars, and two windows (one
    # opens to the left, one to the right)
    'oc6098-1': [('drawbridge', 2, [4, 8, 12])],
    'oc6095-2': [('beam', 26, [10, 14, 20, 22, 24, 26, 31, 33])],
    'oc6098-2': [('gate', 71, [73], ('portcullis', 66))],
    '12_l407100': [('leaf', 2, [5])],
    '14_l453201': [('leaf', 2, [5])],
    '16_l453202': [('leaf', 2, [5])],
    # and the same door of bars in the two jails, the tower's a degree ajar: its hinges are where they are on the door by itself
    'oc6094-2': [('leaf', (51800, 43200, 33600), [30])],
    'oc6094b5': [('leaf', (59794, 104000, 50203), [68])],
}

# A part without a shape of its own, that only holds others together
GROUP = 0xFFFF
# What the original's file has of a part besides: the kind of the chunk that throws a picture on it, or has it mirror one,
# and which of its flags say so: that it is mirrored, by the part it hangs on and all that carries, and that this hides
# the part's own colours
PROJECTOR = 0x24
MIRRORED, ON_THESE_ONLY, HIDES_COLOURS = 0x4, 0x10, 0x20
# and the kind of the one that says how it is lit, and which of its flags say so: that this is so of all the part carries as
# well, and that a picture on it is tinted with the colour under it
MATERIAL = 0x23
FOR_ALL_IT_CARRIES, TINTS_PICTURES = 0x1, 0x4
# The pictures that are tinted, or lit, in a way of their own: the tops of the bricks and what is under them, the flames, and
# all that the landscapes wear but their water
TOPS, FLAME, WATER = range(1, 6), 10, 199
NOT_PRINTED = {*TOPS, FLAME, *range(171, 204)} - {WATER}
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
            ('leftOut', left_out_of), ('setAnew', set_anew_of), ('overhead', overhead_of), ('setOut', set_out_of),
            ('roads', roads_of))) + '\n}')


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


def set_anew_of(name, path, pictures):
    return name in SET_ANEW and dict(zip(SET_ANEW[name], parts_of(SET_ANEW[name].values(), path, pictures)))


def gone_from(name, root):
    """The numbers of the parts of a map that are not drawn as they lie there: left out, or set down anew."""
    return {number for part in [*LEFT_OUT.get(name, []), *(part for parts in SET_ANEW.get(name, {}).values() for part in parts)]
            for number in numbers_in(find(part, root))}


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
        below = [y for number, _, face, _ in drawn if number not in own for y in heights_at(middle, face) if y > high[1] - 1]
        return {'box': [low, high], 'ground': tidy(min(below), 2)}

    return {what: thing(what, numbers_in(find(number, root))) for number, what in SET_OUT[name].items()}


def roads_of(name, path, pictures):
    if name not in ROADS:
        return None
    root, _ = tree(path)
    corners = corners_of(faces(path, pictures)[0], turns_in(root, []))

    def plates(numbers):
        own = [at for part in numbers_in(find(numbers[0], root)) for at in corners.get(part, [])]
        low, high = ([end(at[i] for at in own) for i in range(3)] for end in (min, max))
        one, every = parts_of([numbers[:1], numbers], path, pictures)
        return {'at': [tidy(v, 2) for v in ((low[0] + high[0]) / 2, high[1], (low[2] + high[2]) / 2)], 'runs': one, 'all': every}

    return {which: plates(numbers) for which, numbers in ROADS[name].items()}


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
    found, written = faces(path, pictures)
    drawn = Drawn(found, has_parts=not tree(path)[1], has_meshes=not name.startswith('minifig'))
    return {what: found for what, found in (
        ('own', own_colours(drawn, written, pictures)), ('under', colours_under(name, path, pictures, drawn)), ('metal', metals_of(name, path, drawn)),
        ('glass', glass_in(drawn)), ('gems', gems_of(path, drawn)), ('bare', bare_on(name, drawn)),
    ) if found}


def own_colours(drawn, written, pictures):
    """The colours that are `written` wrong in our files, by the numbers of the meshes that wear them."""
    return {mesh: [name, true_colour(name, written, pictures)] for name, mesh in drawn.meshes.items()
            if true_colour(name, written, pictures) != written[name]}


def true_colour(material, written, pictures):
    """The colour that a material of this name has in the original, which draws all its models with one palette. (Those called
    palNNN the converter has looked up in the one that comes with the model.)"""
    if not material.startswith('pal'):
        return written[material]
    with open(os.path.join(pictures, 'creator2000.pal'), 'rb') as file:
        palette = file.read()
    at = palette.find(b'PALT') + 16 + 3 * int(material[3:6])
    return palette[at:at + 3].hex()


def colours_under(name, path, pictures, drawn):
    """The facets of the model at `path` that have a picture on them, by the colour under it."""
    is_figure = name.startswith('minifig')
    tinted = tinted_in(path)
    with tempfile.TemporaryDirectory() as folder:
        # without the pictures, the converter gives every facet its own colour
        shutil.copy(os.path.join(pictures, 'creator2000.pal'), folder)
        plain, written = faces(path, folder)
    colours, under = {own: true_colour(own, written, pictures) for own in written}, {}
    for i, ((number, material, *_), (_, own, *_)) in enumerate(zip(drawn.faces, plain)):
        picture = picture_on(material)
        # (a figure's are all that it wears, and there are no bricks on it)
        if picture and (is_figure or number in tinted and picture not in NOT_PRINTED and colours[own] != 'ffffff'):
            under.setdefault(colours[own], []).append(i)
    return {colour: drawn.told(those) for colour, those in under.items()}


def metals_of(name, path, drawn):
    """The parts of the model at `path` that are of polished metal, by the colour of it: all that the game has of them."""
    root, _ = tree(path)
    wrld = world_of(path)
    gone = gone_from(name, root)
    metals = {}
    for part, on in with_parents(root):
        flags, tint = projector_of(part, wrld) or (0, None)
        if flags & MIRRORED and flags & ON_THESE_ONLY and flags & HIDES_COLOURS:
            metals.setdefault(tint, []).extend(number for number in numbers_in(on) if number not in gone and number in drawn.numbers)
    # (part after part: one that another carries may come before that in the file)
    runs = {tint: joined(drawn.in_mesh[i] for number in numbers for i in drawn.of([number])) for tint, numbers in metals.items()}
    return {tint: {
        **({'parts': numbers} if drawn.has_parts else {}),
        **({'runs': runs[tint]} if drawn.has_meshes else {}),
    } for tint, numbers in metals.items() if numbers}


def glass_in(drawn):
    """The names of the materials that one sees through, by the numbers of their meshes. (The palette's colours from 96 to 123
    are the original's for that; another may be thinned, as that of the window with a knight on it, but a flame is no glass, and
    the water of the landscapes, which does not shine, is none either.)"""
    names = {}
    for name, mesh in drawn.meshes.items():
        colour, shine, thinned = re.fullmatch(r'[a-z]+(\d+)(?:_s(\d+)t(\d+))?', name).groups(default='0')
        if name.startswith('glit') and 96 <= int(colour) <= 123 or int(shine) and int(thinned) and picture_on(name) != FLAME:
            names[mesh] = name
    return names


def gems_of(path, drawn):
    """The jewels of the model at `path`."""
    root, _ = tree(path)
    wrld, shapes, glass = world_of(path), shapes_of(path), glass_in(drawn)
    kinds = {}
    for part, on in with_parents(root):
        flags, tint = projector_of(part, wrld) or (0, None)
        if not (flags & MIRRORED and flags & ON_THESE_ONLY) or flags & HIDES_COLOURS:
            continue
        for number in numbers_in(on):
            if number in drawn.numbers:
                # a shape that is lit as if it were round says for each of its corners how
                shape = shapes[find(number, on)['type'] + 1]
                is_cut = not any(chunk['type'] == 'NORMALS' for chunk in shape.get('other', []))
                kinds.setdefault((tint, is_cut), []).append(number)
    gems = []
    for (tint, is_cut), numbers in kinds.items():
        meshes = sorted({drawn.in_mesh[i][0] for i in drawn.of(numbers)} & glass.keys())  # (the stud on one has a picture on it)
        assert {drawn.faces[i][0] for i in drawn.wearing(meshes)} == set(numbers), f'{path}: a jewel shares its mesh with something else'
        gems.append({'tint': tint, 'cut': is_cut, **({'parts': numbers} if drawn.has_parts else {}), **({'meshes': meshes} if drawn.has_meshes else {})})
    return gems


def bare_on(name, drawn):
    """The facets of the model of this name that have lost their picture, or have a colour that means nothing."""
    lots = []
    for own, others, *part in BARE.get(name, []):
        lot = {'mesh': drawn.meshes[own]} if drawn.has_meshes else {}
        if part:
            lot = drawn.told([i for i in drawn.of(part) if drawn.faces[i][1] == own])
        lot['like'] = drawn.meshes[others]
        if picture_on(others):
            lot['uv'] = [tidy(v, 4) for at in laid_on(drawn, own, others) for v in at]
        if drawn.has_parts:
            lot.update({'names': [own, others], **({'parts': part} if part else {})})
        lots.append(lot)
    return lots


def laid_on(drawn, own, others):
    """Where on the picture of the material `others` the corners lie of the triangles that wear the material `own`, if it goes on
    over these as it lies on what is round them, seen from above."""
    def triangles_of(material):
        return [([tuple(face[i]) for i in (0, k, k + 1)], uv and [uv[i] for i in (0, k, k + 1)])
                for _, wears, face, uv in drawn.faces if wears == material for k in range(1, len(face) - 1)]

    left, beside, known = [face for face, _ in triangles_of(own)], triangles_of(others), {}
    lies = [None] * len(left)
    while None in lies:
        k, (face, uv) = next((k, other) for k, corners in enumerate(left) if not lies[k] for other in beside if len({*corners} & {*other[0]}) == 2)
        (ax, _, az), (bx, _, bz), (cx, _, cz) = face
        area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az)
        for x, y, z in left[k]:
            b = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / area
            c = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / area
            # (a corner that two of them share lies in one place)
            known.setdefault((x, y, z), [uv[0][i] + b * (uv[1][i] - uv[0][i]) + c * (uv[2][i] - uv[0][i]) for i in (0, 1)])
        lies[k] = [known[at] for at in left[k]]
        beside.append((left[k], lies[k]))
    return [at for corners in lies for at in corners]


def cloths_of(name, path, pictures):
    """The flags and banners of the model at `path`, and how each waves."""
    from export_obj import mat_vec
    root, is_map = tree(path)
    shapes, gone = shapes_of(path), gone_from(name, root)
    waving = [(part, point, turned, wave) for part, point, turned in places_in(root).values()
              if part['type'] != GROUP and part['number'] not in gone and (wave := wave_of(shapes[part['type'] + 1], part['size']))]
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
            # its frame is on one side of it, and it opens to the other (and hinges that are only a point stand upright)
            axle = axle or [0, 1, 0]
            leaf, frame = ([at - about[i] for i, at in enumerate(middle(*box(of)))] for of in (parts, set(corners) - set(parts)))
            if axle[1] * (leaf[2] * frame[0] - leaf[0] * frame[2]) > 0:
                axle = [-v for v in axle]
        elif what == 'drawbridge':
            # (it lies along the third axis. Its hinges are where it is the nearest to the gate, that is where it is the highest)
            own = [at for number in parts for at in corners[number]]
            foot, hinge = max(own, key=lambda at: at[1])[2], min(own, key=lambda at: at[1])[2]
            hinge = (max if hinge > foot else min)(own, key=lambda at: at[2])
            about = [tidy(v, 3) for v in (middle(*box(parts))[0], hinge[1], hinge[2])]
            axle = [1 if foot > hinge[2] else -1, 0, 0]
            upright = {'upright': tidy(90 + abs(placed[of[0]][0]['rot']['brees'][0]) * 180 / 0x8000, 1)}
        return {
            'is': what, 'about': about, **({'axle': [tidy(v, 4) for v in axle]} if what in ('arm', 'leaf', 'drawbridge') else {}),
            **(upright if what == 'drawbridge' else {}),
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


def chunk_of(part, kind, wrld):
    """Where in `wrld` the chunk of this `kind` is that says something of `part`, if there is one."""
    at, found = part['offset'], None
    while found != kind:
        at += struct.unpack_from('<H', wrld, at + 2)[0]
        found, = struct.unpack_from('<H', wrld, at)
        if found in (0, 0xFFFF):  # the next part, or the end
            return None
    return at


def projector_of(part, wrld):
    """The flags of the picture that is thrown, or mirrored, from `part`, and the colour it is tinted with, if there is one."""
    at = chunk_of(part, PROJECTOR, wrld)
    return at and (struct.unpack_from('<I', wrld, at + 8)[0], wrld[at + 64:at + 67].hex())


def tinted_in(path):
    """The numbers of the parts of the model at `path` whose pictures are tinted with the colour under them."""
    wrld, tinted = world_of(path), set()

    def follow(part, passed_on):
        at = chunk_of(part, MATERIAL, wrld)
        flags = passed_on if at is None else struct.unpack_from('<I', wrld, at + 8)[0]
        if flags & TINTS_PICTURES:
            tinted.add(part['number'])
        for child in part['children']:
            follow(child, flags if flags & FOR_ALL_IT_CARRIES else passed_on)

    follow(tree(path)[0], 0)
    return tinted


def picture_on(material):
    """The number of the picture that a material of this name wears, 0 if it wears none."""
    return int(material[3:6]) if material.startswith('tex') else 0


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
    corners, where on its picture they are). (The .glb file has a triangle for each corner but two.) And the materials' colours."""
    import export_textured
    # (in the end it sorts the pictures it has not found by their numbers, and stumbles over those that have none)
    export_textured.sorted = lambda those, **how: sorted((one for one in those if one is not None), **how)
    with tempfile.TemporaryDirectory() as folder:
        written, _ = export_textured.export_textured(path, folder, tex_dir=pictures)
        shape, materials = (open(written.replace('.obj', kind)).read().splitlines() for kind in ('.obj', '.mtl'))
    corners, spots, found, colours = [], [], [], {}
    number = material = None
    for line in shape:
        word, *rest = line.split() or ['']
        if word == 'v':
            corners.append([float(v) for v in rest])
        elif word == 'vt':
            spots.append([float(v) for v in rest])
        elif word == 'o':
            number = int(rest[0].split('_')[0])
        elif word == 'usemtl':
            material = rest[0]
        elif word == 'f':
            at, on = zip(*((*one.split('/'), '')[:2] for one in rest))
            found.append((number, material, [corners[int(i) - 1] for i in at], [spots[int(i) - 1] for i in on] if on[0] else None))
    for line in materials:
        word, *rest = line.split() or ['']
        if word == 'newmtl':
            material = rest[0]
        elif word == 'Kd':
            colours[material] = bytes(round(255 * float(v)) for v in rest).hex()
    return found, colours


class Drawn:
    """The faces of a model (as `faces` finds them), and how the tables tell them: in the .obj file, if that names the parts, and
    in the .glb file, if there is one."""

    def __init__(self, found, has_parts=True, has_meshes=True):
        self.faces, self.has_parts, self.has_meshes = found, has_parts, has_meshes
        self.numbers = {number for number, *_ in found}  # of the parts that have any
        self.meshes = {}  # by the names of their materials: one to each, in the order in which the parts first use them
        self.in_part, self.in_mesh, counted = [], [], {}
        for number, material, corners, _ in found:
            for runs, of in (self.in_part, ('part', number)), (self.in_mesh, ('mesh', self.meshes.setdefault(material, len(self.meshes)))):
                start, count = counted.get(of, 0), len(corners) - 2
                counted[of] = start + count
                runs.append([of[1], start, count])

    def of(self, numbers):
        """Which faces those parts have."""
        wanted = set(numbers)
        return [i for i, (number, *_) in enumerate(self.faces) if number in wanted]

    def wearing(self, meshes):
        """Which faces are in those meshes."""
        return [i for i, (mesh, *_) in enumerate(self.in_mesh) if mesh in meshes]

    def told(self, which):
        """Where those faces are."""
        return {
            **({'parts': joined(self.in_part[i] for i in which)} if self.has_parts else {}),
            **({'runs': joined(self.in_mesh[i] for i in which)} if self.has_meshes else {}),
        }


def triangles(path, pictures):
    """By the number of a part: the first corner our files have of it, and its runs in the .glb file: that has one primitive
    to a material, in the order in which the parts first use them."""
    drawn = Drawn(faces(path, pictures)[0])
    first, runs = {}, {}
    for (number, _, corners, _), run in zip(drawn.faces, drawn.in_mesh):
        first.setdefault(number, corners[0])
        runs.setdefault(number, []).append(run)
    return first, runs


def corners_of(drawn, turns):
    """By the number of a part: where the corners of its faces, of those `drawn`, are once these turns are done, in our files'
    units and axes."""
    from export_obj import mat_vec
    corners = {}
    for number, _, face, _ in drawn:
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
    return joined(run for number in numbers for run in runs.get(number, []))


def joined(runs):
    """`runs`, those that follow one another made one, all that are of one part or mesh together."""
    whole = {}
    for of, start, count in runs:
        its = whole.setdefault(of, [])
        if its and its[-1][1] + its[-1][2] == start:
            its[-1][2] += count
        else:
            its.append([of, start, count])
    return [run for its in whole.values() for run in its]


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
