// CLN-07 · the store's internal helpers that act through set/get and that more than one slice calls: the quest
// counters (the main quest's objectives and a side errand's), a quest's completion, and the announcement of a rank
// crossed (and, OD-22, a ruin's rebuild paid for: a building's and a keep piece's alike). They were functions inside
// createGameStore's closure; each slice that calls one takes it from here under the same name, so every action reads
// as it did.
import type { ItemId, Quest, SkillId } from '../../types';
import type { ActiveSideQuest } from '../../types/save';
import { errandById, giverInSentence, NPCS } from '../../data/npcs';
import { RECIPES } from '../../data/recipes';
import { BUILDABLE_BY_ID } from '../../data/buildables';
import { perkSlotsEarned, SKILLS, type RankDef } from '../../data/ranks';
import { audio } from '@/lib/audio';
import { inSentence, theName } from '@/lib/words';
import { WORLD_DESTINATION_BY_ID } from '../../data/worlds';
import { activeQuestOf } from '../storeHelpers';
import { missingText, rebuildCost } from '../../repair';
import type { Kind } from '../../crafting/designs';
import { handed, heldBy } from '../../crafting/pieces';
import { theNameOf } from '../../crafting/words';
import { ITEMS } from '../../data/items';
import type { GameState } from '../gameStore';
import { HELD, type Held } from '../../war';
import { onSessionReset } from '../sessionHooks';
import type { StoreGet, StoreSet } from './types';

/** OD-22 · the ruins the builders have been told they cannot pay for, by piece (`payRebuild`'s `crew`): their pass asks
 *  every sweep of the day, and the word is given them once — until the bill is paid */
const crewToldShort = new Set<string>();
onSessionReset(() => crewToldShort.clear()); // a save loaded brings its pieces' ids back (seq.build is recomputed from it)

/** The bricks of something that is struck are heard where it stands: by nobody who is far off. Whoever is in a house hears what goes on
 *  about it, though its room is laid somewhere else. */
export const hearBricks = ({ x, z }: { x: number; z: number }, volume: number, interior: GameState['interior']): void => {
  if (interior) audio.play('brick_collide', volume / 2);
  else audio.playAt('brick_collide', x, z, volume);
};

/** the very piece that somebody is given out of the Armory, for the same `set` that changes the counts */
export const given = (st: Pick<GameState, 'pieces'>, who: string, piece?: string): Partial<GameState> => (piece ? { pieces: handed(st.pieces, piece, who) } : {});
/** what they have of a kind, by its name: "the Forged Sword" */
export function theirs(st: Pick<GameState, 'pieces'>, who: string, kind: Kind): string {
  const piece = heldBy(st.pieces, who, kind);
  return piece ? theNameOf(piece) : `the ${ITEMS[kind].name}`;
}

/** whether what has happened (its kind, and after a colon its name) is what a quest or an errand waits for: one of them, with | between */
const isOneOf = (waitsFor: string, happened: string): boolean => waitsFor.split('|').some((one) => one === happened || one === happened.split(':')[0]);

