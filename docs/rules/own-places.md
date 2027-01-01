# What one does in the game's own places

How such a place is laid and drawn, and how one comes to travel there: "Laid bricks" in [pieces.md](pieces.md). This page is about what goes on in it.

- **What a place remembers** is in the save as `places` (`PlacesMemory` in `src/game/types/world.ts`) and is written only by the actions in `src/game/store/slices/placesSlice.ts`. Keep days there, not switches: a day says by itself when something is over.
- **What a place looks like today** is worked out from that and from the day, the same however often one asks: which maze it is, which jewel is loose. So nothing has to run while the player is elsewhere. The files that do so (`gardens/today.ts`, `deeps/loose.ts`) know nothing of the store, because the solids ask them.

## The wild places

The First Builders' Field, the Barrow Moor, the Hollow Wood, the Amber Coast, the Lantern Harbor, the Ember Isle and whatever comes after them are no gardens in a wall: the open country goes on into them. They share one frame, `src/game/wilds/`.

- **A place is a `WildPlace`** (`types.ts`): what it makes of the lie of the land (`shape`), what color the ground is, its bricks, its giants' bricks, its trees, its ways, where one arrives, who set down what there. It is a file of numbers, `wilds/<place>/plan.ts`, and nothing in it knows of the store. `laid.ts` works each out once, `land.ts` makes land of it, and `components/places/WildPlace.tsx` draws them all.
- **At its edge the land is the open country's, to the hair**, and goes over into its own within the last 4 to 22 m (`wildY`). So the country leaves such a square to its place (`WILD` in `realm/plan.ts`), and one never sees where it begins.
- **A new one needs rows, and no code of its own**: its square in `LOTS` and `WILD`, `WILDS` (`wilds/index.ts`), `OWN_DESTINATIONS`, a sky in `AIRS`, a pin in `SPOTS`, its people in `KEEPERS`. What is drawn, solid, on the maps and in the picture of its card follows from the plan. What one can do there that no other place has is a list of `Deed`s (`deeds.ts`), and what is to be seen only there a row in `BESIDES` (`WildPlace.tsx`).
- `wilds.test.ts` asks the same of every one: the edge, bricks that could be laid so, ways that are free and not steep, trees that stand on no brick.
- **What lies hidden and comes back** (`finds.ts`): `takeFind(key, goods, words)` gives it and keeps the day under `places.taken[key]`, and `isThere(key, days, …)` says whether it is there again. What it holds goes by that day (`heldBy`), so nobody can choose it by loading.
- **A contest** (`contest.ts`) is a list of spots, a time and two prizes: marks to be shot at (`shoot`, by way of `combat/marks.ts`) or poles to be ridden by (`ride`), one after the other. One is on at a time; whoever holds it begins it (`beginContest`), `ContestMarks` draws and steps it, and the banner at the top tells of it. The first win is kept in `places.won`, and the smaller prize is there once a day.
- **The lights on the moor** (`moor/lights.ts`) come after dark and go on ahead of whoever follows. Four of the six lead to something, the other two over deep water. **The door in the barrow** is the Crypt's own: `enterDungeon(true)` remembers that one came by it, and one comes out there again.
- **A platform in the trees** hangs on two beams through the trunk. With most throws of the dice some plank of it would hang on nothing, so each tree has a `seed` with which nothing does (`platform` in `wood/plan.ts`); whoever changes its size has to look for another.
- **Ships** are laid by `wilds/ship.ts` (`layHull`, `layDeck`, `rig`), from the keel up and in studs. A wreck is a hull with something `gone`.
- **The trader's ship** in the Lantern Harbor (`harbor/trade.ts`) has three wares each day, each once, and its captain wants one thing, for half as much again as the merchant pays. No ware may cost less than anybody pays for it.
- **No road goes to the Ember Isle** (`BY_SEA` in `travel/ways.ts`): it is the one square without a gate, so neither horse nor cart goes there, and the travel map sends one to the ferry in the harbor (`travel/ferry.ts`). The ferryman stands at whichever end the player is. Whoever has nothing left is taken back for nothing, for nobody may be stuck there.
- **The dragon** of the isle (`isle/dragon.ts`) sleeps. It hears whoever runs near it at once, whoever walks after a while, and nobody who stands still, and taking from its bed wakes it by a good part. Awake, it breathes at where the player is, so whoever keeps moving is not hit. It is nobody's to kill. `IsleDragon.tsx` steps and draws it.
- **The fire** of the isle: `STREAMS` and the bowl of the mountain in `isle/plan.ts`. Who is in it says `isInFire`. Its light by night is glows and no lamps, and `components/realm/IsleAfar.tsx` shows it from the rest of the realm.
- **The amber** on the coast lies at five of the spots in `TIDE`, other ones each day (`left` in `coast/tide.ts`). The horses on the dunes are `from` there, so no stable keeps them, as none keeps Richard's.
- Leaves of a giant tree are giants' bricks with `leaves`: nobody is stopped by them, and on a map they are no wall.

## The Queen's maze

- It is the maze of the day on which the player came (`mazeDay`). As long as they are there it stays, for no hedge is to grow up round somebody at midnight; whoever leaves and comes back finds that of the new day. Everybody who asks about the maze asks for `mazeDay(dayCount)`, never for today's.
- Whoever has come to the King in the middle has found it, and the hedges that lead straight out sink (`sunk`, 0 to 1). They are solid until they are all the way down (`SINKING`), and stay down as long as that maze stands.
- The head gardener gives what the Queen has promised, once, for the last maze whose King was found (`thanked`). Only the first King found is written into the Chronicle.

