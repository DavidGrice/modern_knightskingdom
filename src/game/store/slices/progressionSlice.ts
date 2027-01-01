// CLN-07 · the store's progression slice: experience and ranks, the knighting ceremony, perks and attribute points,
// deeds and challenges, and lifetime stats. (A rank crossed is announced by a shared action: slices/shared.ts.)
import { isBuilt, type SkillId } from '../../types';
import { CALLING_FX, PERK_FX, TALENT_FX } from '../../data/effects';
import { DEEDS } from '../../data/achievements';
import { CHALLENGES, challengeProgress, CHALLENGE_TIER_REWARD, GOLDEN_FORTUNE_GOLD } from '../../data/challenges';
import { CREST_UNLOCKS, unlockCrest, crestLabel } from '../../data/crestUnlocks';
import { CLASS_BY_ID } from '../../data/classes';
import { type AttrId } from '../../data/attributes';
import { PLAYER_ATTRS, attrPointsEarned, attrPointsSpent, respecCost } from '../../data/playerAttributes';
import { TALENT_BY_ID } from '../../data/skillTree';
import { PERKS } from '../../data/perks';
import { newlyLaid } from '../../mosaic/floorPlan';
import { raised } from '../../mosaic/gifts';
import { levelsOf } from '../../mosaic/mosaic';
import { LAST_PLATE } from '../../mosaic/plates';
import { STONES_PER_LEVEL, hasPlaceForMore } from '../../mosaic/stones';
import { levelFromXp, perkSlotsEarned, rankFromTotalLevel, RANKS, totalSkillLevel } from '../../data/ranks';
import { audio } from '@/lib/audio';
import { capital, counted, listed } from '@/lib/words';
import { playerState } from '../../playerState';
import { inFrontOf } from '../../facing';
import { NPC_KING } from '../../data/world';
import { standDown } from '../../standDown';
import { summon } from '../../summons';
import { resetDungeon } from '../../dungeon';
import { endArenaRun } from '../../arena';
import { onSessionReset } from '../sessionHooks';
import { sharedActions } from './shared';
import type { SliceCreator } from './types';

export interface ProgressionSlice {
  /** the ceremony in progress before King Leo: a promotion to a rank, or (G-14b) a title bestowed */
  ceremony: { rank: string } | { title: string; /** what it is for, if not Richard's challenges */ words?: string } | null;

  beginCeremony: (rank: 'Knight' | 'Paladin' | 'Marshal') => void;
  /** G-14b · a title bestowed with a rank's own ceremony — Richard's challenges done: "Knight of Leo's Court" — and
   *  nothing else: no rank, no experience, no perk, no unlock. The same for every player, whoever he is sworn to. */
  bestowTitle: (title: string, words?: string) => void;

  checkDeeds: () => void;
  checkChallenges: () => void;

  spendAttrPoint: (id: AttrId) => void;
  /** Wave 9 · hand every invested attribute point back for gold (cost from
   *  data/playerAttributes' respecCost). No-op when nothing is invested. */
  respecAttributes: () => void;

  choosePerk: (id: string) => void;

  flushStats: (delta: { distanceMeters: number; playtimeSec: number }) => void;
  recordDungeonClear: () => void;

  addXp: (skill: SkillId, amount: number) => void;
}

/** G-14b · the ceremony waiting for the one under way to end: a rank crossed while a title is bestowed, or a title won
 *  while a rank is (a rank crossed during another rank's is not announced again, as it never was) */
let waiting: (() => void) | null = null;
/** what is still to come of the one under way */
let toCome: ReturnType<typeof setTimeout>[] = [];
onSessionReset(() => {
  waiting = null;
  toCome.forEach(clearTimeout);
  toCome = [];
});

