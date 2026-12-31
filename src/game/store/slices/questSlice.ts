// CLN-07 · the store's side-errand slice: taking up, turning in and dropping an errand, the quest tracker, kills,
// and the bestiary. (The main quest's counters and a quest's completion are shared actions: slices/shared.ts.)
import type { ItemId } from '../../types';
import { errandById, giverInSentence, GUILD_ARC_REP, isCarried, NPC_BY_ID, sideQuestBlocker } from '../../data/npcs';
import { amountOf } from '../../data/items';
import { SETTLEMENT_GROWTH_QUEST_DEST } from '../../data/settlements';
import { GUILD_BY_ID } from '../../data/guilds';
import { audio } from '@/lib/audio';
import { capital, inSentence, listed } from '@/lib/words';
import { giftsNamed, newOf, withGift } from '../../mosaic/asks';
import { levelsOf } from '../../mosaic/mosaic';
import { isRealmErrand } from '../../data/realmErrands';
import { worldEnv } from '../../env';
import { aimState } from '../../targeting';
import { CEDRIC_WORLD } from '../../data/world';
import { WORLD_DESTINATION_BY_ID } from '../../data/worlds';
import { sharedActions } from './shared';
import type { SliceCreator } from './types';

export interface QuestSlice {
  acceptSideQuest: (npcId: string, questId: string) => void;
  turnInSideQuest: () => void;
  abandonSideQuest: () => void;
  setTrackedQuest: (which: 'main' | 'side') => void;
  recordKill: (kind: string) => void;
  scanTarget: () => void;
  /** external systems (combat.ts's duel resolution) credit errand progress
   *  through this rather than importing the module-private counter */
  bumpErrand: (kind: 'joust' | 'duel' | 'find' | 'escort', target: string, amount: number) => void;
}

