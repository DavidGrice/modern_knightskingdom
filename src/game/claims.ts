// A plot that lies where nobody can walk is brought in, with all that stands on it.
//
// A claim is where its owner stood when he made it. Until the worlds' landscapes were put right (data/places.ts) that
// could be out on the plain behind the mountains, or high up the side of one, and from where a traveller arrives now there
// is no way to it. On his next visit such a plot moves to level ground in the valley: at a settlement, to the feet of
// whoever sold him the deed. So does a settlement that hangs on a slope, as the one at the Old Ruins did: its houses all
// stand at one height, half of them in the air and half in the hill, and its people belong with the man who called them.
//
// Any other plot he can get to stays where he chose it, even if only its edge is in the valley: he may walk all over his
// own land, however steep it is (playerPhysics/collide.ts).
//
// Pure: the ground, the pieces and whoever stands there already are handed in (slices/empireSlice.ts's bringPlotIn).
import { CLAIM_RADIUS, sizeFor } from './data/buildables';
import { HIDEOUT_AT, hideoutSpot, SITE_HALF } from './data/hideouts';
import { placesIn } from './data/worlds';
import type { ClaimedPlot, PlacedBuilding, ResourceNodeState } from './types';

interface Spot { x: number; z: number }
/** what stands somewhere already, and how much room it takes: `r` metres round its middle */
export interface Standing extends Spot { r: number }

export interface PlotInPlace {
  claim: ClaimedPlot;
  /** whether people have settled on it */
  settled: boolean;
  /** what is built on it */
  pieces: readonly Pick<PlacedBuilding, 'type' | 'rot' | 'x' | 'z'>[];
  /** the ground there: what of it can be walked to (game/valley.ts), and how high it is, null where there is none */
  holds(x: number, z: number): boolean;
  heightAt(x: number, z: number): number | null;
  /** where a plot is to go that is brought in */
  goal: Spot;
  standing: readonly Standing[];
}

/** A plot moves by whole steps of so many metres: both of the grids one builds on go into it (2 m, and a stud's 0.35 m),
 *  so what stands on the plot stays on them. */
const STEP = 14;
/** how many steps further, each way, are looked at when the place nearest to its goal will not do */
const AROUND = 2;
/** how far off its own height the ground of a plot may be and still do for level, and from where on a settlement hangs on
 *  a slope (metres) */
const LEVEL = 0.5;
const SLOPE = 2;

/** the plot's square, a point every 2 m, from its middle */
const SQUARE: Spot[] = [];
for (let x = -CLAIM_RADIUS; x <= CLAIM_RADIUS; x += 2) for (let z = -CLAIM_RADIUS; z <= CLAIM_RADIUS; z += 2) SQUARE.push({ x, z });

/** Where the plot moves to: as near to its goal as its steps allow, on level ground or the most level about, and with
 *  nothing of it on top of what stands there. Null where it stays. */
export function broughtIn({ claim, settled, pieces, holds, heightAt, goal, standing }: PlotInPlace): Spot | null {
  /** how far off `y` the ground of a plot round `at` is, at worst; no plot at all where it leaves the valley */
  const uneven = (at: Spot, y: number | null): number => {
    let worst = y === null ? Infinity : 0;
    for (const p of SQUARE) {
      const ground = heightAt(at.x + p.x, at.z + p.z);
      worst = Math.max(worst, ground === null || !holds(at.x + p.x, at.z + p.z) ? Infinity : Math.abs(ground - (y ?? 0)));
    }
    return worst;
  };
  const free = (at: Spot): boolean => pieces.every((b) => {
    const [wide, deep] = sizeFor(b.type, b.rot), x = b.x + at.x - claim.x, z = b.z + at.z - claim.z;
    return standing.every((s) => Math.hypot(Math.max(Math.abs(s.x - x) - wide / 2, 0), Math.max(Math.abs(s.z - z) - deep / 2, 0)) >= s.r);
  });

  const reached = SQUARE.some((p) => holds(claim.x + p.x, claim.z + p.z));
  if (reached && !(settled && uneven(claim, claim.groundY) > SLOPE)) return null;

  const steps = (from: number, to: number) => from + Math.round((to - from) / STEP) * STEP;
  const nearest = { x: steps(claim.x, goal.x), z: steps(claim.z, goal.z) };
  const tried: Spot[] = [];
  for (let i = -AROUND; i <= AROUND; i++) for (let j = -AROUND; j <= AROUND; j++) tried.push({ x: nearest.x + i * STEP, z: nearest.z + j * STEP });
  const far = (at: Spot) => Math.hypot(at.x - goal.x, at.z - goal.z);
  tried.sort((a, b) => far(a) - far(b));

  let best = nearest, least = Infinity; // (the nearest has its goal on it, and that lies in the valley)
  for (const at of tried) {
    if (least === LEVEL) break;
    const off = free(at) ? Math.max(LEVEL, uneven(at, heightAt(at.x, at.z))) : Infinity;
    if (off < least) { best = at; least = off; }
  }
  return best.x === claim.x && best.z === claim.z ? null : best;
}

/** how much room the places of a world take (data/places.ts), where that is more than somebody standing there does */
const ROOM: Record<string, number> = { arrival: 2, hall: 3.6, dome: 10 };

/** everybody and everything that stands in `world` whatever its owner builds: its people, its guild's hall, the band that
 *  lies up there, its trees and rocks */
export function standingIn(world: string, nodes: readonly ResourceNodeState[]): Standing[] {
  const hideout = HIDEOUT_AT[world];
  return [
    ...Object.entries(placesIn(world)).filter(([name]) => name !== 'plot').map(([name, at]) => ({ ...at, r: ROOM[name] ?? 1 })),
    ...(hideout ? [{ ...hideoutSpot(hideout), r: SITE_HALF * Math.SQRT2 }] : []),
    ...nodes.filter((n) => n.world === world).map((n) => ({ x: n.x, z: n.z, r: 1.2 })),
  ];
}
