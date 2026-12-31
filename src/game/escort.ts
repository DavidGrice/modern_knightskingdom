// The traveler whom the player brings somewhere safely (data/realmErrands.ts): they walk behind the player in every world, and where
// they want to go somebody lies in wait for them. With those beaten the errand is done; if the traveler is knocked down, it is lost.
//
// They are one of those who are beside the player away from home (allies.ts), but one who does not fight.
import { allyState, type Fellow } from './allies';
import { useEnemyStore } from './combat';
import { errandById } from './data/npcs';
import { villagerConfig } from './data/villagerLooks';
import { majorEventOn } from './majorEvents';
import { playerState } from './playerState';
import { plotSpot } from './plotRaiders';
import { inRealm } from './realm/plan';
import { onSessionReset } from './store/sessionHooks';
import { useGameStore, type GameState } from './store/gameStore';
import { WAR_BEGINS, type Side } from './war';
import { QUESTS } from './data/quests';
import { exposeDebug } from '@/lib/debugHooks';

export const TRAVELER = 'traveler';
/** so many lie in wait */
const LIE_IN_WAIT = 3;
/** those who do, in the world where they do it, for as long as the player is there */
export const ambush: { at: string | null; ids: number[] } = { at: null, ids: [] };
const over = () => { ambush.at = null; ambush.ids = []; };
onSessionReset(over);

type St = Pick<GameState, 'sideQuest' | 'destination' | 'interior'>;
const escortOf = ({ sideQuest }: Pick<GameState, 'sideQuest'>) => {
  const errand = sideQuest && errandById(sideQuest.npcId, sideQuest.questId);
  return errand?.kind === 'escort' ? { errand, have: sideQuest!.have } : null;
};

/** Whoever walks with the player just now, if anybody: not behind a door, nor down in the Crypt. */
export function travelerWith(st: St): Fellow | null {
  const it = escortOf(st);
  if (!it || st.interior || !inRealm(st.destination)) return null;
  return {
    id: TRAVELER, name: 'Your traveler', world: st.destination, look: villagerConfig({ id: it.errand.id, name: 'Traveler', job: 'idle' }), health: 90, strike: 0, every: 1,
    post: { x: playerState.x, z: playerState.z }, follows: true,
  };
}

/** One frame of it. */
export function tickEscort(st: St & Pick<GameState, 'bumpErrand' | 'missErrand' | 'notify'>): void {
  const it = escortOf(st), { enemies, remove } = useEnemyStore.getState();
  if (ambush.at && (!it || it.have || st.destination !== ambush.at)) {
    for (const id of ambush.ids) remove(id);
    over();
  }
  if (!it || it.have) return;
  const { errand } = it;
  if (allyState[TRAVELER]?.state === 'downed') return st.missErrand('Your traveler was knocked down and has given up the journey. The errand is over.');
  if (st.destination !== errand.target || !allyState[TRAVELER]) return;
  if (ambush.at) {
    if (ambush.ids.some((id) => enemies.some((e) => e.id === id && e.mob.state !== 'dying' && !e.mob.fleeing))) return;
    over();
    return st.bumpErrand('escort', errand.target, 1);
  }
  if (majorEventOn()) return;
  const spots = Array.from({ length: LIE_IN_WAIT }, () => plotSpot(errand.target, playerState)).filter((at) => at !== null);
  if (spots.length < LIE_IN_WAIT) return; // (no place for them yet: the ground is still to come)
  ambush.at = errand.target;
  for (const { x, z } of spots) {
    useEnemyStore.getState().spawn('bandit', x, z, false, undefined, false, false, 1, false, errand.target);
    ambush.ids.push(useEnemyStore.getState().enemies.at(-1)!.id);
  }
  st.notify('Robbers have been waiting here! Keep your traveler safe.', true, 'swords');
}

const LOADED: Record<string, string> = { goods: 'realm:goods:template-07:9999:wheat', camp: 'realm:camp:template-03:0:', foes: 'realm:foes:template-01:0:', relief: 'realm:relief:template-08:0:' };
exposeDebug('__kkwar', {
  // (up to the quest of that id, or to the first of the war's)
  begin: (quest?: string) => useGameStore.setState({ completedQuests: QUESTS.slice(0, quest ? QUESTS.findIndex(({ id }) => id === quest) : QUESTS.findIndex(({ id }) => id === WAR_BEGINS) + 1).map(({ id }) => id) }),
  sway: (world: string, to: Side) => useGameStore.getState().swayPlace(world, 'camp', to),
  errand: (kind: string) => { useGameStore.setState({ sideQuest: null }); useGameStore.getState().acceptSideQuest('john', LOADED[kind] ?? `realm:${kind}:template-07:9999:`); },
});