## The living chessboard

- Its thirty-two people play whole games by themselves for as long as somebody is in the gardens. Nothing of that is kept: whoever comes finds them in the middle of a game (`BEGUN`).
- Or the player plays against Old Wystan, who plays like a page, a squire or a knight (`STRENGTHS` in `opponent.ts`). One asks him for a game, and in the court of the board E opens it from above (`components/hud/chess/`): one chooses somebody and a square, and the window shuts, for what there is to see is outside. `board.ts` knows nothing of the store; `yours.ts` stands between them.
- Of the player's game its moves are kept (`places.chess`), and it goes on from those. It is over for the store when the king has lain down, so whoever leaves before that sees the end of it when they come back. The first time that Wystan is beaten at each strength he pays for it (`STAKES` in `placesSlice.ts`).
- `src/game/chess/`, from the inside out: `position.ts` has the rules of chess, `match.ts` a game and who is who in it, `opponent.ts` thinks, and `thinker.ts` has that done in a worker, beside the game. `squares.ts` has the ways on and round the board, `acting.ts` what one of them can do, `scenes.ts` what is to be seen of a move, and `board.ts` runs all of it. None of these knows React; `components/places/Chessmen.tsx` draws them. Beyond 45 meters whoever stands or sits still is one shape in their colors (`shellOf` in `src/lib/fold.ts`): as 450 meshes they took a third of a frame at the gate of the gardens. A crowd anywhere else can be drawn the same way.
- What they do is written as acts, one thing after another (`Act`: a generator that is handed the seconds of every frame). An act has to come to its end whatever the player does, or the whole board stands still. Whoever is on a way goes round a player who does not move, and waits only where he stands on the very spot they are to come to.
- The match goes ahead of the people: `board.match` is what has been played, and they walk it after that. The player need not wait for them, and can send the next one meanwhile. So a move that has been played is always acted, also if night falls meanwhile.
- Nobody comes to harm there, and nobody fights a queen.
- A test of it plays many games with fixed dice, with the player away, beside the board and on it.

## The loose jewels

- In each of the four chambers of the Jewel Deeps one jewel lies loose and glints. It is dug out with a pickaxe, and the next is loose three days later, by whichever cluster chance has it. By the great cluster in the middle it is a clear one, by a small one a flawed one. A perfect one is never found.
- `spotBy(cluster)` says where it lies: on a bare stud with bare ones all round, where the player gets to and has nothing between them and it. There are clusters without such a spot, and by those nothing comes loose. `components/world/TemplateWorld.test.ts` stands before every one of them.
- The jewels are items like any others (`src/game/data/items.ts`, with the ids from `jewelItem` in `src/game/crafting/jewels.ts`), and the merchant buys them.

## Richard's challenge grounds

- They are laid by the game, but they are no places of the game's own in its lists (`isOwnPlace`): they keep their ids, their circle and their plots. `src/game/challengeGrounds/plan.ts` says how each is laid out: the road, the foot of the castle, what stands about, and where the trials are run. `land.ts` has the hills and the groves, `platform.ts` the bricks of the platform on the third, and `components/places/ChallengeGround.tsx` draws it all.
- **As far as one can walk the land is level** (`LEVEL` in `land.ts`), for the player builds there, and its hills begin outside of the circle.
- **The drawbridge and the gate are two things**, each open or shut (`castleStands` in `src/game/castleGates.ts`). At the first ground the player works them, one after the other, from the two spots in `gates`. At the second to the fourth they open when the step that is marked `opens` is done, and at the last two they stand open. A bridge waits until nobody is under it, as it does in the worlds.
- **What the player builds comes first.** A camp or a piece of wall is told as one group, and where something is built on any of it, all of it is gone (`atTheGround` in `scenery.ts`). Trees give way to a whole plot. The markers of the gathering race step aside, and the ring race is ridden on the other side of the road. What a challenge itself sets down, such as a cannon or a workbench, stands on the nearest free spot (`setDown` in `src/game/campaign.ts`).
- **What Richard sets down is his** (`isRichards` in the catalog). Nothing harms it, and the player neither moves it nor takes it down. The jail and the workbenches stay for good. The cannon and the catapult of the fourth are marked `leaves`: they are gone while a trial is on, and once the challenge is over they go as soon as the player is 30 meters away.
- After moving anything there, run `data/campaign.places.test.ts` and `components/places/ChallengeGround.test.ts`. They walk to every spot that a step sends the player to, and need none of the original's files. Old saves know the spots of the first maps: `challengeGroundsLaidAnew` in `src/lib/saveSchema.ts`.

## Who is there

- `src/game/encounters/keepers/`: the people who work in such a place or walk there every day. They are folk of the road ([roads.md](roads.md)), stepped and drawn with the others, but they are always there, and nobody else comes by: no travelers, no robbers (`traveled` in `ways.ts`).
- One of them is a row in the list of their place. It says where they stand or on what round they go, what they do now and again (`habit`), when they are about, and what they say: another thing first on every day (`says`), or a talk of its own (`pages`). A new place gets a file with such a list and a row in `KEEPERS`.
- The same goes for them as for everybody on the road: only what is so may be said, and nobody comes or goes before the player's eyes. Those under the ground have `below`: they are there for whoever is down there too, and come and go as the player goes in and out, so none of them may be seen from the mouth.
- `high` is for somebody who stands on something that is laid, such as the terrace: they stay there, for the walkers' map knows no way up. Without it their feet are on the ground, also under a terrace.
- `keepers.test.ts` asks of every one whether there is room where they stand, whether they get round, and whether the player can stand before them and see them.
