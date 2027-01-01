// What happens is written down once, where it is settled, and told in words that are so.
import { describe, expect, it } from 'vitest';
import { begin, game } from '@/testing/session';
import { captainNo, captainOf, leaderOf } from './captains';
import { keepsOf, newsIn, remember, REMEMBERED, WRITTEN_DOWN } from './chronicle';
import { HAPPENINGS } from './data/happenings';
import { HIDEOUT_AT } from './data/hideouts';
import { SETTLEMENT_FOUNDING } from './data/settlements';
import { nameOfWorld } from './encounters/ways';
import { worldEnv } from './env';
import { freshHideouts, hideoutOf } from './hideouts';
import { useGameStore } from './store/gameStore';
import { strongholdSite } from './strongholds';
import type { Happening, HappeningKind, PlacedBuilding } from './types';

const told = () => game().chronicle.map((h) => HAPPENINGS[h.kind].chronicle(h));

describe('the list of what happened', () => {
  it('keeps the last forty', () => {
    let list: Happening[] = [];
    for (let day = 0; day < REMEMBERED + 5; day++) list = remember(list, { kind: 'raidWon', day });
    expect(list.map(({ day }) => day)).toEqual(Array.from({ length: REMEMBERED }, (_, i) => i + 5));
  });

  it("keeps five times as much with a scribe's house at home, and forgets none of that when the house goes", () => {
    const house: PlacedBuilding = { id: 's1', type: 'scribes_house', x: 0, z: 0, rot: 0, built: 1 };
    const days = (many: number, from: Happening[], buildings: PlacedBuilding[]) => {
      let list = from;
      for (let i = 0; i < many; i++) list = remember(list, { kind: 'raidWon', day: i }, keepsOf(list, buildings));
      return list;
    };
    expect(days(60, [], []).length).toBe(REMEMBERED);
    expect(days(60, [], [{ ...house, built: 0.5 }]).length).toBe(REMEMBERED);
    const written = days(60, [], [house]);
    expect([written.length, days(300, [], [house]).length]).toEqual([60, WRITTEN_DOWN]);
    expect(days(5, written, []).length).toBe(60);
  });

  it('counts pieces that fall one after the other on a day as one fall, named after the first', () => {
    const wall: Happening = { kind: 'fell', day: 4, name: 'the Castle Wall' }, shed: Happening = { kind: 'fell', day: 4, name: 'the Forge', count: 2 };
    const dragon: Happening = { kind: 'dragonLeft', day: 4 };
    expect(remember(remember([], wall), shed)).toEqual([{ ...wall, count: 3 }]);
    expect(remember([wall], { ...shed, day: 5 })).toHaveLength(2);
    expect(remember([wall, dragon], shed)).toHaveLength(3);
  });

  it('counts the jousts of a day against the same man as one entry', () => {
    const won: Happening = { kind: 'joust', day: 4, name: 'Richard' };
    const list = remember(remember([], won), won);
    expect(list).toEqual([{ ...won, count: 2 }]);
    expect([won, ...list].map((h) => HAPPENINGS.joust.chronicle(h))).toEqual(['You won a joust against Richard at the Tourney Grounds.', 'You won 2 jousts against Richard at the Tourney Grounds.']);
    // (whomever else they rode against in between)
    const weezil: Happening = { ...won, name: 'Weezil' };
    expect([won, weezil, won, weezil, won].reduce((all, h) => remember(all, h), [{ kind: 'feast', day: 4 }] as Happening[])).toEqual([{ kind: 'feast', day: 4 }, { ...won, count: 3 }, { ...weezil, count: 2 }]);
    expect([remember(list, { ...won, day: 5 }), remember(list, { ...won, name: 'Somebody else' }), remember(list, { kind: 'fell', day: 4, name: 'Richard' })].map((l) => l.length)).toEqual([2, 2, 2]);
  });

  it('has news for three days', () => {
    const list: Happening[] = [{ kind: 'raidLost', day: 3 }, { kind: 'raidWon', day: 5 }];
    const news = (today: number) => newsIn(list, today).map(({ kind }) => kind);
    expect([5, 6, 7, 8, 9].map(news)).toEqual([['raidWon', 'raidLost'], ['raidWon', 'raidLost'], ['raidWon'], ['raidWon'], []]);
  });

  it('is saved, and an older save has none', () => {
    begin();
    worldEnv.dayCount = 6;
    game().recordEvent('newcomer', 'Edda');
    const save = game().toSave();
    expect(save.chronicle).toEqual([{ kind: 'newcomer', day: 6, name: 'Edda' }]);
    game().loadFromSave(save);
    expect(told()).toEqual(['Edda came to live at your homestead.']);
    game().loadFromSave({ ...save, chronicle: undefined });
    expect(game().chronicle).toEqual([]);
  });
});

describe('what is told of it', () => {
  const every = Object.keys(HAPPENINGS) as HappeningKind[];

  it('is a whole sentence for each kind, with a name and without one', () => {
    for (const kind of every) {
      for (const h of [{ kind, day: 1, name: 'the Reed Wolves', count: 3 }, { kind, day: 1 }]) {
        for (const line of [HAPPENINGS[kind].chronicle(h), HAPPENINGS[kind].road?.(h)]) if (line) expect(line, kind).toMatch(/^[A-Z][^]*\.$/);
      }
    }
  });

  it('names the first of the pieces that fell, and counts the rest', () => {
    const fell = (count?: number) => HAPPENINGS.fell.chronicle({ kind: 'fell', day: 1, name: 'the Castle Wall', count });
    expect([fell(), fell(2), fell(4)]).toEqual([
      'The Castle Wall fell.', 'The Castle Wall and 1 more piece of your homestead fell.', 'The Castle Wall and 3 more pieces of your homestead fell.',
    ]);
  });
});

