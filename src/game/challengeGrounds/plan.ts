// Richard's six challenge grounds, as they are laid out: a castle that looks north, the road that comes down to it from there,
// and what stands about for his challenges (data/campaign.ts has who and what they set down there, and where).
//
// The original's own maps of them were drawn four times as large as the people on them, and hold nothing but a castle, a road
// and the figures of the challenge. So nothing of them is drawn: the game lays the grounds anew with the original's models, each
// as large as beside a minifigure (lib/scale.ts), on land of its own (land.ts).
//
// In metres from a ground's middle, x to the east and z to the south. The player comes from the north.
import { memoEach } from '@/lib/memo';
import { UNIT } from '@/lib/scale';
import { castleWith, type Footing } from '../data/castles';
import { FESTIVE, MADE, MODELS, pennantOn, type SetDown } from '../data/dressing';
import { WORLD_DESTINATION_BY_ID } from '../data/worlds';
import { E, N, So, W } from '../data/road';
import { figureTurn, NORTH } from '../facing';
import type { Setting } from '../scenery';

interface Spot { x: number; z: number }

// ---- the road ----

/** how long a plate of the road is, and how high its top lies over the grass, into which it is let (components/world/RoadPlates.tsx) */
export const PLATE_LONG = 256 * UNIT, PLATE_TOP = 0.02;
/** the road ends so far before the bridge: the stone at the end of that lies between the two */
const GAP = MADE.sill[2] - 0.1;

/** a plate of the road: its middle, and the sides its road leads to (data/road.ts's N, E, So, W) */
export interface RoadPlate extends Spot { mask: number }

/** The road from the foot of the bridge to the north, past where the player arrives. `cross`: the plate of it (the one at the
 *  castle is the first) where another road crosses it, and so many plates of that to the west and to the east. */
function roadFrom(foot: number, past: number, cross?: { at: number; west: number; east: number }): RoadPlate[] {
  const nth = (n: number) => foot - GAP - PLATE_LONG * (n - 0.5), many = Math.ceil((foot - GAP - past) / PLATE_LONG);
  const beside = (n: number, side: number): RoadPlate[] => Array.from({ length: n }, (_, i) => ({ x: side * (i + 1) * PLATE_LONG, z: nth(cross!.at), mask: E | W }));
  return [
    ...Array.from({ length: many }, (_, i) => ({ x: 0, z: nth(i + 1), mask: i + 1 === cross?.at ? N | E | So | W : N | So })),
    ...(cross ? [...beside(cross.west, -1), ...beside(cross.east, 1)] : []),
  ];
}

// ---- what stands about ----

/** A camp, a piece of wall: what the player cannot have half of. Where they have built on any of it, there is none of it. */
const group = (x: number, z: number, of: SetDown[]): Setting => ({ x, z, y: 0, of });

/** a pennant on either side of the road */
const pennants = (z: number, colour: string): Setting => group(0, z, [-7.4, 7.4].flatMap((x) => pennantOn(x, 0, 0, colour)));

/** Richard's camp, as he has one wherever he is: a knight's tent that is open to the north, a fire before it, and stores */
const richardsCamp = (x: number, z: number, more: SetDown[] = []): Setting => group(x, z, [
  { what: 'roundTent', x: 0, z: 0, yaw: Math.PI },
  { what: 'crate', x: 2.4, z: -0.4, yaw: 0.3 }, { what: 'barrel', x: 2.3, z: 1.2 }, { what: 'barrel', x: 3.4, z: 1, yaw: 0.5 },
  { what: 'weaponRail', x: -2.6, z: 0.2 }, { what: 'campfire', x: 0.6, z: -4 },
  ...pennantOn(-1.9, -1.7, 0, FESTIVE.blue), ...more,
]);
/** ...and one of Cedric's */
const cedricsCamp = (x: number, z: number): Setting => group(x, z, [
  { what: 'tent', x: 0, z: 0, yaw: Math.PI, colour: FESTIVE.red }, { what: 'tent', x: -4.4, z: 0.9, yaw: Math.PI - 0.35, colour: FESTIVE.red },
  { what: 'crate', x: 2.6, z: 0.4, yaw: 1.1 }, { what: 'barrel', x: 2.7, z: 2.4 }, { what: 'barrel', x: 4.4, z: 1.5, yaw: 0.6 },
  { what: 'campfire', x: -1.6, z: -3.6 },
  ...pennantOn(2.2, -2.2, 0, FESTIVE.red),
]);

