// Travelling by road to a place one has been to: on the back of a horse of one's own from wherever one is, or on the merchant's cart from
// any signpost, for some coins. What the travel map offers, and what comes of it. (Where one has never been one has to go oneself.)
import { buildingsIn } from '../byWorld';
import { foesIn } from '../combat';
import { destinationOpen, lockReason } from '../data/campaign';
import { isChallengeGround, TEMPLATE_ARRIVAL_SPAWN, WORLD_DESTINATION_BY_ID } from '../data/worlds';
import { begin } from '../encounters/director';
import { DECK } from '../encounters/deck';
import { roadNow } from '../encounters/now';
import { tension } from '../encounters/picker';
import { worldEnv } from '../env';
import { isLaid } from '../ground';
import { majorEventOn } from '../majorEvents';
import { playerState } from '../playerState';
import { comeBy } from '../realm/challengeGates';
import { HOME_REACH, inRealm, placeOn } from '../realm/plan';
import { alongLine } from '../realm/lines';
import type { Point } from '../realm/routes';
import { byASignpost } from '../realm/signposts';
import { horses, mountHorse, mountOf, riddenByAlly, ridingState, stabledHorses } from '../riding';
import { useGameStore, type GameState } from '../store/gameStore';
import { joustNow } from '../tilt/now';
import { isBuilt } from '../types';
import { audio } from '@/lib/audio';
import { inSentence } from '@/lib/words';
import { cartState } from '../carts';
import { defenderOrders, defenderState, orderFor } from '../defenders';
import { arrived } from '../realm/crossing';
import { beginJourney, journeyNow, longWay } from './journey';
import { BY_SEA, farOffTheWay, HOME, wayTo, type Goal } from './ways';

/** metres a second, on a horse that gallops where it can, on one that is changed for a fresh one, and on the cart */
const PACE = { ride: 11, fresh: 14.5, cart: 6 } as const;
/** coins for the cart: so many in any case, and one more for so many metres */
const FARE = 2, A_COIN = 400;
export const fareFor = (metres: number): number => FARE + Math.round(metres / A_COIN);

/** how near a horse of theirs has to stand for them to be up on it at once (metres) */
const TO_HAND = 30;
/** The horse they would ride: the one they are on, one of their own near by, or, at home, one out of the stable. */
export function horseToHand(st: Pick<GameState, 'destination'>): string | null {
  if (ridingState.active) return ridingState.horseId;
  if (st.destination === null || inRealm(st.destination)) {
    const own = stabledHorses.ids.map((id) => horses[id]).filter((h) => h && h.world === st.destination && !riddenByAlly(h.id));
    const { x, z } = playerState, isAtHome = st.destination === null && Math.max(Math.abs(x), Math.abs(z)) <= HOME_REACH;
    const near = own.filter((h) => Math.hypot(h.x - x, h.z - z) < TO_HAND || (isAtHome && !h.out)).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
    return near[0]?.id ?? null;
  }
  return null;
}
/** whether there are fresh horses to be had where they set out: a settlement of theirs with a stable */
const isFresh = (st: Pick<GameState, 'destination' | 'settlements' | 'buildings'>): boolean => (
  !!st.destination && !!st.settlements[st.destination] && buildingsIn(st.buildings, st.destination).some((b) => b.type === 'stable' && isBuilt(b))
);

export type Offer = {
  /** by what one can go there now, or null: then `why` says why not */
  by: 'ride' | 'cart' | null;
  why?: string;
  fare: number;
  metres: number;
  /** what the clock says then (0 to 1, as the day's), and how long it takes (seconds) */
  arrives: number;
  takes: number;
  /** they have not been there, and can have the way shown to them */
  isUnseen?: boolean;
};

const FOES_NEAR = 25;
/** What the travel map says of the way to a place for whoever stands where the player does. */
export function offerTo(goal: Goal, st: GameState = useGameStore.getState()): Offer {
  const { x, z } = playerState, from = st.destination, none = (why: string, more: Partial<Offer> = {}): Offer => ({ by: null, why, fare: 0, metres: 0, arrives: worldEnv.time, takes: 0, ...more });
  if (!inRealm(from) || st.interior) return none('Go out of here first.');
  if (goal !== HOME && !destinationOpen(goal, st.visitedWorlds, st.campaign)) return none(`It is not open to you yet. ${lockReason(goal)}`);
  if ((goal === BY_SEA) !== (from === BY_SEA)) return none(from === BY_SEA ? 'No road goes over the sea. The ferry lies at the landing stage.' : 'No road goes there, only the ferry. It lies at the pier of the Lantern Harbor.', { isUnseen: from !== BY_SEA && !st.visitedWorlds.includes(goal) });
  const way = wayTo(goal, from, x, z), metres = way ? longWay(way) : 0;
  if (!way) return none('No road goes there.');
  if (goal !== HOME && !st.visitedWorlds.includes(goal)) return none('You have never been there, so you have to find it yourself, on foot or on horseback.', { metres, isUnseen: true });
  if (cartState.pushingId) return none('Let go of the cart first.', { metres });
  if (joustNow() || journeyNow()) return none('Not now.', { metres });
  if (foesIn(from).some(({ mob }) => mob.state !== 'dying' && Math.hypot(mob.x - x, mob.z - z) < FOES_NEAR)) return none('Not with foes so near.', { metres });
  const by = horseToHand(st) ? 'ride' : 'cart', takes = metres / (by === 'cart' ? PACE.cart : (isFresh(st) ? PACE.fresh : PACE.ride) * st.gifts.rideTimes);
  const fare = by === 'cart' ? fareFor(metres) : 0, offer: Offer = { by, fare, metres, takes, arrives: (worldEnv.time + takes / worldEnv.dayLength) % 1 };
  if (by === 'ride') return offer;
  if (!byASignpost(from, x, z)) return { ...offer, by: null, why: `The merchant's cart leaves from the signposts. With a horse of your own beside you, you can ride there from anywhere.` };
  if ((st.inventory.gold ?? 0) < fare) return { ...offer, by: null, why: `The merchant's cart would take you there for ${fare} gold, which you do not have. A horse of your own would cost you nothing.` };
  return offer;
}

