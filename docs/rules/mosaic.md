# The mosaics of the great hall

Skills, talents and what one builds for the kingdom are three mosaics that work together. Their rules are pure tables and functions in `src/game/mosaic/`, without a window and without the store. (The window and the store come next. Until then talents are still bought with points.)

- **The floor is what one earns.** It lays itself as the skills grow. Two skills that lie side by side on it, both at level 6, give a *clasp*: a plate that belongs to both.
- **The shield is what one chooses.** Each level up to the twelfth gives a *plate*, and plates laid side by side make a field, which wakes that skill's talents.
- **The pictures are what one builds.** Each level gives ten loose stones too. They fill the pictures, color by color, and a finished one gives its *emblem*: a plate that goes with every skill.

## Where things are

| File | What it holds |
| --- | --- |
| `plates.ts` | the shapes, in which order they are dealt, clasps, plates that quests give |
| `shields.ts`, `floors.ts`, `pictures.ts` | the five shields, three floors and five pictures |
| `mosaic.ts` | what is kept of all this (`Mosaic`), which plates one has, and `mended`, which makes whatever a save holds whole |
| `read.ts` | what a shield says: fields, talents awake, patterns |
| `laying.ts` | laying by hand and by itself |
| `stones.ts` | loose stones, and pouring them into a picture |
| `old.ts` | the mosaic of a knight from before there were any |

## The rules of a shield

- A talent wakes when the skill's level opens it (2, 5, 8, 11, as ever) **and** its strongest field counts 3, 8, 14 or 21.
- Each stone counts one, a jewel two. A plate has a jewel at the levels that open a talent.
- Added to that: 2 if the field has three edges or more against gold or silver (for gold and silver: against any other color); 2 on a shield made for the skill; 4 for each emblem that touches the field. An emblem joins fields across itself, but two emblems do not hand a field on to each other.
- Patterns (a band, a pillar, a border and so on) count only on the shields that list them.

## What to keep to

- **Only what the player decided is kept:** where plates lie, which shield, which floor, what is poured. Which plates one has, which talents are awake and how many stones are left is always worked out from that and the levels. So nothing has to be brought into step after a level, a new floor or a quest.
- Every function answers with a new `Mosaic` and leaves the one it was given alone. One that changes nothing gives back the very same one.
- All shields are lent the same plates, and each remembers how it was laid. A plate that one does not have at the moment, such as the clasp of another floor, keeps its place until something is laid over it. Read a shield through `lyingOn`, never straight from `laid`.
- `anneal` and `layForMe` are seeded: the same knight always gets the same shield. A change to them, to the shapes or to the numbers moves the shields that old knights are given, so run `KNIGHTS=500 npx vitest run src/game/mosaic/old.test.ts` afterwards. It holds that no talent anybody had learned is lost.
- A place on a shield is one number, `x + 16 * y`. No shield is sixteen places wide, so a step over the rim never lands in the next row.
