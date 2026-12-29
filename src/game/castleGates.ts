// Whether the castles of the worlds (data/castles.ts) stand open: the drawbridge is down then and the portcullis up, and one can
// walk in. Nobody works them but the people within. King Leo's castle and Storm's are open while the court sits, and shut for the
// night. Cedric's is shut, but to his own men, and once he is beaten there is nobody left to shut it.
//
// (It is the way in by the bridge that is shut. The original's keep has no wall behind its two wings, so whoever climbs the hill
// from the back gets in there at any time.)
//
// As a traveller comes to a world its castle is already as it should be by then. From there on it opens and shuts before their
// eyes, and waits with that while they are in the way of it.
import { audio } from '@/lib/audio';
import { worldToOwn } from '@/lib/math';
import { UNIT } from '@/lib/scale';
import { CASTLE_AT, type CastleWorld } from './data/castles';
import { isCourtHours } from './data/npcs';
import { worldEnv } from './env';
import { useGameStore } from './store/gameStore';

const whileTheCourtSits = () => isCourtHours(worldEnv.time);
const toCedricsMen = () => {
  const { alliance, defeatedCedric } = useGameStore.getState();
  return defeatedCedric || alliance === 'cedric';
};
const SHOULD_BE_OPEN: Readonly<Record<CastleWorld, () => boolean>> = {
  'template-01': whileTheCourtSits, 'template-05': toCedricsMen, 'template-06': whileTheCourtSits,
};
const hasCastle = (world: string | null): world is CastleWorld => world !== null && world in SHOULD_BE_OPEN;

/** the castle of the world where the player is, as it stands now */
let here: { world: CastleWorld; open: boolean } | null = null;

/** whether the castle of a world stands open; false for a world that has none */
export const castleStandsOpen = (world: string): boolean => (
  hasCastle(world) && (here?.world === world ? here.open : SHOULD_BE_OPEN[world]())
);

/** What must be clear before the gate moves, in units, about the foot of the bridge (data/castles.ts): half as wide as this, and
 *  from here to there along the way in. A bridge comes down on whoever is under it, and one is shut in as it goes up. */
const UNDER = { half: 40, from: -110, to: 20 }, WITHIN = { half: 200, from: -290, to: 20 };
function inTheWay(world: CastleWorld, open: boolean, x: number, z: number): boolean {
  const { half, from, to } = open ? WITHIN : UNDER, { u, v } = worldToOwn(CASTLE_AT[world], x, z);
  return Math.abs(u) < half * UNIT && v > from * UNIT && v < to * UNIT;
}

/** Looks after the castle of `world`, where the player is, who stands at (x, z): twice a second (worldTick.ts's sweep). */
export function tendCastle(world: string | null, x: number, z: number): void {
  if (!hasCastle(world)) {
    here = null;
    return;
  }
  const open = SHOULD_BE_OPEN[world]();
  if (here?.world !== world) here = { world, open: open || inTheWay(world, true, x, z) }; // (nobody is found locked in)
  if (here.open === open || inTheWay(world, here.open, x, z)) return;
  here.open = open;
  audio.playAt('drawbridge', CASTLE_AT[world].x, CASTLE_AT[world].z);
}
