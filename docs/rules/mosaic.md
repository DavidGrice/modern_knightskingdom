# The mosaics of the great hall

Skills, talents and what one builds for the kingdom are three mosaics that work together. Their rules are pure tables and functions in `src/game/mosaic/`, without a window and without the store. The store keeps the mosaic (`mosaicSlice.ts`), and the abilities window (key K) shows it. Knights from before there were mosaics have some pictures poured already, and have what those give.

- **The floor is what one earns.** It lays itself as the skills grow. Two skills that lie side by side on it, both at level 6, give a *clasp*: a plate that belongs to both.
- **The shield is what one chooses.** Each level up to the twelfth gives a *plate*, and plates laid side by side make a field, which wakes that skill's talents.
- **The pictures are what one builds.** Each level gives ten loose stones too. They fill the pictures, color by color. Each part that is laid to its last stone gives the kingdom something, and a finished picture gives something more, and its *emblem*: a plate that goes with every skill.

## Where things are

| File | What it holds |
| --- | --- |
| `plates.ts` | the shapes, in which order they are dealt, clasps, plates that quests give |
| `shields.ts`, `floors.ts`, `pictures.ts` | the five shields, three floors and five pictures |
| `mosaic.ts` | what is kept of all this (`Mosaic`), which plates one has, and `mended`, which makes whatever a save holds whole |
| `read.ts` | what a shield says: fields, talents awake, patterns |
| `laying.ts` | laying by hand and by itself |
| `stones.ts` | loose stones, and pouring them into a picture |
| `makings.ts` | with how many levels in all the plan of a shield, a floor or a picture comes, or for which errand sooner, and what it is made of |
| `gifts.ts` | what shields, patterns, floors and pictures give, as numbers, and the words for each of them |
| `asks.ts` | what an errand can ask of the mosaics, and what it can give for them |
| `data/quests/hall.ts` | those errands: who gives them, and for what |
| `data/finds.ts` | what two of them send one out for (`kind: 'find'`): where it is, and what one does there. `interaction/finds.ts` offers it |
| `awake.ts` | keeps the talents that are awake and the gifts in step with the mosaic |
| `old.ts` | the mosaic of a knight from before there were any |
| `components/hud/abilities/` | the window: `AbilitiesWindow` and its four tabs; `useLaying` (what is held and said on the shield) and `useSteps` (undoing); `plates.ts`, `floors.ts` and `pictures.ts`, which paint; `words.ts` |
| `floorPlan.ts` | the plan of each floor: every stone, what it belongs to, and at which level it lies there. The window paints it, and the hall lays it |
| `brickwork/hall.ts`, `brickwork/hallWalls.ts`, `components/world/GreatHall.tsx` | the great hall in the keep: its floor and windows, what hangs on its walls, and what draws them, see below |
| `skins/<style>/stones.ts` | the seven colors of a style, and how it paints one stone (see [interface.md](interface.md)) |

## The rules of a shield

- A talent wakes when the skill's level opens it (2, 5, 8, 11, as ever) **and** its strongest field counts 3, 8, 14 or 21.
- Each stone counts one, a jewel two. A plate has a jewel at the levels that open a talent.
- Added to that: 2 if the field has three edges or more against gold or silver (for gold and silver: against any other color); 2 on a shield made for the skill; 4 for each emblem that touches the field. An emblem joins fields across itself, but two emblems do not hand a field on to each other.
- Patterns (a band, a pillar, a border and so on) count only on the shields that list them.

## What to keep to

- **Only what the player decided is kept:** where plates lie, which shield, which floor, what is made, what is poured. Which plates one has, which talents are awake and how many stones are left is always worked out from that and the levels. So nothing has to be brought into step after a level, a new floor or a quest.
- The store's `skillTree` (the talents that are awake) and `gifts` are such answers, kept because they are read many times a second. The store's own door works them out at every change of the mosaic or of a level (`withAwake`). Never set either by hand; a test that needs a talent sets `skillTree` after everything else.
- What the talents do is in `TALENT_FX` (`data/effects.ts`), what the shield, the floor and the pictures do in `gifts.ts`. The code that acts on a number reads it from there, and the words are made from the number itself, so the two cannot differ. What a gift does to the guards, to a raid or to the goods at home has to hold in a raid that nobody watches too (`raidField` in `directors/raidSettle.ts`), and every gift is tried where it acts: most of those of the pictures in `gifts.pictures.test.ts`, the others beside the code of the guards, the trips, the prices, the prisoners and `derivedStats.ts`.
- The mosaic came with save version 7. A save without one is given it as it is loaded (`mosaicIn` in `old.ts`), and a damaged one is made whole (`mended`). A talent falls asleep only when the player takes its plates away, carries another shield or lays another floor: never by loading, by a level, or by a button that lays plates for them. New Game+ keeps the mosaic, as it keeps the skills.
- An errand of the hall (`kind: 'hall'`) is never counted: how far one is with it is read off the mosaic and the levels at every change (`withAsked`), so it may be done before it is taken up, and it can go back. What it asks must be possible in more than one way, and what it gives is a plate that no level gives (`won`), loose stones (`extra`), or the plan of a thing sooner than the levels bring it. A plan always comes with the levels too, so whoever never meets the giver, or fell out with them, misses nothing. Make sure the errand can really be done sooner than that, give it to somebody one can always go back to, and promise only what is new to the player (`newOf`).
- What an errand sends one out for is there for everybody to see, before the errand and without it, and can be acted on only by whoever has it. If it goes away by that, as Cedric's banner does, it comes back when the errand is given up. Ask whether somebody is out for it with `looksFor`, which costs nothing: the scenery and the prompt ask in every frame.
- Every function answers with a new `Mosaic` and leaves the one it was given alone. One that changes nothing gives back the very same one.
- All shields are lent the same plates, and each remembers how it was laid. A plate that one does not have at the moment, such as the clasp of another floor, keeps its place until something is laid over it. Read a shield through `lyingOn`, never straight from `laid`.
- `anneal` and `layForMe` are seeded: the same knight always gets the same shield. A change to them, to the shapes or to the numbers moves the shields that old knights are given, so run `KNIGHTS=500 npx vitest run src/game/mosaic/old.test.ts` afterwards. It holds that no talent anybody had learned is lost.
- A place on a shield is one number, `x + 16 * y`. No shield is sixteen places wide, so a step over the rim never lands in the next row.

