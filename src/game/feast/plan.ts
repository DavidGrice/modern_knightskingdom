// What is set out for a feast, and where: the tables to the left and to the right of the fire as the player sees it, tents behind
// it, flags before them. Each thing goes where there is room for it and for somebody to walk all round it, so that nothing is ever
// shut away by it; and what finds no such spot is left out. There is a feast even in a yard where nothing fits.
import { UNIT } from '@/lib/scale';
import { FESTIVE, MADE, MODELS, pennantOn, type SetDown } from '../data/dressing';
import { sizeFor } from '../data/buildables';
import { ROAD_HALF_WIDTH } from '../data/road';
import { POND } from '../data/world';
import { defenderState } from '../defenders';
import { acrossAny, away, level } from '../encounters/spots';
import { fromAnyWay } from '../encounters/ways';
import { placesRound } from '../fireside';
import { groundYIn } from '../ground';
import { AGENT_RADIUS, CELL } from '../nav/grid';
import { findPath } from '../navgrid';
import { npcMobs } from '../npcMobs';
import { STEP_UP } from '../playerPhysics/body';
import { playerState } from '../playerState';
import { horses } from '../riding';
import type { Setting } from '../scenery';
import { seatsRound } from '../seats';
import { roomFor, topUnder, type Solid } from '../solidGeometry';
import { solidsIn, standingSolids } from '../solids';
import type { GameState } from '../store/gameStore';
import { isBuilt, isHome, type PlacedBuilding } from '../types';
import { villagerAt } from '../villagerMobs';
import { waterAt } from '../waterworks';
import type { Place } from './now';

type Spot = { x: number; z: number };
type Home = Pick<GameState, 'buildings' | 'nodes' | 'villagers'>;

/** a thing that is wanted: how far it reaches round its middle, how far round the fire from where the player stands and how far
 *  from it, how far it may stray from that, and which of its sides looks at the fire, by quarter turns from its front */
interface Wanted { of: readonly SetDown[]; reach: number; round: number; far: readonly [number, number]; strays: number; turn: number }

const half = ([wide, , deep]: readonly [number, number, number]): number => Math.hypot(wide, deep) / 2;
const QUARTER = Math.PI / 2, { red: RED, blue: BLUE } = FESTIVE;
const table = (round: number): Wanted => ({ of: [{ what: 'longTable', x: 0, z: 0 }], reach: half(MADE.longTable), round, far: [4.6, 9.5], strays: Math.PI, turn: 1 });
const flag = (round: number, colour: string): Wanted => ({ of: pennantOn(0, 0, 0, colour), reach: MADE.flag[0], round, far: [5, 13], strays: Math.abs(round) - 0.7, turn: 0 }); // (not before the player's eyes)
const BARREL = MODELS.barrel.size[0] + 2 * UNIT;
const WANTED: readonly Wanted[] = [
  table(QUARTER), table(-QUARTER),
  { of: [{ what: 'roundTent', x: 0, z: 0 }], reach: half(MADE.roundTent), round: Math.PI - 0.5, far: [6.5, 13], strays: 1.1, turn: 0 },
  { of: [{ what: 'tent', x: 0, z: 0, colour: RED }], reach: half(MADE.tent), round: Math.PI + 0.5, far: [6.5, 13], strays: 1.1, turn: 0 },
  { of: [{ what: 'barrel', x: -BARREL / 2, z: 0 }, { what: 'barrel', x: BARREL / 2, z: 0, yaw: 0.7 }], reach: BARREL, round: Math.PI, far: [4, 13], strays: Math.PI, turn: 0 },
  flag(2.2, BLUE), flag(-2.2, RED),
  ...[0.75, -0.75].map((round): Wanted => ({ of: [{ what: 'torch', x: 0, z: 0 }], reach: half(MADE.torch), round, far: [3.4, 7], strays: 0.8, turn: 0 })),
];

/** So much is free round everything (metres), or people would walk through it: the walkers' grid has a way then between two things
 *  nearly however they stand to its cells. (With half a cell more it always has one, but then no table fits into a small yard.) */
const WALK = 2 * AGENT_RADIUS + 1.5 * CELL;
/** ...and as high as this, for the flags */
const TALL = 3.6;
/** nothing is set down nearer than this to somebody (metres) */
const TOES = 0.6;
/** no more slope than nobody sees under a table (metres) */
const EVEN = 0.12;
/** Nobody goes a long way round from the fire to anything of it, such as through the gate and along the wall to a table that stands
 *  just beyond it: no more than so many times as far as it is, and so many metres. That is looked for on so many cells. */
const ROUND = 1.5, DETOUR = 9, HERE = 1200;
/** as far as anything of it reaches from the fire, with the way round it (metres) */
const FAR = Math.max(...WANTED.map(({ far: [, most], reach }) => most + reach + WALK));
/** the steps in which a spot is looked for: round the fire (radians), and away from it (metres) */
const TURN = Math.PI / 12, OUT = 0.6;

/** everybody who stands about, whom nothing is to be set down on */
const everybody = ({ villagers }: Home): Spot[] => [
  playerState, ...villagers.flatMap((v) => villagerAt(v) ?? []), ...Object.values(defenderState), ...Object.values(npcMobs), ...Object.values(horses),
];