export function sharedActions(set: StoreSet, get: StoreGet) {
  function bumpSideQuest(kind: 'gather' | 'craft' | 'build' | 'kill' | 'joust' | 'duel' | 'caravan' | 'defend' | 'find' | 'event' | 'escort', target: string, amount: number) {
    const sq = get().sideQuest;
    if (!sq) return;
    const def = errandById(sq.npcId, sq.questId);
    if (!def) return;
    // Wave 13 · a 'deliver' errand is gathered exactly like a 'gather' one —
    // the only thing that makes it a delivery is WHERE it gets turned in
    // (see turnInSideQuest's deliverTo check, questSlice.ts) — so a gather-kind
    // action bump also advances a deliver-kind errand's progress.
    // Bugfix (CLN-21, found by data/validate.ts): a delivery of CRAFTED goods
    // (Beda's "cart 8 planks out to Fenwick") is loaded up by crafting them —
    // planks are never harvested, so with only the gather bump above that
    // errand's counter could not move and it could never be turned in. A
    // craft bump carries the RECIPE id, so it is matched on what the recipe
    // makes rather than on its id.
    const craftedForDelivery = def.kind === 'deliver' && kind === 'craft';
    const matchesKind = def.kind === kind || (def.kind === 'deliver' && kind === 'gather') || craftedForDelivery;
    if (!matchesKind) return;
    const bumped = craftedForDelivery ? RECIPES.find((r) => r.id === target)?.output ?? target : target;
    if (def.target !== 'any' && def.target !== bumped && !(kind === 'event' && isOneOf(def.target, target))) return;
    if (sq.have >= def.need) return;
    const have = Math.min(def.need, sq.have + amount);
    set({ sideQuest: { ...sq, have }, dirty: true });
    if (have >= def.need) {
      const msg = def.kind === 'deliver'
        ? `You have all of it. Carry it to ${inSentence(WORLD_DESTINATION_BY_ID[def.deliverTo ?? '']?.name ?? 'its destination')} now.`
        // (what was gathered is still to be handed over: turnInSideQuest)
        : def.kind === 'escort' ? 'Your traveler is safe. Talk to somebody who lives here to be paid.'
        : def.kind === 'gather' ? `You have all of it. Take it to ${giverInSentence(sq.npcId)}.`
        : `Errand done! Tell ${giverInSentence(sq.npcId)}.`;
      get().notify(msg, true, 'scroll');
    }
  }

  /** The errand that asks something of the great hall (mosaic/asks.ts) is done by a plate or by a level: whoever changed
   *  either has it said here, `was` being the errand as it stood before. */
  function tellErrandDone(was: ActiveSideQuest | null) {
    const is = get().sideQuest, need = is && errandById(is.npcId, is.questId)?.need;
    if (is && was && need && was.questId === is.questId && was.have < need && is.have >= need) {
      get().notify(`Errand done! Tell ${giverInSentence(is.npcId)}.`, true, 'scroll');
    }
  }

  function bumpQuestCounters(kind: 'gather' | 'craft' | 'build' | 'visit' | 'talk' | 'event', target: string, amount: number) {
    // 'visit'/'talk' are main-quest travel beats (Phase 20) — side-quest
    // errands have no such kinds, so only the shared trio forwards there
    if (kind === 'gather' || kind === 'craft' || kind === 'build' || kind === 'event') bumpSideQuest(kind, target, amount);
    const { completedQuests, questProgress } = get();
    const quest = activeQuestOf(completedQuests);
    if (!quest) return;
    let changed = false;
    const qp = { ...(questProgress[quest.id] ?? {}) };
    for (const obj of quest.objectives) {
      if (obj.kind !== kind) continue;
      // L64 · "any wall" used to mean the two pieces that existed when the
      // quest was written, so building a plain mc006 wall section — which is
      // filed under `walls`, sits on the wall grid and looks like a wall —
      // advanced nothing. It now asks the CATALOGUE what a wall is, so every
      // piece in the family counts and any wall added later counts too.
      const matches =
        obj.target === target ||
        (kind === 'event' && isOneOf(obj.target, target)) ||
        (obj.target === 'anywall' && BUILDABLE_BY_ID[target]?.category === 'walls');
      if (!matches) continue;
      const cur = qp[obj.id] ?? 0;
      if (cur >= obj.count) continue;
      qp[obj.id] = Math.min(obj.count, cur + amount);
      changed = true;
    }
    if (!changed) return;
    set({ questProgress: { ...get().questProgress, [quest.id]: qp }, dirty: true });
    // completed?
    const done = quest.objectives.every((o) => (qp[o.id] ?? 0) >= o.count);
    if (done) completeQuest(quest);
  }

  /** What the story asks to be so, and not to be done: whenever it can have changed, whoever changed it has it looked at again. */
  function settleHeld() {
    const st = get(), quest = activeQuestOf(st.completedQuests), asked = quest?.objectives.filter(({ kind }) => kind === 'held') ?? [];
    if (!quest || !asked.length) return;
    const was = st.questProgress[quest.id] ?? {}, is = { ...was };
    for (const { id, target, count } of asked) is[id] = Math.max(was[id] ?? 0, Math.min(count, HELD[target as Held](st)));
    if (asked.every(({ id }) => is[id] === (was[id] ?? 0))) return;
    set({ questProgress: { ...st.questProgress, [quest.id]: is }, dirty: true });
    if (quest.objectives.every((o) => (is[o.id] ?? 0) >= o.count)) completeQuest(quest);
  }

  function completeQuest(quest: Quest) {
    const st = get();
    const notify = st.notify;
    set({ completedQuests: [...st.completedQuests, quest.id], dirty: true });
    if (quest.xp) {
      for (const [skill, amt] of Object.entries(quest.xp)) {
        st.addXp(skill as SkillId, amt as number);
      }
    }
    if (quest.grantItems) st.addItems(quest.grantItems, 'grant');
    if (quest.unlocks?.length) {
      set({ unlocks: [...new Set([...get().unlocks, ...quest.unlocks])] });
      for (const u of quest.unlocks) {
        const skill = SKILLS.find((s) => s.unlockFlag === u);
        if (skill) notify(`New skill: ${skill.name}!`, true);
      }
    }
    audio.play('horn', 0.7);
    notify(`Quest complete: ${quest.name}`, true, 'scroll');
    // Phase 20 step 4: the court lives across the realm's instances now — a
    // quest that reveals someone must say WHERE they hold court, or the
    // player has no idea a new face is waiting a Travel-Map ride away
    for (const n of NPCS) {
      if (n.revealAfterQuest !== quest.id) continue;
      if (n.world) {
        const at = inSentence(WORLD_DESTINATION_BY_ID[n.world]?.name ?? n.world);
        notify(`${n.name} will see you at ${at} from now on${n.courtHours ? ', but only by day' : ''}. The travel map at the signpost shows you the way.`, true, 'scroll');
      } else {
        notify(`${n.name} has arrived at the homestead.`, true, 'scroll');
      }
    }
    const next = activeQuestOf(get().completedQuests);
    if (next) notify(`New quest: ${next.name}`, false, 'scroll');
    settleHeld(); // (what it asks for can be so already)
  }

  // Wave 52 (D1): the ceremony/notify/perk-nudge sequence that used to live
  // only inline inside addXp, extracted so a rank crossed WITHOUT any XP
  // changing (Marshal's gate is cedricCaptures, not a skill level) still
  // gets announced. markCedricDefeated's first-capture branch calls this
  // directly since it never calls addXp itself.
  function announceRankChange(rBefore: RankDef, rAfter: RankDef) {
    if (rAfter.name === rBefore.name) return;
    const offerPerk = () => {
      if (get().perks.length < perkSlotsEarned(get().xp, get().completedQuests, get().cedricCaptures)) {
        get().notify('You can choose a new perk. Open your abilities ({skills}).', true);
      }
    };
    if (rAfter.name === 'Knight' || rAfter.name === 'Paladin' || rAfter.name === 'Marshal') {
      get().beginCeremony(rAfter.name as 'Knight' | 'Paladin' | 'Marshal');
      setTimeout(offerPerk, 5300); // after the ceremony's own sequence finishes
    } else {
      audio.play('horn', 0.8);
      get().notify(`You are now a ${rAfter.name}: ${rAfter.title}!`, true, 'crown');
      offerPerk();
    }
  }

  /** OD-22 · a ruin's rebuild paid for as the work on it starts: its whole bill (repair.ts's rebuildCost) out of the
   *  stores — or, with them short, nothing paid and nothing raised, and a word why: to a swing of the hammer, with its
   *  thud, each time (once while it shows); to the builders (`crew`), whose pass asks every sweep all day wherever the
   *  player is, the word once for the piece (`ref`) until its bill is paid, and no thud. True if paid. */
  function payRebuild(ref: string, name: string, cost: Partial<Record<ItemId, number>>, crew = false): boolean {
    const st = get();
    const bill = rebuildCost(cost);
    if (!st.canAfford(bill)) {
      const text = `${crew ? 'Your builders' : 'You'} need ${missingText(bill, st.inventory)} to rebuild ${theName(name)}.`;
      if (crew ? !crewToldShort.has(ref) : !st.notifications.some((n) => n.text === text)) st.notify(text);
      if (crew) crewToldShort.add(ref);
      else audio.play('brick_collide', 0.5);
      return false;
    }
    crewToldShort.delete(ref);
    const inv = { ...st.inventory };
    for (const [id, n] of Object.entries(bill)) inv[id as ItemId] = (inv[id as ItemId] ?? 0) - (n as number);
    set({ inventory: inv, dirty: true });
    return true;
  }

  return { bumpSideQuest, tellErrandDone, bumpQuestCounters, settleHeld, completeQuest, announceRankChange, payRebuild };
}
