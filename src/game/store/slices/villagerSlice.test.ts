import { beforeEach, describe, expect, it } from 'vitest';
import { useGameStore } from '../gameStore';
import { defenderStrike } from '../../defenders';
import { SETTLEMENTS } from '../../data/settlements';
import { tripSeconds } from '../../data/trips';
import { JOBS, homeVillagers, tradesFor, villagerRequirement } from '../../data/villagers';
import { worldEnv } from '../../env';
import { NO_GIFTS } from '../../mosaic/gifts';
import type { CharacterConfig, PlacedBuilding, Villager } from '../../types';
import { SHELTER, setWorkSignal } from '../../workSignal';

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const game = () => useGameStore.getState();

/** the three settlements founded through the store's own deed: nine residents, none of them at home */
function foundAll() {
  const sites = Object.entries(SETTLEMENTS);
  useGameStore.setState({
    completedSideQuests: sites.map(([, s]) => s.founding.requiredQuestId),
    inventory: { ...game().inventory, gold: 500 },
  });
  for (const [destId] of sites) game().foundSettlement(destId, 1, 2, 3);
}

/** `n` folk already at home */
function homeFolk(n: number) {
  const folk: Villager[] = Array.from({ length: n }, (_, i) => ({ id: `home${i}`, name: `Home ${i}`, job: 'idle' }));
  useGameStore.setState({ villagers: [...game().villagers, ...folk] });
}

/** finished home structures: `beds` beds and torches up to `total` */
function homeBuildings(beds: number, total: number) {
  const buildings: PlacedBuilding[] = Array.from({ length: total }, (_, i) => ({
    id: `b${i}`, type: i < beds ? 'bed' : 'torch', x: i * 3, z: 0, rot: 0,
  }));
  useGameStore.setState({ buildings });
}

beforeEach(() => game().newGame(HERO));

// F-18 · a settlement's residents live there: they do not fill the homestead's roster
describe('the homestead roster counts the homestead', () => {
  it('takes the folk whose world is home, and no settlement resident', () => {
    foundAll();
    homeFolk(2);
    useGameStore.setState({ villagers: [...game().villagers, { id: 'nulled', name: 'Nulled', job: 'idle', world: null }] });
    expect(game().villagers).toHaveLength(12);
    expect(homeVillagers(game().villagers).map((v) => v.id)).toEqual(['home0', 'home1', 'nulled']);
  });

  it('lets a newcomer arrive beside nine residents, judged as the fourth at home', () => {
    foundAll();
    homeFolk(3);
    const need = villagerRequirement(4);
    // one bed short of the fourth's needs: nobody comes
    homeBuildings(need.beds - 1, need.buildings);
    game().checkVillagerArrival();
    expect(homeVillagers(game().villagers)).toHaveLength(3);
    // what the fourth needs, and no more: they come
    homeBuildings(need.beds, need.buildings);
    game().checkVillagerArrival();
    expect(homeVillagers(game().villagers)).toHaveLength(4);
    expect(game().villagers).toHaveLength(13);
    expect(game().villagers[12].world).toBeUndefined();
  });

  it('lets Alric be recruited beside nine residents', () => {
    foundAll();
    homeFolk(3);
    useGameStore.setState({ inventory: { ...game().inventory, wood: 6 } });
    game().recruitVillageFolk('farmer_alric');
    expect(game().villagers.some((v) => v.id === 'farmer_alric')).toBe(true);
    expect(game().inventory.wood).toBe(0);
  });

  it("pays the castle's taxes by the folk at home alone: the settlers pay where they live", () => {
    const taxes = () => {
      const { gold = 0 } = game().inventory;
      useGameStore.setState({ lastTaxAt: 0 });
      game().collectTaxes();
      return (game().inventory.gold ?? 0) - gold;
    };
    useGameStore.setState({ buildings: [{ id: 'k', type: 'keep', x: 0, z: 0, rot: 0 }] });
    foundAll();
    expect(taxes()).toBe(0); // (nobody at all lives at home)
    homeFolk(2);
    expect(taxes()).toBe(16);
  });

  it('still stops at six at home', () => {
    foundAll();
    homeFolk(6); // the cap is not raised here (settlement caps are G-23's)
    homeBuildings(20, 40);
    useGameStore.setState({ inventory: { ...game().inventory, wood: 6 } });
    game().checkVillagerArrival();
    game().recruitVillageFolk('farmer_alric');
    expect(homeVillagers(game().villagers)).toHaveLength(6);
    expect(game().inventory.wood).toBe(6);
  });
});

