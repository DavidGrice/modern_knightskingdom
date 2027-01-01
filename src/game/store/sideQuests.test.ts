import { beforeEach, describe, expect, it } from 'vitest';
import { useGameStore } from './gameStore';
import type { CharacterConfig } from '../types';
import { QUESTS } from '../data/quests';
import { RANKS } from '../data/ranks';

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const game = () => useGameStore.getState();

describe('delivery errands', () => {
  beforeEach(() => {
    game().newGame(HERO);
    // both of the errands below sit behind Fenwick's founding errand
    useGameStore.setState({ completedSideQuests: ['settle_clear'] });
  });

  it('a harvested-goods delivery is loaded up by harvesting', () => {
    game().acceptSideQuest('farmer_alric', 'al_haul_grain');
    expect(game().sideQuest).toEqual({ npcId: 'farmer_alric', questId: 'al_haul_grain', have: 0 });
    game().addItems({ wheat: 3 }, 'gather');
    expect(game().sideQuest?.have).toBe(3);
  });

  // Beda's 8 planks for Fenwick: planks are crafted, never harvested, so before CLN-21 this errand's
  // counter could not move at all and it could never be turned in.
  it('a crafted-goods delivery is loaded up by crafting the goods', () => {
    game().acceptSideQuest('miller_beda', 'bd_haul_timber');
    expect(game().sideQuest).toEqual({ npcId: 'miller_beda', questId: 'bd_haul_timber', have: 0 });
    game().addItems({ wood: 10 });
    for (let i = 0; i < 4; i++) expect(game().craft('plank')).toBe(true); // 2 planks per craft
    expect(game().sideQuest?.have).toBe(8);

    // ...and is then handed over where it was asked for, goods and all
    const planksBefore = game().inventory.plank ?? 0;
    useGameStore.setState({ destination: 'template-08' });
    game().turnInSideQuest();
    expect(game().completedSideQuests).toContain('bd_haul_timber');
    expect(game().sideQuest).toBeNull();
    expect(game().inventory.plank ?? 0).toBe(planksBefore - 8);
  });

  it('crafting does not advance a delivery of something else, nor a plain gather errand', () => {
    game().acceptSideQuest('farmer_alric', 'al_haul_grain');
    game().addItems({ wood: 10 });
    game().craft('plank');
    expect(game().sideQuest?.have).toBe(0);
  });
});

// The Queen's 60 gold: only what the player's own merchants bring home counts (its label says so), and it is hers after.
describe('an errand for gold', () => {
  beforeEach(() => {
    game().newGame(HERO);
    useGameStore.setState({ completedSideQuests: ['q_relief'] });
    game().acceptSideQuest('queen', 'q_ledger');
  });

  it('counts what merchants earn, and nothing else', () => {
    game().addItems({ gold: 500 }, 'grant');
    expect(game().sideQuest?.have).toBe(0);
    game().addItems({ gold: 25 }, 'gather');
    expect(game().sideQuest?.have).toBe(25);
  });

  it('takes the gold as it is turned in, and says how much is wanting where it has been spent', () => {
    game().addItems({ gold: 60 }, 'gather');
    useGameStore.setState({ inventory: { gold: 12 } });
    game().turnInSideQuest();
    expect([game().sideQuest?.questId, game().notifications.at(-1)?.text]).toEqual(['q_ledger', 'You need 60 gold for this errand, and you have only 12.']);
    useGameStore.setState({ inventory: { gold: 75 } });
    game().turnInSideQuest();
    expect([game().sideQuest, game().inventory.gold]).toEqual([null, 15]);
  });
});

// The quest before the war asks for the keep. It is laid whole, so no swing of a hammer ever counted it, and nobody became a Paladin.
describe('the quest that asks for the keep', () => {
  const last = QUESTS.find(({ id }) => id === 'paladins_keep')!, BEFORE = QUESTS.slice(0, QUESTS.indexOf(last)).map(({ id }) => id);

  beforeEach(() => { game().newGame(HERO); });

  it('is done once the keep is founded', () => {
    useGameStore.setState({ completedQuests: BEFORE });
    game().checkDeeds();
    expect(game().completedQuests).not.toContain(last.id);
    game().foundKeep(0, 4, 0);
    game().checkDeeds();
    expect(game().completedQuests).toEqual([...BEFORE, last.id]);
  });

  it('counts a keep that stood before the quest began', () => {
    useGameStore.setState({ completedQuests: BEFORE.slice(0, -1) });
    game().foundKeep(0, 4, 0);
    game().checkDeeds();
    expect(game().completedQuests).toEqual(BEFORE.slice(0, -1));
    useGameStore.setState({ completedQuests: BEFORE });
    game().checkDeeds();
    game().checkDeeds();
    expect(game().completedQuests).toEqual([...BEFORE, last.id]);
  });

  it('is worth the ranks it speaks of only with the levels it names', () => {
    for (const { quest, minTotalLevel, name } of RANKS.filter(({ quest }) => quest)) {
      expect(QUESTS.find(({ id }) => id === quest)!.rewardText, name).toContain(`${minTotalLevel} skill levels`);
    }
  });
});
