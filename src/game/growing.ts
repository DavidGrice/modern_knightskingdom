// A settlement grows (data/phases.ts): what it still takes, and where what is built for its next phase goes.
//
// What is built for a phase is set out as building sites round the middle of the plot. The builders who live there raise them, the player
// may help with the hammer, and whatever is left goes up overnight (slices/growthSlice.ts). What the player has built there stays where it
// is: whatever a phase would bring and is there already is not built again, and what has no room where the plan has it goes next to that.
//
// Pure, but for `layTown` at the end, which looks at the ground that is there now.
import { BUILDABLE_BY_ID, crossing, footprintsMeet, sizeFor } from './data/buildables';
import { AFLOAT, CITY, CASTLE_HILL, FORTIFIED, GONE, grows, ON_THE_HILL, OUTER, PHASES, phaseOf, planFor, PLANS, QUAYSIDE, WATERWAY, type Drawing, type Phase, type Planned } from './data/phases';
import { livesIn } from './data/villagers';
import { levelFromXp } from './data/ranks';
import { placesIn } from './data/worlds';
import { isLaid, visitedGroundAt, visitedValley } from './ground';
import { standingIn, type Standing } from './claims';
import { useGameStore, type GameState } from './store/gameStore';
import { CEDRIC_WORLD } from './data/world';
import { RIDDLES } from './wilds/field/riddles';
import { TRADED } from './wilds/harbor/trade';
import type { ClaimedPlot, PlacedBuilding, Settlement } from './types';

type Rot = 0 | 1 | 2 | 3;
type Footing = Pick<PlacedBuilding, 'type' | 'x' | 'z' | 'rot'>;
/** a piece that is to be built: where, and how high the ground is there */
export interface Lot extends Footing { y: number }

/** what a settlement could be next; null where it is all that it can be, or does not grow */
export function nextPhase(world: string, s: Pick<Settlement, 'growthTier' | 'growing'>): { tier: number; phase: Phase } | null {
  const tier = (s.growthTier ?? 0) + 1;
  // (what makes a farmstead of a camp is an errand of its founder's: data/settlements.ts)
  return !grows(world) || s.growing || tier < 2 || tier >= PHASES.length ? null : { tier, phase: PHASES[tier] };
}

/** what of it is there: how many people are at home there, its guards too, and which level in building */
export const hasFor = (world: string, st: Pick<GameState, 'villagers' | 'xp'>) => ({
  folk: st.villagers.filter((v) => livesIn(v) === world).length, building: levelFromXp(st.xp.building ?? 0),
});
/** whether the player has found out how such a thing is built */
export const knows = (drawing: Drawing, { places, settlements }: Pick<GameState, 'places' | 'settlements'>): boolean => (
  // (whoever has taken Cedric's castle has seen how one is built, and whoever has traded with the captain in the Lantern Harbor once has asked her about her river ports as well)
  drawing === 'fort' ? places.riddles.length >= RIDDLES.length : drawing === 'castle' ? CEDRIC_WORLD in settlements : Object.keys(places.taken).some((key) => key.startsWith(TRADED))
);
/** whether all is there that it takes */
export function canGrow(world: string, st: Pick<GameState, 'villagers' | 'xp' | 'settlements' | 'canAfford' | 'places'>): boolean {
  const s = st.settlements[world], next = s && nextPhase(world, s);
  if (!next || s.siege || s.lost) return false;
  const { folk, goods, building = 0, drawing } = next.phase.needs, has = hasFor(world, st);
  return has.folk >= folk && has.building >= building && (!drawing || knows(drawing, st)) && st.canAfford(goods);
}

