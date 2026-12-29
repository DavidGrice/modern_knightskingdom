// CLN-26 · where the player's step may take them this frame. What is solid stops them (game/solids.ts), as it is drawn: they
// slide along a wall, go through an arch and under what is over their head, step up on what is low, and squeeze past
// nothing that is narrower than they are. In a room that is what stands about in it, and its walls. In the open there are
// the trees and the rocks as well, whatever stands in the landscape, the edge of the world they are in, the pond and every
// waterway that was cut.
//
// It takes the step (nx, nz) from where their feet are, and hands it back.
import { clamp } from '@/lib/math';
import type { useGameStore } from '@/game/store/gameStore';
import { FISHING_DOCK, PLAYER_RADIUS, POND, WORLD_HALF } from '@/game/data/world';
import { isOpenWorld, WORLD_DESTINATION_BY_ID } from '@/game/data/worlds';
import { INTERIORS, KEEP_OFF_WALLS, pocketFor } from '@/game/data/interiors';
import { pushOutOfWater } from '@/game/waterworks';
import { destinationGroundY, getMountedRegion, isInRock, keepOffVisitedGround, roomOnVisitedGround, visitedGroundBounds } from '@/game/ground';
import { STEP } from '@/game/valley';
import { nearestRoom, putOutOf, roomFor, topUnder, type Round, type Solid } from '@/game/solidGeometry';
import { solidsHere, standingSolids } from '@/game/solids';
import { frameOf, type Frame } from './body';
import { FOOTING, floorUnder } from './floor';

type State = ReturnType<typeof useGameStore.getState>;
interface Spot { x: number; z: number }
interface Feet extends Spot { y: number }

export function collide(st: State, riding: boolean, feet: Feet, nx: number, nz: number): { nx: number; nz: number } {
  const about = whatIsAbout(st, riding, feet);
  const gone = pastWhatIsSolid(about, feet, nx, nz);
  const within = (to: Spot) => (st.interior ? inTheRoom(st, to) : st.destination ? inTheWorld(st.destination, feet, to) : atHome(to));
  const kept = within(gone);
  // (where the edge of the world would put them into something solid they stay where they were)
  const there = (kept.x === gone.x && kept.z === gone.z) || roomFor(about.solids, about.rounds, kept.x, kept.z, bodyIn(about)) ? kept : within(feet);
  return { nx: there.x, nz: there.z };
}

/** what is solid about the player, how much room they take up, and at what height they are in it: where their feet are, and
 *  what they take their steps from */
export interface About extends Frame { solids: readonly Solid[]; rounds: readonly Round[]; feet: number; from: number }

/** what is under the middle of their feet is no farther than this from it (metres) */
const MIDDLE = 0.1;

/** a ramp rises by no more than this with every MIDDLE of its way (metres): a little over a plate of the lattice that it is
 *  told in (data/shapes.ts) */
const RAMP = 0.17;

/** They step up from what is under the middle of their feet, not from whatever their toes are on already: so the ledges of
 *  a chair's back or of a cart's side are no stair to them, being too narrow to stand on. (At the edge of something high
 *  that is far below them, and it is what holds them up; and so are their feet as long as they are in the air.)
 *
 *  A horse is long, and its step a short one. On a ramp its forelegs are up there already, and it goes on from where they are. */
function whatIsAbout(st: State, riding: boolean, { x, y, z }: Feet): About {
  const frame = frameOf(riding), solids = solidsHere(st), floor = floorUnder(st, x, z, y, riding);
  const feet = Math.max(y, floor.y);
  let under = Math.max(floor.ground, topUnder(solids, x, z, MIDDLE, y + frame.step));
  // (not at home: a horse would get up on the trail of a gun there)
  if (riding && st.destination) for (let far = 2 * MIDDLE; far < frame.r; far += MIDDLE) under = Math.max(under, topUnder(solids, x, z, far, under + RAMP));
  return {
    ...frame, solids, rounds: st.interior ? [] : standingSolids(st.destination),
    feet, from: y > floor.y + HAIR || under < feet - frame.step ? feet : under,
  };
}

/** what of them could be stopped: from over a step to the top of their head */
const bodyIn = ({ r, tall, step, feet, from }: About) => ({ r, low: from + step, high: feet + tall });

/** A step is taken in parts no longer than this (metres), so that nothing thin is stepped over. */
const PART = 0.2;
/** what a sum may be off by (metres) */
const HAIR = 1e-3;

/** Where a step from `feet` to (nx, nz) ends among what is solid. Whoever stands in the middle of something, since it was
 *  built round them or a gate came down on them, is put out of it first, and can walk on if there is no room anywhere. */
export function pastWhatIsSolid(about: About, feet: Feet, nx: number, nz: number): Spot {
  const { solids, rounds } = about, body = bodyIn(about);
  const room = outOf(solids, rounds, feet.x, feet.z, body) ?? nearestRoom(solids, rounds, feet.x, feet.z, body, isInRock);
  if (!room) return { x: nx, z: nz };
  const dx = nx - feet.x, dz = nz - feet.z, parts = Math.ceil(Math.hypot(dx, dz) / PART);
  let at = room;
  for (let i = 0; i < parts; i++) {
    const next = onePart(about, at, at.x + dx / parts, at.z + dz / parts);
    if (!next) break;
    at = next;
  }
  return at;
}

/** putOutOf, but never to where there is nothing in the way since it is all rock */
function outOf(...from: Parameters<typeof putOutOf>): Spot | null {
  const out = putOutOf(...from);
  return out && !isInRock(out.x, out.z) ? out : null;
}

/** Where one part of a step ends that would take them to (x, z): there, or beside what is in the way. Null if it takes them
 *  nowhere. Somebody who had room where they were is put back no farther than they came; whatever would put them farther
 *  has them on the wrong side of it. */