/** The guards who ride along: those who follow the player, and have a horse. */
const escorts = (st: GameState): string[] => st.villagers.filter(({ id }) => mountOf(id) && orderFor(id) === 'follow' && defenderState[id]?.state === 'ok').map(({ id }) => id);

/** how likely it is that a rider is stopped: so much for each measure of how bad the roads are (encounters/picker.ts), and no more than
 *  that; and each guard who rides along halves what is left of it */
const STOPPED = 0.1, AT_MOST = 0.3;
/** how much of the way may be behind them then, and how far off every place the spot has to be (metres) */
const SOMEWHERE = [0.3, 0.75] as const, IN_THE_OPEN = 60;
const isOut = (x: number, z: number): boolean => Math.max(Math.abs(x), Math.abs(z)) > HOME_REACH + IN_THE_OPEN
  && [[0, 0], [IN_THE_OPEN, 0], [-IN_THE_OPEN, 0], [0, IN_THE_OPEN], [0, -IN_THE_OPEN]].every(([a, b]) => placeOn(x + a, z + b) === null);
/** where on the way they are stopped (metres), or null if nobody does that */
export function stoppedAt(way: readonly Point[], guards = 0, rnd: () => number = Math.random): number | null {
  if (majorEventOn() || rnd() >= Math.min(AT_MOST, STOPPED * tension(roadNow())) / 2 ** guards) return null;
  const s = longWay(way) * (SOMEWHERE[0] + rnd() * (SOMEWHERE[1] - SOMEWHERE[0])), { x, z } = alongLine(way, s);
  return isOut(x, z) ? s : null;
}
function stopThem(): void {
  if (begin(DECK.find(({ id }) => id === 'highwayman')!)) useGameStore.getState().notify('Somebody is in your way! Once you are rid of them you can ride on by the map.', false, 'swords');
}

/** The player sets out for `goal`, or for somebody there (`poi`): as the travel map offers it. */
export function setOut(goal: Goal, poi?: string): boolean {
  const st = useGameStore.getState(), offer = offerTo(goal, st);
  if (!offer.by) { st.notify(offer.why!); return false; }
  const way = wayTo(goal, st.destination, playerState.x, playerState.z)!, rides = offer.by === 'ride', guards = rides ? escorts(st) : [];
  if (!rides) st.addItems({ gold: -offer.fare });
  else if (!ridingState.active) mountHorse(horseToHand(st)!);
  const stopped = rides ? stoppedAt(way, guards.length) : null, long = longWay(way), name = goal === HOME ? 'home' : `to ${inSentence(WORLD_DESTINATION_BY_ID[goal].name)}`;
  st.setPanel('none');
  audio.play('canter', 0.8);
  st.notify(rides ? `You ride ${name}${guards.length ? `, and ${guards.length > 1 ? 'your guards ride' : 'your guard rides'} along` : ''}.` : `The merchant's cart takes you ${name}.`);
  beginJourney({
    by: offer.by, way, off: farOffTheWay(goal, st.destination, playerState.x, playerState.z), goes: stopped ?? long, takes: offer.takes * ((stopped ?? long) / long),
    arrive: (s) => (stopped === null ? arriveAt(goal, alongLine(way, s), guards, poi, s === long) : putDown(alongLine(way, s), guards)),
    ...(stopped !== null && { then: stopThem }),
  });
  return true;
}

/** They are there, on the road, with all who came along. */
export function putDown({ x, z, dx, dz }: { x: number; z: number; dx: number; dz: number }, guards: readonly string[], yaw = Math.atan2(-dx, -dz)): boolean {
  const at = { x, z, yaw }, there = placeOn(x, z);
  playerState.pendingTeleport = at;
  useGameStore.getState().comeTo(there);
  arrived({ ...at, place: there });
  // (the guards of the homestead go into no other place: they are left at its edge, and turn back)
  guards.forEach((id, i) => {
    const ds = defenderState[id];
    if (there === null && ds) Object.assign(ds, { x: x - dx * (3 + 2 * i) + dz * 1.5, z: z - dz * (3 + 2 * i) - dx * 1.5 });
    else delete defenderOrders.overrides[id];
  });
  return true;
}
/** (a land that is not there yet, or somebody who is asked for by name: they are put there as the ground comes. And into Richard's grounds
 *  one goes by their gates. Whoever has come to the end of the way in the dark looks at the place, as all do who arrive there.) Whether they
 *  are on the road, and ride the last of it */
function arriveAt(goal: Goal, at: ReturnType<typeof alongLine>, guards: readonly string[], poi: string | undefined, isEnd: boolean): boolean {
  const st = useGameStore.getState();
  if (goal === HOME || (!poi && !isChallengeGround(goal) && isLaid(goal))) return putDown(at, guards, isEnd ? TEMPLATE_ARRIVAL_SPAWN[goal]?.yaw : undefined);
  st.travelTo(goal, poi);
  if (isChallengeGround(goal)) comeBy(goal);
  return false;
}
