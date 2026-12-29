# The original game's files

What is known about the files of the original (LEGO Creator: Knights' Kingdom, 2000), and what was lost when they were converted for this game. The files themselves are not in this repository and must never be committed, nor pictures made from them. Small tables of numbers measured from them are fine.

## Measures and colors
- One unit is a millimeter of a real brick, 8 to a stud, 3.2 to a plate, 9.6 to a brick.
- A material named `glit026_s50t0` means: palette color 26, shininess 50, see-through 0. Without the ending there is no shine; that is how landscapes are named.
- The palette goes in steps of four: 16 to 19 yellows, 20 to 23 reds, 24 to 27 blues, 28 to 31 greens, 36 to 39 blacks, 40 to 43 grays, 72 to 75 browns. From 100 on it is meant for glass: 100 to 103 red, 104 to 107 blue, 108 to 111 green, 112 to 115 clear, 116 to 119 light blue, 120 to 123 orange. The game also paints cloth with the light blues, so go by the material's ending, not by the number alone.
- Color number 0 in a picture is see-through. In the pictures on bricks it is pure black in our files, the same as an outline, so it cannot be told by its color alone. Trees and grass have grounds of other colors (`src/lib/cardCutout.ts`).

## What the converter got wrong
The game puts this right while it loads a model ([drawing.md](drawing.md)); the files stay as they are.
- Parts turned the wrong way about x and z, in 74 models, 14 of them maps. The true turn is RY(by) · RX(-bx) · RZ(-bz).
- Three figures at the second and sixth challenge hung in the air, because those maps were saved in the middle of their stories.
- Screen colors were written as strength of light, which made every brick too pale. Shine was left out, and so was how each corner is lit: the game works it out again by smoothing where two faces meet at less than 75 degrees (`src/lib/smooth.ts`), which is right for seven corners in eight. Pictures stood on their heads.
- Gold and silver were left out. The original mirrors a small gray picture in them, tinted for each metal. It does the same for gems and draws glass see-through; those two are not put right yet.

The tables that repair it are made by `tools/model-parts.py` from the original's own files: `modelPoses`, `modelColours`, `modelCloths` and `movingParts` (`src/lib/*.generated.json`), `rig/figures.generated.json` and `src/game/data/bakedParts.generated.json`. None is written by hand.

## Animation
- The original has 92 clips. It waves flags by drawn pictures that follow plain sine waves; the game does the same by formula.
- It has clips for horses and the dragon, and none for bats. They only repeat one loop, so the game keeps animations of its own there, on purpose.
- Two of its figures sit on horses and show how a rider sits: Richard the Strong's and Cedric the Bull's.
