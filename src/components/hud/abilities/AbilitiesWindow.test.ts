// @vitest-environment happy-dom
// The window of the abilities as one uses it: plates laid with a mouse, a finger, the keyboard and by the buttons, what is
// said about it, what can be taken back; the floor; and the strengths.
import '@/testing/page';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createElement as h, Fragment, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Asking } from '@/components/ui/kit';
import { pressKey } from '@/game/hotkeys';
import { floorMap } from '@/game/mosaic/floorPlan';
import { FRESH_MOSAIC, lyingOn, levelsOf, stonesAt, type Mosaic } from '@/game/mosaic/mosaic';
import { PICTURES, pouredFrom, type PictureId } from '@/game/mosaic/pictures';
import { ROW } from '@/game/mosaic/shields';
import { partOf, pour } from '@/game/mosaic/stones';
import { claspOf, SKILL_IDS } from '@/game/mosaic/plates';
import type { SkillId } from '@/game/types';
import { audio } from '@/lib/audio';
import { stones } from '@/skins/brick/stones';
import { begin, game } from '@/testing/session';
import AbilitiesWindow from './AbilitiesWindow';
import { floorFit } from './floors';
import { pictureFit } from './pictures';
import { shieldFit } from './plates';
import { partsOf } from './words';

vi.mock('@/skins/Dressed', () => ({ default: ({ children }: { children: ReactNode }) => children, useSkin: () => ({ stones }) }));

/** how large every canvas is on this page, which lays nothing out */
const SHEET = { width: 440, height: 480 };
const xpOf = (levels: Partial<Record<SkillId, number>>) => Object.fromEntries(SKILL_IDS.map((id) => [id, 50 * (levels[id] ?? 0) ** 2])) as Record<SkillId, number>;
/** opens the window with skills that have come so far, and with this of a mosaic */
function open(levels: Partial<Record<SkillId, number>>, mosaic: Partial<Mosaic> = {}, more: Parameters<typeof begin>[0] = {}) {
  begin({ xp: xpOf(levels), mosaic: { ...FRESH_MOSAIC, ...mosaic }, panel: 'skills', unlocks: ['mining', 'smithing'], ...more });
  return render(h(Fragment, null, h(AbilitiesWindow), h(Asking)));
}
beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation(() => null);
  vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, ...SHEET } as DOMRect);
  window.addEventListener('keydown', pressKey);
});
afterEach(() => { window.removeEventListener('keydown', pressKey); vi.restoreAllMocks(); });

const said = () => screen.getByRole('status').textContent!;
const board = () => { const it = screen.getByRole('application') as HTMLCanvasElement; Object.assign(it, SHEET); return it; };
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const press = (name: string | RegExp) => fireEvent.click(button(name));
const maybe = (name: string | RegExp) => screen.queryByRole('button', { name });
const lying = () => lyingOn(game().mosaic, levelsOf(game().xp));
const part = (title: string | RegExp) => screen.getByRole('heading', { name: title }).closest('.ui-part') as HTMLElement;
const key = (name: string, more = {}) => fireEvent.keyDown(document.activeElement!, { key: name, code: name, ...more });
/** the middle of a place of the shield, on the screen */
const placeOn = (x: number, y: number) => { const fit = shieldFit(game().mosaic.shield, SHEET.width, SHEET.height); return { clientX: fit.x + (x + .5) * fit.s, clientY: fit.y + (y + .5) * fit.s }; };
const click = (x: number, y: number) => fireEvent.click(board(), { ...placeOn(x, y), detail: 1 });
const plate = (name: RegExp) => fireEvent.click(button(name), { detail: 1 });
const covers = (id: string) => (stonesAt(id, lying()[id]) ?? []).map(({ place }) => [place % ROW, place >> 4]);

describe('a shield without plates', () => {
  it('tells how one comes by the first', () => {
    open({});
    expect(said()).toMatch(/^You have no plates yet\./);
    expect(screen.getByRole('heading', { name: 'In your hand (0)' })).toBeTruthy();
    expect(button('Lay all anew')).toHaveProperty('disabled', true);
    expect(maybe('Lay them for me')).toBeNull();
  });
});

