// The lists on a feast day. As long as a feast at home makes everybody merry (data/feast.ts), there are benches, tents and pennants
// about the rail at the Tourney Grounds (data/dressing.ts, by way of scenery.ts), people sit there and look on, some of the
// player's own among them, and two of Cedric's men have come to ride: once his camp is known, one can ride against them as well as
// against Richard (data/tilt.ts).
//
// Whether it is one is decided as the player comes there, and it stays so until he leaves: nothing is cleared away before his eyes.
// Nothing of it is saved. components/encounters/Roads.tsx steps this in the world's own frame, and draws the people as it does
// everybody on the road.
import { DRAUGHT, DRINKS, RESTS } from '@/ai/actions/eatSupper';
import { audio } from '@/lib/audio';
import { clamp, wrapAngle } from '@/lib/math';
import { mulberry32, pick } from '@/lib/rng';
import { LISTS_SEATS, LISTS_STANDING, LISTS_BARREL, LISTS_WAITING } from '../data/dressing';
import { isMerry } from '../data/feast';
import { AT_THE_BARREL, OWN_SAY, SEEN, SHOUTS, SIDES, WATCHERS_SAY } from '../data/listsWords';
import { isNpcRevealed, NPC_BY_ID } from '../data/npcs';
import { GILBERT, RICHARD, RIVALS, type Opponent } from '../data/tilt';
import { villagerConfig } from '../data/villagerLooks';
import type { Saying } from '../data/villageTalk';
import { isBedtime } from '../data/villagers';
import { CEDRIC_REVEAL_QUEST } from '../data/world';
import { addFolk, gesture, inTalk, removeFolk, stand } from '../encounters/folk';
import { hail } from '../encounters/now';
import { somebody } from '../encounters/people';
import { canGo } from '../encounters/spots';
import { closeTalk, openTalk, sayings, type Pages } from '../encounters/talk';
import type { Choice, Folk, Spot } from '../encounters/types';
import { worldEnv } from '../env';
import { EAST, yawTo } from '../facing';
import { onKnockOut } from '../knockOutHooks';
import { onSessionReset } from '../store/sessionHooks';
import { useGameStore, type GameState } from '../store/gameStore';
import { callOut, useSubtitle } from '../subtitles';
import { lineOf } from '../data/voiceLines';
import { folkSpeaks, say } from '../voices';
import { eatsHere } from '../supper';
import { whatIs } from '../villageTalk';
import { isRoomBeside, LISTS, LISTS_WORLD } from './grounds';
import { isCalledAway, rider, tiltOffer } from './lists';
import { joustNow, useLists, type Joust } from './now';
import { fallen, outcome, POINTS } from './rules';

/** so many come from the player's own homestead, at the most, and so many from elsewhere, the last two of whom stand at the barrels */
const OWN = 4, OTHERS = 8;
/** in more rain than this nobody sits on a bench */
const WET = 0.15;
/** four looks a second at who is there are enough */
const LOOK = 0.25;
/** how far to a side somebody turns on a bench (radians), and how quickly (a second) */
const TURNS = 0.9, TURN_RATE = 4;
/** the riders are off for so long when somebody calls out (seconds) */
const OFF = 0.8;

type There = Pick<GameState, 'buildings' | 'chronicle' | 'completedQuests'>;
/** Whether one would find the lists dressed for a feast day now. */
export const isFeastDayThere = ({ buildings, chronicle, completedQuests }: There): boolean => (
  isMerry(chronicle, worldEnv.dayCount) && isNpcRevealed(NPC_BY_ID[RICHARD.id], completedQuests) && isRoomBeside(buildings)
);

/** somebody who is there, or would be if it were not raining, or night */
interface Guest {
  who: Pick<Folk, 'name' | 'what' | 'look'> & Partial<Pick<Folk, 'arms' | 'crest' | 'held'>>;
  at: Spot;
  yaw: number;
  /** he rides himself */
  foe?: Opponent;
  /** they stand at the barrels with a cup, and it is so many seconds until they put it down, or take it up */
  drinks?: number;
  /** whom of the two riders they look after */
  follows: 'mine' | 'his';
  /** what they have to say, and what they have seen of the player's last joust */
  says: readonly Saying[];
  saw?: { how: keyof typeof SEEN; foe: string };
  folk?: Folk;
}
let guests: Guest[] = [], isHere = false, arrived = false, since = 0;
/** what was seen of the joust that is on */
let seen: { joust: Joust; met: Joust['tilt']['met']; hasCalled: boolean } | null = null;

const spot = ({ x, z }: Spot): Spot => ({ x: LISTS.x + x, z: LISTS.z + z });
const LEAVE: Choice = { words: 'Enjoy the day.', mark: 'hand' };

