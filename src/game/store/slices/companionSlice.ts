// CLN-07 · the store's companion slice: Tam the squire (recruiting and greeting him, his gear, loadout and
// experience) and the falcon.
import type { ChestplateTier, DefenderLoadout, ItemId } from '../../types';
import { COMPANION_LINES } from '../../data/companion';
import { TAM } from '../../crafting/pieces';
import type { MeleeTier } from '../../data/melee';
import { DEFENDER_LOADOUTS, LOADOUT_KIND, loadoutNeeds } from '../../data/villagers';
import { CHESTPLATE_BY_TIER, CHESTPLATE_ITEM, chestplateTierOf } from '../../data/armor';
import { ITEMS } from '../../data/items';
import { levelFromXp } from '../../data/ranks';
import { audio } from '@/lib/audio';
import { linesOf, wordsOfLine } from '../../data/voiceLines';
import { pickLine, say, TAM_SPEAKS } from '../../voices';
import { pick } from '@/lib/rng';
import { given, theirs } from './shared';
import type { SliceCreator } from './types';

export interface CompanionSlice {
  /** Wave 13 · tame the falcon companion — a no-op once already tamed,
   *  mirroring markDragonSeen/openTreasureChest's own one-way guard. */
  tameFalcon: () => void;
  /** Wave 25 · recruit Tam, the companion squire — a no-op once already
   *  recruited, byte-for-byte mirroring tameFalcon's own one-way guard.
   *  Called from turnInSideQuest() when Richard's 'r_squire' errand is
   *  turned in. */
  recruitCompanion: () => void;
  /** Wave 25 · Tam's own flavor-greet interact (game/interaction/'s
   *  'talk_companion' kind) — a random line from COMPANION_LINES, the
   *  content-level equivalent of an NpcDef's own `lines` array without
   *  dragging in CourtTalk's stationary-NPC machinery (see
   *  performAction's own comment for why, game/interaction/). */
  greetCompanion: () => void;

  /** Wave 54 (E2) · Tam's own combat-XP gain, mirroring `gainDefenderXp`
   *  exactly (same `levelFromXp` curve, same level-up notify) but targeting
   *  `st.companion` instead of indexing into `st.villagers`. Called once,
   *  from `assistLeader.ts`'s `strike()`, on every kill Tam lands. */
  gainCompanionXp: (amount: number) => void;
  /** Wave 54 (E2) · near-verbatim `equipVillagerGear`/`unequipVillagerGear`
   *  adaptations for Tam's helmet slot, drawing from the same shared
   *  Armory pool. */
  /** (here and below, `piece`: the id of the very one, out of the Armory, and what he had goes back there) */
  equipCompanionHelmet: (piece?: string) => void;
  unequipCompanionHelmet: () => void;
  /** Wave 54 (E2) · near-verbatim `equipVillagerChestplate`/
   *  `unequipVillagerChestplate` adaptations for Tam's chestplate slot. */
  equipCompanionChestplate: (tier: ChestplateTier, piece?: string) => void;
  unequipCompanionChestplate: () => void;
  /** Wave 54 (E2) · near-verbatim `setDefenderLoadout` adaptation for Tam's
   *  own weapon choice — same Armory spend/refund logic, `'bow'` excluded
   *  (see `CompanionState.loadout`'s own doc comment in types.ts for why). */
  setCompanionLoadout: (loadout: Exclude<DefenderLoadout, 'bow'>, tier?: MeleeTier, piece?: string) => void;
  unequipCompanionLoadout: () => void;
}

/** the lines of his that are for a talk (data/voiceLines.ts) */
const COMPANION_TALK = linesOf('tam').filter((line) => line.startsWith('talk_'));