/** Which way the gate of a settlement looks, in quarters from the front: to where a traveler comes from. */
export function gateSide(claim: { x: number; z: number }, arrival: { x: number; z: number } | undefined): Rot {
  if (!arrival) return 0;
  const dx = arrival.x - claim.x, dz = arrival.z - claim.z;
  return Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 1 : 3) : dz >= 0 ? 0 : 2;
}
/** a spot of the plan as it lies there, with the gate to that side */
function turnedTo(side: Rot, { x, z }: { x: number; z: number }): { x: number; z: number } {
  return side === 0 ? { x, z } : side === 1 ? { x: z, z: -x } : side === 2 ? { x: -x, z: -z } : { x: -z, z: x };
}

/** round the middle nothing is built, for there the founder stands with the flag beside him, nor on the way from there to the gate (metres) */
const MIDDLE = 3, WAY = { wide: 1.7, long: 24 };
/** so far from where it is planned another place is looked for, and by so much each time */
const LOOKS = { in: 7, out: 18 }, STEP = 1;
/** how uneven the ground under a piece may be out before the walls, and on the plot */
const UNEVEN = { out: 0.35, in: 0.6, sunk: 1.6 };
/** the builders' grid, on which all of it lies: a wall of the player's own meets it */
const onGrid = (n: number): number => Math.round(n / 2) * 2;

export interface Site {
  world: string;
  claim: ClaimedPlot;
  gate: Rot;
  /** what stands there, of whoever */
  pieces: readonly Footing[];
  standing: readonly Standing[];
  /** how high the ground is, null where there is none; and whether one could live there */
  heightAt(x: number, z: number): number | null;
  holds(x: number, z: number): boolean;
  /** what the place needs no more */
  goes?: ReadonlySet<string>;
}

/** whether the plan has it by the river, and only there: a ship, a mill, a bridge */
const joinsRiver = (type: string): boolean => !!BUILDABLE_BY_ID[type]?.afloat;

/** the spots round one, the nearest first */
const around = (far: number): { x: number; z: number }[] => {
  const all: { x: number; z: number }[] = [], n = Math.floor(far / STEP);
  for (let i = -n; i <= n; i++) for (let k = -n; k <= n; k++) if (Math.hypot(i, k) <= n) all.push({ x: i * STEP, z: k * STEP });
  return all.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
};
const NEAR = { in: around(LOOKS.in), out: around(LOOKS.out), fixed: around(0) };

/** all that the phases before one have */
const earlier = (world: string, tier: number): readonly Planned[] => PLANS.slice(0, tier).flatMap((_, i) => planFor(world, i));

/** Where the pieces of a phase go. What is there already counts: whatever of a kind stands there beyond what the phases before it have
 *  is left out of it. */
