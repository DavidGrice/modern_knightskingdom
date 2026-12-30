# What one does in the game's own places

How such a place is laid and drawn, and how one comes to travel there: "Laid bricks" in [pieces.md](pieces.md). This page is about what goes on in it.

- **What a place remembers** is in the save as `places` (`PlacesMemory` in `src/game/types/world.ts`) and is written only by the actions in `src/game/store/slices/placesSlice.ts`. Keep days there, not switches: a day says by itself when something is over.
- **What a place looks like today** is worked out from that and from the day, the same however often one asks: which maze it is, which jewel is loose. So nothing has to run while the player is elsewhere. The files that do so (`gardens/today.ts`, `deeps/loose.ts`) know nothing of the store, because the solids ask them.

## The Queen's maze

- It is the maze of the day on which the player came (`mazeDay`). As long as they are there it stays, for no hedge is to grow up round somebody at midnight; whoever leaves and comes back finds that of the new day. Everybody who asks about the maze asks for `mazeDay(dayCount)`, never for today's.
- Whoever has come to the King in the middle has found it, and the hedges that lead straight out sink (`sunk`, 0 to 1). They are solid until they are all the way down (`SINKING`), and stay down as long as that maze stands.
- The head gardener gives what the Queen has promised, once, for the last maze whose King was found (`thanked`). Only the first King found is written into the Chronicle.

## The loose jewels

- In each of the four chambers of the Jewel Deeps one jewel lies loose and glints. It is dug out with a pickaxe, and the next is loose three days later, by whichever cluster chance has it. By the great cluster in the middle it is a clear one, by a small one a flawed one. A perfect one is never found.
- `spotBy(cluster)` says where it lies: on a bare stud with bare ones all round, where the player gets to and has nothing between them and it. There are clusters without such a spot, and by those nothing comes loose. `components/world/TemplateWorld.test.ts` stands before every one of them.
- The jewels are items like any others (`src/game/data/items.ts`, with the ids from `jewelItem` in `src/game/crafting/jewels.ts`), and the merchant buys them.

## Who is there

- `src/game/encounters/keepers/`: the people who work in such a place or walk there every day. They are folk of the road ([roads.md](roads.md)), stepped and drawn with the others, but they are always there, and nobody else comes by: no travelers, no robbers (`traveled` in `ways.ts`).
- One of them is a row in the list of their place. It says where they stand or on what round they go, what they do now and again (`habit`), when they are about, and what they say: another thing first on every day (`says`), or a talk of its own (`pages`). A new place gets a file with such a list and a row in `KEEPERS`.
- The same goes for them as for everybody on the road: only what is so may be said, and nobody comes or goes before the player's eyes. Those under the ground have `below`: they are there for whoever is down there too, and come and go as the player goes in and out, so none of them may be seen from the mouth.
- `high` is for somebody who stands on something that is laid, such as the terrace: they stay there, for the walkers' map knows no way up. Without it their feet are on the ground, also under a terrace.
- `keepers.test.ts` asks of every one whether there is room where they stand, whether they get round, and whether the player can stand before them and see them.
