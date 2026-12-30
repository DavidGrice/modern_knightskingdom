// @vitest-environment happy-dom
// What the player has at hand, on the belt at the lower edge: what hangs there, what is in their hands, how another weapon
// gets there with keys, a pad or a finger, and what is said about it.
import '@/testing/page';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { createElement as h } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { combatState, readyWeapon } from '@/game/combat';
import { gameClock } from '@/game/clock';
import { crewState } from '@/game/crew';
import { EYE_HEIGHT } from '@/game/data/world';
import { playerState } from '@/game/playerState';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import { audio } from '@/lib/audio';
import { framesByHand } from '@/testing/frames';
import { begin, game } from '@/testing/session';
import Gear from './Gear';

const { later } = framesByHand();
const settings = useAppStore.getState().settings;
const ALL = { sword: 1, halberd: 1, spear: 1, crossbow: 1, longbow: 1, bolt: 12, axe: 1, pickaxe: 1, fishing_rod: 1 };

beforeEach(() => {
  begin();
  useAppStore.setState({ settings });
  Object.assign(combatState, { weapon: 'melee', meleeWeapon: 'sword', rangedWeapon: 'crossbow', drawStart: 0, aiming: false, blocking: false });
  Object.assign(playerState, { y: EYE_HEIGHT, groundY: 0 });
  vi.spyOn(audio, 'play').mockImplementation(() => null);
});
afterEach(() => { crewState.engineId = null; vi.useRealTimers(); vi.restoreAllMocks(); });

const belt = (of: Partial<Parameters<typeof Gear>[0]> = {}) => render(h(Gear, { touch: false, short: false, ...of }));
const has = (inventory: Record<string, number>) => act(() => useGameStore.setState({ inventory }));
/** what hangs on the belt, as it is read out */
const hangs = () => [...screen.getByRole('group', { name: 'Weapons and tools' }).children].map((slot) => slot.getAttribute('aria-label'));
/** the words over it: the name of what is in their hands, and what there is to say about it */
const said = () => {
  const words = document.querySelector('.ui-over');
  return words && [words.firstChild!.textContent, words.querySelector('small')?.textContent ?? ''];
};
const take = (slot: Parameters<typeof readyWeapon>[0]) => { readyWeapon(slot); later(); };

describe('the belt', () => {
  it('has whatever they own, each weapon with its key, and what is shot with it', () => {
    has(ALL);
    belt();
    expect(hangs()).toEqual([
      'Knight Sword, key 1, in hand', 'Halberd, key 2', 'Spear, key 3', 'Crossbow, 12, key 4', 'Longbow, 0, key 5',
      'Woodcutter Axe', 'Pickaxe', 'Fishing Rod',
    ]);
    has({ spear: 1, pickaxe: 1 });
    later();
    expect(hangs()).toEqual(['Bare fists, key 1, in hand', 'Spear, key 3', 'Pickaxe']);
  });

  it('names the keys they have chosen themselves', () => {
    useAppStore.setState({ settings: { ...settings, keybinds: { ...settings.keybinds, halberd: 'KeyX' } } });
    has(ALL);
    belt();
    expect(hangs()[1]).toBe('Halberd, key X');
  });

  it('is lit where their hands are: at the weapon taken, or at the tool for the work before them', () => {
    has(ALL);
    belt();
    const lit = () => hangs().filter((it) => it!.endsWith('in hand'));
    take('crossbow');
    expect(lit()).toEqual(['Crossbow, 12, key 4, in hand']);
    take('halberd');
    expect(lit()).toEqual(['Halberd, key 2, in hand']);
    act(() => useGameStore.setState({ targetKind: 'tree' }));
    later();
    expect(lit()).toEqual(['Woodcutter Axe, in hand']);
    act(() => useGameStore.setState({ targetKind: 'fishing' }));
    later();
    expect(lit()).toEqual(['Fishing Rod, in hand']);
    crewState.engineId = 'b1'; // (both hands on the engine)
    later();
    expect([lit(), said()]).toEqual([[], null]);
  });

  it('on a pad has the one button under the weapon it takes next', () => {
    useAppStore.setState({ settings: { ...settings, inputMode: 'gamepad' } });
    has(ALL);
    belt();
    const capped = () => hangs().filter((it) => it!.includes('key'));
    expect(capped()).toEqual(['Halberd, key Y']);
    take('longbow');
    expect(capped()).toEqual(['Knight Sword, key Y']);
    has({}); // (nothing to change to)
    later();
    expect(capped()).toEqual([]);
  });

  it('is pressed by whoever plays with their fingers, and by nobody else', () => {
    has({ sword: 1, halberd: 1, axe: 1 });
    const page = belt();
    expect(screen.queryAllByRole('button')).toEqual([]);
    page.rerender(h(Gear, { touch: true, short: false }));
    expect(screen.getAllByRole('button').map((it) => it.getAttribute('aria-label'))).toEqual(['Knight Sword', 'Halberd']);
    expect(document.querySelector('kbd')).toBeNull(); // (a finger needs no key)
    fireEvent.click(screen.getByRole('button', { name: 'Halberd' }));
    later();
    expect(combatState.meleeWeapon).toBe('halberd');
    expect(screen.getByRole('button', { pressed: true }).getAttribute('aria-label')).toBe('Halberd');
  });

  it('in a small window has the weapons, and not a word', () => {
    has(ALL);
    belt({ short: true });
    expect([hangs().length, said()]).toEqual([5, null]);
  });
});