export const createProgressionSlice: SliceCreator<ProgressionSlice> = (set, get) => {
  const { announceRankChange, bumpQuestCounters, tellErrandDone } = sharedActions(set, get);

  /** the ceremony, whatever it is for: `said` is the word as it ends */
  function holdCeremony(ceremony: { rank: string } | { title: string; words?: string }, said: string) {
    const st = get();
    if (st.ceremony) {
      if ('title' in st.ceremony !== 'title' in ceremony) waiting ??= () => holdCeremony(ceremony, said);
      return;
    }
    // whatever he was doing — in the saddle, crewing an engine, pushing a
    // ram, towing a cart — ends here, in the scene he is leaving (see
    // game/standDown.ts for what it used to cost); a ram or cart is set
    // down where it was
    for (const id of standDown()) st.settleCart(id);
    // ...and so does where he is, where it is a place left only by its own way out: build mode is left (as Escape
    // leaves it), and the Sealed Crypt and an arena run are put by as "Return home" puts them by — the travel below
    // does neither, and he used to arrive before the King still in build mode, or with the arena's run still on
    // (ROADMAP.md, "the knighting kept build mode, the crypt or an arena run") — and Photo Mode, where the HUD draws no
    // banner (G-14b: Richard's last line can end while the player photographs Cedric behind his bars)
    if (st.buildMode) st.setBuildMode(false);
    if (st.photoMode) st.setPhotoMode(false);
    // and a building he is in: its pocket room held him to it after, kilometres from the King, "Leave the Keep" his prompt
    if (st.interior) set({ interior: null, enteredInteriorPos: null });
    resetDungeon();
    endArenaRun();
    // Phase 20: the court resides at the royal castle — a knighting is a
    // summons TO The King's Approach, not a house call. travelTo no-ops if
    // the player is somehow already standing there; our teleport below
    // overrides its default landing spot to put them before the throne.
    if (st.destination !== 'template-01') st.travelTo('template-01');
    // (the last greeting asked of anyone is let go: the King takes up his as he comes on, and began a second knighting by
    // congratulating the player on the first)
    // (and after it one sees again as one did before)
    const { cameraMode } = st;
    set({ ceremony, panel: 'none', cameraMode: 'third', npcGreetId: null });
    playerState.pendingTeleport = inFrontOf(NPC_KING);
    audio.play('horn', 0.9);
    toCome = [
      setTimeout(() => get().pokeNpc('king', 'anim_r_gesturepullsword'), 600),
      setTimeout(() => get().pokeNpc('king', 'anim_r_congratulate'), 2600),
      setTimeout(() => get().playEmote('anim_r_regalwave'), 2700),
      setTimeout(() => {
        set({ ceremony: null, cameraMode });
        get().notify(said, true);
        const next = waiting;
        waiting = null;
        next?.();
      }, 5200),
    ];
  }

  return {
    ceremony: null,

    beginCeremony: (rank) => {
      const rankDef = RANKS.find((r) => r.name === rank);
      summon('rank', () => holdCeremony({ rank }, `You are now a ${rank}${rankDef ? `: ${rankDef.title}` : ''}!`));
    },

    bestowTitle: (title, words) => summon('title', () => holdCeremony({ title, words }, `You are now ${words ? 'the' : 'a'} ${title}!`)),

    choosePerk: (id) => {
      const st = get();
      if (st.perks.includes(id) || !PERKS.some((p) => p.id === id)) return;
      if (st.perks.length >= perkSlotsEarned(st.xp, st.completedQuests, st.cedricCaptures)) return;
      set({ perks: [...st.perks, id], dirty: true });
      audio.play('treasure', 0.8);
      const def = PERKS.find((p) => p.id === id)!;
      st.notify(`New perk: ${def.name}. ${def.desc}`, true);
    },

    // player attributes (AI-wave-2 batch): points earned by total skill
    // level (one per ATTR_POINT_EVERY), invested permanently — the champion's
    // own layer of the same five-attribute system villagers carry
    spendAttrPoint: (id) => {
      const st = get();
      const earned = attrPointsEarned(totalSkillLevel(st.xp));
      if (attrPointsSpent(st.attrSpent) >= earned) {
        st.notify('You have no attribute points left. Raise your skills to earn more.');
        return;
      }
      const attrSpent = { ...st.attrSpent, [id]: (st.attrSpent[id] ?? 0) + 1 };
      set({ attrSpent, dirty: true });
      audio.play('unlock', 0.7);
      const def = PLAYER_ATTRS.find((a) => a.id === id)!;
      st.notify(`${def.label} is now ${attrSpent[id]}. ${def.blurb}.`, true);
    },

    // Wave 9 · the respec ROADMAP has listed as a follow-up since the
    // attribute layer shipped. Wholesale reset for a scaling gold fee — see
    // data/playerAttributes' respecCost for why full-reset and why scaling.
    // Nothing here needs a migration: `attrSpent` is an ordinary save field
    // already, and emptying it is just another value it could always have
    // held. Every consumer (combat.ts's stamina/melee, sale price, yield and
    // craft rolls) reads it live with a `?? 0`, so they all correct
    // themselves on the next read with no invalidation step.
    respecAttributes: () => {
      const st = get();
      const spent = attrPointsSpent(st.attrSpent);
      if (spent <= 0) {
        st.notify('You have no attribute points to take back.');
        return;
      }
      const cost = respecCost(spent);
      if ((st.inventory.gold ?? 0) < cost) {
        st.notify(`You need ${cost} gold to take back your attribute points.`);
        return;
      }
      st.addItems({ gold: -cost });
      set({ attrSpent: {}, dirty: true });
      audio.play('unlock', 0.7);
      st.notify(`You take back ${counted(spent, 'attribute point')} for ${cost} gold. You can spend ${spent === 1 ? 'it' : 'them'} again.`, true, 'turn');
    },

    checkDeeds: () => {
      // the last quest asks for the keep, which is laid whole (foundKeep) and of which there is only ever one: it is
      // counted here, so that one founded before that quest began, or in a save from when it was not counted, counts too
      if (get().keep) bumpQuestCounters('build', 'keep', 1);
      const st = get();
      const snapshot = {
        inventory: st.inventory as Partial<Record<string, number>>,
        xp: st.xp,
        completedQuests: st.completedQuests,
        buildings: st.buildings,
        treasureOpened: st.treasureOpened,
        dragonSeen: st.dragonSeen,
        dragonSieges: st.dragonSieges,
        dragonRouted: st.dragonRouted,
        blackDragonSieges: st.blackDragonSieges,
        blackDragonRouted: st.blackDragonRouted,
        cedricSieges: st.cedricSieges,
        cedricRouted: st.cedricRouted,
        defeatedCedric: st.defeatedCedric,
        reputation: st.reputation,
        campaign: st.campaign,
      };
      let earned = st.deeds;
      for (const d of DEEDS) {
        if (earned.includes(d.id)) continue;
        if (!d.check(snapshot)) continue;
        earned = [...earned, d.id];
        st.notify(`Deed complete: ${d.name}${d.name.endsWith('!') ? '' : '!'}`, true);
        audio.play('treasure', 0.7);
      }
      if (earned !== st.deeds) set({ deeds: earned, dirty: true });
      // account-level crest unlocks: derived from earned deeds + lifetime
      // crypt clears, so saves from before this shipped back-fill on the
      // first deed check. unlockCrest() is true only when newly won.
      for (const u of CREST_UNLOCKS) {
        const met = u.deedId
          ? earned.includes(u.deedId)
          : st.stats.dungeonsCleared >= (u.dungeonClears ?? 1);
        if (met && unlockCrest(u.crestId)) {
          st.notify(`New crest: ${crestLabel(u.crestId)}! You can choose it when you make a knight.`, true, 'shield');
          audio.play('treasure', 0.7);
        }
      }
    },

    checkChallenges: () => {
      const st = get();
      let tiers = st.challengeTiers;
      for (const c of CHALLENGES) {
        const { tierIndex } = challengeProgress(c, st.stats);
        const known = tiers[c.id] ?? -1;
        if (tierIndex <= known) continue;
        // notify once per tier crossed in case several were skipped between
        // checks. Wave 52 (D5): every tier now pays a real gold+skill-XP
        // reward too (all three tiers, not just II/III — tier I was
        // previously payout-free for the 4 non-guild-linked tracks, which
        // was the more inconsistent state) — numbers indexed by tier
        // position (I/II/III), not by each track's own raw threshold, since
        // the tracks aren't on one comparable difficulty scale.
        for (let i = known + 1; i <= tierIndex; i++) {
          const r = c.skill ? CHALLENGE_TIER_REWARD[i] : { gold: GOLDEN_FORTUNE_GOLD[i], xp: 0 };
          st.notify(`Challenge complete: ${c.tiers[i].label}! +${r.gold} gold${c.skill ? `, +${r.xp} ${capital(c.skill)} XP` : ''}`, true, c.mark);
          st.addItems({ gold: r.gold }, 'grant');
          if (c.skill) st.addXp(c.skill, r.xp);
        }
        tiers = { ...tiers, [c.id]: tierIndex };
        audio.play('treasure', 0.7);
      }
      if (tiers !== st.challengeTiers) set({ challengeTiers: tiers, dirty: true });
    },

    // F-08b · a running tally (GameScreen.tsx hands it over every 4 s while the game runs) does not mark the save dirty,
    // like the clock (OD-12): with it, an idle player's whole save went to the server every 20 s. It goes with any save
    // made for another change, and Save & Quit and the tab-close flush write it whatever has changed
    flushStats: (delta) => {
      const st = get();
      set({
        stats: {
          ...st.stats,
          distanceMeters: st.stats.distanceMeters + delta.distanceMeters,
          playtimeSec: st.stats.playtimeSec + delta.playtimeSec,
        },
      });
    },

    recordDungeonClear: () => {
      const st = get();
      set({ stats: { ...st.stats, dungeonsCleared: st.stats.dungeonsCleared + 1 }, dirty: true });
      get().checkDeeds(); // crest loot rides on lifetime clears
    },

    addXp: (skill, amount) => {
      const st = get();
      let scaled = st.perks.includes('quick_study') ? Math.round(amount * PERK_FX.quick_study.xpTimes) : amount;
      // tier-1 talents (Phase 21): +10% XP in that talent's own skill
      if (st.skillTree.includes(`${skill}1`)) scaled = Math.round(scaled * TALENT_FX.firstTierXpTimes);
      // calling signature skill (Phase 22): the trade you were raised in
      if (CLASS_BY_ID[st.character?.classId ?? '']?.signature === skill) scaled = Math.round(scaled * CALLING_FX.signatureXpTimes);
      const before = st.xp[skill];
      // I43 · XP scaling. Awards were FLAT — a skeleton paid 20 combat XP at
      // level 1 and at level 20 — while the curve is quadratic (50·L²), so
      // the gap between levels grows by 50(2L+1) every level. Constant
      // awards against a widening gap is what made early levels fly past and
      // later ones stall out.
      //
      // Scaling the award linearly with the skill's own level matches the
      // shape of the curve exactly, so a level costs roughly the same NUMBER
      // OF ACTIONS all the way up. This deliberately does not touch
      // xpForLevel/levelFromXp: changing the curve would re-rank every
      // existing save overnight.
      scaled = Math.round(scaled * (1 + levelFromXp(before) * 0.12));
      // the Seven on a shield (mosaic/gifts.ts)
      scaled = raised(before, scaled, st.gifts.xpTimes);
      const xp = { ...st.xp, [skill]: before + scaled };
      const totalBefore = totalSkillLevel(st.xp);
      set({ xp, dirty: true });
      const lvBefore = levelFromXp(before);
      const lvAfter = levelFromXp(before + scaled);
      if (lvAfter > lvBefore) {
        const brings = [...(lvAfter <= LAST_PLATE ? ['A new plate for your shield'] : []), ...(hasPlaceForMore(st.mosaic, lvBefore, skill) ? [`${STONES_PER_LEVEL} loose stones for your pictures`] : [])];
        st.notify([`Your ${skill} skill is level\u00a0${lvAfter} now!`, ...(brings.length ? [`${listed(brings)} wait for you ({skills}).`] : [])].join(' '), true);
        // (the floor of the great hall grows by itself, but one has to have a keep to see it: components/world/GreatHall.tsx)
        const keep = st.buildings.find((b) => b.type === 'keep' && isBuilt(b)), more = keep ? newlyLaid(st.mosaic.floor, levelsOf(st.xp), levelsOf(xp)) : 0;
        if (keep && more) st.notify(st.interior === keep.id ? `${counted(more, 'new stone')} ${more > 1 ? 'fall' : 'falls'} into the floor of your great hall.` : `${counted(more, 'new stone')} ${more > 1 ? 'wait' : 'waits'} to fall into the floor of your great hall. Go and see!`, true, 'keep');
        // (a field that was strong enough already wakes its next talent as the level allows it)
        for (const id of get().skillTree) if (!st.skillTree.includes(id)) st.notify(`${TALENT_BY_ID[id].name} is awake. ${TALENT_BY_ID[id].desc}`, true);
        tellErrandDone(st.sideQuest);
        const totalAfter = totalSkillLevel(xp);
        // cedricCaptures is unchanged by this action — passed through as-is
        // so a level-driven crossing still respects Marshal's own extra gate
        const rBefore = rankFromTotalLevel(totalBefore, st.completedQuests, st.cedricCaptures);
        const rAfter = rankFromTotalLevel(totalAfter, st.completedQuests, st.cedricCaptures);
        announceRankChange(rBefore, rAfter);
      }
    },
  };
};
