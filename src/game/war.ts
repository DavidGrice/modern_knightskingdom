// The war between King Leo and Cedric: whom each of the eight places holds with, what moves them, and whose side the player is on.
// A place is the player's while their settlement stands there; otherwise it leans to one of the two houses, and from HOLDS_FROM on
// that house holds it. Deeds move it (`sway`), and a little every day the riders of the two do, from the day on which the player's own
// keep is founded until the war is over.
//
// The player serves the house that they have sworn to, or a house of their own. For that one a place is won as it slips out of the
// hands of both.
//
// Pure: slices/warSlice.ts keeps it.
import { hashId, mulberry32 } from '@/lib/rng';
import { clamp } from '@/lib/math';
import { DEEDS, HOLDS_FROM, HOLDS_WITH, LEANS, MOVES, SEATS, type Holder } from './data/war';
import { worthAt } from './data/markets';
import { isFree } from './garrisons';
import type { GameState } from './store/gameStore';
import type { Alliance, ItemId, War, WarDeed } from './types';

export type Side = Alliance | 'own';
/** the last quest before the war: with it done, the war has begun */
export const WAR_BEGINS = 'paladins_keep';
/** so many of the things that moved them are remembered */
const REMEMBERED = 16;
/** a lord's own seat never leans less far to him than this */
const SEAT_AT_LEAST = 40;

type Realm = Pick<GameState, 'war' | 'settlements' | 'alliance' | 'completedQuests' | 'allegiance'>;

/** whose side the player is on */
export const sideOf = ({ alliance }: Pick<GameState, 'alliance'>): Side => alliance ?? 'own';
/** the war has begun, whether or not it is over by now */
export const hasBegun = ({ completedQuests }: Pick<Realm, 'completedQuests'>): boolean => completedQuests.includes(WAR_BEGINS);
/** the war is on: neither still to come nor over */
export const isAtWar = ({ war, completedQuests }: Pick<Realm, 'war' | 'completedQuests'>): boolean => !war.ending && hasBegun({ completedQuests });

export const leanOf = (war: War, world: string): number => war.leans[world] ?? LEANS[world] ?? 0;
const heldAt = (lean: number): Exclude<Holder, 'you'> => (lean >= HOLDS_FROM ? 'leo' : lean <= -HOLDS_FROM ? 'cedric' : 'nobody');
export function holderOf(world: string, { war, settlements }: Pick<Realm, 'war' | 'settlements'>): Holder {
  return isFree(settlements[world]) ? 'you' : heldAt(leanOf(war, world));
}
/** whether a place held by that one is on the player's side */
export const isWon = (holder: Holder, side: Side): boolean => holder === 'you' || holder === (side === 'own' ? 'nobody' : side);

/** what changes as a place is moved: the war as it is then, and whether the player's side has won or lost the place by it */
export interface Swayed { war: War; turned: 'won' | 'lost' | null }

/** A deed moves a place toward a house, or away from both (`own`). */
export function sway(st: Realm, world: string, to: Side, deed: WarDeed, day: number): Swayed | null {
  const { war } = st;
  if (!(world in LEANS) || war.ending) return null;
  const was = leanOf(war, world), by = MOVES[deed], seat = SEATS[world];
  const free = to === 'own' ? was - Math.sign(was) * Math.min(by, Math.abs(was)) : was + (to === 'leo' ? by : -by);
  const is = clamp(free, seat === 'leo' ? SEAT_AT_LEAST : -100, seat === 'cedric' ? -SEAT_AT_LEAST : 100);
  if (is === was) return null;
  const next: War = { ...war, leans: { ...war.leans, [world]: is }, moved: [...war.moved, { day, world, to, deed }].slice(-REMEMBERED) };
  const side = sideOf(st), before = isWon(holderOf(world, st), side), after = isWon(holderOf(world, { ...st, war: next }), side);
  return { war: next, turned: before === after ? null : after ? 'won' : 'lost' };
}

/** What a new day does by itself: somewhere the riders of one house talk to the people, those of the one that the player works against
 *  a little oftener. Never where a settlement of the player's is. */
export function ridersOn(st: Realm, day: number): { world: string; to: Alliance } | null {
  if (!isAtWar(st)) return null;
  const roll = mulberry32((hashId('riders of the houses') ^ Math.imul(day + 1, 0x9e3779b1)) >>> 0);
  const places = Object.keys(LEANS).filter((world) => !SEATS[world] && holderOf(world, st) !== 'you');
  if (!places.length) return null;
  const world = places[Math.floor(roll() * places.length)], side = sideOf(st), cedrics = side === 'leo' ? 0.65 : side === 'cedric' ? 0.35 : 0.5;
  return { world, to: roll() < cedrics ? 'cedric' : 'leo' };
}

/** the last thing that moved a place */
export const lastMove = (war: War, world: string) => war.moved.findLast((it) => it.world === world);
/** how many of the eight are on the player's side */
export const placesWon = (st: Realm): number => Object.keys(LEANS).filter((world) => isWon(holderOf(world, st), sideOf(st))).length;
/** whom a place holds with, in words, and what moved it last */
export function whyHeld(world: string, st: Pick<Realm, 'war' | 'settlements'>): string {
  const last = lastMove(st.war, world);
  return `${HOLDS_WITH[holderOf(world, st)]}${last ? ` ${DEEDS[last.deed]}` : ''}`;
}

/** what a good is worth in a place as things stand, or where the player is, as a share of what the merchant at home gives for it */
export const worthIn = (world: string | null, item: ItemId, st: Pick<Realm, 'war' | 'settlements' | 'alliance'>): number => (world ? worthAt(world, item, holderOf(world, st), sideOf(st)) : 1);
export const worthHere = (st: Pick<Realm, 'war' | 'settlements' | 'alliance'> & Pick<GameState, 'destination'>, item: ItemId): number => worthIn(st.destination, item, st);

/** What the story can ask to be so (data/quests.ts), and how much of it is. */
export const HELD = {
  places: placesWon,
  guards: ({ villagers }: Pick<GameState, 'villagers'>) => villagers.filter(({ job, garrison }) => job === 'defender' && garrison).length,
  castle: ({ war }: Pick<GameState, 'war'>) => Number(war.castle !== undefined),
  ending: ({ war }: Pick<GameState, 'war'>) => Number(!!war.ending),
} as const satisfies Record<string, (st: GameState) => number>;
export type Held = keyof typeof HELD;

/** How far the player leans, for whoever decides by it whether to come at them in arms: with the war over neither house does any more. */
export const pressedFor = ({ war, allegiance }: Pick<GameState, 'war' | 'allegiance'>): number => (war.ending ? 0 : allegiance);
/** whether King Leo's knights come for the player as one of Cedric's */
export const isOutlawed = ({ war, alliance }: Pick<GameState, 'war' | 'alliance'>): boolean => alliance === 'cedric' && !war.ending;
/** Whether Cedric is away from his camp, gathering his men for the last battle: his castle has been taken from him. */
export const isGathering = ({ war, alliance }: Pick<GameState, 'war' | 'alliance'>): boolean => war.castle !== undefined && !war.ending && alliance !== 'cedric';
/** Whether the Rival Castle is Cedric's own: until it is taken from him, and again for whoever has won it back for him. */
export const isTheBulls = ({ war, alliance }: Pick<GameState, 'war' | 'alliance'>): boolean => war.castle === undefined || alliance === 'cedric';
