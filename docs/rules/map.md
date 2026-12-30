# The map

General rules: [interface.md](interface.md) and [hud.md](hud.md).

There is one land and there are nine painters, and neither knows the other. `src/game/atlas/` says what a place is like from above. `src/lib/land.ts` is the form in which that is told. Each style paints it in its own way (`src/skins/<style>/map.ts`), and `components/hud/map/` sets it on the screen. So the atlas has no colors, a style knows nothing of the game, and only components ask the atlas.

## What the land is

- `mapHere(state, reach)` gives the land where the player is and how far one sees on it. Everything is in meters and in world coordinates, x to the east and z to the south. It is the same object as long as nothing on it has changed: the map is painted again only for another one, so nothing belongs on it that changes by itself.
- A room and the arena are shown whole, whichever reach is chosen: then the map has a `middle` of its own, and the player walks about on it. At home the farther reach shows all of the homestead from its middle.
- **The ground comes first, then what lies on it.** A land has its ground (`grid`, or `beyond` where there is none) and patches on that, the later over the earlier. A painted floor on snow is a patch, and so is a moat dug into a meadow. `layers()` of a piece tells them in that order, and `kindAt` agrees with it everywhere.
- Nothing is drawn for the map by hand. The ground of a landscape is read off its own model once, on arrival (`surveyHome`, `surveyVisited` in `ground.ts`), a road off its plates, a place laid of bricks off its bricks, a room off `INTERIORS`. What is built comes from the store, what is set out from `sceneryIn`. So a new world, place or room is on the map by itself. Past the end of a landscape the map goes on with what lies at the corners of it.
- Where one floor lies over another, the map has the one the player is on: the hill with its quarry, or the mine under it (`isBeneath`, `isTwofold`).
- **A new piece of the catalog** gets a row in `PIECE_SEEN` (`atlas/pieces.ts`): what one takes it for from above, or null if it is too small to be seen. A test names the piece that has none.
- **A new name of a place** has to fit on the plate beside the map, in two lines of at most eleven letters (`inLines`). `atlas/names.test.ts` asks all of them.
- **A new kind of land or of building** (`LAND_KINDS`, `BUILT_KINDS`) has to be painted by all eight styles and by the plain map. `skins/maps.test.ts` names every style in which it looks like something else. What looks alike on purpose stands there in the table `ALIKE`.
- `pieceOf(land, box, near)` lays out a grid as large as its box, and what is there `near` that box. Never ask it for many kilometers.

## Who and what is marked

- `marksHere` (`atlas/marks.ts`) says which marks there are, the later over the earlier. A mark is a sign, a place or a person of note on a pin, or something to be gathered. If it has a `bead` it is told on the ring as soon as it is past the map's edge.
- **What nobody has found yet is on no map.** An outlaws' camp is there only once it has been found (`isHidden` in `hideouts.ts`; what is set out there says `hides` in `scenery.ts`), and a foe in it as soon as the player sees him. From inside the hill only those are marked who are in there as well.
- Where the player is to go comes from `src/game/goal.ts`, for the map and for the card that says what there is to do. Teach it there, and both know.
- Signs and beads are told from each other by their shape, never by color alone.

## How it is painted

- The land is painted in squares of 64 m at the most (`hud/map/squares.ts`), each once and off the screen, and again only where something has changed. A few milliseconds of each picture go into it until all of it is there. A square that has changed stays as it was until it is painted anew, so the map never has a gap. The last three maps are kept for whoever comes back.
- Every square is painted by itself. Whatever is there by chance has to come from the place it is at (`strewn`, `chance`), or it ends at a square's edge. For the same reason nothing a painter draws may reach farther past where it stands than eight fine lines or four meters, whichever is more (`cut`): the next square is told of nothing that is farther off. No light falls from one side only, for the land turns with the player. What is to stand upright goes into `stands`.
- `laid(piece, scale)` hands a painter one layer after the other, with the shape to fill and the edge to draw. The edge of a kind is that of all its patches together, so there is none across a doorway or where two pieces of a moat meet. Lines that belong to the ground alone (height lines, the chart's grid, the rim of rock) are drawn before the first patch: `over` says when that comes.
- A painter that lays cells (panes, studs, tiles) takes them from `eachCell`, which never loses a hedge, a wall or a brook that is narrower than a cell.
- Someone has to find the way through a quarry or a mine: rock is told from what one walks on by a line round it or by colors that are far apart.
- What stands up is set up anew at every look, so there may not be too much of it: one tree for each few meters (`fewerTrees`), and hills only where the ground really rises (`hills`). `skins/maps.test.ts` counts them in a dense wood.
- The land is painted in meters, with the finest line `thin` wide. Everything else is in points, of which the map's edge is 100 from its middle and the ring's edge 134 (`MapStyle` in `skins/skin.ts`).
- With stronger contrast every style has the same plain map in its own two colors and letters (`skins/plainMap.ts`).
- To look at a painter: `/kit?style=brick` shows the instrument over a valley that has one of everything (`ui/kit/valley.ts`).

## The instrument

- `Dial` paints whatever its `view` says, and only when a part of that is another one. It has just as many dots as the screen has under it, which only the browser can tell (`device-pixel-content-box`): one more or less, and every line is smeared. `RoundMap` looks up what is marked ten times a second, and where the player is and which way they look at every picture.
- The sun or the moon on the ring stands where it stands in the sky (`hourInTheSky` in `env.ts`). Under a roof there is none.
- On a phone the marks and letters are larger than the rest (`LEAST` in `Dial.tsx`).
