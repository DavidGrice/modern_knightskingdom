// What there is to do now, in words, for the one card that says so. What it is, is game/goal.ts's to say. Words may name controls in
// braces (inputMode.ts).
import { ARENA_ENV_BY_ID, ARENA_MILESTONES, arenaState } from '@/game/arena';
import { secondsUntil } from '@/game/clock';
import { giverInSentence, isCourtHours, NPC_BY_ID } from '@/game/data/npcs';
import { WORLD_DESTINATION_BY_ID } from '@/game/data/worlds';
import { worldEnv } from '@/game/env';
import { isLed, pursuit, type Pursuit } from '@/game/goal';
import { counted, inSentence } from '@/lib/words';

export interface Step { id: string; words: string; have: number; need: number }

export interface Task {
  title: string;
  words?: string;
  steps: Step[];
}

type Of<Kind extends Pursuit['of']> = Extract<Pursuit, { of: Kind }>;

const inTheCrypt = ({ rooms, rose }: Of<'crypt'>): Task => ({
  title: 'The Sealed Crypt',
  words: rooms.some(isLed) ? 'Lead the prisoner to the entrance' : undefined,
  steps: [
    { id: 'rooms', words: 'Clear its chambers', have: rooms.filter((room) => room.cleared).length, need: rooms.length },
    ...(rose ? [{ id: 'rose', words: 'Draw the rose in the floor of the last one', have: 0, need: 1 }] : []),
  ],
});

function inTheArena({ env }: Of<'arena'>): Task {
  const { kills, objective } = arenaState;
  const next = ARENA_MILESTONES.find((many) => many > kills);
  const steps: Step[] = next ? [{ id: 'foes', words: 'Defeat your foes', have: kills, need: next }] : [];
  if (objective) steps.push({ id: 'bonus', words: `A bonus, if you are quick: ${counted(secondsUntil(objective.deadline), 'second')} left`, have: kills - objective.startKills, need: objective.need });
  return { title: ARENA_ENV_BY_ID[env].name, words: next ? undefined : `${kills} foes defeated`, steps };
}

/** the King and the Queen are to be seen by day only, which has to be said while it is night */
const byDay = (who: string): string => (NPC_BY_ID[who]?.courtHours && !isCourtHours(worldEnv.time) ? ', by day' : '');

/** an errand that one has in hand, step by step */
export function anErrand({ errand, giver, have: got }: Omit<Of<'errand'>, 'of'>): Task {
  const { id, label, need, kind, deliverTo } = errand, have = Math.min(need, got), whose = giverInSentence(giver);
  const steps: Step[] = [{ id, words: label, have, need }];
  if (kind === 'letter') steps[0] = { id, words: label, have: 0, need: 1 }; // (it is in hand, and that is all)
  else if (kind === 'escort') { if (have >= need) steps.push({ id: 'tell', words: 'Talk to somebody who lives there', have: 0, need: 1 }); }
  else if (kind === 'deliver') steps.push({ id: 'carry', words: `Carry it to ${inSentence(WORLD_DESTINATION_BY_ID[deliverTo ?? '']?.name ?? whose)}`, have: 0, need: 1 });
  else if (have >= need) steps.push({ id: 'tell', words: `${kind === 'gather' ? `Take it to ${whose}` : `Tell ${whose} that it is done`}${byDay(giver)}`, have: 0, need: 1 });
  return { title: `An errand for ${whose}`, steps };
}

/** the quest that is next, step by step */
export const aQuest = ({ quest, done }: Omit<Of<'quest'>, 'of'>): Task => ({
  title: quest.name,
  steps: quest.objectives.map(({ id, kind, target, label, count }) => (
    { id, words: `${label}${kind === 'talk' ? byDay(target) : ''}`, have: Math.min(count, done[id] ?? 0), need: count }
  )),
});

/** what the card says, or null: while a trial runs (it is told at the top: eventWords.ts), and for whoever has done it all */
export function taskOf(st: Parameters<typeof pursuit>[0]): Task | null {
  const at = pursuit(st);
  switch (at?.of) {
    case 'crypt': return inTheCrypt(at);
    case 'arena': return inTheArena(at);
    case 'challenge': return { title: at.name, words: at.objective, steps: [] };
    case 'battle': return { title: at.battle.title, steps: [{ id: 'foes', words: at.battle.words, have: at.battle.have, need: at.battle.need }] };
    case 'errand': return anErrand(at);
    case 'quest': return aQuest(at);
    default: return null;
  }
}

/** the least of it, for a small window: its title, and the first thing still to be done */
export function shortOf({ title, words, steps }: Task): Task {
  const step = steps.find(({ have, need }) => have < need);
  return words ? { title, words, steps: [] } : { title, steps: step ? [step] : [] };
}