/** who there is to be on this visit: the player's own people on the best seats */
function invite({ villagers, completedQuests, chronicle }: GameState): void {
  const own = villagers.filter(eatsHere).slice(0, OWN), known = villagers.map((v) => v.name), sitting = OTHERS - LISTS_STANDING.length;
  const seats = LISTS_SEATS.map(spot), told = [...WATCHERS_SAY].sort(() => Math.random() - 0.5), dice = mulberry32(chronicle.length + worldEnv.dayCount);
  const others = Array.from({ length: OTHERS }, (_, i) => {
    const { name, look } = somebody(dice, i % 3 ? 'plain' : 'bright', undefined, known);
    known.push(name);
    return { who: { name, look, what: 'on a day out' }, says: [i < sitting ? told[i] : AT_THE_BARREL[i - sitting]] };
  });
  guests = [
    ...[...own.map((v, i) => ({ who: { name: v.name, look: villagerConfig(v), what: whatIs(v) }, says: [OWN_SAY[i]] })), ...others.slice(0, sitting)]
      .map((one, i): Guest => ({ ...one, who: { ...one.who, held: 'seated' }, at: seats[i], yaw: EAST, follows: SIDES.get(one.says[0]) ?? (i % 2 ? 'his' : 'mine') })),
    ...others.slice(sitting).map((one, i): Guest => ({ ...one, at: spot(LISTS_STANDING[i]), yaw: yawTo(LISTS_STANDING[i], LISTS_BARREL), drinks: i * DRAUGHT, follows: 'mine' })),
    ...(completedQuests.includes(CEDRIC_REVEAL_QUEST) ? RIVALS : []).map((foe, i): Guest => (
      { who: { name: foe.name, what: foe.what, look: foe.look, arms: { weapon: 'axe', shield: true }, crest: foe.crest }, at: spot(LISTS_WAITING[i]), yaw: EAST, foe, follows: 'his', says: [] }
    )),
  ];
}

/** what somebody has to say who has seen the player ride, or has not */
function talkTo(folk: Folk, { says, follows, saw }: Guest): void {
  const hello = `${hail()}.`;
  const who = folkSpeaks(folk.name, folk.look);
  say(who, lineOf(who.voice, hello), { words: null, cuts: true, or: () => audio.play('villager', 0.8, false) });
  const words = saw ? [SEEN[saw.how].at(follows === 'mine' ? 0 : -1)!(saw.foe), ...says] : says;
  openTalk(folk, sayings(words, hello, LEAVE, () => gesture(folk, 'anim_c_pleased', 2.4)), '0', 'At the lists');
}
/** ...and what whoever wants to ride against them does */
function challenge(folk: Folk, foe: Opponent): void {
  const offer = () => tiltOffer(useGameStore.getState(), foe.id);
  const ride: Choice = {
    words: 'Let us ride!', mark: 'spear',
    does: () => {
      const now = offer();
      // (something has come up while he waited for an answer: then he says so)
      if (now && !now.accept) return 'asks';
      now?.accept?.();
      return undefined;
    },
  };
  const pages: Pages = { asks: () => { const now = offer(); return { words: now?.words ?? '', choices: [...(now?.accept ? [ride] : []), { words: 'Not today.', mark: 'hand' }] }; } };
  if (!offer()) return;
  audio.playVoice(foe.id === GILBERT.id ? 'greeting_gilbert' : 'greeting_weezil', 0.8);
  openTalk(folk, pages, 'asks', 'At the lists');
}

function add(guest: Guest): void {
  const { who, at, yaw, foe } = guest, folk = addFolk(who, at, LISTS_WORLD, yaw);
  folk.offers = { label: `Talk to ${who.name}`, take: () => (foe ? challenge(folk, foe) : talkTo(folk, guest)) };
  guest.folk = folk;
}
function remove(gone: readonly Guest[]): void {
  const folk = gone.flatMap((g) => g.folk ?? []);
  if (folk.some((f) => f.id === inTalk.with)) closeTalk();
  removeFolk(folk);
  for (const g of gone) g.folk = undefined;
}
/** who of those that ride has come, for whoever offers a joust against them, and draws their horses */
function tellWhoWaits(): void {
  const waiting = guests.flatMap(({ folk, foe }) => (folk && foe ? [foe] : [])), { waiting: were } = useLists.getState();
  if (waiting.length !== were.length || waiting.some((foe, i) => foe !== were[i])) useLists.setState({ waiting });
}

/** nothing is left of it, from one moment to the next */
function clear(): void {
  remove(guests);
  guests = [];
  seen = null;
  tellWhoWaits();
  if (useLists.getState().isDressed) useLists.setState({ isDressed: false });
}
function leave(): void {
  if (!isHere) return;
  isHere = false;
  clear();
}

/** Who comes and who goes: all at once, while the player sees none of them and is not near either, or as he arrives. Only whoever
 *  leads a raid on the player's home has to go alone. */