function onePart({ solids, rounds, r, tall, step, feet, from }: About, was: Spot, x: number, z: number): Spot | null {
  const most = Math.hypot(x - was.x, z - was.z) + HAIR;
  const beside = (low: number, high: number): Spot | null => {
    const out = outOf(solids, rounds, x, z, { r, low, high });
    return out && Math.hypot(out.x - x, out.z - z) <= most ? out : null;
  };
  // what they would step up on there has to have room for them over it: if it has not, it is a wall to them
  const up = topUnder(solids, x, z, FOOTING, from + step);
  return beside(from + step, Math.max(feet, up) + tall) ?? (up > feet ? beside(up - HAIR, feet + tall) : null);
}

/** between the walls of the room they are in */
function inTheRoom(st: State, { x, z }: Spot): Spot {
  const building = st.buildings.find((b) => b.id === st.interior), def = building && INTERIORS[building.type];
  if (!def) return { x, z };
  const pocket = pocketFor(building.type, building.id), ix = def.halfX - KEEP_OFF_WALLS, iz = def.halfZ - KEEP_OFF_WALLS;
  return { x: clamp(x, pocket.x - ix, pocket.x + ix), z: clamp(z, pocket.z - iz, pocket.z + iz) };
}

/** how close they come to the edge of the land (metres) */
const EDGE = 1;

/** In a visited world: in the eight that are open as far as their land goes, over hill and mountain and some way past
 *  them (missingGround.ts), wherever nothing in it stops them; everywhere else (a challenge ground, the Crypt, the arena)
 *  within the circle about its origin.
 *
 *  Not before the place's ground is laid. `destination` is another the moment they travel, its bake loads for some frames
 *  after, and until then nothing says how far its land goes. They stand where the travel put them until then (relocate, at
 *  the top of PlayerController.tsx's frame). */
function inTheWorld(destination: string, feet: Feet, { x, z }: Spot): Spot {
  const dest = WORLD_DESTINATION_BY_ID[destination];
  if (!dest || getMountedRegion() !== destination) return { x, z };
  const land = isOpenWorld(destination) ? visitedGroundBounds() : null;
  if (land) {
    return outOfLand(feet, { x: clamp(x, land.minX + EDGE, land.maxX - EDGE), z: clamp(z, land.minZ + EDGE, land.maxZ - EDGE) });
  }
  const dx = x - dest.origin.x, dz = z - dest.origin.z, d = Math.hypot(dx, dz);
  return d > dest.radius ? { x: dest.origin.x + (dx / d) * dest.radius, z: dest.origin.z + (dz / d) * dest.radius } : { x, z };
}

/** What stands in a world's landscape — an engine, a fence, a rock, a hill's steepest side — pushes the
 *  player's step off it: all that is more than a step higher than where they stand. Their floor there is the landscape's
 *  top at that very spot, whatever it is: a step onto a wall was a flight to the top of it.
 *
 *  (So how steep a slope they get up follows from how wide they are: where it rises by a step within that, some 2.4 metres
 *  to one. It takes them a while, too: locomotion.ts's paceOn.)
 *
 *  Not at the challenge grounds, whose landscapes are drawn four times as large: a kerb there is as high as a house, and
 *  Richard's third challenge is played on top of a slab 25 m up that one gets onto by walking at it (data/campaign.ts). */
function outOfLand(feet: Feet, to: Spot): Spot {
  // the ground there, and not only their feet, which come up to it a little later: from far below it on the way in
  const stands = Math.max(feet.y, destinationGroundY(feet.x, feet.z));
  const at = keepOffVisitedGround(to.x, to.z, PLAYER_RADIUS, stands + STEP) ?? feet;
  // down over an edge, but only where there is room for them at its foot
  const lands = destinationGroundY(at.x, at.z);
  return lands < stands - STEP && !roomBelow(at, lands) ? feet : at;
}

/** whether they could stand at the foot of an edge they step over at `at`: put off the wall they come down along, clear of
 *  every other one there */
function roomBelow(at: Spot, lands: number): boolean {
  const foot = keepOffVisitedGround(at.x, at.z, PLAYER_RADIUS, lands + STEP);
  return foot !== null && roomOnVisitedGround(foot.x, foot.z, PLAYER_RADIUS, lands + STEP);
}

const DOCK = { x: FISHING_DOCK.endX - FISHING_DOCK.startX, z: FISHING_DOCK.endZ - FISHING_DOCK.startZ };
/** whether somebody is on the fishing dock, which runs out over the water */
function onTheDock({ x, z }: Spot): boolean {
  const { startX, startZ, halfWidth } = FISHING_DOCK;
  const along = clamp(((x - startX) * DOCK.x + (z - startZ) * DOCK.z) / (DOCK.x ** 2 + DOCK.z ** 2), 0, 1);
  return Math.hypot(x - startX - DOCK.x * along, z - startZ - DOCK.z * along) < halfWidth;
}
/** how far from the middle of the pond its bank is, and from the middle of the homestead the last of its ground (metres) */
const BANK = POND.radius - 0.4, LAST = WORLD_HALF - 2;

/** at home out of the pond and of every waterway they have had cut, and within its ground */
function atHome(to: Spot): Spot {
  let { x, z } = to;
  const dx = x - POND.x, dz = z - POND.z, d = Math.hypot(dx, dz);
  if (d < BANK && d > HAIR && !onTheDock(to)) {
    x = POND.x + (dx / d) * BANK;
    z = POND.z + (dz / d) * BANK;
  }
  ({ x, z } = pushOutOfWater(x, z, PLAYER_RADIUS));
  return { x: clamp(x, -LAST, LAST), z: clamp(z, -LAST, LAST) };
}
