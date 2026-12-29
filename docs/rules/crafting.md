# Weapons of one's own making

The rules of crafting are pure tables and functions in `src/game/crafting/`, without a window and without the store.

- A weapon is a `Design` (`designs.ts`): its kind, the drawing it was made by, its metal, its grip and its jewels. The four drawings are the rungs of the ladder that were there before (`MeleeTier`): plain, forged, crested, legendary. `standard(kind, plan)` is what the forge makes by a drawing when nobody asks for anything else.
- The tables: metals and grips in `materials.ts`, jewels and their cuts in `jewels.ts`, drawings in `designs.ts`. A metal leans, it is not better: each has something it is the best for.
- `numbersOf(design, { condition, rune })` (`numbers.ts`) turns all of it into the numbers a fight uses. Iron gives exactly what `data/melee.ts` always gave, rung by rung, because the raids are balanced against that.
- After any change to a table run `worth.test.ts`. It makes every weapon there can be, some 70,000, weighs each in seven kinds of fight (`worth.ts`), and holds that none is the best in all of them, that every metal, grip and jewel is the best for something, and that the best is worth about twice the plain one.
- Words come only from `words.ts`: `nameOf`, `describe` (every number in a sentence) and `changes` (what another choice would do). No window writes a number of its own.
- How it looks: `mouldOf(design)` gives the shape, and `loadMould({ mould, metal, grip })` (`src/lib/rig/moulds.ts`) makes the original's own part of other stuff, triangle by triangle: blade and guard of the metal, what the hand has hold of of the grip. There is one material of each for everybody (`src/lib/rig/finishes.ts`), never one per weapon. Iron with a plain grip is the original's own thing, untouched. In a hand it is `components/character/gear/Wrought.tsx`.
- `/bench` shows every mix, with its words and its worth (only while developing). `/bench?kind=halberd&plan=crested&metal=star&grip=oak&turn=0.8` opens it on one of them.