## The window
- A plate can be laid in three ways, and each must go on working: press it and then the spot (mouse or finger), drag it (mouse only: a finger that drags scrolls), or the keyboard (Enter takes it, the arrows move it, R turns it, Enter lays it, Escape lets go of it).
- Nothing on the shield is lost by a wrong press, so nothing asks first; every step can be undone until the window is closed. Making a thing costs goods and asks first, and cannot be taken back. Whatever changes the shield, the floor or what is poured goes through `useSteps.ts`, which the window keeps for all its pages: it remembers the step and finds the words for what woke or fell asleep. A page takes back only what one sees on it: the pictures' page what was poured, the shield's page the rest.
- A picture is filled by pressing a spot of it, or without a pointer by the button of each of its parts. What would be poured shows before one presses, and poured stones fly to their places (`PictureBoard.tsx`), but lie there at once for whoever asked for less movement.
- What a press did is said in the line at the top beside the board (`role="status"`), for eyes and screen readers alike. So it never scrolls away: a page puts what stands beside its board into `Side.tsx`. A button that goes dark by its own press hands the keyboard and the gamepad on to something near it. Words that are said in more than one place go into `words.ts`, with a test.
- A board is one picture on a canvas. A stone is painted once in each color and size and copied from there, so a style's `stone` may take its time. The colors of the stones, the bed and the rim come from the style, or with stronger contrast from `twoColours`, where every plate also bears its skills' marks, and the stones of a picture are hatched as heralds print a coat of arms in black and white. Only light, shade, the jewels and the lines round what is chosen have fixed ones.

## The hall in the keep
- The floor that lies in the window lies in the keep too, stone by stone: one of the original's smooth tiles for each stone of the plan. `brickwork/hall.ts` says where everything lies, in studs, and `GreatHall.tsx` draws it. Where a stone lies, at which level, and whose color it has comes from the plan alone, so a change to the plan shows in both places. The colors themselves are the hall's own: `DYES` in `brickwork/hall.ts` for the stones, `SKILL_GLOWS` in `data/lights.ts` for the windows and the gems.
- The way that is up on the plan is the way ahead for whoever comes in. Each skill has a window, and they go round the hall in the order of the homes; the one over the door belongs to the home before the throne. A window fills with color from its foot as the skill grows, and lights the hall as much as it is filled (`PANE_LIGHTS` in `data/lights.ts`).
- The stones are of a material of their own (`lib/hallStone.ts`). It works out by itself how a stone lies, how it falls into place and how the windows are mirrored in it, from where it lies in the hall. So the hall must not be turned, and a window that is moved in `WINDOWS` moves in the mirror as well.
- Stones that nobody has seen lie yet fall into place in front of whoever comes in: all of them on the first visit, later only the new ones. For whoever asked for less movement they lie there at once. That is only shown and never kept: what lies is always worked out from the levels.
- The bed on which the stones lie is a little lower than the meadow, so the ground of home is not drawn while one is in a room (`Terrain.tsx`).
- One walks over all of it, so nothing on the floor may stand higher than the edge of a stone.
- The shield that one wears hangs over the throne, and every picture that one has at a place of its own: the Lion and the Keep behind the throne, the Bull and the Salmon beside the door, the Dragon under the beams. `HUNG` in `brickwork/hallWalls.ts` says where, and how each is turned. A picture that is still to be made leaves its wall bare. There is no more room on the walls: a sixth picture needs a larger hall.
- Whatever hangs is told as if it lay on a table: x to the right of whoever looks at it, z toward its foot, and `up` out of the wall. So the same stones fall down on the floor and fly to the walls, and bricks can be asked there, as anywhere, whether they are in one another or fall. Never turn a brick of it by itself: `Put` hangs up the whole.
- A stone is a stone of the original's in the hall too. So what is of two skills has their colors in turns, and an emblem is of gold. A jewel shines if a talent of its field is awake. The banners on the pillars have the two colors that the shield has most of.
- Each thing that hangs there has a clock of its own (`Looks`), or a stone poured into one picture would let those of all the others fall again. What changes behind an open window falls once that is closed, all of it together.
- Whoever looks at one of them from near is offered its page of the window (`interaction/hung.ts`, `openAbilities`). The throne, the chest and whoever looks elsewhere come first, and the way out is there as ever.
- A level says how many stones it lays (`newlyLaid` in `mosaic/floorPlan.ts`), but only to a player who has a keep to see them fall in. They shine up as they land, and one hears them.
