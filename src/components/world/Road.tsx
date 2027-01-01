'use client';
// L71 · The road, laid from the game's own road plates.
//
// K59 threw these four pieces away on the strength of a green-percentage
// sample and replaced them with an invented ribbon. That sample was counting
// the GRASS SURROUND of each tile. They are road prints on a green baseplate,
// which is exactly what a LEGO road tile is, and the grok manifest names them
// as one family: four 256x256x1.6mm plates, 12.8m square at the family's
// k=0.05, differing only in what is printed on them.
//
//   l4109610 / spr162 — T-junction   (through road plus one branch)
//   l4109611 / spr163 — corner       (a quarter turn)
//   l4109612 / spr164 — straight     (a through road)
//   l4109613 / spr165 — crossroad    (all four ways)
//
// So the road is a TILE LAYOUT, not a mesh: name the cells the road runs
// through, and each cell works out which of the four pieces it is and which
// way it faces from the neighbours it has. Which is how the set works.
//
// What is green on them is not drawn, and the grass is seen there instead (RoadPlates.tsx).
import { ROAD_TILE, routeCells, N, E, So, W } from '@/game/data/road';
import { GRID_UNIT, UNIT } from '@/lib/scale';
import RoadPlates, { type RoadPlate } from './RoadPlates';

const cells = routeCells(), laid = new Set(cells.map(([x, z]) => `${x},${z}`));
/** each with the ways the road leaves it by */
const PLATES: readonly RoadPlate[] = cells.map(([x, z]) => ({
  x: x * ROAD_TILE, z: z * ROAD_TILE,
  mask: ([[0, -1, N], [1, 0, E], [0, 1, So], [-1, 0, W]] as const).reduce((mask, [i, k, side]) => mask | (laid.has(`${x + i},${z + k}`) ? side : 0), 0),
}));

/** (Laid on the building grid, they are as large as its pieces: lib/scale.ts. The ground is level all along it.) */
export default function Road() { return <RoadPlates of={PLATES} scale={GRID_UNIT / UNIT} />; }
