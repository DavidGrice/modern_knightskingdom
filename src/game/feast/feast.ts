// A feast at home. By the fire there the player can call one (offers.ts): ten dishes leave the stores, a horn is blown, tables, tents
// and flags stand round the fire (plan.ts), everybody who lives there leaves their work (ai/actions/goToFeast.ts), and guests and a
// minstrel come up the road. They eat, they sing, they go home again, and everybody at the homestead is in good spirits for
// three days (data/feast.ts, contentment.ts).
//
// Nothing of what one sees is saved: that there was a feast, and when, is in the Chronicle from the moment it is called. So it
// may be broken off at any time, by a raid, by the rain, or because the player rides away, and nobody loses anything by it.
//
// components/encounters/Roads.tsx steps this in the world's own frame, and draws the guests as it does everybody on the road.
import { DRAUGHT, DRINKS, RESTS } from '@/ai/actions/eatSupper';
import { audio } from '@/lib/audio';
import { exposeDebug } from '@/lib/debugHooks';
import { clamp } from '@/lib/math';
import { pick } from '@/lib/rng';
import { listed } from '@/lib/words';
import { sizeFor } from '../data/buildables';
import { sizeOf } from '../data/dressing';
import { feastFare, isMerry, MERRY_FOR } from '../data/feast';
import { FAREWELLS, GUESTS_SAY, MINSTREL_SAYS, SONGS, TOASTS } from '../data/feastWords';
import { OF_THE_LISTS, TO_THE_LISTS } from '../data/listsWords';
import { amountOf } from '../data/items';
import { roadEntry } from '../data/road';
import type { Saying } from '../data/villageTalk';
import { BED_FROM, isBedtime } from '../data/villagers';
import { onNightSkipped } from '../dayRollover';
import { addFolk, gesture, go, inTalk, removeFolk, stand } from '../encounters/folk';
import { somebody, type Garb } from '../encounters/people';
import { away, berthNear, canGo, unseen } from '../encounters/spots';
import { closeTalk, openTalk, sayings } from '../encounters/talk';
import type { Folk, Spot, Step } from '../encounters/types';
import { worldEnv } from '../env';
import { yawTo } from '../facing';
import { placesRound } from '../fireside';
import { groundYIn } from '../ground';
import { wayfarers } from '../interaction/wayfarers';
import { onKnockOut } from '../knockOutHooks';
import { majorEventOn } from '../majorEvents';
import { findPath, HOME_NAV_CELLS, navReachable, rebuildNav } from '../navgrid';
import type { Offer } from '../offers';
import { playerState } from '../playerState';
import type { Setting } from '../scenery';
import { eatsHere } from '../supper';
import { onSessionReset } from '../store/sessionHooks';
import { useGameStore, type GameState } from '../store/gameStore';
import { callOut } from '../subtitles';
import { isFeastDayThere } from '../tilt/feastDay';
import { isBuilt, isHome, type ItemId, type PlacedBuilding, type Villager } from '../types';
import { feastCalls, feastNow, placeFor, setFeast, type Feast, type Place } from './now';
import { placesAt, setOut } from './plan';

/** how near the fire the player calls to a feast (metres) */
const BY_THE_FIRE = 6;
/** ...and not while there is somebody of the road so near, who may want something else of him */
const PASSING = 4;
/** in more rain than this nobody has a feast */
const WET = 0.15;

/** So many guests come, the last of them the minstrel, one after the other so many seconds apart, at such a pace (metres a second);
 *  and with room for few, one at least besides the minstrel. */
const GUESTS = 5, FEWEST = 2, APART = 1.4, PACE = 2.1, HURRY = 4.6;
/** how far from the player they are seen first, if there is a spot on the road where he does not see them turn up */
const COME_FROM = [32, 75] as const;
/** The seconds for which they are waited for, at the least and at the most; for which everybody eats; and after which what is left of
 *  the feast is cleared away whether anybody looks or not. */