export function lotsFor(tier: number, { claim, gate, pieces, standing, heightAt, holds, world, goes = new Set() }: Site): Lot[] {
  const middle = { x: onGrid(claim.x), z: onGrid(claim.z) }, lots: Lot[] = [], there = new Map<string, number>();
  for (const { type } of pieces) there.set(type, (there.get(type) ?? 0) + 1);
  for (const { type } of earlier(world, tier)) there.set(type, (there.get(type) ?? 0) - 1);
  const onTheWay = (x: number, z: number, wide: number, deep: number): boolean => [0, 1, 2, 3, 4, 5, 6, 7, 8].some((i) => {
    const at = turnedTo(gate, { x: 0, z: (i / 8) * WAY.long });
    return Math.abs(middle.x + at.x - x) < wide / 2 + WAY.wide && Math.abs(middle.z + at.z - z) < deep / 2 + WAY.wide;
  });
  for (const { type, rot: own, out, fixed, sunk, joins, up, ...spot } of planFor(world, tier)) {
    const has = there.get(type) ?? 0;
    if (goes.has(type)) continue;
    if (has > 0 && !fixed) { there.set(type, has - 1); continue; }
    const rot = ((own + gate) % 4) as Rot, [wide, deep] = sizeFor(type, rot), planned = turnedTo(gate, spot);
    const apart = fixed ? 0 : 0.35;
    const heightOf = (x: number, z: number): number | null => {
      let low = Infinity, high = -Infinity;
      for (const a of [-0.5, 0, 0.5]) for (const b of [-0.5, 0, 0.5]) {
        const at = { x: x + a * wide, z: z + b * deep }, y = holds(at.x, at.z) ? heightAt(at.x, at.z) : null;
        if (y === null) return null;
        low = Math.min(low, y); high = Math.max(high, y);
      }
      if (sunk) return high - low <= UNEVEN.sunk ? low : null;
      if (!out) return Math.max(high - claim.groundY, claim.groundY - low) <= UNEVEN.in ? claim.groundY : null;
      return high - low <= UNEVEN.out ? (low + high) / 2 : null;
    };
    for (const by of NEAR[fixed ? 'fixed' : out ? 'out' : 'in']) {
      const x = middle.x + planned.x + by.x, z = middle.z + planned.z + by.z, own = { type, x, z, rot };
      if (!fixed && (Math.hypot(Math.max(0, Math.abs(x - claim.x) - wide / 2), Math.max(0, Math.abs(z - claim.z) - deep / 2)) < MIDDLE || onTheWay(x, z, wide, deep))) continue;
      // (what lies out before the walls leaves them room, whether they stand already or not)
      if (out && Math.abs(x - middle.x) < OUTER + wide / 2 && Math.abs(z - middle.z) < OUTER + deep / 2) continue;
      // (nor does anything stand where the river and its quay will be: `right` of it is how far it is to their side; nor where the walls of a city will be)
      const right = [x - middle.x, middle.z - z, middle.x - x, z - middle.z][gate], front = [z - middle.z, x - middle.x, middle.z - z, middle.x - x][gate];
      const half = { side: (gate % 2 ? deep : wide) / 2, fore: (gate % 2 ? wide : deep) / 2 };
      if (out && !fixed && ((tier < AFLOAT && right + half.side > QUAYSIDE) || right - half.side < (front - half.fore < WATERWAY.front ? WATERWAY.left : CITY.left) || front - half.fore < CITY.back || front + half.fore > CITY.front)) continue;
      const isFree = [...pieces, ...lots].every((b) => (
        (joins && b.type.startsWith('mc')) || (up && (b.type === CASTLE_HILL || ON_THE_HILL.has(b.type))) || crossing(own, b) || !footprintsMeet(b, sizeFor(b.type, b.rot), { x, z }, [wide + 2 * apart, deep + 2 * apart])
      )) && standing.every((s) => Math.hypot(Math.max(Math.abs(s.x - x) - wide / 2, 0), Math.max(Math.abs(s.z - z) - deep / 2, 0)) >= (fixed ? s.r / 2 : s.r));
      if (!isFree) continue;
      if (joinsRiver(type) && ![...pieces, ...lots].some((b) => BUILDABLE_BY_ID[b.type]?.flows && footprintsMeet(b, sizeFor(b.type, b.rot), own, [0.1 + wide, 0.1 + deep]))) continue;
      // (what stands on the hill of the castle is as high as that lies, and nowhere without it)
      const hill = up ? [...pieces, ...lots].find((b) => b.type === CASTLE_HILL) as Lot | undefined : undefined, y = up ? (hill ? hill.y + up : null) : heightOf(x, z);
      if (y === null) continue;
      lots.push({ ...own, y });
      break;
    }
  }
  return lots;
}

/** how much room a tree or a rock takes, to every side (metres) */
const ROOTS = 1.2;
/** The trees and rocks of a place that has stone walls, or gets them: whichever stands where those go is a little further out, before the
 *  walls, on the nearest spot with room for it. (Where all of them were is told anew with every game that is loaded, so this is asked
 *  each time that somebody comes there.) */
