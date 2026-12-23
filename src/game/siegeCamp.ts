// G-16b · the siege of an outlaw band's stronghold: what it is and where it stands, and the rules that need no store —
// whether a stronghold has a way in, what the player's siege train holds, and which hired crews loose this frame. The
// siege itself (raised, deployed, hired, ticked and ended) is game/strongholdSiege.ts's.
//
// A leaf, as assault.ts is: the store's hideout slice reads `siegeState` (the band besieged is held at a dawn: its growth
// and its walls' mending), and the slices sit on the far side of the store from the siege's own code.
//
// One siege at a time, and a major event (majorEvents.ts) until the storm it hands on to begins: no home raid starts while
// it is raised, and it is not raised over one. Not saved: a load finds the train whole at home and the walls as battered
// until the band's next dawn.
import { registerMajorEvent } from './majorEvents';
import { onSessionReset } from './store/sessionHooks';
import { STRONGHOLD_GATE } from './data/stronghold';
import { BUILDABLE_BY_ID, labAssetId } from './data/buildables';
import { labCanFire, labSiegeRole } from './data/labCapabilities';
import { siteGate, siteSockets, type SocketSite } from './sites/sites';
import { isBuilt, isHomeBuilding, type PlacedBuilding } from './types';

/** where a siege is: its camp raised before the gate ('camp'), the gate down and the storm not yet begun ('breached': the
 *  player more than the storm's radius from the camp's fire), and the storm under way ('storming': assault.ts's) */
export type SiegeStage = 'camp' | 'breached' | 'storming';

export interface Siege {
  /** the band's destination: what is besieged (a band to a destination) */
  destination: string;
  stage: SiegeStage;
  /** where the camp stands — its marker, where the train is deployed; its banner beside it, where it is struck; and its
   *  tent behind, where crews are hired */
  camp: { x: number; z: number; y: number };
  banner: { x: number; z: number; y: number };
  tent: { x: number; z: number; y: number };
  /** the copies a hired crew mans, by building id, in the order they were hired */
  crews: string[];
  /** the band's sallies: waveDefense's spawn timer */
  sally: { spawnTimer: number };
}

/** the siege under way */
export const siegeState: { on: Siege | null } = { on: null };

registerMajorEvent('siege', () => !!siegeState.on && siegeState.on.stage !== 'storming');
onSessionReset(() => { siegeState.on = null; });

/** the siege at `destination`, if one is under way there */
export const siegeAt = (destination: string | null): Siege | null =>
  (destination && siegeState.on?.destination === destination ? siegeState.on : null);

/** Whether a band's stronghold has a way in: its gatehouse not standing shut — in ruins, burst open, or none at all (a
 *  band of 3's open gap) — or any piece of it lying in ruins (OD-01: a destroyed piece is a breach until repaired). A
 *  stronghold with none is besieged; one with a way in is stormed, as a camp is. */
export function strongholdWayIn(site: Pick<SocketSite, 'parts' | 'built' | 'gateOpen' | 'ruined' | 'layout'>): boolean {
  if (siteGate(site, STRONGHOLD_GATE) !== 'shut') return true;
  return siteSockets(site).some((s) => !!site.parts[s.id] && !!site.ruined?.[s.id]);
}

/** where in the train an engine goes: the cannons first, then the throwing arms, then the rest, and a ram last */
function trainRank(type: string): number {
  const role = labSiegeRole(labAssetId(type));
  if (BUILDABLE_BY_ID[type]?.pushable?.rams) return 3;
  return type === 'cannon' || role === 'cannon' ? 0 : role === 'catapult' || role === 'stone_thrower' ? 1 : 2;
}

/** whether a piece of `type` goes into the siege train: the cannon, a siege piece that fires, or a ram that is pushed —
 *  never a walls-category corner the lab lets fire, the Watch Tower, or a challenge's fixture */
export function trainEngine(type: string): boolean {
  const def = BUILDABLE_BY_ID[type];
  if (!def || def.fixture) return false;
  return type === 'cannon' || !!def.pushable?.rams || (def.category === 'siege' && labCanFire(labAssetId(type)));
}

/** whether a deployed piece is one a crew looses: any engine of the train but a ram */
export const firesCopy = (b: PlacedBuilding): boolean => !BUILDABLE_BY_ID[b.type]?.pushable?.rams;

export interface TrainRow {
  type: string;
  name: string;
  /** finished at home: each one a copy to deploy */
  home: number;
  /** deployed at `destination` */
  out: number;
}

/** The siege train at `destination`: each kind of engine finished at home (counted live — one that falls after its copy
 *  is deployed leaves that copy where it stands, and only the next deploy is the fewer), and its copies deployed there,
 *  in the order they are deployed. */
export function siegeTrain(buildings: readonly PlacedBuilding[], destination: string): TrainRow[] {
  const rows = new Map<string, TrainRow>();
  const row = (type: string) => {
    let r = rows.get(type);
    if (!r) rows.set(type, (r = { type, name: BUILDABLE_BY_ID[type]?.name ?? type, home: 0, out: 0 }));
    return r;
  };
  for (const b of buildings) {
    if (!trainEngine(b.type)) continue;
    if (isHomeBuilding(b) && isBuilt(b)) row(b.type).home++;
    else if (b.siegeOf === destination) row(b.type).out++;
  }
  return [...rows.values()].sort((a, b) => trainRank(a.type) - trainRank(b.type) || a.type.localeCompare(b.type));
}

/** the next of the train to deploy, and how many more stay after it; null with none left */
export function nextInTrain(train: readonly TrainRow[]): { row: TrainRow; more: number } | null {
  const left = train.reduce((n, r) => n + Math.max(0, r.home - r.out), 0);
  const row = train.find((r) => r.home > r.out);
  return row ? { row, more: left - 1 } : null;
}

/** seconds a deployed copy takes to reload after a shot: the player's (crewed, or fired by hand), and a hired crew's —
 *  its own cadence, an automatic emplacement's (Emplacements.tsx's unmanned) */
export const RELOAD_PLAYER = 2.4;
export const RELOAD_CREW = 4.2;

/** The copies the hired crews loose this frame: each crewed copy at the siege, loaded, that is no ram — but the one
 *  the player crews himself (his crew stands aside). Each is fired along its own aim, at the gate (fireCannon's siegeOf). */
export function crewVolleys(p: {
  copies: readonly PlacedBuilding[]; crews: readonly string[]; crewedByPlayer: string | null; reloading: (id: string) => boolean;
}): PlacedBuilding[] {
  return p.copies.filter((b) => p.crews.includes(b.id) && firesCopy(b) && b.id !== p.crewedByPlayer && !p.reloading(b.id));
}