describe('what is said over it', () => {
  it('is what they have in hand, by its own name', () => {
    belt();
    expect(said()).toEqual(['Bare fists', '']);
    has({ sword_crested: 1, halberd_forged: 1, crossbow: 1, fishing_rod: 1 });
    later();
    expect(said()).toEqual(['Crested Sword', '']);
    take('halberd');
    expect(said()![0]).toBe('Forged Halberd');
    act(() => useGameStore.setState({ targetKind: 'fishing' }));
    later();
    expect(said()![0]).toBe('Fishing Rod');
    act(() => {
      useGameStore.setState({ targetKind: null, unlocks: ['smithing'], inventory: { steel_bar: 3, plank: 1, ruby_clear: 1 } });
      game().forge({ kind: 'sword', plan: 'base', metal: 'steel', grip: 'plain', jewels: [{ stone: 'ruby', cut: 'clear' }] });
    });
    take('sword');
    expect([said()![0], hangs()]).toEqual(['Steel Sword of Embers', ['Steel Sword of Embers, key 1, in hand']]);
    // (of two, the one that is used, whichever they had first)
    act(() => { game().addItems({ sword: 1 }); game().takeInHand(game().pieces.find(({ metal }) => metal === 'iron')!.id); });
    expect(hangs()).toEqual(['Knight Sword, key 1, in hand']);
  });

  it('is told for a while when they have taken another in hand, with the control it takes', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    has(ALL);
    belt();
    expect(said()).toEqual(['Knight Sword', '']); // (they know what they came with)
    take('crossbow');
    expect(said()).toEqual(['Crossbow', 'Hold RMB to aim']);
    act(() => { vi.advanceTimersByTime(3000); });
    take('longbow');
    act(() => { vi.advanceTimersByTime(3900); });
    expect(said()).toEqual(['Longbow', 'Hold LMB to draw, let go to shoot']); // (its own while, not the rest of the other's)
    act(() => { vi.advanceTimersByTime(200); });
    expect(said()).toEqual(['Longbow', '']);
  });

  it('gives way to what they are doing just now', () => {
    has(ALL);
    belt();
    take('spear');
    combatState.blocking = true;
    later();
    expect(said()).toEqual(['Spear', 'Blocking']);
    combatState.blocking = false;
    playerState.y = EYE_HEIGHT + 4;
    later();
    expect(said()![1]).toBe('The longest reach. On a galloping horse it hits twice as hard'); // (it is no use from up there)
    take('crossbow');
    expect(said()).toEqual(['Crossbow', 'From the battlement: your shots strike harder']);
    take('longbow');
    combatState.drawStart = gameClock.now() - 550; // (half of what it takes)
    later();
    expect(said()).toEqual(['Longbow', 'Drawing, 50%']);
  });
});
