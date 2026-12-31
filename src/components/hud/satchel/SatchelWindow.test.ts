// @vitest-environment happy-dom
// The window of the satchel as one uses it: a good looked at, eaten, a weapon taken in hand, and what to press for what.
import '@/testing/page';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createElement as h } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Knight } from '@/components/door/knight';
import { combatState, readyWeapon, weaponInHand } from '@/game/combat';
import { inHand } from '@/game/crafting/pieces';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore, type GameState } from '@/game/store/gameStore';
import type { ItemId } from '@/game/types';
import { audio } from '@/lib/audio';
import { begin, game } from '@/testing/session';
import Panels from '../Panels';

let shown: Knight, stands: { turn: number };
vi.mock('../shared/Figure', () => ({ default: ({ knight, stand }: { knight: Knight; stand: { current: { turn: number } } }) => { shown = knight; stands = stand.current; return null; } }));

function open(stock: Partial<Record<ItemId, number>> = {}, more: Partial<GameState> = {}) {
  begin({ panel: 'inventory', inventory: stock, ...more });
  Object.assign(combatState, { hp: 3, maxHp: 10 });
  return render(h(Panels));
}
const settings = useAppStore.getState().settings;
beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation(() => null);
  vi.stubGlobal('innerWidth', 1600);
  vi.stubGlobal('innerHeight', 900);
  Element.prototype.setPointerCapture = vi.fn();
  readyWeapon('sword');
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); useAppStore.setState({ settings }); });

const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;
const press = (name: string | RegExp) => fireEvent.click(button(name));
const page = (name: string) => fireEvent.click(screen.getByRole('tab', { name }));
const told = () => [...screen.getByRole('group', { name: 'What it is for' }).querySelectorAll('p')].map((p) => p.textContent);
const under = (heading: string) => screen.getByRole('region', { name: heading });

