// @vitest-environment happy-dom
// What stands under the fingers, in each of the three layouts: which buttons there are, what a finger on one holds, that nothing
// stays held once the controls are gone, and that none of it lies on anything else on any phone.
import '@/testing/page';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { createElement as h } from 'react';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useEnemyStore } from '@/game/combat';
import { found } from '@/game/interaction/found';
import { playerState } from '@/game/playerState';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import { TOUCH_LAYOUTS, touchLabel, type TouchLayout } from '@/game/touch/layouts';
import { letGoOf, resetTouchState, touchState } from '@/game/touchInput';
import { readCss } from '@/testing/css';
import { foe } from '@/testing/foes';
import { framesByHand } from '@/testing/frames';
import { begin, game } from '@/testing/session';
import Prompt from './Prompt';
import TouchControls from './TouchControls';

vi.mock('@/skins/Dressed', () => ({ useSkin: () => ({ reticle: { ring: 'M0-9v18', dot: 'M-1 0h2' } }) }));

const { later } = framesByHand(), settings = useAppStore.getState().settings;
const lay = (touchLayout: TouchLayout) => act(() => useAppStore.setState({ settings: { ...settings, inputMode: 'touch', touchLayout } }));
const buttons = () => [...document.querySelectorAll('.ui-knob')].map((knob) => knob.textContent);
const surface = () => document.querySelector('.touch-controls')!;
const finger = (what: 'pointerDown' | 'pointerMove' | 'pointerUp' | 'pointerCancel', on: Element, pointerId: number, clientX = 0, clientY = 0) => fireEvent[what](on, { pointerId, clientX, clientY, pointerType: 'touch' });

beforeEach(() => {
  begin();
  vi.stubGlobal('innerWidth', 390);
  vi.stubGlobal('innerHeight', 664);
  Object.assign(playerState, { x: 10, y: 0, z: 60, groundY: 0 });
  found.target = null;
  resetTouchState();
});
afterEach(() => {
  act(() => useEnemyStore.getState().clear());
  useAppStore.setState({ settings });
});

describe('the buttons', () => {
  it('are those of the layout that is chosen, and called what the game calls them', () => {
    lay('one');
    render(h(TouchControls));
    expect([buttons(), !!document.querySelector('.ui-stick')]).toEqual([['Jump', 'Guard', 'Act'], true]);
    lay('two');
    expect([buttons(), !!document.querySelector('.ui-stick')]).toEqual([['Roll', 'Jump', 'Guard', 'Act', 'Strike'], true]);
    for (const action of ['interact', 'attack', 'block', 'jump', 'dodge']) expect(buttons()).toContain(touchLabel(action, 'two'));
    lay('tap');
    expect([buttons(), !!document.querySelector('.ui-stick')]).toEqual([[], false]);
  });

  it('of whoever goes by tapping: the guard while a foe is near, and the stick and the large button where no way is known', () => {
    lay('tap');
    render(h(TouchControls));
    act(() => { foe(12, 60); });
    later(300);
    expect(buttons()).toEqual(['Guard']);
    act(() => useGameStore.setState({ interior: 'keep' }));
    later(300);
    expect([buttons(), !!document.querySelector('.ui-stick')]).toEqual([['Jump', 'Guard', 'Act'], true]);
  });

  it('have on the large one what it does just now', () => {
    lay('one');
    render(h(TouchControls));
    expect(screen.getByRole('button', { name: 'Act: Strike' })).toBeTruthy();
    found.target = { id: 'oak', kind: 'tree', duration: 1, actionable: true, label: 'Chop the tree' };
    later(200);
    expect(screen.getByRole('button', { name: 'Act: Chop the tree' })).toBeTruthy();
  });
});

