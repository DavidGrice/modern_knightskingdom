// The castles, the walls and the bridge of the eight worlds. The original's maps are set out with its own models, and these are
// taken out of the landscapes (data/bakes.ts) and set down here again: one of them is as large as beside a minifigure, whatever
// the land is drawn at (lib/scale.ts), as solid as it is built, and has a gate that opens (game/castleGates.ts). Where each is
// told from is a place of its world (data/places.ts), and game/scenery.ts sets it down there.
//
// They are written in units of the models' files, from the foot of the bridge that leads in, as a castle is seen from there
// whose front is to the south: x to the right, up, and z towards whoever comes. All of it is where the original has it.
import { UNIT, WORLD_SCALE } from '@/lib/scale';
import { figureTurn } from '../facing';
import { MADE, MODELS, type SetDown, type ThingName } from './dressing';
import { placeAt } from './worlds';

/** where something is told from in its world, and how it is turned there */
export interface Footing { world: string; x: number; z: number; turn: number }
const footing = ({ world, x, z, yaw }: ReturnType<typeof placeAt>): Footing => ({ world, x, z, turn: figureTurn(yaw) });

/** the castles, by their worlds */
export const CASTLE_AT = {
  'template-01': footing(placeAt('template-01', 'castle')),
  'template-05': footing(placeAt('template-05', 'castle')),
  'template-06': footing(placeAt('template-06', 'castle')),
} as const;
export type CastleWorld = keyof typeof CASTLE_AT;

/** the same in Cedric's colors (lib/livery.ts): whatever of it is one of the original's bricks */
const cedrics = (of: readonly SetDown[]): SetDown[] => of.map((thing) => (thing.what in MODELS && !AS_THEY_ARE.has(thing.what) ? { ...thing, livery: 'bull' } : thing));
/** (a barrel is a barrel in anybody's house, and his own flag is in his colors already) */
const AS_THEY_ARE: ReadonlySet<ThingName> = new Set(['barrel', 'chest', 'powderMine', 'powderCharge', 'bullFlag']);

/** a thing, and how many quarters it is turned to the left */
const put = (what: ThingName, x: number, up: number, z: number, quarters = 0): SetDown => (
  { what, x: x * UNIT, y: up * UNIT, z: z * UNIT, yaw: quarters * Math.PI / 2 }
);

/** the stone before the end of a ramp that is at z, on the side of whoever comes, or on the `far` one */
const sill = (z: number, far = false): SetDown => ({ ...put('sill', 0, 0, z), z: z * UNIT + MADE.sill[2] / (far ? -2 : 2) });

/** how high the ground is on the hill that a castle stands on, which its bridge leads up to */
const HILL = 51.2;
/** King Leo's castle: the hill, with the drawbridge, and on it the keep, with the gate and a throne within. Cedric has the same
 *  one, and so have the Sister Keep and the six challenge grounds (challengeGrounds/plan.ts). `bridge`: whether that is down,
 *  `gate` whether that is up. */
export const castleWith = (bridge: boolean, gate: boolean): SetDown[] => [
  { ...put('castleHill', 0, 0, -140.85), open: bridge },
  { ...put('castleKeep', 5.95, HILL, -131.36), open: gate },
  sill(0),
];
const castle = (open: boolean): SetDown[] => castleWith(open, open);

/** The bull on a flag, whose pole stands at (x, z) at a height, and which flies from there to the right, or to the left. */
const bull = (x: number, up: number, z: number, toTheLeft = false): SetDown => put('bullFlag', x + (toTheLeft ? -POLE : POLE), up, z, toTheLeft ? 2 : 0);
/** (its pole is so far to one side of the middle of it, in units) */
const POLE = 30.3;

/** The castles with what each of them has that the others have not. Cedric has a tower on every corner of his, a crossbow on one
 *  and a catapult on another; and it is black, gray and red, with the bull flying over either side of the keep and from the tower behind
 *  it, and torches by the way in and round the hill, for it is never quite day there. The Sister Keep has a cannon on the grass beside it. */
export const CASTLES: Readonly<Record<CastleWorld, (open: boolean) => SetDown[]>> = {
  'template-01': castle,
  'template-05': (open) => cedrics([
    ...castle(open),
    put('catapultTower', -128, HILL, -213.87), put('plainTower', 128, HILL, -206.5),
    put('crossbowTower', -127.99, HILL, -81.55), put('ornateTower', 128, HILL, -86.49),
    put('barrel', -208.4, 0, -166.66), put('chest', 209.01, 0, -212.24),
    bull(-45.8, HILL + 150.4, -186.2, true), bull(43.4, HILL + 150.4, -186.2), bull(128, HILL + 83.2, -206.5),
    ...[-1, 1].flatMap((side) => [put('torch', side * 74, 0, 4), put('torch', side * 206, 0, -36)]),
  ]),
  'template-06': (open) => [...castle(open), put('cannon', -242.16, 0, -46.33)],
};

/** A way off from Cedric's there is a piece of another that is being built, or was: three walls with small towers at their corners,
 *  and powder laid to either end. */
export const RIVAL_WALLS_AT = footing(placeAt('template-05', 'walls'));
export const RIVAL_WALLS: SetDown[] = cedrics([
  put('windowedWall', -0.37, 0, 86.37, 2), put('buttressedWall', -118.85, 0, -39.39, 1), put('lowWall', 119.63, 0, -36.47, -1),
  put('bandedCorner', 111.63, 0, 75.53), put('smallCorner', -112.37, 0, 72.61),
  put('wallCorner', -112.22, 76.8, 79.39), put('wallTurret', 112.23, 76.8, 70.37),
  put('powderMine', 166.11, 0, 1.56), put('powderCharge', -167.87, 0, 20.61),
]);

/** The bridge at the River Landing: two of the original's, one from either bank, for a single one would end in the river. Each
 *  has a ramp at one end, and a deck that is a little to one side of its middle; where that ends, before the steps at the other,
 *  they meet. It stands on the grass, and is told from the road, which is so much higher: or its ramps would begin with too high
 *  a step. Where the two meet, and under the middle of each, round posts stand in the river, as high as its banks. */
const DECK = 4.2, LONG = 184, MEET = -LONG / 2 - 84, GRASS = -1.6 * WORLD_SCALE / UNIT;
const pile = (x: number, z: number): SetDown => ({ ...put('post', x, 0, z), y: GRASS * UNIT - MADE.post[1] });
export const RIVER_BRIDGE_AT = footing(placeAt('template-03', 'bridge'));
/** (from one end of it to the other, in metres) */
export const RIVER_BRIDGE_LONG = -2 * MEET * UNIT;
export const RIVER_BRIDGE: SetDown[] = [
  put('riverBridge', -DECK, GRASS, -LONG / 2, 2), put('riverBridge', DECK, GRASS, 2 * MEET + LONG / 2),
  pile(0, -112), pile(0, 2 * MEET + 112), ...[-34, 0, 34].map((x) => pile(x, MEET)),
  sill(0), sill(2 * MEET, true),
];
