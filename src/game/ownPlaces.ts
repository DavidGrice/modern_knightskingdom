// What is solid in the places the game has laid itself (OWN_DESTINATIONS in data/worlds.ts, Richard's challenge grounds, and the
// arena): their bricks, and the trees that grow round them. Their ground is what components/places/ lays (ground.ts), and what is set down among the bricks is
// scenery.ts's. For game/solids.ts, which has it for everybody.
import { UNIT, WORLD_SCALE } from '@/lib/scale';
import { memoEach, memoLast } from '@/lib/memo';
import { buildsOf, GATE_AT, TOWERS, WALLS } from './brickwork/arena';
import { solidsOf } from './brickwork/solid';
import { grovesOf } from './challengeGrounds/land';
import { PLATFORM, PLATFORM_GROUND } from './challengeGrounds/plan';
import { platform } from './challengeGrounds/platform';
import type { ModelFile } from './data/modelSizes';
import { buildShape, modelShape, shapeOf, type Shape } from './data/shapes';
import { isChallengeGround, isOwnPlace, WORLD_DESTINATION_BY_ID } from './data/worlds';
import { WOODS as DEEP_WOODS } from './deeps/land';
import { deeps } from './deeps/plan';
import { rockAndWorks } from './deeps/solids';
import { WOODS as QUEENS_WOODS } from './gardens/land';
import { mazeOf } from './gardens/maze';
import { gardens, hedges } from './gardens/plan';
import { mazeDay, sunk } from './gardens/today';
import { isBeneath } from './ground';
import { playerState } from './playerState';
import type { RealmPlace } from './realm/plan';
import { treesNear } from './realm/woods';
import { solidAt, type Round, type Solid } from './solidGeometry';
import { bricksOf, giantsOf, treesOf } from './wilds/laid';
import { wildPlace } from './wilds';
import type { ClaimedPlot, PlacesMemory } from './types';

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
/** (it is some paces off the middle of its ground) */
const thePlatform = memoLast(() => { const { x, z } = at(PLATFORM_GROUND); return solidsOf(platform(), { x: x + PLATFORM.x, z: z + PLATFORM.z }, -Infinity); });
/** (what goes round the arena is the same in each of its rings but for the colours) */
const roundTheArena = memoLast((): readonly Solid[] => {
  const middle = at('arena'), { walls: ways, tower } = buildsOf('earth');
  const set = (shape: Shape, spots: readonly { x: number; z: number; yaw: number }[]) => (
    spots.map(({ x, z, yaw }) => solidAt(shape, { x: middle.x + x, z: middle.z + z, turn: yaw }))
  );
  return [...ways.flatMap((build, way) => set(buildShape(build), WALLS[way])), ...set(buildShape(tower), TOWERS), ...set(shapeOf('gatehouse', false), [GATE_AT])];
});

/** A wild place: what people have laid there, all of it solid however low it is, for its ground is at any height, and what giants have */
const inTheWild = memoEach((place: string): readonly Solid[] => {
  const id = place as RealmPlace, { x, z } = at(place), shapes = memoEach((key: string) => { const [what, scale] = key.split(' '); return modelShape(what as ModelFile, UNIT * Number(scale)); });
  return [
    ...solidsOf(bricksOf(id), { x, z }, -Infinity),
    ...giantsOf(id).filter(({ leaves }) => !leaves).map((one) => solidAt(shapes(`${one.what} ${one.scale}`), { x: x + one.x, y: one.y, z: z + one.z, turn: one.yaw })),
  ];
});

/** what is laid of bricks in `place`, on a day of the game, for whoever has done so much there */
export function bricksSolidIn(place: string | null, day: number, done: PlacesMemory): readonly Solid[] {
  if (place === 'jewel-deeps') return inTheDeeps();
  if (place === 'arena') return roundTheArena();
  if (place === PLATFORM_GROUND) return thePlatform();
  if (place && wildPlace(place)) return inTheWild(place);
  if (place !== 'queens-gardens') return NONE;
  const { stand, sink } = maze(mazeDay(day));
  return inTheGardens(walls(), stand, sunk(done, day) < 1 ? sink : NONE);
}

/** how thick a tree is, for one as large as the homestead's are (metres: solids.ts's) */
const TRUNK = 0.55;
const trunksOf = (place: string, { tall, low }: { [size in 'tall' | 'low']: readonly { x: number; z: number; scale: number }[] }): readonly Round[] => {
  const { x, z } = at(place);
  return [...tall, ...low].map((tree) => ({ x: x + tree.x, z: z + tree.z, r: TRUNK * tree.scale * UNIT / WORLD_SCALE }));
};
const trunks = memoEach((place: string): readonly Round[] => {
  const woods = wildPlace(place) ? treesOf(place as RealmPlace) : { 'queens-gardens': QUEENS_WOODS, 'jewel-deeps': DEEP_WOODS }[place];
  return woods ? trunksOf(place, woods) : NONE;
});
/** (those on the hills round a challenge ground are out of everybody's reach) */
const groves = memoEach((ground: string) => memoLast((woods: ReturnType<typeof grovesOf>) => trunksOf(ground, woods)));
/** The woods of the open country go on for miles: here are those trees that stand within so far of the player, gathered anew after
 *  so many metres, for nobody else is about where they are not. */
const NEAR = 110, MOVED = 48;
const aboutThePlayer = memoLast((i: number, j: number): readonly Round[] => (
  treesNear(i * MOVED, j * MOVED, NEAR).map(({ x, z, scale }) => ({ x, z, r: TRUNK * scale * UNIT / WORLD_SCALE }))
));
/** The trees of `place` (null: of the open country and home), where the player may have claimed a `plot`; none for whoever is under the hill that they stand on */
export function woodsIn(place: string | null, plot?: ClaimedPlot): readonly Round[] {
  if (place === null) return aboutThePlayer(Math.round(playerState.x / MOVED), Math.round(playerState.z / MOVED));
  if (isChallengeGround(place)) return groves(place)(grovesOf(place, plot));
  return !isOwnPlace(place) || isBeneath() ? NONE : trunks(place);
}
