# The rules of this code

Short pages, one per subject. Each says how something is done here, where it lives, and often which test holds it. They exist so that a thing is solved once and in one place. Read this page, then the ones your work touches.

| Read this | before you touch |
| --- | --- |
| [scale.md](scale.md) | the size of any model, or placing one somewhere |
| [drawing.md](drawing.md) | models, colors, light, shadows, fire, flags, sky, grass, shaders |
| [assets.md](assets.md) | what the original has to build with: its models, pictures, sounds, voices and animations, what each is, and which the game does not use yet |
| [pieces.md](pieces.md) | building pieces, building sites, gates and doors, the build view's ghosts, places laid of bricks |
| [own-places.md](own-places.md) | the Queen's Gardens and the Jewel Deeps: what one can do there, and who is there |
| [solids.md](solids.md) | what stops people and shots, where guards stand, ladders |
| [engines.md](engines.md) | siege engines, carts, and which way a piece looks |
| [figures.md](figures.md) | figures, their looks, hands, weapons and animations |
| [crafting.md](crafting.md) | weapons, shields, helmets and chestplates: who has which, what they are made of, their numbers and their words |
| [interface.md](interface.md) | any screen or window, and the styles of the interface |
| [screens.md](screens.md) | the front door, making a knight, the pause and error cards |
| [hud.md](hud.md) | what one sees while playing, prompts, keys, phones |
| [map.md](map.md) | the map with its compass and the hour, and whatever is to be seen on it: a new piece, place, person or goal |
| [music.md](music.md) | the music: which piece plays where and when, and the files |
| [village.md](village.md) | the villagers' day: work, evening, feasts, bed, rain, what they say when one talks to them, and what they are paid |
| [voices.md](voices.md) | what people say aloud: who speaks with which voice, when, and where the recordings are |
| [settlements.md](settlements.md) | how a settlement grows from a camp: its phases, what each takes and gives, and where its houses go |
| [jousting.md](jousting.md) | the joust at the Tourney Grounds, and the lists there on a feast day |
| [chronicle.md](chronicle.md) | what happened in the realm: how it is written down, and who tells of it |
| [war.md](war.md) | the war between King Leo and Cedric: who holds what, the errands that come of it, the markets, the siege of the Rival Castle, the last battle and the endings |
| [roads.md](roads.md) | travelers, robbers and whatever happens on the open road |
| [captains.md](captains.md) | the outlaw bands' captains, and how a raid of theirs begins and ends |
| [prisoners.md](prisoners.md) | raiders who are beaten and not killed, bound, led and locked up, and what becomes of them |
| [original-files.md](original-files.md) | what the original game's files mean, and what was lost when they were converted |
| [mosaic.md](mosaic.md) | skills, talents, and the plates, shields, floors and pictures of the great hall |

A page that no longer matches the code is a fault like any other: put it right in the pull request that changed the rule.

## Rules for all of the game's code

**Time.** Fights and countdowns read `gameClock.now()` (`src/game/clock.ts`), which stands still while the game is paused. What goes on without the player, or is written into the save, goes by `Date.now()`: taxes, caravans, the market, crops, felled trees. A moment by the game's clock means nothing in the next session. Whatever acts in the world runs in `useWorldFrame`; `useFrame` is for what only looks (a turning wheel, water) or looks at the pause itself. Every frame runs in the same order: the clock, the player, then everybody else, so whoever follows the player is not a frame behind.

**Worlds.** The homestead is `null`; the eight worlds, the places of the game's own (`OWN_DESTINATIONS`: [pieces.md](pieces.md), at its end), the challenge grounds, the Crypt and the arena have an id (`src/game/data/worlds.ts`). They overlap in coordinates, so whoever looks for something near a place asks `foesIn(world)` (`src/game/combat/enemyStore.ts`) or `buildingsIn(list, world)` (`src/game/byWorld.ts`), never the whole list. `template-09` in the list of worlds is the homestead's own land and no place to travel to.

**Places in the worlds** (arrivals, residents, guild halls, plots) stand in `src/game/data/places.ts` and are read through `placeAt` and `placesIn` (`src/game/data/worlds.ts`). After moving one, measure it anew (see the table in [CONTRIBUTING](../../CONTRIBUTING.md)). The outlaws' hideouts are in `data/hideouts.ts`, a settlement's trees and ore in `data/settlements.ts`.

**Marked enemies.** Whether somebody shines, how brightly and whether they are the one the player looked at says `markOf(id)`; whether the player's side goes for them, `pointedOut(id)` and `markedFoe` (`src/game/markedFoes.ts`). Whom a guard fights is `defenderFoe` (`src/game/defenderTarget.ts`), how far the others hear of a mark is `marks` in `src/ai/config/perception.json`.

**Heights of the ground** come only from `src/game/ground.ts`. What moves asks it in every frame; for what stands still there is `components/world/useGround.ts`. A ground group holds the ground and nothing else: anything more in it lifts whoever walks into it. `plainLevel()` is how high the plain lies that goes on to the horizon, and null where there is none. A place may lay a second ground over its first, as the hill over a mine (`mountGround(region, ground, over)`). Everybody there goes by the one that the player is on: their walk says which (`goByFloorOf`), and `isBeneath()` answers. So whatever keeps heights or a list of what stands on them asks that too. Down there a spot with no floor is rock (`isInRock`, and its height is null): the hill over it is no ground to anybody below, nor a way out.

