// @vitest-environment happy-dom
// With nothing but a pad one gets through every screen of the front door: from the gates into the menu, into the options and back, and
// through the making of a knight out into the game.
import '@/testing/page';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { createElement as h, Fragment } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { currentScreen, useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import { begin } from '@/testing/session';
import { framesByHand } from '@/testing/frames';
import FrontDoor from '../door/FrontDoor';
import AuthStack from '../stacks/AuthStack';
import CreateStack from '../stacks/create/CreateStack';
import CreditsStack from '../stacks/CreditsStack';
import MainMenu from '../stacks/MainMenu';
import OptionsStack from '../stacks/options/OptionsStack';
import { Asking } from '../ui/kit';
import { doorPads } from './DoorPads';
import { padInHand } from './input/padInHand';

vi.mock('../door/Hero', () => ({ default: () => null }));
vi.mock('../door/Cover', () => ({ default: () => null, paintCover: () => {} }));
vi.mock('@/skins/Dressed', () => ({ useSkin: () => ({ light: {} }) }));
vi.mock('@/lib/minifigRig', async (original) => ({ ...(await original<object>()), preloadClip: () => {} }));
vi.mock('@/lib/save', async (original) => ({ ...(await original<object>()), persistSave: async () => true }));

const A = 0, B = 1, START = 9, UP = 12, DOWN = 13, RIGHT = 15;
const app = () => useAppStore.getState(), at = () => currentScreen(app());
const SCREENS = { auth: AuthStack, menu: MainMenu, options: OptionsStack, credits: CreditsStack, create: CreateStack } as Record<string, () => React.ReactNode>;
/** the front door, as App puts it up */
function Door() {
  const now = useAppStore(currentScreen), Screen = SCREENS[now];
  return Screen ? h(Fragment, null, h(FrontDoor, { stands: 'menu', children: h(Screen, { key: now }) }), h(Asking)) : null;
}
let held: number[] = [], look: () => void;
/** presses a button of the pad and lets it go again */
async function press(...buttons: number[]) {
  for (const button of buttons) {
    held = [button];
    await act(async () => { look(); });
    held = [];
    await act(async () => { look(); });
  }
}
const hand = () => {
  const at = document.activeElement, names = at?.getAttribute('aria-labelledby')?.split(' ').map((id) => document.getElementById(id)?.textContent?.trim());
  return names?.join(' ') || at?.getAttribute('aria-label') || at?.closest('label')?.textContent?.trim() || at?.textContent?.trim();
};
/** goes down until this is at hand */
async function goTo(name: RegExp, way = DOWN) {
  for (let n = 0; n < 80; n++) {
    if (name.test(hand() ?? '')) return;
    await press(way);
  }
  throw new Error(`${name} is nowhere; at hand is ${hand()}`);
}

beforeEach(() => {
  localStorage.clear();
  held = [];
  Object.assign(navigator, { getGamepads: () => [null, { mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: held.includes(i) })) }] });
  look = doorPads();
});
afterEach(() => { delete (navigator as { getGamepads?: unknown }).getGamepads; });
const openAt = async (...screens: ('auth' | 'menu' | 'options' | 'credits' | 'create')[]) => {
  app().resetTo(screens[0]);
  for (const one of screens.slice(1)) app().push(one);
  await act(async () => { render(h(Door)); });
};