export const createCompanionSlice: SliceCreator<CompanionSlice> = (set, get) => {
  return {
    // Wave 54 (E2) — Tam's own independent progression. Near-verbatim
    // adaptations of the villager/defender actions (villagerSlice.ts), targeting
    // `st.companion` instead of `st.villagers.map(...)` — see types.ts's
    // `CompanionState` doc comment for why this is a separate top-level
    // record rather than literal roster membership.
    gainCompanionXp: (amount) => {
      const st = get();
      const xp = (st.companion.xp ?? 0) + amount;
      const levelBefore = levelFromXp(st.companion.xp ?? 0);
      const levelAfter = levelFromXp(xp);
      set({ companion: { ...st.companion, xp, level: levelAfter }, dirty: true });
      if (levelAfter > levelBefore) st.notify(`Tam is level\u00a0${levelAfter} now!`, true);
    },

    equipCompanionHelmet: (piece) => {
      const st = get();
      const item: ItemId = 'helmet';
      const stock = st.armory[item] ?? 0;
      const had = !!st.companion.gear?.helmet;
      if (had && !piece) return; // already wearing one
      if (stock <= 0) {
        st.notify('The Armory has no spare helmets.');
        return;
      }
      set({
        companion: { ...st.companion, gear: { ...st.companion.gear, helmet: true } },
        armory: { ...st.armory, [item]: stock - (had ? 0 : 1) },
        ...given(st, TAM, piece),
        dirty: true,
      });
      audio.play('brick_connect', 0.6);
      st.notify(`Tam puts on ${piece ? theirs(get(), TAM, 'helmet') : 'a helmet'} from the Armory.`);
    },

    unequipCompanionHelmet: () => {
      const st = get();
      if (!st.companion.gear?.helmet) return;
      const item: ItemId = 'helmet';
      set({
        companion: { ...st.companion, gear: { ...st.companion.gear, helmet: false } },
        armory: { ...st.armory, [item]: (st.armory[item] ?? 0) + 1 },
        dirty: true,
      });
      audio.play('brick_collide', 0.5);
      st.notify('Tam puts the helmet back in the Armory.');
    },

    equipCompanionChestplate: (tier, piece) => {
      const st = get();
      const worn = chestplateTierOf(st.companion.gear);
      if (worn === tier && !piece) return;
      const def = CHESTPLATE_BY_TIER[tier];
      if ((st.armory[def.item] ?? 0) <= 0) {
        st.notify(`The Armory has no spare ${def.label}.`);
        return;
      }
      const armory = { ...st.armory };
      if (worn) {
        const old = CHESTPLATE_ITEM[worn];
        armory[old] = (armory[old] ?? 0) + 1;
      }
      armory[def.item] = (armory[def.item] ?? 0) - 1;
      set({ companion: { ...st.companion, gear: { ...st.companion.gear, chestplate: tier } }, armory, ...given(st, TAM, piece), dirty: true });
      audio.play('brick_connect', 0.6);
      st.notify(`Tam puts on ${piece ? theirs(get(), TAM, 'chestplate') : `the ${def.label}`}.`);
    },

    unequipCompanionChestplate: () => {
      const st = get();
      const worn = chestplateTierOf(st.companion.gear);
      if (!worn) return;
      const item = CHESTPLATE_ITEM[worn];
      set({
        companion: { ...st.companion, gear: { ...st.companion.gear, chestplate: false } },
        armory: { ...st.armory, [item]: (st.armory[item] ?? 0) + 1 },
        dirty: true,
      });
      audio.play('brick_collide', 0.5);
      st.notify(`Tam puts the ${CHESTPLATE_BY_TIER[worn].label} back in the Armory.`);
    },

    setCompanionLoadout: (loadout, tier = 'base', piece) => {
      const st = get(), { loadout: had, loadoutTier } = st.companion;
      if (had === loadout && (loadoutTier ?? 'base') === tier && !piece) return;
      const need = loadoutNeeds(loadout, tier);
      // (what he carries goes back first, so that he keeps his own shield with another sword)
      const armory = { ...st.armory };
      if (had) {
        for (const [id, n] of Object.entries(loadoutNeeds(had, loadoutTier))) {
          armory[id as ItemId] = (armory[id as ItemId] ?? 0) + (n as number);
        }
      }
      for (const [id, n] of Object.entries(need)) {
        if ((armory[id as ItemId] ?? 0) < (n as number)) {
          st.notify(`The Armory has no ${ITEMS[id as ItemId].name} for Tam.`);
          return;
        }
      }
      for (const [id, n] of Object.entries(need)) {
        armory[id as ItemId] = (armory[id as ItemId] ?? 0) - (n as number);
      }
      set({ companion: { ...st.companion, loadout, loadoutTier: tier === 'base' ? undefined : tier }, armory, ...given(st, TAM, piece), dirty: true });
      const label = (piece || tier !== 'base') ? theirs(get(), TAM, LOADOUT_KIND[loadout]) : `the ${DEFENDER_LOADOUTS.find((d) => d.id === loadout)?.label ?? loadout}`;
      st.notify(`Tam takes ${label} from the Armory.`);
    },

    unequipCompanionLoadout: () => {
      const st = get();
      if (!st.companion.loadout) return;
      const armory = { ...st.armory };
      for (const [id, n] of Object.entries(loadoutNeeds(st.companion.loadout, st.companion.loadoutTier))) {
        armory[id as ItemId] = (armory[id as ItemId] ?? 0) + (n as number);
      }
      set({ companion: { ...st.companion, loadout: undefined, loadoutTier: undefined }, armory, dirty: true });
      st.notify('Tam puts his weapon back in the Armory and has none now.');
    },

    tameFalcon: () => {
      const st = get();
      if (st.falconTamed) return;
      set({ falconTamed: true, dirty: true });
      audio.play('falcon', 0.8);
      st.notify('The falcon is yours now! It will tell you when it sees something to gather.', true);
    },

    recruitCompanion: () => {
      const st = get();
      if (st.companionRecruited) return;
      set({ companionRecruited: true, dirty: true });
      say(TAM_SPEAKS, 'joins', { words: null, cuts: true, or: () => audio.play('villager', 0.7) });
      st.notify('Tam kneels, then stands up at your side. He is your squire now!', true);
    },

    greetCompanion: () => {
      const said = pickLine(TAM_SPEAKS, COMPANION_TALK), line = said ? wordsOfLine('tam', said)! : pick(COMPANION_LINES);
      say(TAM_SPEAKS, said, { words: null, cuts: true, or: () => audio.play('villager', 0.7, false) });
      get().notify(`Tam: "${line}"`, true);
    },
  };
};
