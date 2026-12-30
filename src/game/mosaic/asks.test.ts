// The errands of the great hall, as somebody goes about them.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { begin, game } from '@/testing/session';
import { giverOfHall, HALL_QUESTS } from '../data/quests/hall';
import { sideQuestOffers } from '../data/quests/resolve';
import { xpForLevel } from '../data/ranks';
import { useGameStore } from '../store/gameStore';
import type { SkillId } from '../types';
import { giftsNamed, withGift } from './asks';
import { standingOf } from './makings';
import { FRESH_MOSAIC, inHand, levelsOf } from './mosaic';
import { SKILL_IDS } from './plates';
import { readWorn } from './read';

const xpOf = (levels: Partial<Record<SkillId, number>>) => Object.fromEntries(SKILL_IDS.map((id) => [id, xpForLevel(levels[id] ?? 0)])) as Record<SkillId, number>;
let told: string[] = [];
const errand = () => game().sideQuest!;
/** the errand before it is done, and the levels one has */
function takes(npc: string, id: string, levels: Partial<Record<SkillId, number>> = {}, changes: object = {}): void {
  useGameStore.setState({ xp: xpOf(levels), completedSideQuests: HALL_QUESTS[npc][0].requires!, inventory: {}, ...changes });
  game().acceptSideQuest(npc, id);
  told = [];
}

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  begin();
  useGameStore.setState({ notify: (text) => { told.push(text); } });
  return () => { vi.restoreAllMocks(); };
});

describe('Two masters at one table', () => {
  it('is done as the second clasp closes, by a level of whatever skill', () => {
    // (on the Floor of the Star building lies between woodcutting and mining)
    takes('miller_beda', 'bd_table', { woodcutting: 6, building: 6, mining: 5 });
    expect(errand().have).toBe(1);
    game().turnInSideQuest();
    expect(game().sideQuest).not.toBeNull();
    useGameStore.setState({ xp: { ...game().xp, mining: xpForLevel(6) - 1 } });
    game().addXp('mining', 1);
    expect([errand().have, told.at(-1)]).toEqual([2, 'Errand done! Tell Beda.']);
    game().turnInSideQuest();
    expect([game().sideQuest, game().inventory, told.at(-1)]).toEqual([null, { stone: 10 }, 'You have the plan of the Floor of the Wheel now ({skills}).']);
  });

  it('goes back when another floor is laid, and says so again when it is done again', () => {
    takes('miller_beda', 'bd_table', { woodcutting: 6, building: 6, mining: 6 }, { mosaic: { ...FRESH_MOSAIC, made: ['wheel'] } });
    expect(errand().have).toBe(2); // (whoever has done it long ago can say so at once)
    game().layFloor('wheel');
    expect([errand().have, told]).toEqual([1, []]);
    game().layFloor('star');
    expect([errand().have, told]).toEqual([2, ['Errand done! Tell Beda.']]);
  });
});

describe("Wyeth's wager", () => {
  it('goes by the field on the shield one wears, and gives the hook and the plan of the Great Salmon', () => {
    takes('wyeth', 'wy_wager', { fishing: 7, farming: 3 });
    expect(errand().have).toBe(0);
    game().layHand();
    expect(readWorn(game().mosaic, levelsOf(game().xp)).fields.fishing.counts).toBeGreaterThanOrEqual(22);
    expect([errand().have, told]).toEqual([22, ['Errand done! Tell Wyeth.']]);
    game().takePlates(['fishing.1']);
    expect(errand().have).toBeLessThan(22);
    game().layHand();
    const levels = levelsOf(game().xp), stands = () => standingOf(game().mosaic, levels, game().inventory, game().completedSideQuests, 'salmon').is;
    expect(stands()).toBe('later');
    game().turnInSideQuest();
    expect(told.at(-1)).toBe("You have the anglers' hook for your shield and the plan of the picture of the Great Salmon now ({skills}).");
    expect([game().mosaic.won, inHand(game().mosaic, levels).includes('won.hook'), stands(), game().inventory.gold]).toEqual([['hook'], true, 'short', 12]);
  });
});

describe('A gate for the king', () => {
  it('counts the stones of the gate in the Keep on the Hill, and no others', () => {
    takes('john', 'j_gate', { smithing: 2, building: 9 });
    game().pourStones('lion', 'smithing');
    game().pourStones('keep', 'building');
    expect(errand().have).toBe(0);
    game().layAsBefore({ ...game().mosaic, poured: {} });
    game().pourStones('keep', 'smithing');
    expect([errand().have, told]).toEqual([20, []]);
    game().addXp('smithing', 9999);
    game().pourStones('keep', 'smithing');
    expect([errand().have, told.at(-1)]).toEqual([24, 'Errand done! Tell John of Mayne.']);
    game().turnInSideQuest();
    expect([game().inventory, told.at(-1)]).toEqual([{ wood: 6, iron_ore: 8 }, "You have the plan of the builder's shield now ({skills})."]);
  });
});

describe("Storm's dare", () => {
  it('asks for three patterns, and gives her ribbon', () => {
    takes('storm', 's_dare', Object.fromEntries(SKILL_IDS.map((id) => [id, 4])), { mosaic: { ...FRESH_MOSAIC, made: ['builder'], shield: 'builder' } });
    game().layHand();
    expect(readWorn(game().mosaic, levelsOf(game().xp)).patterns).toEqual(['band', 'border', 'seven']);
    expect(told.at(-1)).toBe('Errand done! Tell Princess Storm.');
    game().turnInSideQuest();
    expect(game().mosaic.won).toEqual(['ribbon']);
    expect(told).toContain("You have Storm's ribbon for your shield now ({skills}).");
  });
});

describe('all of them', () => {
  it('are offered once whoever gives them has been helped before, and by nobody else', () => {
    for (const [npc, [{ id, requires }]] of Object.entries(HALL_QUESTS)) {
      const offers = (done: string[]) => sideQuestOffers(npc, done, [], 0).some((q) => q.id === id);
      expect([offers([]), offers(requires!), giverOfHall(id)], id).toEqual([false, true, npc]);
    }
  });

  it('a change that has nothing to do with them leaves the errand as it is, and so does a mosaic any other errand', () => {
    takes('miller_beda', 'bd_table', { woodcutting: 6, building: 6 });
    const before = errand();
    game().addItems({ wood: 1 });
    game().layHand();
    expect(errand()).toBe(before);
    useGameStore.setState({ sideQuest: null });
    game().acceptSideQuest('john', 'j_wood');
    const wood = errand();
    game().layShieldAnew(2);
    expect(errand()).toBe(wood);
  });

  it('what they give comes on top of what one has, a plate only once', () => {
    const m = withGift({ ...FRESH_MOSAIC, won: ['hook'], extra: { combat: 5 } }, { plate: 'hook', stones: { combat: 40, smithing: 1 } });
    expect([m.won, m.extra]).toEqual([['hook'], { combat: 45, smithing: 1 }]);
    expect(giftsNamed({ stones: { combat: 40, smithing: 1 } })).toEqual(['40 loose stones for combat', '1 loose stone for smithing']);
  });
});