describe('a pad at the front door', () => {
  it('goes in as a guest, and begins a new tale: A alone leads on from page to page, out into the game', async () => {
    await openAt('auth');
    await goTo(/^Play as guest/);
    await press(A);
    expect([at(), app().guest]).toEqual(['menu', true]);
    await press(A);
    expect(hand()).toBe('Begin a new tale'); // (nothing was at hand: the first press only finds it)
    await press(A);
    expect(at()).toBe('create');
    await press(DOWN);
    expect(hand()).toBe('Next');
    await press(A, A, A);
    expect(hand()).toBe('Take up the road');
    await press(A);
    expect([at(), useGameStore.getState().character?.name]).toEqual(['game', 'Wanderer']);
  });

  it('reaches whatever can be picked on the way: a face, a color, a calling, a journey', async () => {
    await openAt('menu', 'create');
    for (const [tab, pick] of [[/^Looks/, /^Red Mustache/], [/^Colors/, /^Banner red/], [/^Calling/, /^Quarryman/], [/^Journey/, /^Hard/]] as const) {
      await goTo(tab, UP);
      await press(A);
      await goTo(pick);
      await press(A);
      expect(document.activeElement!.getAttribute('aria-pressed'), String(tab)).toBe('true');
    }
  });

  it('goes back by B and by Start, a page or a screen at a time, and from the menu nowhere', async () => {
    for (const back of [B, START]) {
      await openAt('menu', 'create');
      await press(DOWN, A);
      expect(screen.getByRole('tabpanel').getAttribute('aria-label')).toBe('Colors');
      await press(back);
      expect([at(), screen.getByRole('tabpanel').getAttribute('aria-label')]).toEqual(['create', 'Looks']);
      await press(back);
      expect(at()).toBe('menu');
      await press(back);
      expect(at()).toBe('menu');
      document.body.innerHTML = '';
    }
  });

  it('sets the options: a page, a slider, and another button for an action, with the button that is pressed for it', async () => {
    await openAt('menu', 'options');
    await goTo(/^Master|^All/);
    const slider = document.activeElement as HTMLInputElement, before = Number(slider.value);
    expect(slider.type).toBe('range');
    await press(before < Number(slider.max) ? RIGHT : 14);
    expect(Number(slider.value)).not.toBe(before);
    await goTo(/^Keys/, UP);
    await press(A);
    await goTo(/^Gamepad/);
    await press(A);
    const { later } = framesByHand();
    await goTo(/^Sprint/);
    held = [A];
    await act(async () => { look(); later(); later(); });
    expect(hand()).toContain('Press a button'); // (A is still down from bringing it about)
    held = [];
    await act(async () => { look(); later(); });
    held = [B];
    await act(async () => { look(); later(); });
    await act(async () => { look(); });
    expect([app().settings.gamepadButtons.sprint, at()]).toEqual([B, 'options']); // (and B did not go back as well)
    vi.unstubAllGlobals();
    app().resetGamepadButtons();
  });

  it('lets a key that waits for its like be: a pad has none', async () => {
    await openAt('menu', 'options');
    await goTo(/^Keys/);
    await press(A);
    const { later } = framesByHand();
    await goTo(/^Jump/);
    const was = hand();
    await press(A);
    expect(hand()).toContain('Press a key');
    held = [B];
    await act(async () => { look(); later(); });
    await act(async () => { look(); });
    expect([hand(), at()]).toEqual([was, 'options']);
    vi.unstubAllGlobals();
  });

  it('answers a question before a saved game makes room, beginning at its no', async () => {
    app().setUser(null);
    app().setGuest(true);
    begin({});
    const save = useGameStore.getState().toSave();
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ save, user: null })));
    app().setUser({ id: 'u', username: 'rowan' }, true);
    await openAt('menu');
    await goTo(/^Begin a new tale/);
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute('open', ''); };
    await press(A);
    expect(document.querySelector('dialog[open]')).toBeTruthy();
    (document.activeElement as HTMLElement).blur();
    await press(DOWN);
    expect(hand()).toBe('Keep it');
    await press(DOWN);
    expect(hand()).toBe('Begin anew');
    await press(B);
    expect([document.querySelector('dialog[open]'), at()]).toEqual([null, 'menu']);
    vi.unstubAllGlobals();
  });

  it('reads a page of words to its end before it goes round', async () => {
    await openAt('menu', 'credits');
    let top = 0;
    const page = document.querySelector('.ui-page')!;
    Object.defineProperties(page, { clientHeight: { value: 100 }, scrollTop: { get: () => top, set: (to: number) => { top = Math.min(130, Math.max(0, to)); } } });
    await press(DOWN);
    expect(document.activeElement!.getAttribute('aria-label')).toBe('Close');
    await press(DOWN);
    expect(top).toBe(75);
    await press(DOWN, UP, UP, UP);
    expect(top).toBe(0);
    await press(A);
    expect(at()).toBe('menu');
  });

  it('presses nothing with a button that is held as one comes there', async () => {
    await openAt('menu', 'options');
    look = doorPads(new Set([B]));
    held = [B];
    await act(async () => { look(); });
    expect(at()).toBe('options');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(at()).toBe('menu');
  });
});

describe('the pad in hand', () => {
  const pad = (mapping: string, pressed: number[] = [], axes = [0, 0, 0, 0]) => ({ mapping, axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i) })) });
  const among = (...pads: unknown[]) => { Object.assign(navigator, { getGamepads: () => pads }); return pads.indexOf(padInHand()); };

  it('is the one that was used last, wherever the browser lists it', () => {
    expect(among()).toBe(-1);
    expect(among(null, null)).toBe(-1);
    expect(among(pad('', [], [-1, -1]), pad('standard'))).toBe(1); // (pedals at rest)
    expect(among(pad('standard', [0]), null, pad('standard'))).toBe(0);
    expect(among(pad('standard'), null, pad('standard', [], [0.9, 0, 0, 0]))).toBe(2);
    expect(among(pad('standard'), null, pad('standard'))).toBe(2);
    expect(among(pad('standard'))).toBe(0); // (unplugged)
  });
});
