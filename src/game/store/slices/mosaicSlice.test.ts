import { beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { begin, game } from '@/testing/session';
import { stonesOf } from '../../brickwork/hall';
import { xpForLevel } from '../../data/ranks';
import { giftsOf } from '../../mosaic/gifts';
import { FRESH_MOSAIC, inHand, levelsOf, lyingOn, type Spot } from '../../mosaic/mosaic';
import { SKILL_IDS } from '../../mosaic/plates';
import { talentsOf } from '../../mosaic/read';
import { partOf } from '../../mosaic/stones';
import type { PlacedBuilding, SaveGame, SkillId } from '../../types';
import { useGameStore, type GameState } from '../gameStore';

const xpOf = (levels: Partial<Record<SkillId, number>>) => Object.fromEntries(SKILL_IDS.map((id) => [id, xpForLevel(levels[id] ?? 0)])) as Record<SkillId, number>;
let told: string[] = [];
beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  begin();
  told = [];
  useGameStore.setState({ notify: (text) => { told.push(text); }, dirty: false });
});

/** combat's first two plates side by side: a square of four and the two beside it */
const lies = () => Object.keys(lyingOn(game().mosaic, levelsOf(game().xp))).sort();

describe('laying plates', () => {
  it('wakes a talent once its field is strong enough and its level is reached, and lets it sleep again', () => {
    useGameStore.setState({ xp: xpOf({ combat: 2 }) });
    expect(inHand(game().mosaic, levelsOf(game().xp))).toEqual(['combat.1', 'combat.2']);
    expect(game().skillTree).toEqual([]);
    game().layPlate('combat.1', [0, 0, 0]);
    expect([lies(), game().dirty]).toEqual([['combat.1'], true]);
    game().layPlate('combat.2', [0, 1, 0]);
    expect(game().skillTree).toEqual(['combat1']);
    game().takePlates(['combat.1', 'combat.2']);
    expect([lies(), game().skillTree]).toEqual([[], []]);
  });

  it('what cannot be done changes nothing, and marks nothing to be saved', () => {
    const before = game().mosaic;
    game().layPlate('combat.1', [0, 0, 0]); // (not his yet)
    game().takePlates(['combat.1']);
    game().layHand();
    game().wearShield('great');
    game().layFloor('rose');
    game().makeThing('kite');
    expect([game().mosaic === before, game().dirty, told]).toEqual([true, false, []]);
  });

  it('lays the hand by itself, and the whole shield anew, never for less than was awake', () => {
    useGameStore.setState({ xp: xpOf({ combat: 5, mining: 5, farming: 4 }) });
    game().layHand();
    expect(lies()).toHaveLength(14);
    const awake = game().skillTree.length;
    expect(awake).toBeGreaterThanOrEqual(3);
    game().layShieldAnew(3);
    expect(game().skillTree.length).toBeGreaterThanOrEqual(awake);
    expect(game().skillTree).toEqual(talentsOf(game().mosaic, levelsOf(game().xp)));
  });

  it('undoes how the plates lie, the shield and the floor, but not what was made since', () => {
    useGameStore.setState({ xp: xpOf({ combat: 9 }), inventory: { wood: 20, iron_bar: 4 } });
    game().layHand();
    const was = game().mosaic, awake = game().skillTree;
    game().makeThing('kite');
    expect([game().mosaic.shield, game().skillTree]).toEqual(['kite', []]);
    game().layAsBefore(was);
    expect(game().mosaic).toEqual({ ...was, made: ['kite'] });
    expect(game().skillTree).toEqual(awake);
  });
});