const GATHERS = [14, 50] as const, EATS = 80, CLEARED = 60;
/** One can be called from eight in the morning until half past five; or, with short days, as long as it is over by bedtime. */
const isInTime = (time: number): boolean => time >= 8 / 24 && time <= Math.min(17.5 / 24, BED_FROM - (GATHERS[1] + EATS) / worldEnv.dayLength);
/** when the toast is called, and when the song begins, a line every so many seconds (from when everybody eats) */
const TOAST = 3, SONG = 12, LINE = 5.5;
/** nobody hears them from farther off (metres) */
const IN_EARSHOT = 26;
/** four looks a second at what goes on are enough */
const LOOK = 0.25;

interface Guest {
  folk: Folk;
  /** the minstrel stands and sings */
  sings: boolean;
  /** what they have to say */
  says: readonly Saying[];
  place: Place;
  /** where they came from, and on from there */
  home: Step[];
  /** the seconds until they set out */
  waits: number;
  /** they are at their place, for so many seconds; -1: they are not yet */
  there: number;
  /** they are on their way home */
  leaves?: true;
}
let guests: Guest[] = [], since = 0, said = 0, song: readonly string[] = [];
/** the buildings that stood when it was called, each where it stood: whatever else stands there now was built since */
let stood = new Set<string>();
const asItStands = ({ id, x, z, rot }: PlacedBuilding): string => `${id} ${x} ${z} ${rot}`;

type Home = Pick<GameState, 'destination' | 'buildings' | 'chronicle' | 'inventory' | 'interior'>;

/** the fire at home that the player stands by */
const fireBy = ({ buildings }: Pick<Home, 'buildings'>): PlacedBuilding | null => (
  buildings.filter((b) => b.type === 'campfire' && isBuilt(b) && isHome(b) && away(b) < BY_THE_FIRE).sort((a, b) => away(a) - away(b))[0] ?? null
);

/** what spoils a feast, or keeps the player from calling one */
const isSpoiled = (): boolean => !!majorEventOn() || worldEnv.rain > WET || isBedtime(worldEnv.time);

/** What the player is offered by the fire at home: to call a feast. Null if one is not to be had now. */
export function feastOffer(st: Home): Offer | null {
  const { time, dayCount } = worldEnv;
  if (st.destination || st.interior || feastNow() || !isInTime(time) || isSpoiled() || isMerry(st.chronicle, dayCount)) return null;
  const fire = fireBy(st), fare = fire && feastFare(st.inventory);
  if (!fare || wayfarers(null).some((w) => away(w) < PASSING)) return null;
  return {
    mark: 'horn',
    words: 'Call a feast',
    more: `${listed(Object.entries(fare).map(([dish, many]) => amountOf(dish as ItemId, many)))} from your stores, and everybody is in good spirits for ${MERRY_FOR} days`,
    accept: callFeast,
  };
}

/** The player calls everybody to a feast, by the fire he stands by. */
export function callFeast(): void {
  const st = useGameStore.getState(), fire = fireBy(st);
  if (!fire || !feastOffer(st)) return;
  // (it is of no use to blow a horn for guests who cannot come in)
  rebuildNav();
  const entry = roadEntry(), by = [...placesRound(null, fire)].find((at) => navReachable(entry.x, entry.z, at.x, at.z));
  if (!by) {
    st.notify('No guest could come to this fire. Open a way to it from the road, and call them then.');
    return;
  }
  if (!st.layFeast()) return;
  drop();
  stood = new Set(st.buildings.map(asItStands));
  const feast: Feast = { fire: { id: fire.id, x: fire.x, z: fire.z }, set: setOut(fire, by, st), places: [], taken: new Map(), part: 'comes', since: 0 };
  setFeast(feast);
  rebuildNav();
  feast.places = placesAt(fire, by, feast.set); // (where there is room beside all that, and a way there)
  song = pick(SONGS);
  said = 0;
  invite(feast, by, st.villagers);
  audio.play('horn', 0.6);
  st.notify('Your horn calls everybody to a feast. Guests are on their way.', true);
}

