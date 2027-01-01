# The original's pieces, sounds and voices: what there is

Read this before you look for a brick, a figure, a sound or a voice to make something of.

- **What each thing is** stands in `src/game/data/assetCatalog.json`: all 264 models of the original, the 97 pictures on them, its 92 sounds, its 196 spoken lines with who says them, and its 92 animations. Each has a name, a kind and a few words to find it by. It is written by hand. Correct it there when something turns out to be another thing than it says.
- **How sure that is:** a thing without `sure` was looked at. `file` goes by what its own file calls it, `model` is a picture told by the model it is on, `guess` by what is said or done around it. The sounds go by the names of their files: nobody listened to them for this list.
- **Where the game uses each** stands in `assetUses.generated.json`, read from the code. Write it anew when you want it to be of today: `WRITE_USES=1 npx vitest run src/game/data/assetCatalog.test.ts`. No test fails because it is old.
- **What is still to be had:** `spareModels('roof')` in `assetCatalog.ts` gives the models with that word (or of that kind) that nothing is made of yet. `sizeOf` tells how large one is in studs and plates.
- Nothing that is played reads the catalog. It is for whoever builds.
- A new model or sound of the original's gets its entry here, or `assetCatalog.test.ts` fails.

The numbers in the files' names are those of the real bricks: `l304000` is 3040, a slope of 45°. `docs/history/BRICK_CATALOG.md` is the older list. It is kept as history and is wrong in places: it takes the crate, 30150, for 3015.
