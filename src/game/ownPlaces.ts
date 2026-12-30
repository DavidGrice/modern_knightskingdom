// What is solid in the places the game has laid itself (OWN_DESTINATIONS in data/worlds.ts, and the arena): their bricks, and
// the trees that grow round them. Their ground is what components/places/ lays (ground.ts), and what is set down among the bricks is
// scenery.ts's. For game/solids.ts, which has it for everybody.
import { UNIT, WORLD_SCALE } from '@/lib/scale';
import { memoEach, memoLast } from '@/lib/memo';
import { buildsOf, GATE_AT, TOWERS, WALLS } from './brickwork/arena';
import { solidsOf } from './brickwork/solid';
import { buildShape, shapeOf, type Shape } from './data/shapes';
import { WORLD_DESTINATION_BY_ID } from './data/worlds';
import { WOODS as DEEP_WOODS } from './deeps/land';
import { deeps } from './deeps/plan';
import { rockAndWorks } from './deeps/solids';
import { WOODS as QUEENS_WOODS } from './gardens/land';
import { mazeOf } from './gardens/maze';
import { gardens, hedges } from './gardens/plan';
import { mazeDay, sunk } from './gardens/today';
import { isBeneath } from './ground';
import { solidAt, type Round, type Solid } from './solidGeometry';
import type { PlacesMemory } from './types';

const NONE: readonly never[] = [];
const at = (id: string) => WORLD_DESTINATION_BY_ID[id].origin;

/** the Gardens but for their maze, and the Deeps, for all who want them: it takes a moment to lay them */
export const theGardens = memoLast(gardens), theDeeps = memoLast(deeps);

/** (each is laid when somebody comes there for the first time) */
const walls = memoLast(() => solidsOf(theGardens(), at('queens-gardens')));
const maze = memoLast((day: number) => {
  const [stand, sink] = Object.values(hedges(mazeOf(day))).map((bricks) => solidsOf(bricks, at('queens-gardens')));
  return { stand, sink };
});
const inTheGardens = memoLast((...parts: (readonly Solid[])[]): readonly Solid[] => parts.flat());
const inTheDeeps = memoLast(() => rockAndWorks(theDeeps(), at('jewel-deeps')));
/** (what goes round the arena is the same in each of its rings but for the colours) */
const roundTheArena = memoLast((): readonly Solid[] => {
  const middle = at('arena'), { walls: ways, tower } = buildsOf('earth');
  const set = (shape: Shape, spots: readonly { x: number; z: number; yaw: number }[]) => (
    spots.map(({ x, z, yaw }) => solidAt(shape, { x: middle.x + x, z: middle.z + z, turn: yaw }))
  );
  return [...ways.flatMap((build, way) => set(buildShape(build), WALLS[way])), ...set(buildShape(tower), TOWERS), ...set(shapeOf('gatehouse', false), [GATE_AT])];
});

/** what is laid of bricks in `place`, on a day of the game, for whoever has done so much there */
export function bricksSolidIn(place: string | null, day: number, done: PlacesMemory): readonly Solid[] {
  if (place === 'jewel-deeps') return inTheDeeps();
  if (place === 'arena') return roundTheArena();
  if (place !== 'queens-gardens') return NONE;
  const { stand, sink } = maze(mazeDay(day));
  return inTheGardens(walls(), stand, sunk(done, day) < 1 ? sink : NONE);
}

/** how thick a tree is, for one as large as the homestead's are (metres: solids.ts's) */
const TRUNK = 0.55;
const trunks = memoEach((place: string): readonly Round[] => {
  const woods = { 'queens-gardens': QUEENS_WOODS, 'jewel-deeps': DEEP_WOODS }[place], { x, z } = at(place);
  return woods ? [...woods.tall, ...woods.low].map((tree) => ({ x: x + tree.x, z: z + tree.z, r: TRUNK * tree.scale * UNIT / WORLD_SCALE })) : NONE;
});
/** the trees of `place`; none for whoever is under the hill that they stand on */
export const woodsIn = (place: string | null): readonly Round[] => (
  (place !== 'queens-gardens' && place !== 'jewel-deeps') || isBeneath() ? NONE : trunks(place)
);