describe('the goods', () => {
  it('are there shelf by shelf, each with how many there are', () => {
    open({ wood: 12, bread: 2, axe: 1, gold: 40, plank: 1, stone: 0 });
    expect(screen.getByRole('dialog', { name: 'Satchel' })).toBeTruthy();
    const shelves = [...document.querySelectorAll('.game-side .ui-part')].map((part) => [part.querySelector('h2')!.textContent, ...within(part as HTMLElement).getAllByRole('button').map((it) => it.getAttribute('aria-label'))]);
    expect(shelves).toEqual([
      ['Food and drink', '2 Fresh Bread'], ['To make and build things with', '12 Wood Logs', '1 Plank'],
      ['Tools, weapons and armor', '1 Woodcutter Axe'], ['Gold, jewels and other things', '40 gold'],
    ]);
  });

  it('are looked at one at a time, and what can be eaten is eaten there, until there is none left', () => {
    open({ bread: 1, wood: 12 });
    expect(told()).toEqual(['You have 1 Fresh Bread. Your stores hold 80 of each kind.', 'Eat it, and you get 4 vigour back.']);
    press('Eat one');
    expect([combatState.hp, game().inventory.bread ?? 0, button('Eat one').disabled]).toEqual([7, 0, true]);
    press('12 Wood Logs');
    expect(told()[0]).toBe('You have 12 Wood Logs. Your stores hold 80 of each kind.');
    expect([button('12 Wood Logs').getAttribute('aria-pressed'), screen.queryByRole('button', { name: /^Eat/ })]).toEqual(['true', null]);
  });

  it('say it when the stores are full of one', () => {
    open({ wood: 80, stone: 79 });
    expect(told()[1]).toMatch(/^They are full/);
    expect(button(/^80 Wood Logs, your stores are full$/).textContent).toContain('Full');
    press('79 Stone');
    expect(told().join()).not.toMatch(/full/);
  });

  it('show a piece of the original as that, and by its mark where there is no picture of it', () => {
    open({ stone: 5 });
    expect(screen.getByText(/^Stone Brick/)).toBeTruthy();
    fireEvent.error(document.querySelector('.shown-picture img')!);
    expect([screen.queryByText(/^Stone Brick/), !!document.querySelector('.shown-picture .ico')]).toEqual([null, true]);
  });

  it('are weapons too: that very one is taken in hand, and is told of as it was made', () => {
    open({ sword: 1, sword_crested: 1, halberd: 1 });
    readyWeapon('halberd');
    press(/^Knight Sword/);
    expect(told().slice(0, 2)).toEqual(['Iron.', 'A blow does 3 harm.']);
    press('Take it in hand');
    expect([weaponInHand(), inHand(game().pieces, 'sword')!.plan]).toEqual(['sword', 'base']);
    expect([screen.getByRole('status').textContent, button('Take it in hand').disabled]).toEqual(['You have it in hand.', true]);
    press(/^Crested Sword/);
    press('Take it in hand');
    expect(inHand(game().pieces, 'sword')!.plan).toBe('crested');
  });
  it('have a tile for each weapon, for two of a kind are not the same', async () => {
    open({ spear: 2 });
    const [plain, good] = game().pieces.filter(({ kind }) => kind === 'spear');
    act(() => useGameStore.setState({ pieces: game().pieces.map((piece) => (piece.id === good.id ? { ...piece, element: 'flame' as const } : piece)) }));
    readyWeapon('spear');
    await screen.findByText('In hand');
    const tiles = [...document.querySelectorAll('.sa-goods .ui-tile')];
    expect([tiles.length, tiles.filter((tile) => /In hand/.test(tile.textContent!)).length]).toEqual([2, 1]);
    expect(inHand(game().pieces, 'spear')!.id).not.toBe(plain.id);
  });

  it('are armor too: that very one is worn, whatever else there is', () => {
    open({ helmet: 1, chestplate: 1, chestplate_forged: 1, shield: 1 });
    const tiles = () => [...document.querySelectorAll('.sa-goods .ui-tile')].map((it) => it.textContent!.replace(/^\d+/, ''));
    expect(tiles()).toEqual(['Kingdom ShieldOn your arm', 'Iron HelmWorn', 'Iron Chestplate', 'Forged PlateWorn']);
    press(/^Iron Chestplate/);
    expect(told().slice(0, 2)).toEqual(['Iron.', 'It takes 20% off every blow.']);
    press('Wear this one');
    expect([inHand(game().pieces, 'chestplate')!.plan, screen.getByRole('status').textContent, weaponInHand()]).toEqual(['base', 'You wear it.', 'sword']);
    press(/^Kingdom Shield/);
    expect([screen.getByRole('status').textContent, button('Carry this one').disabled]).toEqual(['You have it on your arm.', true]);
  });

  it('are given a name of their own there, and lose it again', () => {
    open({ sword: 1, spear: 1 });
    press(/^Knight Sword/);
    const field = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'A name of its own' });
    expect([field().value, field().placeholder, button('Name it').disabled]).toEqual(['', 'Knight Sword', true]);
    fireEvent.change(field(), { target: { value: ' Lionheart  ' } });
    press('Name it');
    expect([field().value, button('Name it').disabled, told()[0], button(/^Lionheart/).textContent, game().pieces.find(({ kind }) => kind === 'sword')!.name]).toEqual(['Lionheart', true, 'A Knight Sword. Iron.', 'LionheartIn hand', 'Lionheart']);
    press(/^Spear/); // (another has a field of its own)
    expect(field().value).toBe('');
    press(/^Lionheart/);
    fireEvent.change(field(), { target: { value: '' } });
    press('Take its name away');
    expect([!!button(/^Knight Sword/), game().pieces.some(({ name }) => name)]).toEqual([true, false]);
  });

  it('are none at the very beginning', () => {
    open();
    expect(screen.getByText(/^Your satchel is empty/)).toBeTruthy();
  });
});