// G-08 · the forge's tiers on a defender (OPEN-050): spent from the Armory's own stock of the tier, and handed back
describe("a defender's weapon tier", () => {
  let notes: string[] = [];
  beforeEach(() => {
    notes = [];
    useGameStore.setState({
      notify: (text: string) => { notes.push(text); },
      villagers: [{ id: 'd1', name: 'Ada', job: 'defender', level: 1 }],
      armory: { sword: 1, shield: 1, sword_forged: 1, sword_crested: 1, halberd_legendary: 1 },
    } as never);
  });
  const ada = () => game().villagers.find((v) => v.id === 'd1')!;

  it("spends the tier's own item, and refunds it on the way to another tier, another loadout or bare hands", () => {
    game().setDefenderLoadout('d1', 'sword_shield', 'forged');
    expect(ada()).toMatchObject({ loadout: 'sword_shield', loadoutTier: 'forged' });
    expect(game().armory).toMatchObject({ sword: 1, shield: 0, sword_forged: 0, sword_crested: 1 });
    expect(notes.at(-1)).toBe('Ada takes the Forged Sword from the Armory.');
    // up a tier: the Forged Sword back, the Crested out — and her own shield taken back up, with none spare
    game().setDefenderLoadout('d1', 'sword_shield', 'crested');
    expect(ada().loadoutTier).toBe('crested');
    expect(game().armory).toMatchObject({ sword: 1, shield: 0, sword_forged: 1, sword_crested: 0 });
    // another loadout: the sword and shield back
    game().setDefenderLoadout('d1', 'halberd', 'legendary');
    expect(ada()).toMatchObject({ loadout: 'halberd', loadoutTier: 'legendary' });
    expect(game().armory).toMatchObject({ shield: 1, sword_crested: 1, halberd_legendary: 0 });
    game().unequipDefenderLoadout('d1');
    expect(ada().loadout).toBeUndefined();
    expect(ada().loadoutTier).toBeUndefined();
    expect(game().armory).toMatchObject({ sword: 1, shield: 1, sword_forged: 1, sword_crested: 1, halberd_legendary: 1 });
  });

  it('the base tier is the plain item, and a tier with none in the Armory is refused with nothing spent', () => {
    game().setDefenderLoadout('d1', 'sword_shield');
    expect(ada().loadout).toBe('sword_shield');
    expect(ada().loadoutTier).toBeUndefined();
    expect(game().armory).toMatchObject({ sword: 0, shield: 0 });
    const before = { ...game().armory };
    game().setDefenderLoadout('d1', 'sword_shield', 'legendary');
    expect(notes.at(-1)).toBe('The Armory has no Legendary Sword for Ada.');
    expect(game().armory).toEqual(before);
    expect(ada().loadoutTier).toBeUndefined();
  });

  it("strikes for the tier: the player's own ladder over the base blow", () => {
    game().setDefenderLoadout('d1', 'sword_shield');
    const base = defenderStrike(ada());
    game().setDefenderLoadout('d1', 'sword_shield', 'forged');
    expect(defenderStrike(ada())).toBe(base + 0.5);
    game().setDefenderLoadout('d1', 'sword_shield', 'crested');
    expect(defenderStrike(ada())).toBe(base + 1);
    game().setDefenderLoadout('d1', 'halberd', 'legendary');
    expect(defenderStrike(ada())).toBe(base + 2.25);
  });

  it("the Roster's chip for the loadout she holds, picked again with no tier, leaves her tier as it is", () => {
    game().setDefenderLoadout('d1', 'sword_shield', 'forged');
    const before = { ...game().armory };
    const said = notes.length;
    // with a base Sword spare in the Armory, and with none
    game().setDefenderLoadout('d1', 'sword_shield');
    useGameStore.setState({ armory: { ...before, sword: 0 } });
    game().setDefenderLoadout('d1', 'sword_shield');
    expect(ada()).toMatchObject({ loadout: 'sword_shield', loadoutTier: 'forged' });
    expect(game().armory).toEqual({ ...before, sword: 0 });
    expect(notes.length).toBe(said);
    // a tier named is still a choice, and another loadout with none is its base tier
    useGameStore.setState({ armory: before });
    game().setDefenderLoadout('d1', 'sword_shield', 'base');
    expect(ada().loadoutTier).toBeUndefined();
    game().setDefenderLoadout('d1', 'sword_shield', 'crested');
    useGameStore.setState({ armory: { ...game().armory, halberd: 1 } });
    game().setDefenderLoadout('d1', 'halberd');
    expect(ada()).toMatchObject({ loadout: 'halberd', loadoutTier: undefined });
    expect(game().armory).toMatchObject({ halberd: 0, sword_crested: 1 });
  });

  it("an old save's defender, with no tier, loads and strikes at the base tier", () => {
    game().setDefenderLoadout('d1', 'sword_shield');
    const base = defenderStrike(ada());
    const save = JSON.parse(JSON.stringify(game().toSave()));
    expect(save.villagers[0].loadoutTier).toBeUndefined();
    game().loadFromSave(save);
    expect(ada()).toMatchObject({ loadout: 'sword_shield' });
    expect(defenderStrike(ada())).toBe(base);
    // and back out of it: what a base loadout spends comes back
    game().unequipDefenderLoadout('d1');
    expect(game().armory).toMatchObject({ sword: 1, shield: 1 });
  });

  it("a settlement's resident made a defender is given no tier: nothing spent, nobody new at home (G-24a's entry)", () => {
    useGameStore.setState({ villagers: [{ id: 'd1', name: 'Ada', job: 'defender', level: 1, world: 'kings_approach' }] } as never);
    const before = { ...game().armory };
    game().setDefenderLoadout('d1', 'sword_shield', 'forged');
    expect(game().armory).toEqual(before);
    expect(ada().loadoutTier).toBeUndefined();
    expect(ada().world).toBe('kings_approach');
    expect(notes.at(-1)).toBe('Ada lives in a settlement. Weapons as good as that are only for the defenders at home.');
  });

  it('the bow has no tiers: one asked for is the base Crossbow, and a bow already held is not re-armed for it', () => {
    useGameStore.setState({ armory: { ...game().armory, crossbow: 1 } });
    game().setDefenderLoadout('d1', 'bow', 'forged');
    expect(ada().loadout).toBe('bow');
    expect(ada().loadoutTier).toBeUndefined();
    expect(game().armory.crossbow).toBe(0);
    const said = notes.length;
    game().setDefenderLoadout('d1', 'bow', 'legendary');
    expect(ada().loadoutTier).toBeUndefined();
    expect(notes.length).toBe(said);
  });

  it('a defender saved carrying a tier loads carrying it, and hands that tier back', () => {
    game().setDefenderLoadout('d1', 'sword_shield', 'crested');
    const save = JSON.parse(JSON.stringify(game().toSave()));
    game().loadFromSave(save);
    expect(ada()).toMatchObject({ loadout: 'sword_shield', loadoutTier: 'crested' });
    game().unequipDefenderLoadout('d1');
    expect(game().armory).toMatchObject({ sword: 1, shield: 1, sword_crested: 1 });
  });

  it('goes back to the Armory with whoever takes up another trade, the very piece that it was, and no armor with it', () => {
    useGameStore.setState({ armory: { ...game().armory, helmet: 1 } });
    game().equipVillagerGear('d1', 'helmet');
    game().setDefenderLoadout('d1', 'sword_shield', 'forged');
    const hers = () => game().pieces.filter(({ at }) => at === 'd1').map(({ kind }) => kind).sort(), sword = game().pieces.find(({ at, kind }) => at === 'd1' && kind === 'sword')!.id;
    game().assignJob('d1', 'farmer');
    expect(ada()).toMatchObject({ job: 'farmer', loadout: undefined, loadoutTier: undefined });
    expect(game().armory).toMatchObject({ sword: 1, shield: 1, sword_forged: 1 });
    expect([hers(), game().pieces.find(({ id }) => id === sword)!.at]).toEqual([['helmet'], 'armory']);
    expect(notes.at(-1)).toBe('Ada is now your farmer. Their weapon is back in the Armory.');
    game().assignJob('d1', 'idle');
    expect(notes.at(-1)).toBe('Ada has no job now.');
    expect(game().armory).toMatchObject({ sword: 1, shield: 1, sword_forged: 1 });
  });

  it('is found in the Armory again in a save in which somebody had taken it along into another trade', () => {
    game().setDefenderLoadout('d1', 'sword_shield', 'crested');
    const save = JSON.parse(JSON.stringify(game().toSave()));
    save.villagers[0].job = 'farmer';
    game().loadFromSave(save);
    expect([ada().job, ada().loadout, ada().loadoutTier]).toEqual(['farmer', undefined, undefined]);
    expect(game().armory).toMatchObject({ sword: 1, shield: 1, sword_crested: 1 });
    expect(game().pieces.filter(({ at }) => at === 'd1')).toEqual([]);
  });
});