**Which way somebody looks:** `src/game/facing.ts`. 0 is north (-z) and the angle grows to the left. Never add `Math.PI` to somebody's direction by hand. A placed piece keeps a model's turn, where 0 points to +z. An engine that somebody works goes by `facing.ts` like everybody else (`stands` and `yaw` in `src/game/engines.ts`); `lookOf` and `turnToLook` (`src/game/data/fronts.ts`) turn the one into the other.

**Keys.** An action that one press carries out is a row in `HOTKEYS` (`src/game/hotkeys.ts`). An older one, the dodge roll, is still read elsewhere (`CombatController.tsx`). Every action also has its label and its usual key in `src/game/data/keybinds.ts` (`KEYBIND_GROUPS`, `DEFAULT_KEYBINDS`). A new one goes last there: of two actions on one key the first is obeyed, so a new one higher up would take a key the player has given to something else. Keys that are held, such as walking and `interact`, are read in `components/fps/input/`. Words that name a key use a placeholder such as `{build}`, so they show the player's own key.

**Buildings** leave the game only through `withoutBuildings` (`src/game/buildingRecords.ts`): everything kept about a piece goes with it. Rules for blueprints: `src/game/blueprints.ts`.

**Saves.** `SAVE_VERSION` (`src/lib/saveSchema.ts`) counts up for a change that an older game could not load as it is. A new field with a default needs no step. A migration step knows only the numbers of its own time and never reads today's tables.

**Shots and looks.** `inSight` and `firstInTheWay` (`src/game/nav/lineOfSight.ts`), from the feet given by `feetOf`, `guardAt` or `onGround`. Only the villagers' eyes have a quicker way of their own, over the walkers' grid. A hit asks the figure's own meshes (`hitTestCharacter`); boxes are only the quick first question.

**Landscapes of the worlds.** `visitedBake` in `src/game/templateBake.ts` gives `{ land, rest }`. They are turned half round, never mirrored, and drawn at 0.075. The toy figures that stand on the original's maps are left out by `LEFT_OUT` in `src/game/data/bakes.ts`, and so are the castles, walls, bridge and roads (`SET_ANEW`, `ROADS`), which stand there anew at life size: [scale.md](scale.md).

The eight worlds are open (`isOpenWorld`): one can walk over their mountains to the edge of the land, and 40 m past it. (The places of the game's own are open as well.) What the original left out there is made each time a landscape is laid, in this order: hems over the cracks between its pieces, and walls under those that hover (`src/game/cracks.ts`); ground in its holes and all round it (`src/game/missingGround.ts`); and then the trees that hung in the air come down to stand on all of that (`src/game/woods.ts`). So whoever adds land to a world, or takes some away, does it in `visitedBake` before those three.

A world's valley is where people can live, and is worked out from the landscape too: `visitedValley` in `src/game/ground.ts`. Land is claimed, camps are pitched and raiders come up only there. The places of the game's own have none, for they are nobody's to live in (`isOwnPlace`).

**What `labCan...` and `labIs...` answer** (`src/game/data/labCapabilities.ts`: whether a model is a ladder, a powder charge and so on) is fetched while the game runs: never work such an answer out when a module loads.

**Imports.** Nothing that the store imports may import `gameStore.ts`, or the game crashes on its first page and the build does not notice. (Two files of `src/ai/core` do, and `src/game/solids.ts`, and use it only once everything is loaded.)

**Names of files.** In one folder no two names differ only in capital letters, and no two files of code only in their extension (`Dial.ts` beside `Dial.tsx`). An import names no extension, and each tool takes the first one it tries that is there: on Windows `./turntable` also finds `Turntable.tsx`, and webpack tries `.tsx` before `.ts` while TypeScript and vite try `.ts` first. The game then breaks on Windows, or everywhere, and CI on Linux would not notice by itself: `src/names.test.ts` holds this.

**Dice.** The order in which `spawn` rolls its dice is pinned by golden tests. A new roll goes last.

## Tests

- Tests stand beside what they test and end in `.test.ts`. They read no game files, because those are not in the repository; the few that measure models skip themselves where there are none.
- Helpers are in `src/testing/`: `scene.ts` (mounts a component in a real scene: `mountScene`), `page.ts` (a real page), `ground.ts` (something to stand on and walk into), `solids.ts` (works out what of a model is solid), `models.ts` (stand-ins for models), `foes.ts` (somebody to fight), `foe.ts` (a foe who goes about his business, and a ring of walls for him), `figure.ts`, `siege.ts`, `measure.ts`, `session.ts`, `frames.ts`, `strings.ts`, `road.ts` (a player out on the road). No new hand-made imitations of React; six old test files still have one.
- A table compared with itself notices nothing: write the expected values into the test.
- A test in which somebody walks or dice are rolled needs a margin. Run it some hundred times before you trust it, each time with other dice (`mulberry32(n)` from `src/lib/rng.ts` in place of `Math.random`): then what fails once does so again, and one can see why. Leave it with fixed dice.
- Without `WorldTicker` the game's clock does not run: move it with `gameClock.advance(dt)`.