describe('a finger', () => {
  it('holds a button wherever it goes, turns the view with it, and lights it meanwhile', () => {
    lay('two');
    render(h(TouchControls));
    const strike = screen.getByRole('button', { name: 'Strike' });
    finger('pointerDown', strike.querySelector('svg')!, 1, 340, 600);
    expect([touchState.attack, strike.classList.contains('on')]).toEqual([true, true]);
    finger('pointerMove', surface(), 1, 200, 300);
    expect([touchState.attack, touchState.lookDX, touchState.lookDY]).toEqual([true, -140, -300]);
    finger('pointerUp', surface(), 1, 200, 300);
    letGoOf();
    letGoOf();
    expect([touchState.attack, strike.classList.contains('on')]).toEqual([false, false]);
  });

  it('low at the left has the stick, which lies where it came down', () => {
    lay('one');
    render(h(TouchControls));
    const ring = document.querySelector<HTMLElement>('.ui-stick')!;
    ring.getBoundingClientRect = () => ({ left: 20, top: 480, width: 100, height: 100 }) as DOMRect;
    finger('pointerDown', surface(), 1, 100, 400);
    finger('pointerMove', surface(), 1, 100, 357);
    expect([touchState.moveX, touchState.moveY, ring.style.transform]).toEqual([0, -1, 'translate(30px, -130px)']);
    finger('pointerDown', surface(), 2, 100, 100); // (up there one reads, and looks round)
    finger('pointerMove', surface(), 2, 130, 100);
    expect(touchState.lookDX).toBe(30);
    finger('pointerUp', surface(), 1);
    expect([touchState.moveY, ring.style.transform]).toEqual([0, '']);
  });

  it('that the browser takes away, or that the controls are taken from, holds nothing any more', () => {
    lay('two');
    render(h(TouchControls));
    const guard = () => screen.getByRole('button', { name: 'Guard' });
    finger('pointerDown', guard(), 1, 200, 600);
    finger('pointerCancel', surface(), 1);
    letGoOf();
    letGoOf();
    expect([touchState.block, touchState.tap]).toEqual([false, null]);
    for (const away of [() => game().setPanel('inventory'), () => game().setPaused(true), () => useGameStore.setState({ buildMode: true }), () => useGameStore.setState({ photoMode: true })]) {
      finger('pointerDown', guard(), 1, 200, 600);
      finger('pointerDown', surface(), 2, 60, 600);
      finger('pointerMove', surface(), 2, 60, 500);
      expect([touchState.block, touchState.moveY]).toEqual([true, expect.closeTo(-1)]);
      act(away);
      expect([touchState.block, touchState.moveY, document.querySelector('.touch-controls')]).toEqual([false, 0, null]);
      act(() => useGameStore.setState({ panel: 'none', paused: false, buildMode: false, photoMode: false }));
    }
    finger('pointerDown', guard(), 1, 200, 600);
    lay('one');
    expect(touchState.block).toBe(false);
    finger('pointerDown', guard(), 1, 200, 600);
    fireEvent(window, new Event('blur'));
    expect(touchState.guard).toBe(false);
  });
});

describe('the words that say what can be done', () => {
  const tell = (told: object) => act(() => useGameStore.setState({ prompt: { words: 'Return home', key: 'Act', held: false, aside: true, ...told } }));
  const pressed = () => document.querySelector('button.ui-chip');

  it('are pressed themselves, where the large button is not for them', () => {
    lay('one');
    render(h('div', null, h(Prompt, { touch: true }), h(Prompt, { touch: true, aside: true })));
    tell({});
    expect(pressed()!.textContent).toBe('Return home'); // (it is no matter for Act)
    finger('pointerDown', pressed()!, 1);
    expect(touchState.prompt).toBe(true);
    finger('pointerUp', pressed()!, 1);
    letGoOf();
    letGoOf();
    expect(touchState.prompt).toBe(false);
    tell({ aside: false, words: 'Chop the tree', held: true });
    expect(pressed()).toBeNull();
    lay('tap');
    expect(pressed()!.textContent).toBe('HoldChop the tree');
    act(() => useAppStore.setState({ settings: { ...settings, inputMode: 'keyboard', touchLayout: 'one' } })); // (a laptop with a screen to touch)
    tell({ key: 'E' });
    expect(pressed()!.textContent).toBe('EReturn home');
    lay('tap');
    tell({ aside: false, key: null, words: 'You need a pickaxe' });
    expect(pressed()).toBeNull();
  });

  it('are let go of when they go from under the finger', () => {
    lay('one');
    render(h(Prompt, { touch: true, aside: true }));
    tell({});
    finger('pointerDown', pressed()!, 1);
    act(() => useGameStore.setState({ prompt: null }));
    letGoOf();
    letGoOf();
    expect(touchState.prompt).toBe(false);
  });
});

/** what stands in the stylesheet under a selector */
const RULES = readCss(join(import.meta.dirname, 'hud.css'));
const said = (part: string, what: string) => RULES.filter(({ selectors, within }) => selectors.includes(part) && within.every((one) => !one.includes('orientation'))).flatMap(({ says }) => says).findLast(([name]) => name === what)?.[1];
const px = (value: string, vmin: number) => { const [, least, share, most] = value.match(/^clamp\((\d+)px, ([\d.]+)vmin, (\d+)px\)$/)!; return Math.min(Number(most), Math.max(Number(least), (Number(share) * vmin) / 100)); };

describe('on every phone', () => {
  it.each([[390, 664], [360, 640], [780, 310], [750, 340], [667, 331]])('%d by %d: each is as large as a fingertip, and the stick and the buttons lie clear of each other', (width, height) => {
    const vmin = Math.min(width, height), [stick, small, large, gap] = ['--stick', '--knob-s', '--knob-l', '--knob-gap'].map((name) => px(said('.touch-controls', name)!, vmin));
    expect([small >= 44, large >= 44, gap >= 8]).toEqual([true, true, true]);
    expect(26 + stick + small + 2 * large + 2 * gap + 22, 'the row of them').toBeLessThan(width);
    expect(TOUCH_LAYOUTS).toHaveLength(3);
  });
});