describe('putting a villager to a trade', () => {
  const FOLK: Villager[] = [{ id: 'h', name: 'Ada', job: 'idle' }, { id: 's', name: 'Bram', job: 'idle', world: 'kings_approach' }];
  const jobOf = (id: string) => game().villagers.find((v) => v.id === id)!.job;

  it('the homestead\'s folk take any; a settlement\'s take all but the watch, which is kept at home', () => {
    expect(tradesFor(FOLK[0])).toEqual(JOBS.map((j) => j.id));
    expect(tradesFor(FOLK[1])).toEqual(JOBS.map((j) => j.id).filter((j) => j !== 'defender'));
    useGameStore.setState({ villagers: FOLK });
    game().assignJob('h', 'defender');
    game().assignJob('s', 'defender');
    expect([jobOf('h'), jobOf('s')]).toEqual(['defender', 'idle']);
    game().assignJob('s', 'miner');
    expect(jobOf('s')).toBe('miner');
  });

  it('starts him on a whole trip; nobody and no trade change nothing', () => {
    useGameStore.setState({ villagers: FOLK, villagerProgress: {}, dirty: false });
    game().assignJob('nobody', 'miner');
    game().assignJob('h', 'juggler' as unknown as Villager['job']);
    expect([game().villagers, game().dirty]).toEqual([FOLK, false]);
    game().assignJob('h', 'miner');
    expect(game().villagerProgress.h).toBeGreaterThan(0);
  });
});