/** Where guests may be: at the tables across from the player's own people, on half of the seats at the most, or by the fire where
 *  these come last. */
const forGuests = (places: readonly Place[], sings: boolean): Place[] => {
  const seats = places.filter((p) => p.seat), round = places.filter((p) => !p.seat).reverse();
  return sings ? round : [...seats.slice(Math.ceil(seats.length / 2)).reverse(), ...round];
};

/** Who comes: no more than find room beside everybody who lives there. */
function invite({ places }: Feast, by: Spot, villagers: readonly Villager[]): void {
  const known = villagers.map((v) => v.name), many = clamp(places.length - villagers.filter(eatsHere).length, FEWEST, GUESTS);
  const from = berthNear(null, COME_FROM, Math.random, (spot) => navReachable(spot.x, spot.z, by.x, by.z)), at: Spot = from ?? roadEntry(), words = [...GUESTS_SAY].sort(() => Math.random() - 0.5), of = isFeastDayThere(useGameStore.getState()) ? [OF_THE_LISTS] : [];
  for (let i = 0; i < many; i++) {
    const sings = i === many - 1, garb: Garb = sings || i === 1 ? 'bright' : 'plain', who = somebody(Math.random, garb, undefined, known);
    known.push(who.name);
    const folk = addFolk({ name: who.name, what: sings ? 'a minstrel' : 'a guest at your feast', look: who.look }, at, null, yawTo(at, playerState), { do: 'stand', heedless: true });
    const place = placeFor(folk.id, forGuests(places, sings));
    if (!place) { removeFolk([folk]); continue; }
    guests.push({ folk, sings, says: sings ? MINSTREL_SAYS : [words[i % words.length], ...(i ? [] : of)], place, home: [at, ...(from?.back ?? [])], waits: i * APART, there: -1 });
  }
}

function talkTo(folk: Folk, words: readonly Saying[]): void {
  const name = useGameStore.getState().character?.name;
  audio.play('villager', 0.8, false);
  openTalk(folk, sayings(words, `To your health${name ? `, ${name}` : ''}!`, { words: 'Enjoy the feast.', mark: 'hand' }, () => gesture(folk, 'anim_c_pleased', 2.4)), '0', 'At the feast');
}

const isAt = (f: Spot, to: Spot): boolean => Math.hypot(f.x - to.x, f.z - to.z) < 1.2;
const onFloor = ({ x, z }: Spot): Step => ({ x, z, y: groundYIn(null, x, z) });

/** The way from one spot to another, also where it is a long way round to the gate: whoever only walks somewhere does not look so far
 *  for one (nav/grid.ts), and would stand before the wall. (The last bit of it is a straight one: to a seat from the nearest cell
 *  that is open, and through nothing.) */
function wayTo(from: Spot, to: Spot): Step[] {
  const corners = findPath(from.x, from.z, to.x, to.z, HOME_NAV_CELLS);
  return corners ? [...corners, onFloor(to)] : [{ x: to.x, z: to.z }];
}

/** they come to their place: to the bench, over it and down, or to a spot by the fire */
function comeIn(g: Guest): void {
  const { folk, place: { at } } = g;
  g.waits = 0;
  go(folk, wayTo(folk, at), PACE, () => {
    const { seat } = g.place;
    // (whoever gets no nearer to a seat than this has it standing)
    if (seat && isAt(folk, at)) go(folk, [onFloor(seat)], PACE, () => settle(g));
    else settle(g, false);
  });
}
/** ...and there they are */
function settle(g: Guest, sits = !!g.place.seat): void {
  const { folk, place: { seat, at, about } } = g;
  if (sits && seat) Object.assign(folk, { ...onFloor(seat), y: undefined, yaw: seat.yaw, held: 'seated', seat: seat.y - groundYIn(null, seat.x, seat.z) });
  folk.offers = { label: `Talk to ${folk.name}`, take: () => talkTo(folk, g.says) };
  g.there = Math.random() * DRAUGHT * 2;
  stand(folk, { heedless: true, post: sits && seat ? seat.yaw : yawTo(isAt(folk, at) ? at : folk, about) });
  folk.yaw = folk.post;
}
/** at once, while nobody sees it */
function beThere(g: Guest): void {
  if (g.leaves || g.there >= 0) return;
  Object.assign(g.folk, g.place.at);
  settle(g);
}

