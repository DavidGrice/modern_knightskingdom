// Whether the castles of the worlds (data/castles.ts) stand open: the drawbridge is down then and the portcullis up, and one can
// walk in. Nobody works them but the people within. King Leo's castle and Storm's are open while the court sits, and shut for the
// night. Cedric's is shut, but to his own men, and once he is beaten there is nobody left to shut it, until the war comes to it.
//
// The castles of Richard's challenge grounds (challengeGrounds/plan.ts) stand as his challenge has them (campaign.ts, campaignGates):
// at the first the player works the bridge and then the gate themselves, at others both are shut until the danger is over.
//
// (It is the way in by the bridge that is shut. The original's keep has no wall behind its two wings, so whoever climbs the hill
// from the back gets in there at any time.)
//
// As a traveller comes to a world its castle is already as it should be by then. From there on it opens and shuts before their
// eyes, and waits with that while they are in the way of it.
import { audio } from '@/lib/audio';
import { worldToOwn } from '@/lib/math';
import { UNIT } from '@/lib/scale';
import { campaignGates } from './campaign';
import { castleFootOf } from './challengeGrounds/plan';
import type { GateName } from './data/campaign';
import { CASTLE_AT, type CastleWorld, type Footing } from './data/castles';
import { isCourtHours } from './data/npcs';
import { isChallengeGround } from './data/worlds';
import { worldEnv } from './env';
import { CASTLE_QUEST, isGateDown } from './castleState';
import { activeQuestOf, useGameStore } from './store/gameStore';

/** whether each of the two is open: the bridge down, the gate up */
export type Stands = Readonly<Record<GateName, boolean>>;
const both = (open: boolean): Stands => ({ drawbridge: open, portcullis: open });

const whileTheCourtSits = () => isCourtHours(worldEnv.time);
/** the Rival Castle: to Cedric's men, or once he is beaten; but not while the war is about it (castleSiege.ts): then somebody holds it
 *  against the player, until they have broken its gate, or it is theirs */
const asTheWarHasIt = () => {
  const { alliance, defeatedCedric, war, completedQuests } = useGameStore.getState();
  if (war.castle !== undefined || war.ending || isGateDown()) return true;
  return activeQuestOf(completedQuests)?.id !== CASTLE_QUEST && (defeatedCedric || alliance === 'cedric');
};
const SHOULD_BE_OPEN: Readonly<Record<CastleWorld, () => boolean>> = {
  'template-01': whileTheCourtSits, 'template-05': asTheWarHasIt, 'template-06': whileTheCourtSits,
};
const isOfTheWorlds = (world: string): world is CastleWorld => world in SHOULD_BE_OPEN;
/** where the castle of a world is told from; null for a world that has none */
const footOf = (world: string | null): Footing | null => (
  world === null ? null : isOfTheWorlds(world) ? CASTLE_AT[world] : isChallengeGround(world) ? castleFootOf(world) : null
);
const shouldStand = (world: string): Stands => (isOfTheWorlds(world) ? both(SHOULD_BE_OPEN[world]()) : campaignGates(world, useGameStore.getState().campaign));

/** the castle of the world where the player is, as it stands now */
let here: { world: string; stands: Stands } | null = null;

const SHUT = both(false);
/** how the castle of a world stands; shut for a world that has none */
export const castleStands = (world: string): Stands => (!footOf(world) ? SHUT : here?.world === world ? here.stands : shouldStand(world));
/** whether one can walk into it */
export const castleStandsOpen = (world: string): boolean => { const { drawbridge, portcullis } = castleStands(world); return drawbridge && portcullis; };

/** What must be clear before the bridge moves, in units, about the foot of it (data/castles.ts): half as wide as this, and
 *  from here to there along the way in. It comes down on whoever is under it, and as the castle is shut one is shut in. (A gate that
 *  goes up is in nobody's way.) */
const UNDER = { half: 40, from: -110, to: 20 }, WITHIN = { half: 200, from: -290, to: 20 };
function inTheWay(foot: Footing, { half, from, to }: typeof UNDER, x: number, z: number): boolean {
  const { u, v } = worldToOwn(foot, x, z);
  return Math.abs(u) < half * UNIT && v > from * UNIT && v < to * UNIT;
}

/** what the player has just set going with their own hands, and heard as they did */
let worked: GateName | null = null;
/** The player works the bridge or the gate of a challenge ground: it is heard at once, and moves as soon as nobody is in its way. */
export function workGate(gate: GateName): void {
  worked = gate;
  audio.play(gate, 0.8);
}

/** Looks after the castle of `world`, where the player is, who stands at (x, z): twice a second (worldTick.ts's sweep). */
export function tendCastle(world: string | null, x: number, z: number): void {
  const foot = footOf(world);
  if (here?.world !== world) worked = null;
  if (!world || !foot) {
    here = null;
    return;
  }
  const should = shouldStand(world), isWithin = inTheWay(foot, WITHIN, x, z);
  if (here?.world !== world) here = { world, stands: isWithin ? both(true) : should }; // (nobody is found locked in)
  const { stands } = here;
  const isHeld = { drawbridge: should.drawbridge ? inTheWay(foot, UNDER, x, z) : isWithin, portcullis: !should.portcullis && isWithin };
  const moves = (gate: GateName) => stands[gate] !== should[gate] && !isHeld[gate];
  const bridge = moves('drawbridge'), gate = moves('portcullis');
  if (!bridge && !gate) return;
  here.stands = { drawbridge: bridge ? should.drawbridge : stands.drawbridge, portcullis: gate ? should.portcullis : stands.portcullis };
  const heard = bridge ? 'drawbridge' : 'portcullis';
  if (worked !== heard) audio.playAt(heard, foot.x, foot.z);
  worked = null;
}