describe('laying a plate', () => {
  it('with a finger: the plate, then the spot, and it says what has woken', () => {
    open({ farming: 2 });
    expect(said()).toMatch(/^Your shield is bare/);
    plate(/^Farming 1/);
    expect(button(/^Farming 1/).getAttribute('aria-pressed')).toBe('true');
    expect(said()).toBe('Farming 1: 3 stones. Press the spot where it should lie.');
    click(4, 3);
    expect(covers('farming.1')).toEqual([[3, 3], [4, 3], [5, 3]]);
    expect(said()).toBe('Field Sense is awake: +10% Farming XP.');
    expect(game().skillTree).toEqual(['farming1']);
    expect(within(part(/^In your hand/)).queryByRole('button', { name: /^Farming 1/ })).toBeNull();
    expect(within(part('On your shield (1)')).getByRole('button', { name: /^Farming 1/ })).toBeTruthy();
  });

  it('is refused over the rim, and the plate stays in the hand to be tried elsewhere', () => {
    open({ farming: 2 });
    plate(/^Farming 1/);
    click(4, 9); // (three places wide there, and it is moved by a stone where that helps)
    expect(covers('farming.1')).toEqual([[3, 9], [4, 9], [5, 9]]);
    press('Undo');
    plate(/^Farming 1/);
    click(0, 9);
    expect(said()).toBe('It would stick out over the rim there. Turn it, or try another spot.');
    expect(lying()).toEqual({});
    click(4, 3);
    expect(Object.keys(lying())).toEqual(['farming.1']);
  });

  it('with the mouse, by dragging it: from the hand, across the shield, and off it again', () => {
    open({ farming: 2 });
    const drag = (from: Element, start: object, to: object) => {
      fireEvent.pointerDown(from, { pointerType: 'mouse', button: 0, ...start });
      fireEvent.pointerMove(window, { clientX: 700, clientY: 700 });
      expect(document.querySelector('.ab-ghost')).toBeTruthy(); // (away from the shield it hangs on the pointer)
      fireEvent.pointerMove(window, to);
      fireEvent.pointerUp(window, to);
      expect(document.querySelector('.ab-ghost')).toBeNull();
    };
    board();
    drag(button(/^Farming 1/), { clientX: 600, clientY: 100 }, placeOn(4, 3));
    expect(covers('farming.1')).toEqual([[3, 3], [4, 3], [5, 3]]);
    drag(board(), placeOn(4, 3), placeOn(2, 1));
    expect(covers('farming.1')).toEqual([[1, 1], [2, 1], [3, 1]]);
    drag(board(), placeOn(2, 1), { clientX: 700, clientY: 200 });
    expect(lying()).toEqual({});
    expect(said()).toBe('Field Sense falls asleep.');
  });

  it('while it is dragged R turns it, and Escape lets go of it without shutting the window', () => {
    open({ farming: 2 });
    board();
    const lift = () => {
      fireEvent.pointerDown(button(/^Farming 1/), { pointerType: 'mouse', button: 0, clientX: 600, clientY: 100 });
      fireEvent.pointerMove(window, placeOn(4, 3));
    };
    lift();
    key('r');
    key('r', { repeat: true });
    fireEvent.pointerMove(window, placeOn(4, 4));
    fireEvent.pointerUp(window, placeOn(4, 4));
    expect(covers('farming.1')).toEqual([[4, 3], [4, 4], [4, 5]]);
    press('Undo');
    lift();
    key('Escape');
    fireEvent.pointerUp(window, placeOn(4, 3));
    expect([lying(), game().panel, document.querySelector('.ab-ghost')]).toEqual([{}, 'skills', null]);
  });

  it('another finger does not end a drag, and a window that is shut in the middle of one leaves nothing behind', () => {
    const { unmount } = open({ farming: 2 });
    board();
    fireEvent.pointerDown(button(/^Farming 1/), { pointerType: 'mouse', pointerId: 1, button: 0, clientX: 600, clientY: 100 });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 700, clientY: 700 });
    fireEvent.pointerUp(window, { pointerId: 2, ...placeOn(4, 3) });
    expect(document.querySelector('.ab-ghost')).toBeTruthy();
    expect(lying()).toEqual({});
    unmount();
    const wrong = vi.spyOn(console, 'error').mockImplementation(() => {});
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 710, clientY: 710 });
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 710, clientY: 710 });
    expect([wrong.mock.calls, lying()]).toEqual([[], {}]);
  });

  it('a press that only trembles is no drag', () => {
    open({ farming: 2 });
    const it = button(/^Farming 1/);
    fireEvent.pointerDown(it, { pointerType: 'mouse', button: 0, clientX: 600, clientY: 100 });
    fireEvent.pointerMove(window, { clientX: 602, clientY: 101 });
    fireEvent.pointerUp(window, { clientX: 602, clientY: 101 });
    fireEvent.click(it, { detail: 1 });
    expect(it.getAttribute('aria-pressed')).toBe('true');
    expect(lying()).toEqual({});
  });

  it('with the keyboard: Enter takes it to its best spot, the arrows move it, R turns it, Enter lays it', () => {
    open({ farming: 2 });
    fireEvent.click(button(/^Farming 1/)); // (what Enter does on a button)
    expect(document.activeElement).toBe(board());
    for (let i = 0; i < 12; i++) { key('ArrowLeft'); key('ArrowUp'); }
    expect(said()).toBe('Row 1, place 1. It fits.');
    key('ArrowRight');
    key('r');
    key('ArrowDown');
    expect(said()).toBe('Row 2, place 2. It fits.');
    key('Enter');
    expect(covers('farming.1')).toEqual([[1, 1], [1, 2], [1, 3]]);
    expect(document.activeElement).toBe(board());
  });

  it('Enter held down lays one plate, and not all of them', () => {
    open({ farming: 3 });
    fireEvent.click(button(/^Farming 1/));
    key('Enter');
    for (let i = 0; i < 5; i++) key('Enter', { repeat: true });
    expect(Object.keys(lying())).toEqual(['farming.1']);
  });

  it('one that lies is taken by the keyboard too: from the board with an arrow, or from the list of those that lie', () => {
    open({ farming: 1 }, { laid: { knight: { 'farming.1': [3, 3, 0] } } });
    fireEvent.click(within(part('On your shield (1)')).getByRole('button', { name: /^Farming 1/ }));
    expect(document.activeElement).toBe(board());
    key('ArrowDown');
    expect(said()).toBe('Row 5, place 4. It fits.');
    key('Enter');
    expect(covers('farming.1')).toEqual([[3, 4], [4, 4], [5, 4]]);
    key('ArrowDown');
    key('ArrowDown');
    key('Enter');
    expect(covers('farming.1')).toEqual([[3, 5], [4, 5], [5, 5]]);
  });

  it('Escape lets go of the plate first, wherever the keyboard is, and shuts the window the next time', () => {
    open({ farming: 2 });
    for (const at of [button(/^Farming 1/), document.body]) {
      plate(/^Farming 1/);
      fireEvent.keyDown(at, { key: 'Escape', code: 'Escape' });
      expect(button(/^Farming 1/).getAttribute('aria-pressed')).toBe('false');
      expect(game().panel).toBe('skills');
    }
    fireEvent.keyDown(document.body, { key: 'Escape', code: 'Escape' });
    expect(game().panel).toBe('none');
  });

  it('what lies in its way goes back into the hand', () => {
    open({ farming: 1, combat: 4 }, { laid: { knight: { 'combat.4': [3, 3, 0], 'combat.2': [3, 1, 0], 'combat.3': [3, 5, 0], 'combat.1': [5, 3, 0] } } });
    fireEvent.click(button(/^Farming 1/));
    for (let i = 0; i < 12; i++) { key('ArrowLeft'); key('ArrowUp'); }
    for (let i = 0; i < 3; i++) { key('ArrowRight'); key('ArrowDown'); }
    expect(said()).toBe('Row 4, place 4. 2 plates would give way.');
    press('Lay it here');
    expect(said()).toMatch(/^2 plates gave way and are back in your hand\./);
    expect(Object.keys(lying()).sort()).toEqual(['combat.2', 'combat.3', 'farming.1']);
  });
});