/** What they do at their place: a draught, a rest, and so on; the minstrel sings. */
function feasts(g: Guest, dt: number, part: Feast['part']): void {
  const before = g.folk.doing;
  g.there += dt;
  const drinks = Math.floor(g.there / DRAUGHT) % 2 === 0, clip = part === 'comes' ? undefined : g.sings ? 'anim_r_announce' : drinks ? DRINKS : RESTS;
  g.folk.cup = !g.sings && part !== 'comes' && (g.folk.held === 'seated' || drinks);
  if (before.do === 'stand' && before.clip !== clip) stand(g.folk, { clip, heedless: part !== 'comes', post: g.folk.post });
}

/** they get up from their seat */
function getUp({ folk }: Guest): void {
  Object.assign(folk, { held: undefined, seat: undefined, cup: false, offers: undefined });
}

/** ...and go home */
function goHome(g: Guest, pace: number): void {
  const { folk, home: [first, ...onward] } = g, from = folk.held === 'seated' ? g.place.at : folk;
  Object.assign(g, { waits: 0, leaves: true });
  getUp(g);
  const wander = (to: Step[]) => go(folk, to, pace, () => wander([...to].reverse())); // (until nobody sees them any more)
  // (the way they would come by)
  go(folk, [...wayTo(first, from).reverse(), first, ...onward], pace, () => wander(g.home));
}

const says = ({ folk }: Guest, words: string): void => { if (away(folk) < IN_EARSHOT) callOut(folk.name, words); };

/** The toast, and the song, a line at a time. */
function speak({ since: at }: Feast): void {
  const here = guests.filter((g) => !g.leaves), [first] = here.filter((g) => !g.sings), minstrel = here.find((g) => g.sings), name = useGameStore.getState().character?.name ?? 'our host';
  const due = at < TOAST ? 0 : at < SONG ? 1 : Math.min(song.length + 1, 2 + Math.floor((at - SONG) / LINE));
  if (due <= said || inTalk.with) return;
  said = due;
  if (due === 1) {
    if (first) says(first, pick(TOASTS)(name));
    for (const g of here) if (!g.sings) gesture(g.folk, 'anim_r_regalwave', 1.8);
  } else if (minstrel) says(minstrel, song[due - 2]);
}

function begin(feast: Feast, part: Feast['part']): void {
  feast.part = part;
  feast.since = 0;
}

/** It is over: the guests go home, in a hurry if something has spoiled it. */
function end(feast: Feast, spoiled: boolean): void {
  begin(feast, 'goes');
  if (inTalk.with && guests.some((g) => g.folk.id === inTalk.with)) closeTalk();
  const last = guests.find((g) => !g.leaves && !g.sings && g.there >= 0);
  if (last && !spoiled) says(last, isFeastDayThere(useGameStore.getState()) ? TO_THE_LISTS : pick(FAREWELLS));
  for (const g of guests) if (!g.leaves || spoiled) goHome(g, spoiled ? HURRY : PACE * 0.7);
}

/** nothing is left of it, from one moment to the next: the player is not there to see it */
function drop(): void {
  if (inTalk.with && guests.some((g) => g.folk.id === inTalk.with)) closeTalk();
  removeFolk(guests.map((g) => g.folk));
  guests = [];
  setFeast(null);
}