function comeAndGo(): void {
  const isOut = !isBedtime(worldEnv.time) && worldEnv.rain <= WET, free = (g: Guest) => canGo(LISTS_WORLD, g.at), away = (g: Guest) => !!g.foe && isCalledAway(g.foe);
  const were = guests.filter((g) => g.folk), missing = guests.filter((g) => !g.folk && !away(g));
  remove(were.filter((g) => away(g) && free(g)));
  if (!isOut) { if (were.every(free)) remove(were); }
  else if (arrived || missing.every(free)) missing.forEach(add);
  arrived = false;
  tellWhoWaits();
}

const shout = (words: readonly string[]): void => {
  const there = guests.filter((g) => g.folk && !g.foe);
  if (there.length) callOut(pick(there).who.name, pick(words));
};
/** what those do at what they see who are glad of it: the ones who look after the player, or after whoever rides against him */
function cheer(isGlad: Record<Guest['follows'], boolean>): void {
  for (const { folk, foe, follows } of guests) {
    if (folk && !foe && isGlad[follows]) gesture(folk, pick(['anim_c_pleased', 'anim_r_regalwave', 'anim_r_congratulate']), 1.8 + Math.random());
  }
  const near = guests.find((g) => g.folk);
  if (near) audio.playAt('villager', near.at.x, near.at.z);
}

/** They look after the riders, and call out at what comes of it. */
function lookOn(joust: Joust, dt: number): void {
  const { tilt } = joust;
  if (!seen) {
    seen = { joust, met: null, hasCalled: false };
    // (he is in the saddle now)
    remove(guests.filter((g) => g.foe === joust.foe));
    tellWhoWaits();
  }
  for (const { folk, foe, yaw, follows } of guests) {
    if (!folk || foe || inTalk.with === folk.id) continue;
    if (folk.doing.do === 'stand' && !folk.doing.heedless) {
      stand(folk, { heedless: true, post: yaw });
      folk.cup = false;
    }
    const turns = folk.held === 'seated' ? TURNS : Math.PI, to = yaw + clamp(wrapAngle(yawTo(folk, rider(tilt, follows)) - yaw), -turns, turns);
    folk.yaw += wrapAngle(to - folk.yaw) * Math.min(1, dt * TURN_RATE);
  }
  // (once, and not before what the other rider has said has been read)
  if (!seen.hasCalled && tilt.part === 'rides' && tilt.at > OFF && !tilt.met && !useSubtitle.getState().line) {
    seen.hasCalled = true;
    shout(SHOUTS.off);
  }
  if (tilt.met === seen.met) return;
  seen.met = tilt.met;
  if (!tilt.met) return;
  const { mine, his } = fallen(tilt), hit = POINTS[tilt.met.mine] > 0, hurt = POINTS[tilt.met.his] > 0;
  if (hit || hurt) cheer({ mine: hit && !mine, his: hurt && !his });
  shout(SHOUTS[mine && his ? 'both' : his ? 'he' : mine ? 'player' : hit ? 'hit' : tilt.met.his === 'miss' ? 'missed' : tilt.met.his === 'shield' ? 'held' : 'taken']);
}
/** It is over: they look before them again, and whoever was there has something to talk about. Whoever rode stands where he did
 *  before, at once and whatever the hour, and goes with the others. */
function lookAway({ joust: { tilt, foe: rode } }: NonNullable<typeof seen>): void {
  const how = outcome(tilt), saw = tilt.part === 'over' ? { how: how === 'lost' && fallen(tilt).mine ? 'thrown' as const : how, foe: rode.name } : undefined;
  for (const g of guests) {
    if (g.foe === rode && !g.folk) add(g);
    if (!g.folk || g.foe) continue;
    stand(g.folk, { post: g.yaw });
    if (saw) g.saw = saw;
  }
  tellWhoWaits();
}

/** a draught, a rest, and so on */
function drink(g: Guest, dt: number): void {
  if (g.drinks === undefined || !g.folk) return;
  g.drinks += dt;
  const { folk, yaw } = g, clip = Math.floor(g.drinks / DRAUGHT) % 2 ? RESTS : DRINKS;
  folk.cup = true;
  if (folk.doing.do === 'stand' && folk.doing.clip !== clip) stand(folk, { clip, post: yaw });
}

export function stepFeastDay(dt: number): void {
  const st = useGameStore.getState();
  if (st.destination !== LISTS_WORLD) { leave(); return; }
  if (!isHere) {
    isHere = arrived = true;
    since = LOOK;
    const isDressed = isFeastDayThere(st);
    if (isDressed) invite(st);
    useLists.setState({ isDressed });
  }
  if (!useLists.getState().isDressed) return;
  const joust = joustNow();
  if (seen && seen.joust !== joust) {
    lookAway(seen);
    seen = null;
  }
  if (joust) lookOn(joust, dt);
  else for (const g of guests) drink(g, dt);
  if ((since += dt) < LOOK) return;
  since = 0;
  // (where the player builds there is no room for it any more)
  if (!isRoomBeside(st.buildings)) clear();
  else if (!joust) comeAndGo();
}

onSessionReset(leave);
onKnockOut(leave);