describe('the buttons beside the shield', () => {
  it('show the best spot for a plate, and lay it there', () => {
    open({ farming: 2 });
    plate(/^Farming 1/);
    press('Find a place for it');
    expect(said()).toBe('It would do most good here.');
    expect(lying()).toEqual({});
    press('Lay it here');
    expect(Object.keys(lying())).toEqual(['farming.1']);
  });

  it('lay them all, take them all off, and take back whatever was done, step by step', () => {
    open({ farming: 3, combat: 3 });
    press('Lay them for me');
    const laid = lying();
    expect(Object.keys(laid)).toHaveLength(6);
    expect(said()).toMatch(/awake/);
    expect(screen.getByText(/^Your hand is empty/)).toBeTruthy();
    press('Take all off');
    expect(lying()).toEqual({});
    press('Undo');
    expect(lying()).toEqual(laid);
    expect(said()).toMatch(/^Taken back\. .* awake/); // (the talents that slept without the plates)
    button('Undo').focus();
    press('Undo');
    expect(lying()).toEqual({});
    expect(said()).toMatch(/^Taken back\. .* fall asleep\.$/);
    expect(button('Undo')).toHaveProperty('disabled', true);
    expect(document.activeElement).toBe(board()); // (and not on a button that cannot be pressed)
  });

  it('say so where nothing more can be done, and that is no step to take back', () => {
    open(Object.fromEntries(SKILL_IDS.map((id) => [id, 12])));
    press('Lay them for me');
    expect(said()).toMatch(/ There is no room for \d+ plates that are still in your hand\.$/);
    const laid = lying();
    press('Lay them for me');
    expect(said()).toMatch(/^There is no room for \d+ plates that are still in your hand\. Take something off first, or have the shield laid anew\.$/);
    press('Undo');
    expect(lying()).toEqual({});
    expect(laid).not.toEqual({});
  });

  it('take back what was done before one has looked at another page, or laid another floor', () => {
    open({ farming: 6, combat: 6, mining: 6 }, { made: ['wheel'] });
    press('Lay them for me');
    const laid = lying();
    fireEvent.click(screen.getByRole('tab', { name: 'Floor' }));
    press(/^Floor of the Wheel/);
    expect(game().mosaic.floor).toBe('wheel');
    fireEvent.click(screen.getByRole('tab', { name: 'Shield' }));
    press('Undo');
    expect(said()).toBe('Taken back. In your hall lies the Floor of the Star again.');
    expect([game().mosaic.floor, lying()]).toEqual(['star', laid]);
    press('Undo');
    expect(lying()).toEqual({});
  });

  it('take off the plate one has chosen on the shield', () => {
    open({ farming: 2 }, { laid: { knight: { 'farming.1': [3, 3, 0] } } });
    click(4, 3);
    expect(said()).toBe('Farming 1: 3 stones. Press where it should lie instead.');
    press('Take it off');
    expect(lying()).toEqual({});
  });
});