const reachOf = ({ of }: Setting): number => { const [wide, , deep] = sizeOf(of[0].what); return Math.hypot(wide, deep) / 2; };
/** so far from what is built one can still stand (metres) */
const ELBOWS = 0.4;
const isUnder = ({ x, z }: Spot, { type, rot, x: bx, z: bz }: PlacedBuilding): boolean => {
  const [wide, deep] = sizeFor(type, rot);
  return Math.abs(x - bx) < wide / 2 + ELBOWS && Math.abs(z - bz) < deep / 2 + ELBOWS;
};
/** What the player has built in the middle of it takes the place of what stood there, and of whoever did: they find another place, or
 *  go home. */
function makeRoom(feast: Feast, buildings: readonly PlacedBuilding[]): void {
  const built = buildings.filter((b) => isHome(b) && !stood.has(asItStands(b)));
  if (!built.length) return;
  for (const b of built) stood.add(asItStands(b));
  const set = feast.set.filter((one) => !built.some((b) => Math.hypot(b.x - one.x, b.z - one.z) < reachOf(one) + Math.max(...sizeFor(b.type, b.rot)) / 2));
  const places = feast.places.filter((p) => (!p.by || set.includes(p.by)) && !built.some((b) => isUnder(p.at, b)));
  if (set.length < feast.set.length) feast.set = set;
  if (places.length === feast.places.length) return;
  feast.places = places;
  if (feast.part === 'goes') return;
  for (const g of guests) {
    if (g.leaves || places.includes(g.place)) continue;
    const next = placeFor(g.folk.id, forGuests(places, g.sings));
    if (!next) { goHome(g, PACE); continue; }
    if (g.folk.held) Object.assign(g.folk, g.place.at);
    getUp(g);
    Object.assign(g, { place: next, there: -1 });
    if (g.waits <= 0) comeIn(g);
  }
}

/** what nobody looks at is cleared away, and after a while all the rest */
function clearAway(feast: Feast): void {
  const set = feast.since > CLEARED ? [] : feast.set.filter((one) => !unseen(null, { ...one, lift: 1 }));
  if (!set.length) setFeast(null);
  else if (set.length < feast.set.length) feast.set = set;
}

export function stepFeast(dt: number): void {
  const feast = feastNow(), st = useGameStore.getState();
  if (!feast && !guests.length) return;
  if (st.destination) { drop(); return; }
  if (feast) feast.since += dt;
  for (const g of guests) {
    if (g.leaves) continue;
    if (g.waits > 0 || (g.there < 0 && g.folk.doing.do === 'stand' && feastCalls())) { if ((g.waits -= dt) <= 0) comeIn(g); }
    else if (g.there >= 0 && feast) feasts(g, dt, feast.part);
  }
  if ((since += dt) < LOOK) return;
  since = 0;
  // (whoever is in a house sees nothing of it: nobody walks out there meanwhile, director.ts)
  const gone = guests.filter((g) => g.leaves && (st.interior || canGo(null, g.folk)));
  if (gone.length) {
    removeFolk(gone.map((g) => g.folk));
    guests = guests.filter((g) => !gone.includes(g));
  }
  if (!feast) return;
  makeRoom(feast, st.buildings);
  if (feast.part === 'goes') { clearAway(feast); return; }
  const fire = st.buildings.find((b) => b.id === feast.fire.id);
  if (isSpoiled() || !fire || !isBuilt(fire)) end(feast, true);
  else if (feast.part === 'comes') {
    const [least, most] = GATHERS;
    if (feast.since < least || (feast.since < most && guests.some((g) => !g.leaves && g.there < 0))) return;
    if (st.interior) guests.forEach(beThere);
    begin(feast, 'eats');
  } else if (feast.since > EATS) end(feast, false);
  else speak(feast);
}

onSessionReset(drop);
onKnockOut(drop);
onNightSkipped(drop);

exposeDebug('__kkfeast', { state: () => ({ feast: feastNow(), guests }), call: callFeast });
