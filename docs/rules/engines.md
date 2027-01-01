# Siege engines, carts, and the front of a piece

## Engines
- What an engine is: a piece whose model has a thrower in `src/lib/movingParts.generated.json`. Ask `engineOf(type)` in `src/game/data/engines.ts` (its front, whether it rolls, its throwers, its crew). No other list says so.
- `src/lib/movingParts.ts` takes a model apart as it loads (`takeApart`). Each moving part becomes a group whose origin lies on its axis. What moves, and about which axis, comes from the original's files. How far it goes is set or worked out by the game (`src/game/data/engines.ts`, `src/game/engines.ts`, `MovingPieces.tsx`).
- The rules are `src/game/engines.ts`. `bring(e, aim, pace, dt)` turns an engine and says whether it points there; the aim is a spot, not an angle. `loose(e, aim)` gives a shot and `flyOn(shot)` moves it by the game's clock. An arm that stands to one side is turned past its aim, so that it throws straight; two arms throw in turn.
- Whoever calls `bring` on an engine keeps it. Left alone for 150 ms, it goes back to how it stood.
- Who works them: the player (`crew.ts`, and `crewEngine` in `playerPhysics/locomotion.ts`), the homestead's own (`emplacements.ts`), hired crews at a stronghold (`strongholdSiege.ts`), Siege Engineers (`foesEngines.ts`, `enemyAi/siegeEngine.ts`), Cedric's war party (`components/world/CedricSiege.tsx`). Firing, reloading and bursts are in `siege.ts`. What a hired crew looses (`byHire`) spares the player's rams, and nothing else (David, December 31, 2026). An engine that a crew of foes has set up stands on its own (`src/game/setUpEngines.ts`): it is solid, and stays when its man falls.
- Drawn by `components/world/Engine.tsx` and `components/combat/EngineShots.tsx`.

## Fronts
- `src/game/data/fronts.ts` is the only place to ask which way a piece looks: `frontOf`, `turnToLook(type, look)`, `lookOf(type, turn)`, `halvesOf(type)` (half its length and breadth along the front). The arrow in the build view, carts, engines and siege camps all go by it.

## Carts
- `src/game/carts.ts` (`cartState`, `cartLivePos`, `goesAlong(id)`): where a cart is stored is where it stood when it was taken up. It is moved in `src/game/playerPhysics/locomotion.ts` (`carryCarts`).
- In the catalog: `pushable {name, rams?, atCorner?}` for what one pushes (`atCorner`: too tall to look over, so pushed at its rear right corner), `hitches` for what is drawn behind.

## Rams
- What a ram strikes is the first piece before its front, wherever along that it is run into: `ramMeets` in `src/game/ramming.ts`, asked with where the ram begins, which way it points and how long it is. The player's and the raiders' go by it alike (`ramCheck` in `siege.ts`).
- The raiders' (`src/game/raiderRam.ts`) makes for the shut gate that bars the way into the most ground, not for a garden door that one can walk round, and stands before whatever it is run into for as long as that stands.

## Tests
`src/testing/models.ts` has stand-in models that move as the real ones do, `src/testing/siege.ts` has `shotAt` and `comeDown`. A siege run by hand calls `stepShots()` at each small step.
