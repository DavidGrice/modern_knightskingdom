// A word with somebody who sits in a jail of the player's, through the bars: what they know, and what becomes of them. The window and
// the pages are those of the road (encounters/talk.ts), the words and the prices data/fates.ts's, and what is settled is the store's
// (store/slices/prisonerSlice.ts). Whoever goes is taken to the door by the player, so that nobody vanishes before his eyes.
import { audio } from '@/lib/audio';
import { inSentence, theName } from '@/lib/words';
import { isCaptainOut } from '../combat/captain';
import { BUILDABLE_BY_ID } from '../data/buildables';
import { PARTING, PRISONERS_SAY, ransomOf, type Fate } from '../data/fates';
import { WORLD_DESTINATION_BY_ID } from '../data/worlds';
import { raidSeedFor, raidSides, sidesNamed } from '../directors/approach';
import { addFolk, gesture, isOpen } from '../encounters/folk';
import { openTalk } from '../encounters/talk';
import type { Choice, Spot } from '../encounters/types';
import { worldEnv } from '../env';
import { hideoutOf } from '../hideouts';
import { playerState } from '../playerState';
import { useGameStore, type GameState } from '../store/gameStore';
import { roomForOneMore } from '../store/slices/roadSlice';
import { callOut } from '../subtitles';
import type { Prisoner } from '../types';
import { walksOff } from './freed';
import { lookOf } from './rules';

/** where somebody stands whom the player has brought before the door: ahead of him and a little to one side, or beside him (metres) */
const BEFORE_HIM = [[2, 0.7], [2, -0.7], [1.3, 1.3], [1.3, -1.3], [0, 1.3], [0, -1.3]];
/** how long they take leave (seconds) */
const LEAVE_TAKING = 1.8;

function beforeHim(): Spot {
  const { x, z, yaw = playerState.yaw } = playerState.pendingTeleport ?? playerState;
  const spots = BEFORE_HIM.map(([on, aside]) => ({ x: x - Math.sin(yaw) * on + Math.cos(yaw) * aside, z: z - Math.cos(yaw) * on - Math.sin(yaw) * aside }));
  // (between the door and a wall close before it there is a way along that wall, though none that anybody would walk by himself)
  return spots.find((at) => isOpen(null, at.x, at.z)) ?? spots.at(-1)!;
}

/** what they know: where their band has its camp, if the player does not, and where tomorrow's raid would come from (approach.ts) */
function whatTheyKnow({ band }: Prisoner, { hideouts }: GameState): string {
  const camp = band ? hideoutOf(hideouts, band) : undefined, sides = sidesNamed(raidSides(raidSeedFor(worldEnv.dayCount + 1)));
  const where = camp && !camp.scouted && camp.strength > 0 ? `Our camp is at ${inSentence(WORLD_DESTINATION_BY_ID[camp.destination].name)}. I will mark it on your map. ` : '';
  return `${where}${where ? 'And if' : 'If'} there is a raid tomorrow, it comes from ${sides}.`;
}

function settle(p: Prisoner, fate: Fate): void {
  const st = useGameStore.getState();
  st.exitInterior();
  const at = beforeHim();
  if (!st.settlePrisoner(p.id, fate, isCaptainOut, at) || fate === 'home') return;
  const f = addFolk({ name: p.name, what: 'your prisoner', look: lookOf(p), held: fate === 'ransom' ? undefined : 'bound' }, at, null);
  if (fate === 'ransom') gesture(f, 'anim_r_acknowledge', LEAVE_TAKING);
  callOut(p.name, PARTING[fate]);
  walksOff(f);
}

export function talkToPrisoner(id: number): void {
  const st = useGameStore.getState(), p = st.prisoners.find((one) => one.id === id), jail = p && st.buildings.find((b) => b.id === p.jail), says = p && PRISONERS_SAY[p.kind];
  if (!p || !jail || !says) return;
  /** an answer; nothing comes of it if they are gone by now: the world goes on, and jails fall */
  const answer = (words: string, mark: Choice['mark'], does: () => string | undefined): Choice => (
    { words, mark, does: () => (useGameStore.getState().prisoners.some((one) => one.id === id) ? does() : undefined) });
  const becomes = (words: string, mark: Choice['mark'], fate: Fate): Choice => answer(words, mark, () => {
    if (fate === 'home' && !roomForOneMore(useGameStore.getState())) return 'full';
    settle(p, fate);
    return undefined;
  });

  const leave: Choice = { words: 'That is all for now.', mark: 'hand' };
  let news = '';
  const free = becomes(`Pay me ${ransomOf(p, useGameStore.getState().gifts)} gold, and you are free.`, 'coin', 'ransom');
  const ask = answer('Tell me what you know.', 'eye', () => {
    news = `${says.tells} ${whatTheyKnow(p, useGameStore.getState())}`;
    useGameStore.getState().hearPrisoner(id);
    return 'told';
  });
  const decide = answer('I will decide what becomes of you.', 'scroll', () => 'fate');
  const { alliance, defeatedCedric, betrayedCedric } = st;
  // (whoever is sworn to one house hands nobody to the other; and Cedric takes nobody while he sits in a cell himself, nor from
  // somebody whom he will never trust again)
  const houses = [
    ...(alliance === 'cedric' ? [] : [becomes('I will hand you to King Leo.', 'crown', 'leo')]),
    ...(alliance === 'leo' || (alliance !== 'cedric' && (defeatedCedric || betrayedCedric)) ? [] : [becomes('I will hand you to Cedric.', 'bull', 'cedric')]),
  ];
  audio.play('villager', 0.8, false);
  openTalk({ id: `prisoner${id}`, name: p.name, what: 'your prisoner', look: lookOf(p) }, {
    hello: () => ({ words: says.hello[id % says.hello.length], choices: [free, ...(p.told ? [] : [ask]), decide, ...(p.told ? [leave] : [])] }),
    told: () => ({ words: news, choices: [free, decide, leave] }),
    fate: () => ({ words: 'You decide? Then decide kindly, if it is all the same to you.', choices: [becomes('Stay, and live with us.', 'people', 'home'), ...houses, leave].slice(0, 3) }),
    full: () => ({ words: 'Live here? I would like that. But you have no room for one more. I have counted.', choices: [...houses, free, leave].slice(0, 3) }),
  }, 'hello', `In ${theName(BUILDABLE_BY_ID[jail.type].name)}`);
}
