# How large things are

One scale for everything, taken from the minifigures.

- One unit of a model file is a millimeter of a real brick, eight to a stud, and **0.04375 m** in the game: `UNIT` in `src/lib/scale.ts`. A minifigure is then 1.75 m tall. This is called **life size**.
- Two things are larger on purpose: a castle's masonry with the road at home (`GRID_UNIT`, 0.05, so that walls meet on the 2 m building grid) and the landscapes with their trees (`WORLD_SCALE`, 0.075). The challenge grounds and the meadow at home are drawn at 0.32.
- The worlds' castles are part of their landscapes and so still 1.7 times life size. They are to come down to it with the one realm ([PLAN.md](../../PLAN.md)).
- **No size of an original model is typed in.** Only what the game makes itself (the campfire, the bed, `MADE` in `src/game/data/dressing.ts`) has sizes written down. A building piece says `...life('scenery/l248900')` for what people handle or work at, `...castle('buildings/mc007')` for masonry, or `...built('🚧', PALISADE)` for one made of many bricks ([pieces.md](pieces.md)); all in `src/game/data/buildables/catalog.ts`. Its size comes from `src/game/data/modelSizes.measured.json`. A piece at neither scale says why.
- After adding a model, measure its size and then its shape, on a machine that has the models: `npx vitest run src/game/data/modelSizes.test.ts -u`, then `npx vitest run src/game/data/shapes.test.ts -u` (it takes its list of models from the first), then both without `-u`.
- `PropModel`, `RiggedProp` and `InstancedProp` draw at life size. There is no way to give them a height. Whatever is larger or smaller on purpose says `scale` and why (the dragon, the songbird, the models on the workshop's table).
- A piece's size may change without a new save version: a save carries the sizes it was made with, and `restacked` (`src/game/stacks.ts`) sets what stood on a piece back on top of it when the save is loaded. But it stays where it stood: so it should take up no more ground than before, or it runs into what was built beside it.
- What stands about is a list of `SetDown {what, x, z, y?, yaw?}`, drawn by `<Dressing of={list} />`. The lists: `data/dressing.ts`, `data/interiors.ts` (rooms), `data/hideouts.ts` (camps). Tests check that nothing stands in a wall, in the air or inside something else.
- Horses: `src/lib/horses.ts`, measured from the original's two riders. A shot can hit the horse; it does half the harm.
- Things the original set out on its own maps are shrunk to life size where they stand while the landscape is made ready: `SET_OUT` in `tools/model-parts.py`, `data/bakes.ts`, `templateBake.ts`.
- To measure something in a test: `boxOf` in `src/testing/measure.ts`.
