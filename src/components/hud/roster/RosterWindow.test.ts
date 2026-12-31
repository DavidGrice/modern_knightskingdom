// @vitest-environment happy-dom
// The window of the roster: whoever lives there, what is said of them, and what one chooses for them.
import '@/testing/page';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createElement as h, Fragment } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Asking } from '@/components/ui/kit';
import { standard, type Making } from '@/game/crafting/designs';
import { ARMORY, heldBy } from '@/game/crafting/pieces';
import { defenderOrders } from '@/game/defenders';
import { worldEnv } from '@/game/env';
import { stabledHorses } from '@/game/riding';
import { useGameStore, type GameState } from '@/game/store/gameStore';
import type { PlacedBuilding, Villager } from '@/game/types';
import { audio } from '@/lib/audio';
import { begin, game } from '@/testing/session';
import Panels from '../Panels';
import { contentWords } from './peopleWords';

vi.mock('@/components/character/VillagerPortrait', () => ({ PortraitFactory: () => null, usePortrait: () => null }));

const WAT: Villager = { id: 'v1', name: 'Wat', job: 'miner' }, EDDA: Villager = { id: 'v2', name: 'Edda', job: 'defender' };
const FIRE: PlacedBuilding = { id: 'f1', type: 'campfire', x: 30, z: 30, rot: 0, built: 1 };
function open(villagers: Villager[], more: Partial<GameState> = {}) {
  begin({ panel: 'villagers', nodes: [], buildings: [FIRE], chronicle: [], villagers, ...more });
  return render(h(Fragment, null, h(Panels), h(Asking)));
}
beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation(() => null);
  vi.stubGlobal('innerWidth', 1600);
  vi.stubGlobal('innerHeight', 900);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  worldEnv.dayCount = 0;
  stabledHorses.ids.length = 0;
  for (const id of Object.keys(stabledHorses.assigned)) delete stabledHorses.assigned[id];
  for (const id of Object.keys(defenderOrders.overrides)) delete defenderOrders.overrides[id];
});

const who = (id: string) => game().villagers.find((v) => v.id === id)!;
const turnTo = (name: string) => fireEvent.click(screen.getByRole('radio', { name }));
const pages = () => screen.getAllByRole('radio').map((it) => it.parentElement!.textContent);
const choice = (of: string, name: RegExp) => within(screen.getByRole('region', { name: of })).getByRole('button', { name }) as HTMLButtonElement;
const choose = (of: string, name: RegExp) => fireEvent.click(choice(of, name));
const about = (name: string) => screen.getByRole('group', { name: `About ${name}` }).textContent;

describe('what makes somebody content', () => {
  const says = (v: Villager) => { useGameStore.setState({ villagers: [v] }); return contentWords(v, game()); };
  beforeEach(() => { begin({ nodes: [], buildings: [FIRE], chronicle: [] }); worldEnv.dayCount = 9; });

  it('is named with what it does for their work, their supper in it, and what they would like', () => {
    expect(says(WAT)).toEqual(['Content with a fire in the evening and quiet days: works 2% faster for it.', 'Would like a hut of their own, supper, a seat at a long table and a feast.']);
    // (a tenth less time for the supper, and a hundredth for each of the three)
    expect(says({ ...WAT, ateOn: 9 })[0]).toBe('Content with supper, a fire in the evening and quiet days: works 13% faster for it.');
  });

  it('is nothing about work for somebody without a trade, and about blows for a guard', () => {
    expect(says({ ...WAT, job: 'idle' })[0]).toBe('Content with a fire in the evening and quiet days.');
    expect(says({ ...WAT, job: 'defender' })).toEqual(['Content with a fire to warm their hands at: strikes 2% harder for it.', 'Would like a bed of their own, an infirmary and a feast.']);
  });
});

