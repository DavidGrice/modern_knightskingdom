# The map

General rules: [interface.md](interface.md) and [hud.md](hud.md).

There is one land and there are nine painters, and neither knows the other. `src/game/atlas/` says what a place is like from above. `src/lib/land.ts` is the form in which that is told. Each style paints it in its own way (`src/skins/<style>/map.ts`), and `components/hud/map/` sets it on the screen: in a round instrument while one plays, and in a window of its own that shows all of it (key M). So the atlas has no colors, a style knows nothing of the game, and only components ask the atlas.

## What the land is

- `mapHere(state, reach)` gives the land where the player is and how far one sees on it. Everything is in meters and in world coordinates, x to the east and z to the south. It is the same object as long as nothing on it has changed: the map is painted again only for another one, so nothing belongs on it that changes by itself.
- A room and the arena are shown whole, whichever reach is chosen: then the map has a `middle` of its own, and the player walks about on it. At home the farther reach shows all of the homestead from its middle. Out in the open country the map has what lies some 300 m round the player (`atlas/country.ts`), which is made anew every 160 m, and the large map shows just that.
- **The ground comes first, then what lies on it.** A land has its ground (`grid`, or `beyond` where there is none) and patches on that, the later over the earlier. A painted floor on snow is a patch, and so is a moat dug into a meadow. `layers()` of a piece tells them in that order, and `kindAt` agrees with it everywhere.
- Nothing is drawn for the map by hand. The ground of a landscape is read off its own model once, on arrival (`surveyHome`, `surveyVisited` in `ground.ts`), a road off its plates, a place laid of bricks off its bricks, a room off `INTERIORS`. What is built comes from the store, what is set out from `sceneryIn`. So a new world, place or room is on the map by itself. Past the end of a landscape the map goes on with what lies at the corners of it.
- Where one floor lies over another, the map has the one the player is on: the hill with its quarry, or the mine under it (`isBeneath`, `isTwofold`).
- **A new piece of the catalog** gets a row in `PIECE_SEEN` (`atlas/pieces.ts`): what one takes it for from above, or null if it is too small to be seen. A test names the piece that has none.
- **A new name of a place** has to fit on the plate beside the round map, in two lines of at most eleven letters (`inLines`). `atlas/names.test.ts` asks all of them.
- **A new kind of land or of building** (`LAND_KINDS`, `BUILT_KINDS`) has to be painted by all eight styles and by the plain map. `skins/maps.test.ts` names every style in which it looks like something else. What looks alike on purpose stands there in the table `ALIKE`.
- `pieceOf(land, box, near)` lays out a grid as large as its box, and what is there `near` that box. Never ask it for many kilometers.

## Who and what is marked

- `marksHere` (`atlas/marks.ts`) says which marks there are, the later over the earlier. A mark is a sign, a place or a person of note on a pin, or something to be gathered. If it has a `bead` it is told on the ring as soon as it is past the map's edge.
- **What nobody has found yet is on no map.** An outlaws' camp is there only once it has been found (`isHidden` in `hideouts.ts`; what is set out there says `hides` in `scenery.ts`), and a foe in it as soon as the player sees him. From inside the hill only those are marked who are in there as well.
- Where the player is to go comes from `src/game/goal.ts`, for the map and for the card that says what there is to do. Teach it there, and both know.
- Signs and beads are told from each other by their shape, never by color alone.

## How it is painted