describe('the trip that pays them', () => {
  const NOON = 0.5, trip = tripSeconds({ id: 'wat', name: 'Wat', job: 'lumberjack' }, { perks: [], gifts: NO_GIFTS, villagers: [], buildings: [], chronicle: [] });
  /** what comes in from a woodcutter whose doings the AI tells of as `kind`, in the time of one trip */
  const wood = (kind: string) => {
    game().newGame(HERO);
    useGameStore.setState({ villagers: [{ id: 'wat', name: 'Wat', job: 'lumberjack' }], notify: () => undefined });
    setWorkSignal('wat', { active: true, targetId: null, kind });
    const before = game().inventory.wood ?? 0;
    for (let t = 0; t <= trip; t += 0.5) game().tickVillagers(0.5);
    return (game().inventory.wood ?? 0) - before;
  };
  beforeEach(() => { worldEnv.time = NOON; });

  it('waits while they bring in a real load or sleep, and goes on while they are out of the rain', () => {
    expect([wood('node'), wood('sleep')]).toEqual([0, 0]);
    expect(wood(SHELTER)).toBeGreaterThan(0);
  });
});

describe('a bed of their own', () => {
  const RUINS = 'template-08';
  const bed = (id: string, x: number, more: Partial<PlacedBuilding> = {}): PlacedBuilding => ({ id, type: 'bed', x, z: 0, rot: 0, ...more });
  const folk = (...villagers: [id: string, job: Villager['job'], world?: string][]) =>
    villagers.map(([id, job, world]) => ({ id, name: id, job, world }) as Villager);
  /** where the bed is that they get */
  const claim = (id: string) => { const got = game().claimBed(id); return got && { x: got.x, z: got.z }; };
  const owners = () => Object.fromEntries(game().buildings.map((b) => [b.id, b.owner ?? null]));

  it('is claimed once, kept from then on, and nobody else gets it', () => {
    useGameStore.setState({ villagers: folk(['wat', 'miner'], ['osk', 'defender'], ['fen', 'idle']), buildings: [bed('unfinished', 1, { built: 0.5 }), bed('b1', 2), bed('b2', 3)] });
    expect([claim('wat'), claim('osk'), claim('fen')]).toEqual([{ x: 2, z: 0 }, { x: 3, z: 0 }, null]);
    expect([claim('osk'), claim('wat')]).toEqual([{ x: 3, z: 0 }, { x: 2, z: 0 }]);
    expect(owners()).toEqual({ unfinished: null, b1: 'wat', b2: 'osk' });
  });

  it('writes nothing, and leaves the save as it is, for whoever has one already', () => {
    useGameStore.setState({ villagers: folk(['wat', 'miner']), buildings: [bed('b1', 2)] });
    game().claimBed('wat');
    game().markSaved(game().saveMark());
    const before = game().buildings;
    game().claimBed('wat');
    expect([game().buildings === before, game().dirty]).toEqual([true, false]);
  });

  it("stands where they live: a settler's at the settlement, never at the homestead", () => {
    useGameStore.setState({ villagers: folk(['bram', 'farmer', RUINS], ['wat', 'miner']), buildings: [bed('home', 2), bed('there', 3100, { world: RUINS })] });
    expect([claim('bram'), claim('wat')]).toEqual([{ x: 3100, z: 0 }, { x: 2, z: 0 }]);
    useGameStore.setState({ buildings: [bed('home', 2)] });
    expect([claim('bram'), owners()]).toEqual([null, { home: null }]);
  });

  it('is free again where its owner does not live: settlers, and somebody never on the roster, were once given the homestead\'s', () => {
    useGameStore.setState({
      villagers: folk(['bram', 'farmer', RUINS], ['wat', 'miner'], ['osk', 'idle']),
      buildings: [bed('b1', 2, { owner: 'bram' }), bed('b2', 3, { owner: 'probe_01' })],
    });
    expect([claim('wat'), claim('osk')]).toEqual([{ x: 2, z: 0 }, { x: 3, z: 0 }]);
    expect(owners()).toEqual({ b1: 'wat', b2: 'osk' });
  });

  it("a settler sworn a defender, in a save from before the watch was the homestead's alone, sleeps where the watch is", () => {
    useGameStore.setState({ villagers: folk(['ida', 'defender', RUINS]), buildings: [bed('there', 3100, { world: RUINS }), bed('home', 2)] });
    expect(claim('ida')).toEqual({ x: 2, z: 0 });
  });

  it('is given up for a hut of their own as soon as there is one, and is free for the next', () => {
    const said: string[] = [], hut = (id: string, x: number, more: Partial<PlacedBuilding> = {}) => bed(id, x, { type: 'hut', ...more });
    useGameStore.setState({ villagers: folk(['wat', 'miner'], ['osk', 'idle'], ['fen', 'idle']), buildings: [bed('b1', 2), hut('h1', 5, { built: 0.9 })], notify: (text) => { said.push(text); } });
    expect([claim('wat'), claim('osk')]).toEqual([{ x: 2, z: 0 }, null]);
    useGameStore.setState({ buildings: game().buildings.map((b) => ({ ...b, built: 1 })) });
    expect([claim('wat'), claim('osk'), claim('fen'), claim('wat')]).toEqual([{ x: 5, z: 0 }, { x: 2, z: 0 }, null, { x: 5, z: 0 }]);
    expect([owners(), said]).toEqual([{ b1: 'osk', h1: 'wat' }, ['wat lives in a hut of their own now.']]);
  });

  it('is in the open for the guards: whoever is sworn leaves their hut to the others', () => {
    useGameStore.setState({ villagers: folk(['wat', 'defender'], ['osk', 'idle']), buildings: [bed('h1', 5, { type: 'hut', owner: 'wat' }), bed('b1', 2)] });
    expect([claim('wat'), owners(), claim('osk'), owners()]).toEqual([{ x: 2, z: 0 }, { b1: 'wat', h1: null }, { x: 5, z: 0 }, { b1: 'wat', h1: 'osk' }]);
  });

  it('is not for anybody off the roster', () => {
    useGameStore.setState({ villagers: [], buildings: [bed('b1', 2)] });
    expect([claim('probe_01'), owners()]).toEqual([null, { b1: null }]);
  });
});