const [TOWER_WIDE, TOWER_HIGH] = MODELS.smallCorner.size, WALL_LONG = MODELS.lowWall.size[0];
/** a wall is set so far before the middle of the towers at its ends, as the original has them (data/castles.ts, RIVAL_WALLS) */
const AHEAD = 11 * UNIT;
/** A wall of so many lengths between two towers, its battlements to the north, from `x` on to the west (`way` -1) or to the east. */
function wall(x: number, z: number, way: 1 | -1, lengths: readonly ('windowedWall' | 'buttressedWall')[]): Setting {
  const end = TOWER_WIDE + lengths.length * WALL_LONG;
  const tower = (at: number, foot: 'bandedCorner' | 'smallCorner', top: 'wallTurret' | 'wallCorner'): SetDown[] => (
    [{ what: foot, x: way * at, z: 0 }, { what: top, x: way * at, z: 0, y: TOWER_HIGH }]
  );
  return group(x, z, [
    ...tower(TOWER_WIDE / 2, 'bandedCorner', 'wallTurret'),
    ...lengths.map((what, i): SetDown => ({ what, x: way * (TOWER_WIDE + (i + 0.5) * WALL_LONG), z: -AHEAD })),
    ...tower(end + TOWER_WIDE / 2, 'smallCorner', 'wallCorner'),
  ]);
}

/** The raised platform of the third ground (platform.ts lays it): the middle of its top, how far that reaches to either side, how
 *  high it lies, and the ramp up to it from the west: how long, and how far it reaches to either side of the middle. */
export const PLATFORM = { x: 32.4, z: -19, halfX: 9.1, halfZ: 6.3, top: 25 * 3.2 * UNIT, ramp: { long: 50 * 8 * UNIT, half: 3.15 } } as const;
/** ...and whose ground it is on */
export const PLATFORM_GROUND = 'challenge-3';

/** How a ground is laid out. */
export interface GroundPlan {
  /** the foot of the castle's drawbridge: so far south of the middle */
  foot: number;
  road: readonly RoadPlate[];
  /** where that ends, in the north */
  roadEnd: number;
  /** what stands about there, a list to each thing or camp that gives way as a whole */
  about: readonly Setting[];
}
const laidOut = (foot: number, arrival: number, about: Setting[], cross?: Parameters<typeof roadFrom>[2]): GroundPlan => {
  const road = roadFrom(foot, arrival - 12, cross);
  return { foot, road, roadEnd: Math.min(...road.map(({ z }) => z)) - PLATE_LONG / 2, about: [pennants(foot - 2.5, FESTIVE.blue), pennants(arrival - 7, FESTIVE.blue), ...about] };
};
/** ...and where the player arrives, on the road: so far north */
export const arrivalOf = (id: string) => -WORLD_DESTINATION_BY_ID[id].radius / 2;