describe('shields and floors', () => {
  it('are made of goods, once, and taken into use; each shield remembers its own plates', () => {
    useGameStore.setState({ xp: xpOf({ combat: 10, mining: 10 }), inventory: { wood: 30, iron_bar: 4, stone: 20, gold: 30 } });
    game().layHand();
    const knight = lies();
    game().makeThing('kite');
    expect(told).toEqual(['The kite shield is made.']);
    expect([game().inventory.wood, game().inventory.iron_bar]).toEqual([18, 0]);
    expect(game().gifts).toEqual(giftsOf({ ...FRESH_MOSAIC, shield: 'kite' }, levelsOf({})));
    game().makeThing('kite');
    expect([game().inventory.wood, game().mosaic.made]).toEqual([18, ['kite']]);
    expect(lies()).toEqual([]);
    game().wearShield('knight');
    expect(lies()).toEqual(knight);
    game().makeThing('wheel');
    expect([game().mosaic.floor, game().mosaic.shield, game().gifts.rideTimes, game().gifts.tripTimes]).toEqual(['wheel', 'knight', 1.1, 1]);
    game().layFloor('star');
    expect([game().mosaic.floor, game().gifts.rideTimes]).toEqual(['star', 1]);
  });
});

describe('pictures', () => {
  it('are poured from the stones of one\'s levels, as far as they reach; a part that is full gives its gift, and all of it can be taken back', () => {
    useGameStore.setState({ xp: xpOf({ farming: 2, fishing: 9 }) });
    const was = game().mosaic, [, eyes] = partOf(was, 'lion', 'farming'), [, blue] = partOf(was, 'lion', 'fishing');
    const laid = () => [partOf(game().mosaic, 'lion', 'farming')[0], partOf(game().mosaic, 'lion', 'fishing')[0]];
    game().pourStones('lion', 'farming');
    expect([laid(), game().gifts.guardEyesPlus, game().dirty]).toEqual([[Math.min(eyes, 20), 0], eyes <= 20 ? 4 : 0, true]);
    game().pourStones('lion', 'fishing', 0);
    expect(laid()[1]).toBe(Math.min(blue, 90));
    // (nothing of another skill, and nothing more of these)
    const now = game().mosaic;
    game().pourStones('lion', 'combat');
    expect(game().mosaic).toBe(now);
    game().layAsBefore(was);
    expect(laid()).toEqual([0, 0]);
  });

  it('hang only once they are made, which puts no other shield on and no other floor down', () => {
    useGameStore.setState({ xp: xpOf({ woodcutting: 10 }), inventory: { wood: 6, gold: 20 } });
    game().pourStones('dragon', 'woodcutting');
    expect(game().mosaic.poured.dragon).toBeUndefined();
    game().makeThing('dragon');
    expect(told).toEqual(['The picture of the Dragon hangs in your hall now, and waits for your stones.']);
    expect(game().mosaic).toEqual({ ...FRESH_MOSAIC, made: ['dragon'] });
    expect([game().inventory.wood, game().inventory.gold]).toEqual([0, 0]);
    game().pourStones('dragon', 'woodcutting');
    expect(partOf(game().mosaic, 'dragon', 'woodcutting')[0]).toBeGreaterThan(0);
  });
});