describe('what the shield wakes', () => {
  it('shows each skill with what its field counts, and the talents of the one that is looked at', () => {
    open({ farming: 2, combat: 5 }, { laid: { knight: { 'farming.1': [3, 3, 0] } } });
    fireEvent.click(button(/^Farming: the field counts 3, 1 of 4 talents awake$/));
    const wakes = within(part('What it wakes'));
    expect(wakes.getByRole('heading', { name: /^Farming, level 2$/ })).toBeTruthy();
    expect(wakes.getAllByRole('listitem').map((it) => it.textContent)).toEqual([
      'Field Sense+10% Farming XP.Awake', 'Rich SoilCrops grow 12% faster.Level 5',
      'Heavy SheavesYou get 1 more wheat from every harvest.Level 8', 'Bountiful HarvestYou get 2 more wheat from every harvest, not 1.Level 11',
    ]);
  });
});

describe('the other shields', () => {
  it('are made once their plan has come and the goods are there, and only after a question', async () => {
    open({ farming: 9, combat: 2 }, {}, { inventory: { wood: 12, iron_bar: 3 } });
    press(/^The king's great shield/);
    expect(said()).toBe("The plan of the king's great shield comes to a knight of 45 levels in all.");
    press(/^Kite shield/);
    expect(said()).toBe('To make the kite shield takes 12 Wood Logs and 4 Iron Bars. You still need 1 Iron Bar.');
    act(() => game().addItems({ iron_bar: 1 }));
    button(/^Kite shield/).focus();
    press(/^Kite shield/);
    await act(async () => { fireEvent.click(await screen.findByRole('button', { name: 'Not now' })); });
    expect(game().mosaic.shield).toBe('knight');
    expect(document.activeElement).toBe(button(/^Kite shield/));
    // the world goes on behind the question
    press(/^Kite shield/);
    act(() => game().addItems({ wood: -2 }));
    await act(async () => { fireEvent.click(await screen.findByRole('button', { name: 'Make it' })); });
    expect([game().mosaic.shield, game().inventory.wood]).toEqual(['knight', 10]);
    expect(said()).toBe('To make the kite shield takes 12 Wood Logs and 4 Iron Bars. You still need 2 Wood Logs.');
    act(() => game().addItems({ wood: 2 }));
    press(/^Kite shield/);
    await act(async () => { fireEvent.click(await screen.findByRole('button', { name: 'Make it' })); });
    expect(game().mosaic).toMatchObject({ shield: 'kite', made: ['kite'] });
    expect(game().inventory).toMatchObject({ wood: 0, iron_bar: 0 });
    expect(said()).toMatch(/^You carry the kite shield now\. It is bare/);
    press(/^Knight's shield/);
    expect(game().mosaic.shield).toBe('knight');
  });
});

describe('the floor', () => {
  const show = () => { fireEvent.click(screen.getByRole('tab', { name: 'Floor' })); const sheet = document.querySelector<HTMLCanvasElement>('.ab-board canvas')!; Object.assign(sheet, SHEET); return sheet; };
  const at = ({ x, y }: { x: number; y: number }) => { const fit = floorFit(SHEET.width, SHEET.height); return { clientX: fit.x + (x + .5) * fit.s, clientY: fit.y + (y + .5) * fit.s }; };

  it('tells of whatever one presses on it: a gem, a clasp, a home', () => {
    open({ farming: 6, combat: 6 }, { laid: { knight: { 'farming.1': [3, 3, 0] } } });
    const sheet = show(), { gems, clasps, homes } = floorMap('star');
    const gem = (tier: number) => { fireEvent.click(sheet, at(gems.find((it) => it.skill === 'farming' && it.tier === tier)!)); return said(); };
    expect(gem(0)).toBe('Field Sense. +10% Farming XP. It is awake.');
    expect(gem(1)).toMatch(/^Rich Soil\. Crops grow 12% faster\. It is open\. A Farming field that counts \d+ on your shield wakes it\.$/);
    expect(gem(2)).toBe('Heavy Sheaves. You get 1 more wheat from every harvest. Farming level 8 opens it.');
    fireEvent.click(sheet, at(clasps.find(({ pair }) => pair.includes('farming') && pair.includes('combat'))!));
    expect(said()).toBe('Field rations, the clasp between Combat and Farming. It is closed, and gives you a plate that counts for both.');
    fireEvent.click(sheet, at(homes.find(({ skill }) => skill === 'mining')!));
    expect(said()).toBe('Mining, level 0.');
  });

  it('tells what comes of another one: the clasps that it gives, and the talents that fall asleep without those of the last', async () => {
    const clasp = claspOf('combat', 'farming');
    open({ farming: 6, combat: 6 }, { made: ['wheel'], laid: { knight: { [clasp]: [3, 3, 0] } } });
    expect(Object.keys(lying())).toEqual([clasp]);
    const awake = game().skillTree.length;
    show();
    press(/^Floor of the Wheel/);
    expect(said()).toMatch(/^The Floor of the Wheel lies in your hall now\. .* asleep\.$/);
    expect(game().skillTree.length).toBeLessThan(awake);
  });

  it('shows how far each skill has come, which are still to be learned, and the clasps', () => {
    open({ farming: 6 }, {}, { unlocks: [] });
    show();
    const rows = (title: string) => within(part(title)).getAllByRole('listitem').map((it) => it.textContent);
    expect(rows('Your skills')).toContain('Farming0 of 650 XP to level 76');
    expect(rows('Your skills').filter((it) => it!.includes('A quest on your way'))).toHaveLength(3);
    expect(rows('Clasps')).toHaveLength(7);
    expect(rows('Clasps')).toContain('Field rationsCombat and Farming0 and 6 of 6');
  });
});

describe('the pictures', () => {
  const show = () => { fireEvent.click(screen.getByRole('tab', { name: 'Pictures' })); const sheet = document.querySelector<HTMLCanvasElement>('.ab-press')!; Object.assign(sheet, SHEET); return sheet; };
  const at = (x: number, y: number) => { const fit = pictureFit(SHEET.width, SHEET.height); return { clientX: fit.x + (x + .5) * fit.s, clientY: fit.y + (y + .5) * fit.s }; };
  const laid = (skill: SkillId, id: PictureId = 'lion') => partOf(game().mosaic, id, skill)[0];
  /** the button of a part, by its name at its head */
  const partButton = (name: string) => screen.getAllByRole('button').find((it) => it.querySelector('b')?.textContent === name)!;

  it('are filled by pressing them: the color of that spot runs out from there', () => {
    open({ smithing: 2, combat: 1 });
    const sheet = show();
    fireEvent.click(sheet, at(1, 9)); // (the mane)
    expect([laid('smithing'), laid('combat')]).toEqual([20, 0]);
    expect(said()).toBe('20 stones for the mane. 124 to go.');
    fireEvent.click(sheet, at(1, 9));
    expect(said()).toBe('You have no loose stones of Smithing. Its next level brings you 10.');
    fireEvent.click(sheet, { clientX: 1, clientY: 1 }); // (beside the picture)
    expect(said()).toMatch(/^You have no/);
    press('Undo');
    expect([laid('smithing'), said()]).toEqual([0, 'Taken back. The stones are loose again.']);
    expect(button('Undo')).toHaveProperty('disabled', true);
  });

  it('are filled by the buttons beside them too, one color or all at once, and tell what comes of it', () => {
    open({ building: 12, combat: 9, fishing: 1 });
    show();
    const crown = partButton('The crown');
    expect(crown.textContent).toBe('The crownTaxes bring you 10% more gold.0 of 54 stones, 120 loose');
    fireEvent.click(crown);
    expect(said()).toBe('That was the last stone for the crown. Taxes bring you 10% more gold.');
    expect(game().gifts.taxTimes).toBe(1.1);
    expect(partButton('The crown').textContent).toBe('The crownTaxes bring you 10% more gold.All 54 stones lie');
    fireEvent.click(partButton('The crown'));
    expect(said()).toBe('The crown: every stone lies.');
    press('Pour them for me');
    expect([laid('combat') > 0, laid('fishing')]).toEqual([true, 10]);
    expect(button('Pour them for me')).toHaveProperty('disabled', true);
    press('Undo'); // (all of it is one step)
    expect([laid('combat'), laid('fishing'), laid('building')]).toEqual([0, 0, 54]);
    expect(within(part('Your loose stones')).getAllByRole('listitem').map((it) => it.textContent)).toContain('66 of Building');
  });

  it('take back what was poured, and nothing of what was done with the shield, nor the other way round', () => {
    open({ farming: 6, smithing: 2 });
    press('Lay them for me');
    const lies = lying(), awake = game().skillTree;
    expect(awake).not.toEqual([]);
    show();
    expect(button('Undo')).toHaveProperty('disabled', true);
    press('Pour them for me');
    expect(laid('smithing')).toBe(20);
    fireEvent.click(screen.getByRole('tab', { name: 'Shield' }));
    press('Undo');
    expect([lying(), laid('smithing'), button('Undo')]).toEqual([{}, 20, expect.objectContaining({ disabled: true })]);
    press('Lay them for me');
    show();
    press('Undo');
    expect([laid('smithing'), lying(), game().skillTree, said()]).toEqual([0, lies, awake, 'Taken back. The stones are loose again.']);
    expect(button('Undo')).toHaveProperty('disabled', true);
  });

  it('tell which talent falls asleep, when a picture is no longer whole and its emblem is gone from the shield', () => {
    const lies = new Set(PICTURES.lion.places.keys());
    lies.delete(PICTURES.lion.places.indexOf('building'));
    open({ farming: 5, building: 6 }, { poured: { lion: pouredFrom(lies) } });
    show();
    press('Pour them for me');
    expect(said()).toMatch(/^That was the last stone for the crown\. .* King Leo's Lion is whole! /);
    // (the emblem, which counts four, and beside it so few plates of farming that they need it)
    act(() => { game().layHand(); game().takePlates(['farming.2', 'farming.3']); });
    expect(game().skillTree).toContain('farming2');
    press('Undo');
    expect(game().skillTree).not.toContain('farming2');
    expect(said()).toBe('Taken back. The stones are loose again. Rich Soil falls asleep.');
  });

  it('keep the keyboard close by, when a button has nothing left to do', () => {
    open({ smithing: 2 });
    show();
    const first = partsOf('lion')[0];
    button('Pour them for me').focus();
    press('Pour them for me');
    expect(document.activeElement).toBe(partButton(PICTURES.lion.parts[first]!));
    button('Undo').focus();
    press('Undo');
    expect(document.activeElement).toBe(partButton(PICTURES.lion.parts[first]!));
  });

  it('say of a whole one that it is whole, and not that stones run out from where one presses', () => {
    const whole = pouredFrom(new Set(PICTURES.lion.places.keys()));
    open({ smithing: 20 }, { poured: { lion: whole, keep: whole } });
    show();
    expect(said()).toMatch(/^King Leo's Lion is whole\. /);
  });

  it('are looked at one by one, and those that one has not are made, which nobody can take back', async () => {
    open({ woodcutting: 10 }, {}, { inventory: { wood: 6, gold: 20 } });
    show();
    fireEvent.click(partButton('The Great Salmon'));
    expect(said()).toBe('The plan of the picture of the Great Salmon comes to a knight of 25 levels in all. Wyeth gives it sooner, for an errand.');
    expect(partButton('The Great Salmon').textContent).toMatch(/At 25 levels in all, or from Wyeth$/);
    fireEvent.click(partButton('The Keep on the Hill'));
    expect([said(), screen.getByRole('heading', { name: 'The Keep on the Hill (0 of 400)' })]).toEqual(['The Keep on the Hill. Not a stone of it lies yet.', expect.anything()]);
    fireEvent.click(partButton('The Dragon'));
    await act(async () => { fireEvent.click(await screen.findByRole('button', { name: 'Make it' })); });
    expect(said()).toBe('The picture of the Dragon hangs in your hall now. It waits for your stones.');
    expect([game().mosaic.made, game().inventory.wood, button('Undo')]).toEqual([['dragon'], 0, expect.objectContaining({ disabled: true })]);
    fireEvent.click(partButton('The dragon'));
    expect(laid('woodcutting', 'dragon')).toBe(100);
  });

  it('open at the one that is furthest on, but not whole', () => {
    const m = [['keep', 30], ['lion', 50]] as const, poured = Object.fromEntries(m.map(([id, many]) => [id, pour(FRESH_MOSAIC, levelsOf(xpOf({ building: 50 })), id, 'building', undefined, many).poured[id]]));
    open({ building: 9 }, { poured });
    show();
    expect(screen.getByRole('heading', { name: "King Leo's Lion (50 of 400)" })).toBeTruthy();
    expect(laid('building', 'keep')).toBe(30);
  });
});

describe('the strengths', () => {
  const show = () => fireEvent.click(screen.getByRole('tab', { name: 'Strengths' }));

  it('are attributes to put points into, and to take back for gold', async () => {
    open({ farming: 6, combat: 3 }, {}, { inventory: { gold: 500 } });
    show();
    expect(screen.getByText('You have 2 points to spend.')).toBeTruthy();
    press('One more point for Might');
    expect(game().attrSpent).toEqual({ might: 1 });
    press('Take the points back');
    await act(async () => { fireEvent.click(await screen.findByRole('button', { name: /^Pay \d+ gold$/ })); });
    expect(game().attrSpent).toEqual({});
    expect(game().inventory.gold).toBeLessThan(500);
  });

  it('are perks, which are chosen for good', async () => {
    open({ farming: 6, combat: 6, woodcutting: 6 });
    show();
    const name = 'Iron Grip';
    press(new RegExp(`^${name}`));
    await act(async () => { fireEvent.click(await screen.findByRole('button', { name: 'Not this one' })); });
    expect(game().perks).toEqual([]);
    press(new RegExp(`^${name}`));
    await act(async () => { fireEvent.click(await screen.findByRole('button', { name: 'Choose it' })); });
    expect(game().perks).toEqual(['iron_grip']);
  });
});
