// @vitest-environment happy-dom
// The windows in which things are made: what there is at each station, what stands in the way of one of them, one or many of it
// made, something mended.
import '@/testing/page';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createElement as h } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RECIPES } from '@/game/data/recipes';
import { useGameStore, type GameState } from '@/game/store/gameStore';
import { audio } from '@/lib/audio';
import { begin, game } from '@/testing/session';
import Panels from '../Panels';

function open(more: Partial<GameState> = {}) {
  begin({ panel: 'crafting', inventory: {}, unlocks: ['mining', 'smithing', 'fishing'], ...more });
  return render(h(Panels));
}
beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation(() => null);
  vi.spyOn(Math, 'random').mockReturnValue(0.999); // (no luck)
  vi.stubGlobal('innerWidth', 1600);
  vi.stubGlobal('innerHeight', 900);
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;
const press = (name: string | RegExp) => fireEvent.click(button(name));
const page = (name: string) => fireEvent.click(screen.getByRole('tab', { name }));
const said = () => screen.getByRole('status').textContent;
const tiles = () => [...document.querySelectorAll('.cr-all .ui-tile')].map((it) => it.textContent);
const takes = () => [...document.querySelectorAll('.shown .ui-steps li')].map((it) => it.textContent);
const shown = () => document.querySelector('.shown h2')!.textContent;

describe('the window of all that can be made', () => {
  it('opens at the station where one stands, else at what one makes by hand', () => {
    const { unmount } = open({ nearStations: ['campfire'] });
    expect(screen.getByRole('tab', { selected: true }).textContent).toBe('Campfire');
    unmount();
    open();
    expect([screen.getByRole('tab', { selected: true }).textContent, shown()]).toEqual(['By hand', 'Plank']);
  });

  it('has every one of them on one of its pages', () => {
    open();
    const seen = ['By hand', 'Workbench', 'Forge', 'Campfire'].map((name) => { page(name); return tiles().length; });
    expect(seen.reduce((a, b) => a + b)).toBe(RECIPES.length);
  });

  it('shows what one there takes, and what is missing', () => {
    open({ nearStations: ['workbench'], inventory: { plank: 3, wood: 1 } });
    press(/^Pickaxe/);
    expect([shown(), takes(), said(), button(/^Make one /).disabled]).toEqual(['Pickaxe', ['3 Planks, done', '2 Wood Logs 1/2'], 'You need 1 more Wood Log.', true]);
    act(() => game().addItems({ wood: 1 }));
    expect([said(), button(/^Make one /).disabled]).toEqual(['You have none yet.', false]);
    press(/^Make one /);
    expect(game().inventory).toMatchObject({ pickaxe: 1, plank: 0, wood: 0 });
  });

  it('makes as many at once as there is enough for, and says how many that is', () => {
    open({ nearStations: ['workbench'], inventory: { wood: 3, stone: 9 } });
    press(/^4 Crossbow Bolts/);
    expect(button('Make 4 Crossbow Bolts').disabled).toBe(false);
    press('Make 12');
    expect(game().inventory).toMatchObject({ bolt: 12, wood: 0, stone: 6 });
    expect([said(), button('Make more').disabled]).toEqual(['You need 1 more Wood Log.', true]);
  });

  it('may be looked round in anywhere, but makes nothing away from the station', () => {
    open({ inventory: { iron_ore: 9, wood: 9 } });
    page('Forge');
    expect([shown(), said(), button(/^Make one /).disabled]).toEqual(['Iron Bar', 'Stand at a forge to make it.', true]);
    expect(screen.getByText(/^You are not at a forge\./)).toBeTruthy();
  });

  it('says how one learns what one cannot do yet', () => {
    open({ nearStations: ['forge'], unlocks: ['mining'], inventory: { iron_bar: 9, plank: 9 } });
    press(/^Knight Sword/);
    expect([said(), button(/^Make one /).disabled]).toEqual(['To learn it, finish the quest "Forge Ahead".', true]);
    expect(button(/^Knight Sword/).textContent).toContain('Not learned yet');
  });

  it('makes an enchantment once, for a second would do nothing', () => {
    open({ nearStations: ['forge'], inventory: { iron_bar: 20, herb: 20, flowers: 20 } });
    press(/^Sword Enchantment/);
    expect(screen.queryByRole('button', { name: /^Make (more|\d)/ })).toBeNull();
    press(/^Make one /);
    expect([game().inventory.sword_rune, said(), button(/^Make one /).disabled]).toEqual([1, 'You have it already, and it is yours for good.', true]);
  });

  it('finds one by its name, and leaves out what there is not enough for', () => {
    open({ nearStations: ['campfire'], inventory: { herb: 2 } });
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search' }), { target: { value: 'brew' } });
    expect(tiles().map((it) => it!.slice(0, 7))).toEqual(['Healing', 'Stamina', 'Night-V']);
    fireEvent.click(screen.getByRole('switch', { name: 'Only what I have enough for' }));
    expect(tiles()).toEqual(['Stamina DraughtEnough for it']);
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search' }), { target: { value: 'xyz' } });
    expect(screen.getByText('Nothing by that name is made here.')).toBeTruthy();
  });
});

describe('mending', () => {
  it('is done at the workbench, and there is no word of it while all is as good as new', () => {
    open({ nearStations: ['workbench'], inventory: { axe: 1, wood: 1 }, durability: { axe: 40 } });
    expect(screen.getByText('It is at 40%. It takes 1 Wood Log.')).toBeTruthy();
    press('Mend the Woodcutter Axe');
    expect([game().durability.axe ?? 100, game().inventory.wood ?? 0, screen.queryByRole('heading', { name: 'To be mended' })]).toEqual([100, 0, null]);
  });

  it('is not to be done elsewhere, or without what it takes', () => {
    open({ inventory: { axe: 1, wood: 1 }, durability: { axe: 0 } });
    page('Workbench');
    expect([button('Mend the Woodcutter Axe').disabled, !!screen.getByText(/^It is worn out\./)]).toEqual([true, true]);
    act(() => useGameStore.setState({ nearStations: ['workbench'], inventory: { axe: 1 } }));
    expect([button('Mend the Woodcutter Axe').disabled, !!screen.getByText(/You need 1 more Wood Log\.$/)]).toEqual([true, true]);
  });
});

describe('the window of a station', () => {
  it('opens where one uses it, has only what is made there, and leads on to all the rest', () => {
    open({ panel: 'stationMenu', activeStation: 'campfire', nearStations: ['campfire'], inventory: { fish: 1 } });
    const window = within(screen.getByRole('dialog', { name: 'Campfire' }));
    expect([window.queryByRole('tab'), shown(), tiles().length]).toEqual([null, 'Cooked Fish', RECIPES.filter(({ station }) => station === 'campfire').length]);
    press('All that can be made');
    expect(screen.getByRole('dialog', { name: 'Crafting' })).toBeTruthy();
  });

  it('of the workbench leads to the workshop, also while a set lies on the bench, where that can be cleared away', () => {
    open({ panel: 'stationMenu', activeStation: 'workbench', nearStations: ['workbench'] });
    press('Open the workshop');
    expect(screen.getByRole('dialog', { name: 'The workshop' })).toBeTruthy();
    act(() => { game().startSet('1289'); game().openStationMenu('workbench'); });
    expect(screen.getByText('The Small Catapult lies on the bench, 0 of 7 pieces in place.')).toBeTruthy();
    press('Open the workshop');
    press('Clear the bench');
    expect(game().workshop).toBeNull();
  });
});