describe('a level more', () => {
  it('says that a plate waits, while there are plates to come, and loose stones, and which talent woke by itself', () => {
    useGameStore.setState({ xp: { ...xpOf({ smithing: 1 }), smithing: xpForLevel(2) - 1 } });
    // (one plate of smithing, and the knight's shield adds two to its field: enough for the first talent, but for its level)
    game().layHand();
    expect(game().skillTree).toEqual([]);
    game().addXp('smithing', 5);
    expect(told).toEqual(['Your smithing skill is level\u00a02 now! A new plate for your shield and 10 loose stones for your pictures wait for you ({skills}).', 'Forge Sense is awake. +10% Smithing XP.']);
    expect(game().skillTree).toEqual(['smithing1']);
    told = [];
    useGameStore.setState({ xp: { ...xpOf({ smithing: 12 }), smithing: xpForLevel(13) - 1 } });
    game().addXp('smithing', 5);
    expect(told[0]).toBe('Your smithing skill is level\u00a013 now! 10 loose stones for your pictures wait for you ({skills}).');
    // (all the pictures together have 167 places for farming: the stones of seventeen levels)
    for (const [level, says] of [[17, ' 10 loose stones for your pictures wait for you ({skills}).'], [18, '']] as const) {
      told = [];
      useGameStore.setState({ xp: { ...xpOf({}), farming: xpForLevel(level) - 1 } });
      game().addXp('farming', 5);
      expect(told[0]).toBe(`Your farming skill is level\u00a0${level} now!${says}`);
    }
  });

  it('lays stones in the floor of the great hall, and says how many to whoever has one: as many as fall there', () => {
    const keep = { id: 'k', type: 'keep', x: 0, z: 0, rot: 0, built: 1 } as PlacedBuilding, xp = { ...xpOf({ mining: 3, combat: 3 }), mining: xpForLevel(4) - 1 };
    const level = (more: Partial<GameState>) => { told = []; useGameStore.setState({ xp, buildings: [], interior: null, ...more }); game().addXp('mining', 5); return told.filter((text) => text.includes('great hall')); };
    const lying = (of: typeof xp) => stonesOf(game().mosaic.floor, levelsOf(of)).laid.length;
    expect(level({})).toEqual([]);
    expect(level({ buildings: [{ ...keep, built: 0.5 }] })).toEqual([]);
    const [says] = level({ buildings: [keep] }), many = lying(game().xp) - lying(xp);
    expect(many).toBeGreaterThan(5);
    expect(says).toBe(`${many} new stones wait to fall into the floor of your great hall. Go and see!`);
    expect(level({ buildings: [keep], interior: 'k' })).toEqual([`${many} new stones fall into the floor of your great hall.`]);
    // the floor is whole at last, and nothing is said of it any more
    const all = xpOf(Object.fromEntries(SKILL_IDS.map((id) => [id, 12])));
    expect(level({ buildings: [keep], xp: { ...all, mining: xpForLevel(13) - 1 } })).toEqual([]);
  });

  it('brings a little more experience with the Seven', () => {
    useGameStore.setState({ gifts: { ...game().gifts, xpTimes: 1.5 } });
    game().addXp('fishing', 10);
    expect(game().xp.fishing).toBe(15);
    // and what is too little to show it by itself shows it in the sum: a herb, twenty times
    const twenty = (xpTimes: number) => {
      useGameStore.setState({ xp: xpOf({ farming: 5 }), gifts: { ...game().gifts, xpTimes } });
      for (let i = 0; i < 20; i++) { useGameStore.setState({ gifts: { ...game().gifts, xpTimes } }); game().addXp('farming', 8); }
      return game().xp.farming - xpForLevel(5);
    };
    expect([twenty(1), twenty(1.05)]).toEqual([260, 273]);
  });
});

describe('the save', () => {
  const again = (change: (save: SaveGame) => void = () => {}) => {
    const save = JSON.parse(JSON.stringify(game().toSave())) as SaveGame;
    change(save);
    begin();
    expect(game().mosaic).toEqual(FRESH_MOSAIC);
    game().loadFromSave(save);
  };

  it('keeps the mosaic, and what is awake follows from it, whatever the save says', () => {
    useGameStore.setState({ xp: xpOf({ combat: 6, farming: 6 }) });
    game().layHand();
    const { mosaic, skillTree, gifts } = game();
    expect(skillTree.length).toBeGreaterThanOrEqual(2);
    again((save) => { save.skillTree = ['mining4']; });
    expect([game().mosaic, game().skillTree, game().gifts]).toEqual([mosaic, skillTree, gifts]);
  });

  it('is mended where somebody changed it by hand', () => {
    again((save) => { save.mosaic = { shield: 'none', laid: { knight: { 'combat.1': [99, 0, 0] as unknown as Spot } } } as never; });
    expect(game().mosaic).toEqual(FRESH_MOSAIC);
  });

  it('from before there were shields: every talent that had been bought is awake', () => {
    const bought = ['combat1', 'combat2', 'combat3', 'mining1', 'mining2'];
    useGameStore.setState({ xp: xpOf({ combat: 8, mining: 5, farming: 2 }) });
    again((save) => { delete save.mosaic; save.skillTree = bought; save.version = 6; });
    expect(game().skillTree).toEqual(expect.arrayContaining(bought));
    expect(game().mosaic.old).toEqual([]);
    // and it is written so from now on
    expect((game().toSave().mosaic)).toEqual(game().mosaic);
  });
});
