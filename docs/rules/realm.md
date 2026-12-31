# The realm

One map with everything on it: the homestead in the middle, the original's eight worlds round it, our own places between them, open country everywhere else, and the sea as its edge. One walks and rides from each to the next, and nothing is loaded on the way. Behind doors of their own, and on no spot of this map, are the Crypt, the arena, the rooms of houses and Richard's six challenge grounds. `src/game/realm/` has all of it as leaves (numbers in, numbers out), `src/components/realm/` draws it.

## Where one is

- **`destination` (null: at home) is the place the player is in, and follows from where they stand.** `stepRealm` (`realm/walk.ts`) asks in every frame, `comeTo` in the store changes it, and nobody is put anywhere by that. The open country is the homestead's (`null`). `inRealm(place)` says whether one walks out of it, or leaves by a door.
- **Each place has a square of the map to itself** (`LOTS` in `realm/plan.ts`), and no two of them touch. (Those that the open country goes on into, the wild places, have more to them: [own-places.md](own-places.md).) A new place gets a square there, a road to a gate at its edge (`lines.data.ts`), two signposts, before it and where one arrives (by themselves), a pin on the travel map (`SPOTS`), and its land in `components/realm/Lands.tsx`. The Ember Isle alone has no gate and no signpost: one gets there by the ferry.
- **The eight worlds are turned by quarters** so that the pass through their mountains looks home. So no coordinate of theirs is written down anywhere: `placeAt`, `onMapOf` and `turnOf` say where a thing of theirs is and how it stands.
- **Whoever goes over an edge takes along what is with them.** What has to know of it says so with `onCrossing` (`realm/crossing.ts`): the horse, Tam, a prisoner on the rope. The cart is `comeTo`'s. Foes do not follow.
- Old saves are carried over (`worldsJoinedIntoOneRealm`, save version 9). A world that is moved or turned once more needs a new step there, with numbers of its own.

## The ground

- `homeGroundY(x, z)` is the height at any spot of the realm, whichever place that is in. It asks the land of the place if it is laid, and else the country. `groundYIn(place, x, z)` stays right for whatever belongs to a place.
- **The open country is worked out, not loaded** (`realm/country.ts`): hills, the river in its dale, roads made level, beaches. It is at height 0 at the edge of every square, and so is the land there. It is level triangles 4 m wide, and people stand on just those. Worked out are pieces of 256 m, each when it is first asked about (about 3 ms).
- **The shores, the river and the roads are lines** in `lines.data.ts`. Whoever moves one moves the bridge, the fords, the gates of the challenge grounds and the signposts with it; most of those follow by themselves, and `walk.test.ts` goes over the bridge.
- Water lies at one level everywhere (`WATER`). Nobody wades deeper than `WADE`. A bridge is a thing like any other (`COUNTRYSIDE` in `scenery.ts`), and whoever stands on one stands on no water.
- From the edge of a world a trail leads over its pass to where one arrives there (`realm/trails.ts`). Nobody has drawn it: it is looked for on the land once that is laid. Trails and roads are one ribbon (`roadOf` in `realm/mesh.ts`) with no edge: its fourth color thins it out into the grass at its sides, and at its end where it meets a paved road, and it goes over folds in the ground.

## What is drawn, and what is alive

- The lands of all places are always there. They come one after the other in the first seconds, the player's own first (`Lands.tsx`): until one is there its square is a level field, and nobody gets in. A land whose file is missing stays a field, and the rest of the game goes on.
- **What stands in a place is drawn from some 300 m before its edge on** (`usePlacesAbout`), and at home from 850 m. **Who lives there, and what goes on there, is there only with the player.** So a component that draws things asks `usePlacesAbout()`, and one that moves people asks `destination`.
- The country is drawn in tiles, finer near the player (`Country.tsx`), with trees near by and dark cones far off. All of it is made a few milliseconds in each picture and never at once: nothing here may take longer than that.
- No light comes or goes with a place: the material of everything would be written anew.

## Traveling

- `src/game/travel/`. One rides to a place one has been to from anywhere, on a horse of one's own near by (at home, one out of the stable), or takes the merchant's cart at a signpost for a few coins. **Where one has never been one has to go oneself**; the travel map shows the way there (`bound.ts`, which `goal.ts` asks). Nothing else takes the player from place to place: no key in a place leads home, but the one that gives up a siege.
- `wayTo` is the whole way by road and trail, and everything goes by its length: how long it takes, what the cart costs, where on it a rider is stopped.
- A journey (`journey.ts`) is seen for a moment as it is ridden, goes dark, and lets all the hours of it go by at once. It never makes the player wait for the length of the way. Whoever wants less movement on the screen sees only the dark. `setOut` puts them down on the road (`putDown`), and whoever goes with them on their own feet hears of it by `onArrival` (`realm/crossing.ts`), for no edge need lie between.
- Robbers stop a rider seldom, by the same reckoning as on foot (`tension`), out in the open country, and less often where guards ride along: those with a horse and the order to follow. The rest of the way is another journey.
- `travelTo` in the store puts somebody straight into a place. It is for what a story does, and for the last step of a journey; no button calls it from afar.

## What stands out there

- Trees (`realm/woods.ts`) stand where chance and the lie of the land have them, always the same ones, and keep off roads, water, shores and places. Where something is set out, `CLEARINGS` keeps them away. They cannot be felled.
- Travelers and robbers use these roads as they use those at home (`encounters/ways.ts`).
- Richard's challenge grounds have gates by the road to his Tourney Grounds (`realm/challengeGates.ts`). Whoever goes in by one comes out by it, so does whoever has come there by the travel map.
