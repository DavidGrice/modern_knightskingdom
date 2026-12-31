import { beforeEach, describe, expect, it } from 'vitest';
import { errandById, NPCS } from './data/npcs';
import { isRealmErrand, realmErrand, realmErrandOf, REST, timeLeft } from './data/realmErrands';
import { LACKS, MARKETS, worthAt } from './data/markets';
import { SELL_PRICES } from './data/trade';
import { HOLDS_FROM, LEANS, SEATS } from './data/war';
import { QUESTS } from './data/quests';
import { rollDay } from './dayRollover';
import { worldEnv } from './env';
import { useGameStore } from './store/gameStore';
import { holderOf, leanOf, placesWon, ridersOn, sway, WAR_BEGINS, whyHeld, worthIn } from './war';

const game = () => useGameStore.getState();
const HERO = { name: 'Test', hairSwatch: 5, torsoSwatch: 1, legsSwatch: 2 } as never;
const toWar = QUESTS.slice(0, QUESTS.findIndex(({ id }) => id === WAR_BEGINS) + 1).map(({ id }) => id);
const settled = { since: 0, lastCollectedAt: 0 };

beforeEach(() => { game().newGame(HERO); worldEnv.dayCount = 10; useGameStore.setState({ dayCount: 10 }); });

describe('who holds what', () => {
  it('goes by how a place leans, and by whose settlement stands there', () => {
    expect(Object.keys(LEANS).map((world) => holderOf(world, game()))).toEqual(['leo', 'leo', 'nobody', 'cedric', 'cedric', 'leo', 'nobody', 'nobody']);
    useGameStore.setState({ settlements: { 'template-07': settled, 'template-08': { ...settled, lost: { day: 1, house: null, band: null, at: 0 } } } });
    expect(['template-07', 'template-08'].map((world) => holderOf(world, game()))).toEqual(['you', 'nobody']);
  });

  it('counts for the side the player is on', () => {
    const won = (alliance: 'leo' | 'cedric' | null) => placesWon({ ...game(), alliance });
    expect([won('leo'), won('cedric'), won(null)]).toEqual([3, 2, 3]);
  });

  it('is moved by deeds, and says so when a place comes over', () => {
    useGameStore.setState({ alliance: 'leo' });
    game().swayPlace('template-07', 'camp');
    expect([leanOf(game().war, 'template-07'), holderOf('template-07', game())]).toEqual([35, 'leo']);
    expect(game().chronicle.at(-1)).toMatchObject({ kind: 'placeWon', name: 'the Frozen Pass' });
    expect(game().ravens.at(-1)).toMatchObject({ kind: 'placeWon', world: 'template-07' });
    expect(whyHeld('template-07', game())).toBe('The people there hold with King Leo. You burned down the camp of the outlaws there.');
    game().swayPlace('template-07', 'errand', 'cedric');
    expect(game().chronicle.at(-1)).toMatchObject({ kind: 'placeLost' });
  });

  it('draws a place away from both houses for whoever serves neither, and no further', () => {
    for (let i = 0; i < 9; i++) game().swayPlace('template-06', 'errand');
    expect([leanOf(game().war, 'template-06'), holderOf('template-06', game())]).toEqual([0, 'nobody']);
  });

  it('never takes a lord his own seat', () => {
    let st = { ...game(), alliance: 'cedric' as const };
    for (let i = 0; i < 30; i++) st = { ...st, war: sway(st, 'template-01', 'cedric', 'camp', 1)?.war ?? st.war };
    expect(holderOf('template-01', st)).toBe('leo');
    expect(Object.keys(SEATS).every((world) => Math.abs(LEANS[world]) >= HOLDS_FROM)).toBe(true);
  });

  it('is moved a little every day while the war is on, and not before it or after', () => {
    expect(ridersOn(game(), 3)).toBeNull();
    useGameStore.setState({ completedQuests: toWar });
    const came = Array.from({ length: 200 }, (_, day) => ridersOn(game(), day)!);
    expect(came.every(({ world }) => world in LEANS && !SEATS[world])).toBe(true);
    expect(new Set(came.map(({ to }) => to)).size).toBe(2);
    rollDay();
    expect(game().war.moved).toHaveLength(1);
    useGameStore.setState({ war: { ...game().war, ending: { as: 'own', day: 1 } } });
    rollDay();
    expect(game().war.moved).toHaveLength(1);
  });

  it('is kept in the save, and an older one begins with it as it was at the beginning', () => {
    game().swayPlace('template-07', 'camp', 'leo');
    const save = JSON.parse(JSON.stringify(game().toSave())), { war: _, ...older } = save;
    game().loadFromSave(save);
    expect(leanOf(game().war, 'template-07')).toBe(35);
    game().loadFromSave(older);
    expect(game().war).toEqual({ leans: {}, moved: [], helped: {} });
  });
});