describe('it is written down', () => {
  it('when a piece at home is left in ruins, but not when the player blows up a wall of their own or loses one elsewhere', () => {
    const wall = { type: 'stonewall', x: 0, z: 0, rot: 0 as const, built: 1 };
    begin({ buildings: [{ ...wall, id: 'a' }, { ...wall, id: 'b', x: 8 }, { ...wall, id: 'c', x: 16 }, { ...wall, id: 'd', world: 'challenge-3' }] });
    game().damageBuilding('d', 1e6, 'was rammed down', true);
    game().damageBuilding('c', 1e6, 'was blown up');
    expect(told()).toEqual([]);
    game().damageBuilding('a', 1e6, 'was rammed down', true);
    game().damageBuilding('b', 1e6, 'was rammed down', true);
    expect(told()).toEqual(['The Castle Wall and 1 more piece of your homestead fell.']);
  });

  it('when a captain falls or is bound, when somebody is locked up, and when a captain gets free, but not for every raider who runs', () => {
    const RIVER = 'template-03', band = () => hideoutOf(game().hideouts, RIVER)!, cell = { id: 'cell', type: 'oc6094-2', x: 0, z: 0, rot: 0 as const, built: 1 };
    begin({ hideouts: freshHideouts(0), buildings: [cell], chronicle: [] });
    const [first, second] = [captainOf(band())!.called, captainNo(RIVER, { n: leaderOf(band()).n + 1, rank: 1 })!.called], captain = { ...leaderOf(band()), n: leaderOf(band()).n + 1 };
    game().captainFalls(RIVER, false);
    game().captainFalls(RIVER, false, true);
    game().takePrisoner({ kind: 'captain', band: RIVER, captain, name: second });
    game().loseLed('ran', () => false);
    game().takePrisoner({ kind: 'bandit', band: null, name: 'Wymond' });
    game().loseLed('let go', () => false);
    game().takePrisoner({ kind: 'bandit', band: null, name: 'Hodge' });
    game().lockUp('cell');
    expect(told()).toEqual([
      `${first}, who led the outlaws against you, fell.`, `You took ${second} prisoner.`, `${second}, who was your prisoner, got free.`,
      'Hodge the Bandit was locked up in your jail.',
    ]);
  });

  it('when others bring down a part of the castle, but not when the player does, nor when it is a piece of a stronghold', () => {
    const fort = strongholdSite(HIDEOUT_AT['template-06'], 4), piece = Object.keys(fort.parts)[0];
    begin({ keep: { x: 0, z: 0, parts: { n: 'wall_low', hall: 'great_hall' }, built: { n: 1, hall: 1 }, gateOpen: {} }, sites: [fort] });
    game().damageKeepPart('hall', 1e6, 'was blown up');
    game().damageSitePart(fort.id, piece, 1e6, 'was rammed down', true);
    expect([game().keep!.ruined, game().sites[0].ruined]).toEqual([{ hall: true }, { [piece]: true }]);
    expect(told()).toEqual([]);
    game().damageKeepPart('n', 1, 'was battered down', true);
    game().damageKeepPart('n', 1e6, 'was battered down', true);
    game().damageKeepPart('n', 1e6, 'was battered down', true); // (it lies there already)
    expect(told()).toEqual(['The Low Wall fell.']);
  });

  it('when a dragon or Cedric has gone, and how', () => {
    begin();
    game().recordDragonSiege(false);
    game().recordBlackDragonSiege(true);
    game().recordCedricSiege(true);
    game().markCedricDefeated(null);
    game().freeCedric();
    expect(game().chronicle.map(({ kind }) => kind)).toEqual(['dragonLeft', 'blackDragonRouted', 'cedricRouted', 'cedricTaken', 'cedricFree']);
  });

  it('when somebody moves in, whether they come by themselves or have been neighbors all along', () => {
    const at = (i: number) => ({ id: `p${i}`, type: i < 2 ? 'bed' : 'fence', x: 3 * i, z: 0, rot: 0 as const, built: 1 });
    begin({ buildings: Array.from({ length: 12 }, (_, i) => at(i)), inventory: { wood: 6 } });
    game().checkVillagerArrival();
    game().recruitVillageFolk('farmer_alric');
    expect(told()).toEqual([`${game().villagers[0].name} came to live at your homestead.`, 'Alric joined your homestead.']);
  });

  it('when somebody from the road is taken in, a settlement is founded, and a raid on it is over', () => {
    begin({ buildings: [{ id: 'bed', type: 'bed', x: 0, z: 0, rot: 0, built: 1 }] });
    expect(game().takeInTraveler('Hob', {}, { x: 0, z: 40 })).toBe(true);
    const { requiredQuestId, cost } = SETTLEMENT_FOUNDING['template-08'];
    useGameStore.setState({ completedSideQuests: [requiredQuestId], inventory: { ...cost } });
    game().foundSettlement('template-08', 0, 0, 0);
    game().resolveSettlementRaid('template-08', true, 1);
    game().resolveSettlementRaid('template-08', false);
    expect(game().chronicle.map(({ kind }) => kind)).toEqual(['newcomer', 'founded', 'settlementWon', 'settlementLost']);
    expect(told()[0]).toBe('Hob came to live at your homestead.');
    expect(told()[1]).toBe(`You founded a settlement at ${nameOfWorld('template-08')}.`);
  });
});
