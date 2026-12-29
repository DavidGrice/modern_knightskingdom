// What is solid in the places the game has laid itself (OWN_DESTINATIONS in data/worlds.ts): their bricks, and the trees that
// grow round them. Their ground is what components/places/ lays (ground.ts), and what is set down among the bricks is
// scenery.ts's. For game/solids.ts, which has it for everybody.
import { UNIT, WORLD_SCALE } from '@/lib/scale';
import { memoEach, memoLast } from '@/lib/memo';
import { solidsOf } from './brickwork/solid';
import { WORLD_DESTINATION_BY_ID } from './data/worlds';
import { WOODS as DEEP_WOODS } from './deeps/land';
import { deeps } from './deeps/plan';
import { rockAndWorks } from './deeps/solids';
import { WOODS as QUEENS_WOODS } from './gardens/land';
import { mazeOf } from './gardens/maze';
import { gardens, hedges } from './gardens/plan';
import { isBeneath } from './ground';
import type { Round, Solid } from './solidGeometry';

const NONE: readonly never[] = [];
const at = (id: string) => WORLD_DESTINATION_BY_ID[id].origin;

/** the Gardens but for their maze, and the Deeps, for all who want them: it takes a moment to lay them */
export const theGardens = memoLast(gardens), theDeeps = memoLast(deeps);

/** (each is laid when somebody comes there for the first time) */
const walls = memoLast(() => solidsOf(theGardens(), at('queens-gardens')));
const maze = memoLast((day: number) => { const { stand, sink } = hedges(mazeOf(day)); return solidsOf([...stand, ...sink], at('queens-gardens')); });
const inTheGardens = memoLast((...parts: (readonly Solid[])[]): readonly Solid[] => parts.flat());
const inTheDeeps = memoLast(() => rockAndWorks(theDeeps(), at('jewel-deeps')));

/** what is laid of bricks in `place`, on a day of the game */
export const bricksSolidIn = (place: string | null, day: number): readonly Solid[] => (
  place === 'queens-gardens' ? inTheGardens(walls(), maze(day)) : place === 'jewel-deeps' ? inTheDeeps() : NONE
);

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
