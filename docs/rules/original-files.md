# The original game's files

What is known about the files of the original (LEGO Creator: Knights' Kingdom, 2000), and what was lost when they were converted for this game. The files themselves are not in this repository and must never be committed, nor pictures made from them. Small tables of numbers measured from them are fine.

## Measures and colors
- One unit is a millimeter of a real brick, 8 to a stud, 3.2 to a plate, 9.6 to a brick.
- A material named `glit026_s50t0` means: palette color 26, shininess 50, see-through 0. Without the ending there is no shine; that is how landscapes are named.
- The palette goes in steps of four: 16 to 19 yellows, 20 to 23 reds, 24 to 27 blues, 28 to 31 greens, 36 to 39 blacks, 40 to 43 grays, 72 to 75 browns. From 96 to 123 it is glass, whatever the ending says: 100 to 103 red, 104 to 107 blue, 108 to 111 green, 112 to 115 clear, 116 to 119 light blue, 120 to 123 orange. A few other colors and pictures are thinned by their ending (`t64`).
- Color number 0 in a picture is see-through. In the pictures on bricks it is pure black in our files, the same as an outline, so it cannot be told by its color alone. Trees and grass have grounds of other colors (`src/lib/cardCutout.ts`).

## What the converter got wrong
The game puts this right while it loads a model ([drawing.md](drawing.md)); the files stay as they are.
- Parts turned the wrong way about x and z, in 74 models, 14 of them maps. The true turn is RY(by) · RX(-bx) · RZ(-bz).
- Three figures at the second and sixth challenge hung in the air, because those maps were saved in the middle of their stories.
- Screen colors were written as strength of light, which made every brick too pale. Shine was left out, and so was how each corner is lit: the game works it out again by smoothing where two faces meet at less than 75 degrees (`src/lib/smooth.ts`), which is right for seven corners in eight. Pictures stood on their heads.
- Gold, silver and jewels were left out. The original mirrors a small gray picture in them (no. 35), tinted for each. In the metals it takes the place of their color, in jewels it is added to it.
- Glass came out as solid plastic, but for the few kinds with an ending that thins them.
- A material named `pal028` instead of `glit028` has a color from the wrong place: the converter looks it up in the palette that comes with the model, and starts reading that two bytes too far on. So the grass beside the road at the second and third challenge came out navy blue. The number is right, and its color is the one in the game's own palette (`creator2000.pal`). The color under the Sister Keep's water has such a name too, so whoever reads it out of the original has to look it up there.
- Pictures lost the color of the brick they are printed on, by which the original dims them: most by 18 percent, for that brick is a pale gray.
- A few patches of hills, and one on the neck of four horses, wear no picture and a color nobody chose. They stand out in the original too: those on the hills in a very pale pink, but for the one at the Tourney Grounds, which is dark green, and those on the horses in the pale gray of the head under its harness. Here they take what is round them.
- The first two challenge maps are older than the original's final numbers for its pictures. King Leo, Queen Leonora and Cedric wore numbers there that later became the workshop's mouse pointers (13, 16, 23 and 27). They have their faces back (`src/lib/faces.ts`), so if a picture looks out of place on an old map, look at who wears it first.

The tables that repair it are made by `tools/model-parts.py` from the original's own files: `modelPoses`, `modelColours`, `modelCloths` and `movingParts` (`src/lib/*.generated.json`), `rig/figures.generated.json` and `src/game/data/bakedParts.generated.json`. None is written by hand.

## Animation
- The original has 92 clips. It waves flags by drawn pictures that follow plain sine waves; the game does the same by formula.
- It has clips for horses and the dragon, and none for bats. They only repeat one loop, so the game keeps animations of its own there, on purpose.
- Two of its figures sit on horses and show how a rider sits: Richard the Strong's and Cedric the Bull's.