export const createQuestSlice: SliceCreator<QuestSlice> = (set, get) => {
  const { bumpQuestCounters, bumpSideQuest } = sharedActions(set, get);

  return {
    acceptSideQuest: (npcId, questId) => {
      const st = get();
      const def = errandById(npcId, questId);
      if (!def || st.sideQuest) return;
      // Wave 22 · a guild's own errand pool is for members only — re-checked
      // here (not just threaded through sideQuestBlocker's signature, which
      // every other caller besides GuildWindow would then have to pass a
      // guild id into for no reason) so a stale panel can never hand one out
      // to someone who switched banners since it was drawn.
      if (GUILD_BY_ID[npcId] && st.guild !== npcId) {
        st.notify('Only members of this guild may take its errands.');
        return;
      }
      // Wave 26 bugfix: `sideQuestBlocker` only checks precursor/allegiance/
      // alliance gates, never "already done" (that's QuestsWindow's own
      // separate `done` flag — see CourtTalk.tsx's `offer` useMemo for
      // the full story on why it isn't folded into the shared blocker
      // itself). Re-accepting an already-completed errand isn't just
      // cosmetic: it would let `turnInSideQuest` grant its XP/gold a second
      // time for the same requirement. Checked here even though the fixed
      // `offer` rotation should no longer serve one up, matching this
      // store's own "the store, not just the panel, enforces it" discipline.
      if (st.completedSideQuests.includes(questId)) return;
      // precursor chains and allegiance/alliance gates are enforced HERE as
      // well as in the UI, so a stale panel can never hand out work you have
      // not earned
      const blocked = sideQuestBlocker(
        def, st.completedSideQuests, st.completedQuests, st.allegiance, st.alliance, st.reputation[npcId] ?? 0,
      );
      if (blocked) { st.notify(blocked); return; }
      set({ sideQuest: { npcId, questId, have: def.kind === 'letter' ? def.need : 0 }, dirty: true }); // (a letter is in hand from the first)
      st.notify(`New errand: ${def.label}`, false, 'scroll');
    },

    turnInSideQuest: () => {
      const st = get();
      const sq = st.sideQuest;
      if (!sq) return;
      const def = errandById(sq.npcId, sq.questId);
      if (!def || sq.have < def.need) return;
      // Wave 13 · a delivery errand is only "done" once you're standing
      // where the goods were asked for — not back with whoever handed it to
      // you (see npcs.ts's own doc comment on `deliverTo`)
      if (isCarried(def) && st.destination !== def.deliverTo) {
        st.notify(`${def.kind === 'escort' ? 'Go' : 'Carry it'} to ${inSentence(WORLD_DESTINATION_BY_ID[def.deliverTo ?? '']?.name ?? 'its destination')} first.`);
        return;
      }
      // gather AND deliver errands hand the physical goods over
      if (def.kind === 'gather' || def.kind === 'deliver') {
        const inv = { ...st.inventory };
        const held = inv[def.target as ItemId] ?? 0;
        if (held < def.need) {
          st.notify(`You need ${amountOf(def.target as ItemId, def.need)} for this errand, ${held ? `and you have only ${held}` : 'but you have none'}.`);
          return;
        }
        inv[def.target as ItemId] = held - def.need;
        set({ inventory: inv });
      }
      set({ sideQuest: null, dirty: true });
      st.addXp(def.xpSkill, def.xp);
      if (def.rewardItems) st.addItems(def.rewardItems, 'grant');
      audio.play('treasure', 0.8);
      // Wave 25 · this specific errand's turn-in is also Tam's recruitment
      // beat — a one-off special case, not a new general "quest ->
      // companion" system, same shape as the rest of this function's own
      // narrow, hand-named side effects.
      if (def.id === 'r_squire') st.recruitCompanion();
      // Wave 47 (B7) · closing a settlement's own defend->expand quest link
      // is a real, permanent yield-tier milestone — same narrow, hand-named
      // side-effect precedent as r_squire's recruitCompanion() just above.
      const growthDest = SETTLEMENT_GROWTH_QUEST_DEST[def.id];
      if (growthDest && st.settlements[growthDest]) {
        const s = st.settlements[growthDest];
        set({ settlements: { ...st.settlements, [growthDest]: { ...s, growthTier: (s.growthTier ?? 0) + 1 } }, dirty: true });
        st.notify(`The settlement at ${inSentence(WORLD_DESTINATION_BY_ID[growthDest].name)} has grown! It pays you more gold from now on.`, true, 'people');
      }
      // a delivery hands off to whoever's actually standing here, not the
      // (physically absent) giver back home
      const giver = giverInSentence(sq.npcId);
      st.notify(isCarried(def)
        ? `${def.kind === 'escort' ? 'Your traveler thanks you' : `You hand over the ${def.kind === 'letter' ? 'letter' : 'load'}`}. ${capital(giver)} will hear of it.`
        : `${capital(giver)} thanks you for your help!`, true, 'scroll');
      // Wave 22 · a guild errand builds rank within the guild, never the
      // per-NPC reputation record — same +15 constant either way, except
      // Wave 55 (F2)'s 5 new per-guild arc quests (GUILD_ARC_REP), sized to
      // finally make rank 2/3 — and Wave 52/D4's max-rank vendor rows —
      // reachable at all; every pre-existing guild quest id is absent from
      // that table and keeps its exact live +15 via the `?? 15` fallback.
      if (GUILD_BY_ID[sq.npcId]) st.addGuildRep(sq.npcId, GUILD_ARC_REP[def.id] ?? 15); else st.addReputation(sq.npcId, 15);
      // remember it, so chains can require it and it never re-offers as new
      if (isRealmErrand(def.id)) {
        const { war } = get();
        set({ war: { ...war, helped: { ...war.helped, [sq.npcId]: worldEnv.dayCount } } });
      } else if (!st.completedSideQuests.includes(def.id)) {
        set({ completedSideQuests: [...st.completedSideQuests, def.id] });
      }
      if (def.gives) {
        const { mosaic, xp } = get(), fresh = giftsNamed(newOf(def.gives, mosaic, levelsOf(xp)));
        set({ mosaic: withGift(mosaic, def.gives) });
        if (fresh.length) st.notify(`You got ${listed(fresh)} ({skills}).`, true, 'star');
      }
      // and let it move where you stand — neutral village work has no delta,
      // which is what keeps 'unsworn' a real stance rather than a gap
      const place = def.deliverTo ?? (sq.npcId === 'cedric' ? CEDRIC_WORLD : GUILD_BY_ID[sq.npcId]?.world ?? NPC_BY_ID[sq.npcId]?.world);
      if (place) bumpQuestCounters('event', 'errand', 1);
      if (place) st.swayPlace(place, 'errand', !def.allegiance ? undefined : def.allegiance > 0 ? 'leo' : 'cedric');
      if (def.allegiance) {
        st.shiftAllegiance(def.allegiance, `You helped ${giver}`);
      }
    },

    abandonSideQuest: () => set({ sideQuest: null, dirty: true }),

    setTrackedQuest: (which) => set({ trackedQuest: which, dirty: true }),

    bumpErrand: (kind, target, amount) => bumpSideQuest(kind, target, amount),

    scanTarget: () => {
      const t = aimState.target;
      const st = get();
      if (!t || t.standing !== 'hostile') return;
      if (st.bestiary.includes(t.kind)) return;
      set({ bestiary: [...st.bestiary, t.kind], dirty: true });
      audio.play('brick_connect', 0.6);
      st.notify(`New in your collection book: ${t.name}`, true, 'book');
      st.addXp('combat', 10);
    },

    recordKill: (kind) => {
      // errands can name a specific enemy kind (Cedric's "cull the King's
      // hounds" targets 'royal'); 'any'-target errands still match wildcard
      bumpSideQuest('kill', kind, 1);
      const st = get();
      set({
        stats: {
          ...st.stats,
          kills: st.stats.kills + 1,
          killsByKind: { ...st.stats.killsByKind, [kind]: (st.stats.killsByKind[kind] ?? 0) + 1 },
        },
      });
    },
  };
};