- Both maps paint the land in squares of 64 m at the most (`hud/map/squares.ts`), each once and off the screen, and again only where something has changed. A few milliseconds of each picture go into it until all of it is there. A square that has changed stays as it was until it is painted anew, so the map never has a gap. The last three maps are kept for whoever comes back. A sign is painted once, too, and then copied to where it belongs (`stamps.ts`).
- Every square is painted by itself. Whatever is there by chance has to come from the place it is at (`strewn`, `chance`), or it ends at a square's edge. For the same reason nothing a painter draws may reach farther past where it stands than eight fine lines or four meters, whichever is more (`cut`): the next square is told of nothing that is farther off. No light falls from one side only, for the land turns with the player. What is to stand upright goes into `stands`.
- `laid(piece, scale)` hands a painter one layer after the other, with the shape to fill and the edge to draw. The edge of a kind is that of all its patches together, so there is none across a doorway or where two pieces of a moat meet. Lines that belong to the ground alone (height lines, the chart's grid, the rim of rock) are drawn before the first patch: `over` says when that comes.
- A painter that lays cells (panes, studs, tiles) takes them from `eachCell`, which never loses a hedge, a wall or a brook that is narrower than a cell.
- Someone has to find the way through a quarry or a mine: rock is told from what one walks on by a line round it or by colors that are far apart.
- What stands up is set up anew at every look, so there may not be too much of it: one tree for each few meters (`fewerTrees`), and hills only where the ground really rises (`hills`). `skins/maps.test.ts` counts them in a dense wood.
- The land is painted in meters, with the finest line `thin` wide. Everything else is in points, of which the map's edge is 100 from its middle and the ring's edge 134 (`MapStyle` in `skins/skin.ts`).
- With stronger contrast every style has the same plain map in its own two colors and letters (`skins/plainMap.ts`).
- To look at a painter: `/kit?style=brick` shows the instrument over a valley that has one of everything (`ui/kit/valley.ts`).

## The round instrument

- `Dial` paints whatever its `view` says, and only when a part of that is another one. It has just as many dots as the screen has under it, which only the browser can tell (`device-pixel-content-box`): one more or less, and every line is smeared. `RoundMap` looks up what is marked ten times a second, and where the player is and which way they look at every picture.
- The sun or the moon on the ring stands where it stands in the sky (`hourInTheSky` in `env.ts`). Under a roof there is none.
- On a phone the marks and letters are larger than the rest (`LEAST` in `Dial.tsx`).

## The travel map

- `components/hud/travel/realm.ts` is the realm as a land like any other, so each style paints it with its own painter (`RealmChart.tsx`). The places, the roads, the river and the shore lie where they are (`onChart`), a little flattened from north to south; the six challenge grounds stand on either side of the road to the Tourney Grounds, farther from it than their gates are, so that a finger finds each, and only the arena stands where there was room. A new place that one can travel to gets a row in `SPOTS`; `TravelWindow.test.ts` says so when one is missing, or lies too near to another or on a name.
- A pin only shows its place. One travels by the button beside the map: what it says, and whether it does anything, is `offerTo`'s (`game/travel/setOut.ts`, and [realm.md](realm.md), Traveling). The large map has a button that opens this one.

## The large map

- What is on it comes from `chartHere` (`atlas/chart.ts`): all of the land, the marks, the names, and where the player is. Each part stays the very same object while it says the same, so one can ask ten times a second and only what is another is painted anew. In a room it is the land that the house stands on. While the player is on the way to another place it stays as it was.
- The six challenge grounds have no landscape to read: `atlas/challengeGrounds.ts` tells the map what the plan of each says.
- **What has a name** is said by `atlas/names.ts`, what matters most first (`NAMED`): castles, places, people of note, stretches of land, and at last the houses, which are named only from close by. Whoever or whatever is on a pin has the name on its mark (`called`). A name is only worth its room if it tells something: no tower of a wall has one, and no hut that nobody lives in (`isWorthNaming`). What nobody has found yet has none either.
- Where one looks is told by two files without React: `look.ts` has the rules (the steps, the edges of the land, what stays where it is when one steps nearer), `gaze.ts` what becomes of them from one picture to the next. **At rest it is always at one of its steps**, which are scales in which the squares are whole: then each square is copied dot for dot. In between it is drawn larger or smaller for a moment.
- Names are words on the page, not in the picture, so that a style's own letters are sharp and a screen reader finds them. `tags.ts` finds each its place: beside what it names, on no pin and on no other name, or else nowhere until one looks from nearer. One that has a place keeps it as long as it can.
- One can look past the edge of the land by a quarter of the sheet (`PAST` in `look.ts`): what lies in a corner would never come out from under the legend otherwise.
- What a hand does is in `hud/shared/useGrasp.ts`, what keys and a gamepad do in `useSteering.ts`. Neither knows of maps: they are for anything flat that goes on past its edges.
- Over the map lie the kit's `.ui-cartouche` (what the place is called, and the date), `.ui-legend` (the signs that are on it just now, each painted as on the map, and a line of so many meters) and the buttons (`map.css`). In a small window the legend is behind a button. Name and legend stand one below the other in `.map-told`, and the legend scrolls where there is no room for all of it.
- To look at it in a style: the gallery (`/kit?style=brick`) has it with everything there is over the same valley.