export function clearedOf<Node extends { id: string; x: number; z: number }>(nodes: readonly Node[], { world, claim, gate, pieces, standing, heightAt, holds }: Site, tier: number): Node[] {
  const middle = { x: onGrid(claim.x), z: onGrid(claim.z) }, spotOf = ({ type, rot, ...at }: Planned) => {
    const turn = ((rot + gate) % 4) as Rot, { x, z } = turnedTo(gate, at);
    return { x: middle.x + x, z: middle.z + z, size: sizeFor(type, turn) };
  };
  // (a tree that is moved stands in the way of nothing that is still to come)
  const walls = earlier(world, tier + 1).filter(({ fixed }) => fixed).map(spotOf), all = earlier(world, PLANS.length).map(spotOf);
  const moved: Node[] = [];
  for (const node of nodes) {
    const isIn = (x: number, z: number, of = walls) => of.some((w) => footprintsMeet(w, w.size, { x, z }, [2 * ROOTS, 2 * ROOTS]));
    if (!isIn(node.x, node.z)) { moved.push(node); continue; }
    const others = [...nodes, ...moved].filter(({ id }) => id !== node.id);
    const to = NEAR.out.map(({ x, z }) => ({ x: Math.round(node.x) + x, z: Math.round(node.z) + z })).find(({ x, z }) => {
      const dx = x - middle.x, dz = z - middle.z, across = gate % 2 ? dz : dx, y = holds(x, z) ? heightAt(x, z) : null;
      return !isIn(x, z, all) && Math.max(Math.abs(dx), Math.abs(dz)) >= OUTER + ROOTS && Math.abs(across) > 4 && y !== null && Math.abs(y - claim.groundY) < 3
        && pieces.every((b) => !footprintsMeet(b, sizeFor(b.type, b.rot), { x, z }, [2 * ROOTS, 2 * ROOTS]))
        && standing.every((s) => others.some((o) => o.x === s.x && o.z === s.z) || (s.x === node.x && s.z === node.z) || Math.hypot(s.x - x, s.z - z) >= s.r + ROOTS)
        && others.every((o) => Math.hypot(o.x - x, o.z - z) >= 2 * ROOTS);
    });
    moved.push(to ? { ...node, ...to } : node);
  }
  return moved;
}

/** Sets out what is still to be built in the settlement where the player is, up to the phase it is in or is growing to. Nothing, as long as
 *  its ground is not there. */
export function layTown(world: string | null): void {
  const st = useGameStore.getState(), s = world ? st.settlements[world] : undefined, claim = world ? st.claimedWorlds[world] : undefined;
  if (!world || !s || !claim || !grows(world) || s.siege || s.lost || !isLaid(world) || st.destination !== world) return;
  const to = Math.min(s.growing?.to ?? s.growthTier ?? 0, PLANS.length - 1), from = (s.laid ?? -1) + 1, valley = visitedValley(world);
  if (!valley) return;
  // what the place needs no more is taken away as it grows (slices/growthSlice.ts), so it is in nobody's way
  const goes = new Set(Object.entries(GONE).flatMap(([at, types]) => (Number(at) <= to ? types : [])));
  const pieces = st.buildings.filter((b) => (b.world ?? null) === world && !b.siegeOf && !(b.gift && goes.has(b.type)));
  const site = { world, claim, gate: gateSide(claim, placesIn(world).arrival), heightAt: visitedGroundAt, holds: valley.holds, goes };
  if (to >= FORTIFIED) {
    const here = st.nodes.filter((n) => n.world === world), moved = clearedOf(here, { ...site, pieces, standing: standingIn(world, st.nodes) }, to);
    if (moved.some((n, i) => n !== here[i])) useGameStore.setState({ nodes: st.nodes.map((n) => moved.find(({ id }) => id === n.id) ?? n) });
  }
  if (from > to) return;
  const lots: Lot[] = [], standing = standingIn(world, useGameStore.getState().nodes);
  for (let tier = from; tier <= to; tier++) {
    lots.push(...lotsFor(tier, { ...site, pieces: [...pieces, ...lots], standing }));
  }
  st.setOutTown(world, lots, to);
}

/** what a settlement is called now: "a hamlet" */
export const whatItIs = (world: string, s: Pick<Settlement, 'growthTier'>): string => phaseOf(world, s.growthTier).name;
