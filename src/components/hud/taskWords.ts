// What there is to do now, for the one card that says so. It goes by where the player is: in the Crypt, in the Arena and at a
// challenge ground there is something to do there and then; anywhere else it is the quest they follow, or their errand
// (whichever of the two they track: the quest log switches). Words may name controls in braces (inputMode.ts).
import { ARENA_ENV_BY_ID, ARENA_MILESTONES, arenaState } from '@/game/arena';
import { campaignObjective } from '@/game/campaign';
import { secondsUntil } from '@/game/clock';
import { GUILD_BY_ID } from '@/game/data/guilds';
import { sideQuestGiverName, sideQuestsOf } from '@/game/data/npcs';
import { WORLD_DESTINATION_BY_ID } from '@/game/data/worlds';
import { dungeonState } from '@/game/dungeon';
import { activeQuestOf, type GameState } from '@/game/store/gameStore';
import { trialRunning } from '@/game/trials';
import { counted, inSentence } from '@/lib/words';

export interface Step { id: string; words: string; have: number; need: number }

export interface Task {
  title: string;
  words?: string;
  steps: Step[];
}

type From = Pick<GameState, 'destination' | 'campaign' | 'buildings' | 'completedQuests' | 'questProgress' | 'sideQuest' | 'trackedQuest'>;

function inTheCrypt(): Task | null {
  const rooms = dungeonState.layout?.rooms;
  if (!rooms) return null;
  const led = rooms.some((room) => room.objective === 'escort' && room.captiveFreed && !room.cleared);
  return {
    title: 'The Sealed Crypt',
    words: led ? 'Lead the prisoner to the entrance' : undefined,
    steps: [{ id: 'rooms', words: 'Clear its chambers', have: rooms.filter((room) => room.cleared).length, need: rooms.length }],
  };
}

function inTheArena(): Task | null {
  const { active, env, kills, objective } = arenaState;
  if (!active || !env) return null;
  const next = ARENA_MILESTONES.find((many) => many > kills);
  const steps: Step[] = next ? [{ id: 'foes', words: 'Defeat your foes', have: kills, need: next }] : [];
  if (objective) steps.push({ id: 'bonus', words: `A bonus, if you are quick: ${counted(secondsUntil(objective.deadline), 'second')} left`, have: kills - objective.startKills, need: objective.need });
  return { title: ARENA_ENV_BY_ID[env].name, words: next ? undefined : `${kills} foes defeated`, steps };
}

function anErrand({ sideQuest }: From): Task | null {
  const errand = sideQuest && sideQuestsOf(sideQuest.npcId).find((q) => q.id === sideQuest.questId);
  if (!errand) return null;
  const { id, label, need, kind, deliverTo } = errand, have = Math.min(need, sideQuest.have);
  const giver = `${sideQuest.npcId in GUILD_BY_ID ? 'the ' : ''}${sideQuestGiverName(sideQuest.npcId)}`;
  const steps: Step[] = [{ id, words: label, have, need }];
  if (kind === 'deliver') steps.push({ id: 'carry', words: `Carry it to ${inSentence(WORLD_DESTINATION_BY_ID[deliverTo ?? '']?.name ?? giver)}`, have: 0, need: 1 });
  else if (have >= need) steps.push({ id: 'tell', words: kind === 'gather' ? `Take it to ${giver}` : `Tell ${giver} that it is done`, have: 0, need: 1 });
  return { title: `An errand for ${giver}`, steps };
}

function theQuest({ completedQuests, questProgress }: From): Task | null {
  const quest = activeQuestOf(completedQuests);
  return quest && {
    title: quest.name,
    steps: quest.objectives.map(({ id, label, count }) => ({ id, words: label, have: Math.min(count, questProgress[quest.id]?.[id] ?? 0), need: count })),
  };
}

/** what the card says, or null: while a trial runs (it is told at the top: eventWords.ts), and for whoever has done it all */
export function taskOf(st: From): Task | null {
  const { destination } = st;
  const here = inTheCrypt() ?? inTheArena();
  if (here) return here;
  if (destination && trialRunning(destination)) return null;
  const asked = campaignObjective(destination, st.campaign, st.buildings);
  if (asked) return { title: asked.name, words: asked.objective, steps: [] };
  const quest = theQuest(st);
  return st.trackedQuest === 'side' || !quest ? anErrand(st) ?? quest : quest;
}

/** the least of it, for a small window: its title, and the first thing still to be done */
export function shortOf({ title, words, steps }: Task): Task {
  const step = steps.find(({ have, need }) => have < need);
  return words ? { title, words, steps: [] } : { title, steps: step ? [step] : [] };
}