describe('the people', () => {
  it('are there by their names and trades, and one of them is told of', () => {
    open([WAT, EDDA]);
    expect(within(document.querySelector<HTMLElement>('.ro-people')!).getAllByRole('button').map((it) => it.textContent)).toEqual(['WatMiner', 'EddaDefender']);
    expect(about('Wat')).toMatch(/^MinerBrings home Stone: \d+% of the way\.Carries \d+ at a time\.Content with/);
    fireEvent.click(screen.getByRole('button', { name: /^Edda/ }));
    expect(about('Edda')).toMatch(/^Defender, level 0\d+ of \d+ on the way to level 1/); // (in numbers too)
  });

  it('have the first who comes while one looks shown, and nothing of a Tam one does not have', () => {
    open([]);
    act(() => { useGameStore.setState({ villagers: [WAT] }); });
    expect(about('Wat')).toMatch(/^Miner/);
    expect(screen.getByRole('button', { name: /^Wat/ }).getAttribute('aria-pressed')).toBe('true');
    expect(pages()).toContain('Work');
  });

  it('have as many pages as there is something to choose for them', () => {
    open([{ ...WAT, job: 'idle' as const }, WAT, EDDA].map((v, i) => ({ ...v, id: `v${i}` })), { companionRecruited: true });
    const seen = ['Wat', 'Wat', 'Edda', 'Tam'].map((name, i) => { fireEvent.click(document.querySelectorAll('.ro-people > .ui-tile')[i]); return [name, ...pages()]; });
    expect(seen).toEqual([
      ['Wat', 'Everybody', 'Work', 'Equipment'], ['Wat', 'Everybody', 'Work', 'Traits', 'Equipment'],
      ['Edda', 'Everybody', 'Work', 'Traits', 'Equipment', 'Watch'], ['Tam', 'Everybody', 'Equipment'],
    ]);
  });

  it('are nobody at first: it says how they come', () => {
    open([]);
    expect(screen.getByText(/^Nobody lives with you yet/)).toBeTruthy();
    expect(screen.getByText('The next one comes when you have 1 bed or hut (you have 0) and 5 finished buildings in all (you have 1).')).toBeTruthy();
  });

  it('are given another trade, and whoever is a guard no longer has no watch to keep', () => {
    open([EDDA]);
    turnTo('Watch');
    choose('Watch', /^By day/);
    expect(who('v2').shift).toBe('day');
    turnTo('Work');
    choose('Trade', /^Farmer/);
    expect([who('v2').job, pages().includes('Watch')]).toEqual(['farmer', false]);
    expect(screen.getAllByText(/ of 10$/)).toHaveLength(5);
  });
});

describe('a trait', () => {
  it('says what it does, and is asked about before it is learned for good', async () => {
    open([{ ...WAT, tradeXp: { miner: 100 } }]); // (level 2: one of them)
    turnTo('Traits');
    expect(screen.getByText('Wat can learn 1 more trait now. There is one more to choose at level 4 as a miner.')).toBeTruthy();
    choose('Traits', /^Deep Vein.*\+1 stone every trip/);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Not this one' })); });
    expect(who('v1').traits ?? []).toEqual([]);
    choose('Traits', /^Deep Vein/);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Teach it' })); });
    expect(who('v1').traits).toEqual(['min_deepvein']);
    expect(choice('Traits', /^Ore Nose/).disabled).toBe(true);
  });
});

