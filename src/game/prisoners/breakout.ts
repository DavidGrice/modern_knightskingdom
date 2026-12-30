// More prisoners than a jail has room for: one night they break out, all of them, and so does whoever sits in a jail that falls. Who
// that is, the store says (store/slices/prisonerSlice.ts); here they come out by the door and run for the road. They are foes again,
// like a raider who has had enough, so that they can be beaten and bound once more. Whoever gets off the map is gone.
import { exposeDebug } from '@/lib/debugHooks';
import { hashId, mulberry32 } from '@/lib/rng';
import { captainNo, leaderOf } from '../captains';
import { useEnemyStore } from '../combat';
import { asCaptain, isCaptainOut } from '../combat/captain';
import { enemyArms } from '../combat/fightClips';
import { onDayRollover } from '../dayRollover';
import { isOpen } from '../encounters/folk';
import type { Spot } from '../encounters/types';
import { hideoutOf } from '../hideouts';
import { majorEventOn } from '../majorEvents';
import { getNavGrid, navReachable } from '../navgrid';
import { useGameStore } from '../store/gameStore';
import type { PlacedBuilding, Prisoner } from '../types';
import { comesOut, doorstep } from './inmates';
import { jailsOf, lookOf, tooMany } from './rules';

/** how likely it is in one night with one too many in a jail, and what each further one adds */
const ODDS = 1 / 3, MORE = 1 / 6;
export const oddsOf = (jail: PlacedBuilding, prisoners: readonly Prisoner[]): number => {
  const many = tooMany(jail, prisoners);
  return many && ODDS + MORE * (many - 1);
};

/** how fast the first of them comes out, and how much slower each after him: one after the other they get through the door (metres a
 *  second) */
const FIRST = 3.2, AFTER = 0.4;
/** how far apart they are before the door (metres), and round what is in the way there the others stand in rings */
const APART = 0.9;
const ROUND_IT = [1, 2, 3].flatMap((ring) => Array.from({ length: 6 * ring }, (_, i) => {
  const angle = (i / (6 * ring)) * 2 * Math.PI;
  return { x: Math.sin(angle) * ring * APART, z: Math.cos(angle) * ring * APART };
}));
/** a place for each of so many who come out at `door`, side by side */
function placesAt(door: Spot, many: number): Spot[] {
  const taken: Spot[] = [], { x, z } = isOpen(null, door.x, door.z) ? door : getNavGrid(null).nearestWalkable(door.x, door.z) ?? door;
  for (let i = 0; i < many; i++) {
    const inLine = { x: (i - (many - 1) / 2) * APART, z: 0 };
    const spots = [inLine, ...ROUND_IT].map((by) => ({ x: x + by.x, z: z + by.z }));
    taken.push(spots.find((at) => isOpen(null, at.x, at.z) && navReachable(x, z, at.x, at.z)
      && taken.every((one) => Math.hypot(one.x - at.x, one.z - at.z) > APART / 2)) ?? { x, z });
  }
  return taken;
}

/** he is a foe, and runs as a raider does who has had enough (but counts to no raid: enemyStore.ts's ofRaid) */
function onTheRun(p: Prisoner, { x, z }: Spot): void {
  const store = useEnemyStore.getState(), { hideouts } = useGameStore.getState();
  store.spawn(p.kind, x, z, true, undefined, false, false, 1, false, null);
  const foe = useEnemyStore.getState().enemies.at(-1)!, captain = p.band && p.captain ? captainNo(p.band, p.captain) : null;
  if (captain) asCaptain(foe, captain, p.band!);
  else foe.who = { name: p.name, look: lookOf(p), arms: enemyArms(foe) };
  const row = captain && hideoutOf(hideouts, p.band!);
  // (on foot, without the engine that a siege crew sets up, and with nothing in the pocket)
  Object.assign(foe, { escaped: p, leads: row && leaderOf(row).n === p.captain!.n ? p.band! : undefined, mountAsset: undefined, engine: undefined, inventory: {} });
  Object.assign(foe.mob, { x, z, homeX: x, homeZ: z, fleeing: true });
}

/** They come out of the jail: by its door, or, if that has fallen, from where it stood. (Nobody goes after them who is not there.) */
function getOut(gone: readonly Prisoner[], jail: PlacedBuilding, falls = false): void {
  if (!gone.length || useGameStore.getState().destination) return;
  const places = placesAt(doorstep(jail) ?? jail, gone.length);
  gone.forEach((p, i) => comesOut(p.id, jail, places[i], FIRST - AFTER * i, falls, () => onTheRun(p, places[i])));
}

export function breakOut(jail: PlacedBuilding): void {
  getOut(useGameStore.getState().breakOut(jail.id, isCaptainOut), jail);
}

// One jail a night, and not on top of a raid or a dragon; nor one in whose room the player is, or they would vanish before his eyes.
onDayRollover((day) => {
  const { character, buildings, prisoners, interior } = useGameStore.getState();
  if (!character || !prisoners.length || majorEventOn()) return;
  const jail = jailsOf(buildings).find((b) => b.id !== interior && mulberry32(hashId(`${b.id}:${day}`))() < oddsOf(b, prisoners));
  if (jail) breakOut(jail);
});

// (whatever brought a jail down, and wherever the player is)
useGameStore.subscribe((s, before) => {
  if (s.buildings === before.buildings) return;
  const gone = s.jailsHold(isCaptainOut);
  for (const jail of before.buildings) getOut(gone.filter((p) => p.jail === jail.id), jail, true);
});

// test hook (window.__kkbreakout): the jail's prisoners break out now
exposeDebug('__kkbreakout', (id: string) => { const jail = jailsOf(useGameStore.getState().buildings).find((b) => b.id === id); if (jail) breakOut(jail); });