const PLANS: Readonly<Record<string, () => GroundPlan>> = {
  // the court stands along the road that crosses at z -26.4, Cedric at its western end
  'challenge-1': () => laidOut(58, arrivalOf('challenge-1'), [
    richardsCamp(21, -14), cedricsCamp(-35, -14.5),
    group(0, -18.4, [-24, -15, -7, 9].map((x): SetDown => ({ what: 'torch', x, z: 0 }))),
  ], { at: 8, west: 3, east: 2 }),
  // an outwork across the field to the west of the road, with a gap in it where the new wall is to stand
  'challenge-2': () => laidOut(36, arrivalOf('challenge-2'), [
    wall(-49.5, -48, -1, ['windowedWall', 'buttressedWall']), wall(-30.5, -48, 1, ['buttressedWall', 'windowedWall']),
    richardsCamp(-57, -31, [{ what: 'hay', x: 4.4, z: 1.6 }, { what: 'hay', x: 5.8, z: 0.8, yaw: 0.7 }]),
  ]),
  // the platform for the cannon stands to the east of the road
  'challenge-3': () => laidOut(40, arrivalOf('challenge-3'), [
    richardsCamp(15, -36), group(12, -28.5, [{ what: 'shot', x: 0, z: 0 }, { what: 'crate', x: 1.9, z: 0.3, yaw: 0.2 }]),
  ]),
  // a wall across the whole field, with the road through it, and Cedric's camp where his tower sets out
  'challenge-4': () => laidOut(40, arrivalOf('challenge-4'), [
    wall(-6, -16, -1, ['windowedWall', 'buttressedWall', 'windowedWall']), wall(6, -16, 1, ['windowedWall', 'buttressedWall', 'windowedWall']),
    richardsCamp(17, -34), cedricsCamp(-27, -84), group(18.4, -62, [{ what: 'shot', x: 0, z: 0 }, { what: 'crate', x: 0.3, z: 2, yaw: 0.2 }]),
  ]),
  'challenge-5': () => laidOut(-40, arrivalOf('challenge-5'), [richardsCamp(29, -99, [{ what: 'hay', x: 4.6, z: 1.6 }])]),
  'challenge-6': () => laidOut(-30, arrivalOf('challenge-6'), [richardsCamp(24, -94)]),
};
/** (each is laid out when it is first asked about) */
export const planOf = memoEach((ground: string): GroundPlan => PLANS[ground]());

// ---- where its trials are run (challengeModes.ts) ----

/** the markers of a gathering race lie on a ring so wide, round a spot so far south of the middle: near enough to run from each to the next */
const RING = 40, MARKED: Readonly<Record<string, number>> = { 'challenge-2': 0, 'challenge-5': -75 };
export const MARKERS = 6;
export const markersOf = memoEach((ground: string): readonly Spot[] => (
  ground in MARKED ? Array.from({ length: MARKERS }, (_, i) => {
    const round = (i + 0.5) / MARKERS * Math.PI * 2;
    return { x: Math.sin(round) * RING, z: MARKED[ground] + Math.cos(round) * RING };
  }) : []
));

/** The rings of the ring race, one after the other in a wide bend past the road, some 24 m from each to the next: a horse at the
 *  gallop has just got its stride again by then. And the same on the other side of the road, for whoever has built on the first. */
const BEND: readonly Spot[] = [{ x: -24, z: -112 }, { x: -40, z: -94 }, { x: -50, z: -72 }, { x: -50, z: -48 }, { x: -41, z: -26 }];
const COURSES: Readonly<Record<string, readonly (readonly Spot[])[]>> = { 'challenge-4': [BEND, BEND.map(({ x, z }) => ({ x: -x, z }))] };
export const coursesOf = (ground: string): readonly (readonly Spot[])[] => COURSES[ground] ?? [];

/** where the castle of a ground is told from (data/castles.ts) */
export const castleFootOf = memoEach((ground: string): Footing => {
  const { x, z } = WORLD_DESTINATION_BY_ID[ground].origin;
  return { world: ground, x, z: z + planOf(ground).foot, turn: figureTurn(NORTH) };
});
/** ...and it, with its bridge down and its gate up, or not: the same one that King Leo has */
export const castleOfGround = (ground: string, bridge: boolean, gate: boolean): Setting => {
  const { x, z, turn } = castleFootOf(ground);
  return { x, z, y: 0, yaw: turn, of: castleWith(bridge, gate) };
};