describe('the errands of the realm', () => {
  const homes = NPCS.filter(({ world }) => world && world in LEANS);
  const offered = (day: number) => homes.flatMap(({ id, world }) => realmErrandOf(id, world, game(), day) ?? []);

  it('are there once the war has begun', () => {
    expect(offered(4)).toEqual([]);
    useGameStore.setState({ completedQuests: toWar });
    expect(offered(4)).toHaveLength(homes.length);
  });

  it('are the same again from their ids, and say what counts in few words', () => {
    useGameStore.setState({ completedQuests: toWar, hideouts: game().hideouts.map((h) => ({ ...h, scouted: true, strength: 2 })) });
    const all = Array.from({ length: 60 }, (_, day) => offered(day)).flat();
    for (const one of all) expect(realmErrand(one.id)).toEqual(one);
    expect(new Set(all.map(({ kind }) => kind))).toEqual(new Set(['event', 'deliver', 'letter', 'escort', 'kill']));
    for (const { label } of all) {
      expect(label).toMatch(/^(Drive|Burn down|Carry|Bring|Defeat 6|Bake 4|Harvest 8|Catch 4|Make 8|Mine 10|Smelt 3|Chop 10)\b/);
      expect(label.length).toBeLessThanOrEqual(72);
      expect(label).not.toMatch(/[.,;:!]/);
    }
  });

  it('are about a settlement in need before all else', () => {
    useGameStore.setState({ completedQuests: toWar, settlements: { 'template-08': { ...settled, siege: { day: 9, house: null, band: null, at: 0 } } } });
    expect(new Set(offered(10).map(({ kind, target }) => `${kind} ${target}`))).toEqual(new Set(['defend template-08']));
  });

  it('move the place, pay, and let whoever gave one rest', () => {
    useGameStore.setState({ completedQuests: toWar, alliance: 'leo', inventory: {}, destination: 'template-07' });
    const id = 'realm:letter:template-07:11:';
    expect(isRealmErrand(id)).toBe(true);
    game().acceptSideQuest('john', id);
    game().turnInSideQuest();
    expect(game().sideQuest).toBeNull();
    expect(game().inventory.gold).toBeGreaterThan(0);
    expect(leanOf(game().war, 'template-07')).toBe(24);
    expect(game().completedSideQuests).not.toContain(id);
    expect([realmErrandOf('john', 'template-01', game(), 10 + REST - 1), !!realmErrandOf('john', 'template-01', game(), 10 + REST)]).toEqual([null, true]);
  });

  it('can be too late', () => {
    expect([timeLeft({ until: 12 }, 10), timeLeft({ until: 10 }, 10), timeLeft({}, 10)]).toEqual(['You have 3 days for it, and this is the first.', 'It has to be there before midnight.', null]);
    game().acceptSideQuest('john', 'realm:letter:template-07:10:');
    expect(errandById('john', game().sideQuest!.questId)?.kind).toBe('letter');
    rollDay();
    expect(game().sideQuest).toBeNull();
  });

  it('about a camp count that very camp', () => {
    game().acceptSideQuest('john', 'realm:camp:template-03:0:');
    game().recordEvent('campBurned', 'the Broken Lances');
    expect(game().sideQuest!.have).toBe(0);
    game().recordEvent('campBurned', 'the Reed Wolves');
    expect(game().sideQuest!.have).toBe(1);
  });
});

describe('the markets', () => {
  it('deal in what can be sold at all', () => {
    for (const { wants, plenty, sells } of Object.values(MARKETS)) {
      expect([...wants, ...plenty].filter((item) => !SELL_PRICES[item])).toEqual([]);
      expect(wants.filter((item) => plenty.includes(item) || sells.some((ware) => ware.item === item))).toEqual([]);
    }
  });

  it('pay more for what a place lacks, and to those whom it holds with', () => {
    expect(worthIn(null, 'wheat', game())).toBe(1);
    expect(worthIn('template-07', 'wheat', game())).toBeCloseTo(1 + LACKS);
    const at = (holder: Parameters<typeof worthAt>[2]) => worthAt('template-07', 'wheat', holder, 'leo');
    expect([at('you') > at('leo'), at('leo') > at('nobody'), at('nobody') > at('cedric')]).toEqual([true, true, true]);
  });

  it('take what is sold there at their own price', () => {
    useGameStore.setState({ destination: 'template-07', inventory: { wheat: 10 }, marketState: {} });
    game().sellItem('wheat', 10);
    expect(game().inventory.gold).toBe(26);
  });

  it('never buy back at once for more than they sold for', () => {
    for (const [world, { sells }] of Object.entries(MARKETS)) for (const { item, qty, price } of sells) {
      useGameStore.setState({ destination: world, inventory: { gold: 1000 }, marketState: {}, attrSpent: { ...game().attrSpent, wit: 25 } });
      game().buyOffer(item, qty, price);
      if (SELL_PRICES[item]) game().sellItem(item, qty);
      expect([item, game().inventory.gold! < 1000]).toEqual([item, true]);
    }
  });
});

describe('the story of the war', () => {
  it('goes on when what it asks for is so', () => {
    useGameStore.setState({ completedQuests: toWar });
    game().lookAtRealm();
    game().recordEvent('raidWon');
    expect(game().completedQuests).toContain('drums_of_war');
    game().recordEvent('campBurned', 'the Reed Wolves');
    for (const id of ['al_fence', 'realm:letter:template-07:11:', 'realm:letter:template-08:11:']) {
      useGameStore.setState({ sideQuest: null, destination: id.includes('07') ? 'template-07' : 'template-08' });
      if (id === 'al_fence') continue;
      game().acceptSideQuest('john', id);
      game().turnInSideQuest();
    }
    expect(game().completedQuests).toContain('those_between');
    const guards = [1, 2].map((n) => ({ id: `g${n}`, name: `G${n}`, job: 'defender' as const, garrison: 'template-07' }));
    useGameStore.setState({ villagers: guards, settlements: { 'template-07': settled, 'template-04': settled, 'template-08': settled }, alliance: 'leo' });
    game().settleStory();
    expect(game().completedQuests).toContain('border_guard');
    expect(game().completedQuests).toContain('five_banners');
  });
});