describe('the gear', () => {
  it('shows them with what they have chosen, as it was made, and not with the finest', () => {
    open({ sword: 1, sword_crested: 1, halberd_forged: 1, shield: 1, helmet: 1, chestplate: 1, chestplate_forged: 1 });
    page('Gear');
    expect(shown).toMatchObject({ weapon: 'sword', design: { plan: 'crested', metal: 'silver' }, shield: true, helmet: { metal: 'iron' }, plate: { plan: 'forged', metal: 'blued' } });
    act(() => game().takeInHand(game().pieces.find(({ kind, plan }) => kind === 'sword' && plan === 'base')!.id));
    expect(shown.design).toBe(inHand(game().pieces, 'sword'));
    expect(shown.design).toMatchObject({ plan: 'base' });
    press(/^Forged Halberd/);
    expect([shown.weapon, shown.design, weaponInHand()]).toMatchObject(['halberd', { kind: 'halberd', plan: 'forged' }, 'halberd']);
    expect(screen.getByRole('status').textContent).toBe('Forged HalberdSlow, but one swing hits every foe in front of you.');
  });

  it('says where to make what is not there yet, and the sword is bare fists until then', () => {
    open({ longbow: 1, shield: 1 });
    page('Gear');
    expect(shown.weapon).toBe('fists');
    expect(within(under('Weapons')).getAllByRole('button').map((it) => [it.textContent, (it as HTMLButtonElement).disabled])).toEqual([
      ['Bare fistsIn hand', false], ['HalberdMake one at a forge.', true], ['SpearMake one at a forge.', true], ['CrossbowMake one at a workbench.', true], ['LongbowTake it in hand', false],
    ]);
    press(/^Longbow/);
    expect([shown.weapon, shown.shield]).toEqual(['longbow', false]); // (both hands are on the bow)
  });

  it('says what they wear, and how much of a blow all of it takes', () => {
    open({ helmet: 1, chestplate: 1, chestplate_forged: 1 });
    page('Gear');
    expect(screen.getByText('What you wear takes 38% off every blow.')).toBeTruthy();
    expect(within(under('Armor')).getAllByRole('listitem').map((it) => it.textContent)).toEqual([
      'ShieldMake one at a forge.', 'Iron HelmIt takes 10% off every blow.Worn',
      'Forged PlateIt takes 28% off every blow. A block or a roll takes 12% less stamina.Worn', 'Iron ChestplateYou wear another one. Among your goods you can change them.Put by',
    ]);
  });

  it('turns them round by keys and buttons', () => {
    open();
    page('Gear');
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Turn yourself round' }), { key: 'End' });
    expect(stands.turn).toBeCloseTo(Math.PI, 9);
    press('Turn to the left');
    expect(stands.turn).toBeCloseTo(Math.PI * 0.75, 9);
  });

  it('counts apart what they wear and what a perk of theirs adds', () => {
    open({}, { perks: ['ironclad'] });
    page('Gear');
    expect(screen.getByText('You wear nothing yet that would soften a blow. Your perk Ironclad takes 5% more.')).toBeTruthy();
  });
  it('says where they stand between the two houses, and when that is not what they have sworn', () => {
    open({}, { allegiance: 30, alliance: 'cedric' });
    page('Gear');
    expect(under('Between the two houses').textContent).toContain("Leo's Vassal. You keep the King's peace, and the King looks after you.You stand 30 of 100 on the side of King Leo.You have sworn to Cedric the Bull, but what you have done of late says otherwise.");
    expect(screen.getByRole('meter', { name: /King Leo/ }).getAttribute('aria-valuenow')).toBe('30');
    act(() => useGameStore.setState({ alliance: null }));
    expect(screen.getByText(/^You have sworn to neither of them/)).toBeTruthy();
  });

  it('leads on to how they look and to the Collection Book', () => {
    open();
    page('Gear');
    press('Collection book');
    expect(game().panel).toBe('bestiary');
  });
});

describe('the controls', () => {
  const pressed = (name: string) => within(screen.getByText(name).closest('li')!).getByText(/./, { selector: 'kbd' }).textContent;

  it('are the player\'s own keys', () => {
    useAppStore.setState({ settings: { ...settings, inputMode: 'keyboard', keybinds: { ...settings.keybinds, jump: 'KeyZ' } } });
    open();
    page('Controls');
    expect([pressed('Jump'), pressed('Block, aim'), pressed('Satchel and gear')]).toEqual(['Z', 'Right button', 'I']);
  });

  it('or their buttons, or where to tap', () => {
    useAppStore.setState({ settings: { ...settings, inputMode: 'gamepad', gamepadButtons: { ...settings.gamepadButtons, jump: 3 } } });
    open();
    page('Controls');
    expect([pressed('Jump'), pressed('Walk')]).toEqual(['Y', 'Left stick or D-pad']);
    act(() => useAppStore.setState({ settings: { ...settings, inputMode: 'touch' } }));
    expect(pressed('Walk')).toBe('The stick at the left');
  });
});