/** whether a spot is as good as next to another, for whoever walks from the one to the other */
export function isNextTo(at: Spot, by: Spot): boolean {
  let far = 0, last = by;
  for (const corner of findPath(by.x, by.z, at.x, at.z, HERE) ?? [{ x: Infinity, z: 0 }]) {
    far += away(corner, last);
    last = corner;
  }
  return far <= away(at, by) * ROUND + DETOUR;
}

/** what is about the fire: all that is solid, what is in nobody's way but still no floor for a table, and who stands there */
interface Yard { solids: readonly Solid[]; beds: readonly (Spot & { reach: number })[]; nodes: readonly Spot[]; people: readonly Spot[] }
function yardRound(fire: Spot, home: Home): Yard {
  const isNear = (one: Spot, reach: number) => away(one, fire) < FAR + reach;
  return {
    solids: solidsIn(null).filter((s) => isNear(s, s.shape.reach)),
    // (a bed of the field and what is only begun stop nobody, but nobody sets a table on them)
    beds: home.buildings.filter((b) => isHome(b) && (!isBuilt(b) || b.type === 'farmplot')).map((b) => ({ x: b.x, z: b.z, reach: Math.max(...sizeFor(b.type, b.rot)) / 2 })),
    nodes: home.nodes.filter((n) => !n.world && !n.respawnAt && isNear(n, 0)),
    people: everybody(home),
  };
}

/** the height of the floor at a spot where a thing could stand that reaches `reach` round its middle; null if there is no room */
function floorAt(at: Spot, reach: number, yard: Yard, set: readonly { at: Spot; reach: number }[]): number | null {
  const { x, z } = at, off = (one: Spot) => Math.hypot(one.x - x, one.z - z), ground = groundYIn(null, x, z);
  if (set.some((one) => off(one.at) < one.reach + reach + WALK) || yard.people.some((one) => off(one) < reach + TOES)) return null;
  if (yard.beds.some((one) => off(one) < reach + one.reach + 0.3) || yard.nodes.some((one) => off(one) < reach + WALK)) return null;
  if (off(POND) < POND.radius + reach + WALK || waterAt(x, z, reach + WALK) || acrossAny(at, reach) || fromAnyWay(null, x, z) < ROAD_HALF_WIDTH + reach || !level(null, at, reach, EVEN)) return null;
  // (squares are quicker than roots, and there may be a thousand things for each of a thousand spots)
  const solids = yard.solids.filter((s) => (s.x - x) ** 2 + (s.z - z) ** 2 < (reach + WALK + s.shape.reach) ** 2);
  // (on a floor that has been laid, or on the ground, but not half on either)
  const floor = (a: number, b: number) => Math.max(ground, topUnder(solids, x + a, z + b, 0, ground + STEP_UP)), low = floor(0, 0);
  if ([[reach, 0], [-reach, 0], [0, reach], [0, -reach]].some(([a, b]) => Math.abs(floor(a, b) - low) > 0.02)) return null;
  return roomFor(solids, standingSolids(null), x, z, { r: reach + WALK, low: low + 0.02, high: low + TALL }) ? low : null;
}

/** All that is set out for a feast by a fire, for a player who looks at it from where he is; `by` is a spot by the fire to which
 *  one can get from the road. */
export function setOut(fire: Spot, by: Spot, home: Home): Setting[] {
  const yard = yardRound(fire, home), from = Math.atan2(playerState.x - fire.x, playerState.z - fire.z), set: { at: Setting; reach: number }[] = [];
  for (const { of, reach, round, far: [near, most], strays, turn } of WANTED) {
    const spots: { at: Spot; stray: number }[] = [];
    for (let aside = 0; aside <= strays; aside += TURN) {
      for (const side of aside ? [aside, -aside] : [0]) {
        for (let far = near; far <= most; far += OUT) {
          const way = from + round + side;
          spots.push({ at: { x: fire.x + Math.sin(way) * far, z: fire.z + Math.cos(way) * far }, stray: aside * near + far - near });
        }
      }
    }
    for (const { at } of spots.sort((a, b) => a.stray - b.stray)) {
      const y = floorAt(at, reach, yard, set);
      if (y === null || !isNextTo(at, by)) continue;
      set.push({ at: { ...at, y, yaw: Math.atan2(fire.x - at.x, fire.z - at.z) - turn * QUARTER, of }, reach });
      break;
    }
  }
  return set.map(({ at }) => at);
}

const isTable = ({ of }: Setting): boolean => of[0].what === 'longTable';

/** The places at a feast whose things stand already, all that one can get to `from` a spot by the fire: the seats at the tables, one
 *  side of each before the other, so that guests and hosts sit across from each other; and then round the fire. */
export function placesAt(fire: PlacedBuilding, from: Spot, set: readonly Setting[]): Place[] {
  const tables = set.filter(isTable).map((by) => ({ by, seats: seatsRound({ x: by.x, y: by.y ?? 0, z: by.z, turn: by.yaw ?? 0 }) }));
  return [
    ...[1, 3, 0, 2].flatMap((nth) => tables.map(({ by, seats }): Place => ({ at: seats[nth].from, about: by, seat: seats[nth], by }))),
    ...[...placesRound(null, fire)].map((at): Place => ({ at, about: fire })),
  ].filter(({ at }) => isNextTo(at, from));
}