describe('what they have', () => {
  it('comes out of the Armory and goes back there', () => {
    open([EDDA], { armory: { sword: 1, shield: 1, sword_forged: 1, helmet: 1, chestplate: 1, basket: 1 } });
    turnTo('Equipment');
    expect(choice('Weapon', /^Halberd/).disabled).toBe(true);
    choose('Weapon', /^Sword and shield/);
    choose('Which one', /^Forged Sword/);
    choose('Helmet', /^Iron Helm/);
    choose('Chestplate', /^Iron Chestplate/);
    choose('To carry with', /^Basket/);
    expect(who('v2')).toMatchObject({ loadout: 'sword_shield', loadoutTier: 'forged', gear: { helmet: true, chestplate: 'iron', carrier: 'basket' } });
    expect(game().armory).toMatchObject({ sword: 1, shield: 0, sword_forged: 0, helmet: 0, chestplate: 0, basket: 0 });
    choose('Weapon', /^Bare hands/);
    choose('Helmet', /^Bare-headed/);
    choose('Chestplate', /^No plate/);
    choose('To carry with', /^Bare arms/);
    expect(game().armory).toMatchObject({ sword: 1, shield: 1, sword_forged: 1, helmet: 1, chestplate: 1, basket: 1 });
  });

  it('is the very piece that one chooses, which one tells apart, and what it does for them is said', () => {
    const one = (id: string, make: Making) => ({ ...make, id, condition: 100, at: ARMORY });
    open([EDDA], { armory: { sword: 3, sword_forged: 1, shield: 2 }, pieces: [
      one('m1', standard('sword', 'base')), one('m2', { ...standard('sword', 'base'), metal: 'gold', grip: 'oak' }), one('m3', { ...standard('sword', 'base'), metal: 'gold', element: 'flame' }),
      one('m4', standard('sword', 'forged')), one('m5', standard('shield', 'base')), one('m6', { ...standard('shield', 'base'), metal: 'silver' }),
    ] });
    turnTo('Equipment');
    expect(screen.queryByRole('region', { name: 'Which one' })).toBeNull();
    choose('Weapon', /^Sword and shield/);
    const rows = (of: string) => within(screen.getByRole('region', { name: of })).getAllByRole('button').map((it) => it.textContent);
    expect(rows('Which one')).toEqual(['Knight SwordIn use', 'Gold Sword1 in the Armory', 'Gold Flame Sword1 in the Armory', 'Forged Sword1 in the Armory']);
    choose('Which one', /^Gold Flame Sword/);
    expect([heldBy(game().pieces, 'v2', 'sword')!.id, game().armory.sword]).toEqual(['m3', 2]);
    expect(within(screen.getByRole('region', { name: 'What it does' })).getByText(/^It sets them alight/)).toBeTruthy();
    choose('Shield', /^Silver Shield/);
    expect(heldBy(game().pieces, 'v2', 'shield')!.id).toBe('m6');
    choose('Which one', /^Forged Sword/);
    expect([who('v2').loadoutTier, game().armory]).toMatchObject(['forged', { sword: 3, sword_forged: 0, shield: 1 }]);
  });

  it('calls each by the name that the player gave it, and says what it is', () => {
    const one = (id: string, make: Making, name?: string) => ({ ...make, id, condition: 100, at: ARMORY, ...(name && { name }) });
    open([EDDA], { armory: { halberd: 2 }, pieces: [one('m1', standard('halberd', 'base')), one('m2', standard('halberd', 'base'), 'Old Tom')] });
    turnTo('Equipment');
    choose('Weapon', /^Halberd/);
    choose('Which one', /^Old Tom/);
    expect([heldBy(game().pieces, 'v2', 'halberd')!.id, choice('Which one', /^Old Tom/).textContent]).toEqual(['m2', 'Old TomIn use. A Halberd. Iron.']);
  });

  it('tells two of the same name apart by what they are made of', () => {
    const one = (id: string, make: Making) => ({ ...make, id, condition: 100, at: ARMORY });
    open([EDDA], { armory: { halberd: 2 }, pieces: [one('m1', { ...standard('halberd', 'base'), metal: 'gold' }), one('m2', { ...standard('halberd', 'base'), metal: 'gold', grip: 'ash' })] });
    turnTo('Equipment');
    choose('Weapon', /^Halberd/);
    expect(choice('Which one', /ash shaft/).textContent).toBe('Gold Halberd1 in the Armory. Gold, with an ash shaft.');
    choose('Weapon', /^Bare hands/);
    fireEvent.click(screen.getByRole('tab', { name: 'Armory' }));
    expect(screen.getByText(/^1 in the Armory, none in your satchel. Gold, with an ash shaft\.$/)).toBeTruthy();
  });

  it('is no weapon for whoever is no guard', () => {
    open([WAT]);
    turnTo('Equipment');
    expect(screen.queryByRole('region', { name: 'Weapon' })).toBeNull();
  });

  it('is there for Tam too, but for a crossbow', () => {
    open([], { companionRecruited: true, armory: { halberd: 1, helmet: 1, chestplate_crested: 1, crossbow: 1 } });
    turnTo('Equipment');
    expect(within(screen.getByRole('region', { name: 'Weapon' })).queryByRole('button', { name: /^Crossbow/ })).toBeNull();
    choose('Weapon', /^Halberd/);
    choose('Helmet', /^Iron Helm/);
    choose('Chestplate', /^Castle-Crested Plate/);
    expect(game().companion).toMatchObject({ loadout: 'halberd', gear: { helmet: true, chestplate: 'crested' } });
  });

  it('is laid into the Armory from the satchel, one at a time', () => {
    open([WAT], { inventory: { helmet: 2 }, armory: {} });
    fireEvent.click(screen.getByRole('tab', { name: 'Armory' }));
    expect(screen.queryByText('Forged Sword')).toBeNull(); // (none of it anywhere)
    fireEvent.click(screen.getByRole('button', { name: 'Lay one Iron Helm into the Armory' }));
    expect([game().inventory.helmet, game().armory.helmet, !!screen.getByText('1 in the Armory, 1 in your satchel. It is the one that you use.')]).toEqual([1, 1, true]);
  });
});

describe('a guard', () => {
  it('has an order of their own, a post, and a horse that nobody else rides', () => {
    open([EDDA], { buildings: [FIRE, { id: 't1', type: 'tower', x: 9, z: 9, rot: 0, built: 1 }] });
    stabledHorses.ids.push('h1', 'h2'); // (a new game has none)
    stabledHorses.assigned.v9 = 'h1';
    turnTo('Watch');
    expect(screen.getByText('They do as all the defenders are told: Patrol.')).toBeTruthy();
    choose('Order', /^Follow me/);
    expect([defenderOrders.overrides.v2, !!screen.getByText(/^They have an order of their own/)]).toEqual(['follow', true]);
    choose('Post', /^Watch tower 1/);
    expect(who('v2').stationId).toBe('t1');
    choose('Post', /^Round the homestead/);
    expect(who('v2').stationId ?? null).toBeNull();
    expect(choice('Horse', /^Horse 1/).disabled).toBe(true);
    choose('Horse', /^Horse 2/);
    expect([stabledHorses.assigned.v2, choice('Horse', /^Horse 2/).getAttribute('aria-pressed')]).toEqual(['h2', 'true']);
  });
});
