// Who has errands to give, and where they are to be found: a chapter for each world that has somebody of the court, one for
// home, for those who live in a building of one's own, for Cedric once one has sworn to him and for the guild one belongs to.
// Nothing is taken up or handed in here: for that one goes and sees them.
import { CEDRIC_WORLD } from '@/game/data/world';
import { GUILD_BY_ID, guildRankIndex } from '@/game/data/guilds';
import {
  giverInSentence, INTERIOR_RESIDENTS, isCarried, isNpcRevealed, NPC_BY_ID, NPCS, sideQuestBlocker, sideQuestGiverName, sideQuestsOf, type NpcDef, type SideQuestDef,
} from '@/game/data/npcs';
import { amountOf } from '@/game/data/items';
import { QUESTS } from '@/game/data/quests';
import { realmErrand } from '@/game/data/realmErrands';
import { SKILLS } from '@/game/data/ranks';
import { WORLD_DESTINATION_BY_ID } from '@/game/data/worlds';
import { giftsNamed, newOf } from '@/game/mosaic/asks';
import { levelsOf } from '@/game/mosaic/mosaic';
import type { GameState } from '@/game/store/gameStore';
import type { ItemId } from '@/game/types';
import { inSentence, listed } from '@/lib/words';

export interface Chapter { id: string; name: string; givers: string[] }

const worldName = (world: string) => WORLD_DESTINATION_BY_ID[world]?.name ?? world;
const AT_HOME: Chapter = { id: 'homestead', name: 'At home', givers: NPCS.filter(({ world, sideQuests }) => !world && sideQuests.length).map(({ id }) => id) };
const ABROAD: Chapter[] = [...new Set(NPCS.flatMap(({ world, sideQuests }) => (world && sideQuests.length ? [world] : [])))]
  .map((world) => ({ id: world, name: worldName(world), givers: NPCS.filter((npc) => npc.world === world && npc.sideQuests.length).map(({ id }) => id) }));
const INDOORS: Chapter = { id: 'indoors', name: 'In your own buildings', givers: Object.values(INTERIOR_RESIDENTS).map(({ npc }) => npc.id) };

export function chaptersFor({ alliance, guild }: Pick<Book, 'alliance' | 'guild'>): Chapter[] {
  return [
    AT_HOME, ...ABROAD,
    ...(alliance === 'cedric' ? [{ id: 'cedric', name: worldName(CEDRIC_WORLD), givers: ['cedric'] }] : []),
    ...(guild && GUILD_BY_ID[guild] ? [{ id: 'guild', name: 'Your guild', givers: [guild] }] : []),
    INDOORS,
  ].filter(({ givers }) => givers.length);
}

/** all of the game that decides what is said here */
export const BOOK = ['completedQuests', 'completedSideQuests', 'allegiance', 'alliance', 'reputation', 'guild', 'guildRanks', 'sideQuest', 'mosaic', 'xp'] as const satisfies readonly (keyof GameState)[];
export type Book = Pick<GameState, (typeof BOOK)[number]>;

/** What the player is to somebody by now, once they are more than anybody. (The first of the titles, from nought on, is what they are themselves.) */
export const standingWith = ({ repTitles }: NpcDef, rep: number): string | undefined => repTitles?.findLast(({ min }) => min > 0 && rep >= min)?.title;

/** What somebody is called, what one is to them, and whether they are to be met at all yet. */
export function giverOf(id: string, { completedQuests, reputation, guildRanks }: Book): { name: string; standing?: string; hidden?: string } {
  const name = sideQuestGiverName(id), guild = GUILD_BY_ID[id], npc = id === 'cedric' || guild ? null : NPC_BY_ID[id];
  if (npc && !isNpcRevealed(npc, completedQuests)) {
    return { name, hidden: `You meet them once you have finished the quest "${QUESTS.find((quest) => quest.id === npc.revealAfterQuest)?.name ?? ''}".` };
  }
  const standing = guild ? guild.rankTitles[guildRankIndex(guild, guildRanks[id] ?? 0)].title : npc ? standingWith(npc, reputation[id] ?? 0) : undefined;
  return { name, standing };
}

export type Stage = 'yours' | 'open' | 'locked' | 'done';
export interface Errand { def: SideQuestDef; giver: string; stage: Stage; /** what comes first, for one that is locked */ blocked: string | null }

export function errandsOf(giver: string, st: Book): Errand[] {
  const inHand = st.sideQuest?.npcId === giver ? realmErrand(st.sideQuest.questId) : null;
  return [...(inHand ? [inHand] : []), ...sideQuestsOf(giver)].map((def) => {
    const blocked = sideQuestBlocker(def, st.completedSideQuests, st.completedQuests, st.allegiance, st.alliance, st.reputation[giver] ?? 0);
    const yours = st.sideQuest?.npcId === giver && st.sideQuest.questId === def.id;
    return { def, giver, blocked, stage: yours ? 'yours' : st.completedSideQuests.includes(def.id) ? 'done' : blocked ? 'locked' : 'open' };
  });
}

/** What an errand gives, or gave: of the great hall's things only what one does not have already. */
export function givesFor({ xpSkill, xp: points, rewardItems = {}, gives = {} }: SideQuestDef, done: boolean, { mosaic, xp }: Book): string {
  return listed([
    `${points} experience in ${SKILLS.find(({ id }) => id === xpSkill)!.name}`,
    ...Object.entries(rewardItems).map(([id, many]) => amountOf(id as ItemId, many)),
    ...giftsNamed(done ? gives : newOf(gives, mosaic, levelsOf(xp))),
  ]);
}

/** The least of it, for its tile: where it is to be carried, and whose side it takes. */
export const inShort = ({ deliverTo, allegiance }: SideQuestDef): string => [
  isCarried({ deliverTo }) && `To ${inSentence(worldName(deliverTo ?? ''))}`, allegiance && `For ${allegiance > 0 ? 'King Leo' : 'Cedric'}`,
].filter(Boolean).join('. ');

/** What there is to say of one: what it pays, whose side it takes, and what comes next. */
export function wordsOf({ def, giver, stage, blocked }: Errand, st: Book): string[] {
  const whose = giverInSentence(giver), to = isCarried(def) ? inSentence(worldName(def.deliverTo ?? '')) : null, pays = givesFor(def, stage === 'done', st);
  return [
    def.says,
    `${stage === 'done' ? 'You got' : 'You get'} ${pays} for it.`,
    def.allegiance ? `It brings you ${Math.abs(def.allegiance)} nearer to ${def.allegiance > 0 ? 'King Leo' : 'Cedric the Bull'}.` : null,
    stage === 'done' ? 'You have done it already.'
      : stage === 'yours' ? (to ? `${def.kind === 'escort' ? 'Go' : 'Carry it'} to ${to} to be paid.` : `Go back to ${whose} when it is done.`)
        : stage === 'locked' ? blocked
          : st.sideQuest ? 'You have an errand in hand. Finish that one first.'
            : `Go and see ${whose} to take it up.${to ? ` It is to be carried to ${to}.` : ''}`,
  ].filter((words): words is string => !!words);
}
