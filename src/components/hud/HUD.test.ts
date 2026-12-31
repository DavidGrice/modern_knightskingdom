// @vitest-environment happy-dom
// All that one sees over the world while one plays, together: which parts of it are there, and when. What each of them says and
// does has a test of its own; where each stands is looked at.
import '@/testing/page';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createElement as h } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { combatState, useEnemyStore } from '@/game/combat';
import { raidPlan, resetDirectors } from '@/game/directors/state';
import { marking } from '@/game/marking';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import { mountGround, unmountGround } from '@/game/ground';
import { useSubtitle } from '@/game/subtitles';
import { readCss } from '@/testing/css';
import { foe } from '@/testing/foes';
import { framesByHand } from '@/testing/frames';
import { plate } from '@/testing/ground';
import { begin, game } from '@/testing/session';
import { stringsIn } from '@/testing/strings';
import HUD from './HUD';

vi.mock('./Portrait', () => ({ default: ({ rests }: { rests: boolean }) => h('i', { className: rests ? 'rests' : 'moves' }) }));
vi.mock('./map/RoundMap', () => ({ default: ({ rests }: { rests: boolean }) => h('i', { className: rests ? 'rests' : 'moves' }) }));
vi.mock('@/skins/Dressed', () => ({ useSkin: () => ({ reticle: { ring: 'M0-9v18', dot: 'M-1 0h2' } }) }));

/** a window of each fold, in pixels (a rem has 16 on the page of a test) */
const WINDOWS = { wide: [1600, 900], close: [1280, 720], low: [750, 340], tall: [390, 664] } as const;
type Fold = keyof typeof WINDOWS;
const sized = ([innerWidth, innerHeight]: readonly [number, number]) => act(() => {
  Object.assign(window, { innerWidth, innerHeight });
  window.dispatchEvent(new Event('resize'));
});

/** the parts, each by where one finds it on the page */
const PARTS = {
  you: '.hud-you:not(.gone) .ui-person', goods: '.ui-goods', doors: '.hud-doors', map: '.hud-map:not(.gone)', aim: '.ui-reticle', prompt: '.hud-prompt > .ui-chip',
  aside: '.hud-quiet > .ui-chip', gear: '.ui-belt', said: '.ui-said', event: '.ui-banner', task: '.hud-task', status: '.hud-status > .ui-chip', notices: '.ui-notice',
};
const there = () => Object.entries(PARTS).filter(([, at]) => document.querySelector(at)).map(([name]) => name).join(' ');
const status = () => document.querySelector('.hud-status')!.textContent;
/** whether the pictures in it rest, the player's and the map: all of them, or none (null: some) */
const rest = () => { const all = [...document.querySelectorAll('.ui-portrait .rests, .ui-portrait .moves, .hud-map > i')].map((it) => it.className); return new Set(all).size === 1 && all.length === 2 ? all[0] === 'rests' : null; };

framesByHand();
const settings = useAppStore.getState().settings;
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  // (so much goes on that every part has something to show)
  begin({ prompt: { words: 'Chop the tree', key: 'E', held: true, aside: false }, notifications: [{ id: 1, text: 'The gate is up.' }] });
  useAppStore.setState({ settings: { ...settings, inputMode: 'keyboard', showFps: true } });
  Object.assign(raidPlan, { incoming: 24, sides: [0] });
  useSubtitle.setState({ line: { speaker: 'King Leo', text: 'Well met!' } });
  sized(WINDOWS.wide);
});
afterEach(() => {
  resetDirectors();
  useSubtitle.setState({ line: null });
});

const PLAYING = 'you goods map aim prompt gear said event task status notices', BUILDING = 'goods said event status notices';

describe('what is there while one plays', () => {
  it.each<[Fold, number]>([['wide', 0.972], ['close', 0.725], ['low', 0.5], ['tall', 0.5]])('is all of it, in a window of any size: %s, %d times as large', (fold, large) => {
    sized(WINDOWS[fold]);
    render(h(HUD));
    expect(there()).toBe(PLAYING);
    const layers = [...document.querySelectorAll<HTMLElement>('.hud-layer')], small = fold === 'low' || fold === 'tall';
    expect(layers.map((layer) => [layer.dataset.fold, layer.dataset.view, layer.classList.contains('small')])).toEqual(Array(4).fill([fold, 'field', small]));
    expect(layers.map((layer) => Number(layer.style.getPropertyValue('--shrink')))).toEqual(Array(4).fill(expect.closeTo(large, 3)));
    // (where there is little room the upper part is one grid, the player and the news in it together)
    expect([!!document.querySelector('.hud-field > .hud-you'), !!document.querySelector('.hud-news > .hud-you')]).toEqual([!small, small]);
  });

  it('says less in a small window', () => {
    render(h(HUD));
    const words = () => ['.who > span', '.hud-gear > .ui-over', '.hud-task h3'].map((at) => !!document.querySelector(at));
    expect(words()).toEqual([true, true, true]);
    sized(WINDOWS.tall);
    expect(words()).toEqual([false, false, false]);
  });

  it('tells out of the middle of the view what can be done all the while', () => {
    render(h(HUD));
    act(() => useGameStore.setState({ prompt: { words: 'Get off the horse', key: 'E', held: false, aside: true } }));
    expect(there()).toBe(PLAYING.replace('prompt', 'aside'));
  });

  it('has what there is to do, how matters stand and what has happened one under the other, and says why the game is not saved', () => {
    render(h(HUD, { saveProblem: 'the server answered 500' }));
    expect([...document.querySelector('.hud-side')!.children].map((part) => part.classList[part.classList.length - 1])).toEqual(['hud-task', 'hud-status', 'hud-notices']);
    expect(status()).toContain('Not saved: the server answered 500');
  });
});

describe('what gives way', () => {
  it.each<[Fold, string]>([
    ['wide', 'you goods map said event status notices'], ['close', 'goods said event status notices'], ['low', 'said event notices'], ['tall', 'said event notices'],
  ])('to an open window, in a window of this size: %s', (fold, parts) => {
    sized(WINDOWS[fold]);
    render(h(HUD));
    act(() => game().setPanel('inventory'));
    expect([there(), rest()]).toEqual([parts, !parts.includes('you')]); // (pictures that nobody sees)
    act(() => game().setPanel('none'));
    expect([there(), rest()]).toEqual([PLAYING, false]);
  });

  it('to the large map, which has all the room there is: all but the news, also in a wide window', () => {
    render(h(HUD));
    act(() => game().setPanel('map'));
    expect([there(), rest()]).toEqual(['said event notices', true]);
  });

  it.each<[Fold, boolean]>([['wide', true], ['close', true], ['low', false], ['tall', false]])('to the land seen from above: %s', (fold, day) => {
    sized(WINDOWS[fold]);
    render(h(HUD));
    act(() => useGameStore.setState({ buildMode: true }));
    expect(there()).toBe(day ? BUILDING : BUILDING.replace('goods ', '')); // (the list tells what one has enough for)
    expect(document.querySelector<HTMLElement>('.hud-tidings')!.dataset.view).toBe('above');
    expect(rest()).toBe(true);
    expect(status()!.includes('Day 1, ')).toBe(day); // (the map that says it is not there; in a small window there is no room)
  });

  it('to a pause and to a picture that is taken: all of it, and what is left tells how one leaves it', () => {
    render(h(HUD));
    const gone = () => [document.querySelector('.hud-all')!.classList.contains('away'), rest()];
    expect(gone()).toEqual([false, false]);
    act(() => game().setPaused(true));
    expect(gone()).toEqual([true, true]);
    expect(document.querySelector('.hud-photo')).toBeNull();
    act(() => useGameStore.setState({ paused: false, photoMode: true }));
    expect(gone()).toEqual([true, true]);
    const hint = document.querySelector('.hud-photo')!;
    expect([hint.closest('.hud-all'), hint.querySelector('kbd')!.textContent]).toEqual([null, 'P']);
    act(() => useGameStore.setState({ photoMode: false }));
    expect([...gone(), document.querySelector('.hud-photo')]).toEqual([false, false, null]);
  });
});

describe('whoever plays with their fingers', () => {
  beforeEach(() => { useAppStore.setState({ settings: { ...settings, inputMode: 'touch' } }); });
  const press = (name: string, pressed = false) => fireEvent.click(screen.getByRole('button', { name, pressed }));

  it('has a few things to press where others have a key, and none behind a window', () => {
    render(h(HUD));
    expect(there()).toContain('doors');
    press('Satchel');
    expect(game().panel).toBe('inventory');
    expect(there()).not.toContain('doors');
    act(() => game().setPanel('none'));
    press('Build');
    expect(game().buildMode).toBe(true);
    expect(screen.queryByRole('button', { name: 'Satchel' })).toBeNull();
    press('Build', true); // (their only way out of it)
    expect(game().buildMode).toBe(false);
    act(() => useGameStore.setState({ destination: 'template-01' })); // (not theirs to build on)
    expect(screen.queryByRole('button', { name: 'Build' })).toBeNull();
    press('Rest a while');
    expect(game().paused).toBe(true);
  });

  it('opens the large map by a finger on the small one, and has none to press behind a window, nor has whoever plays with keys', () => {
    render(h(HUD));
    fireEvent.click(screen.getByRole('button', { name: 'Map' }));
    expect(game().panel).toBe('map');
    act(() => game().setPanel('inventory'));
    expect(screen.queryByRole('button', { name: 'Map' })).toBeNull();
    act(() => { game().setPanel('none'); useAppStore.setState({ settings: { ...settings, inputMode: 'keyboard' } }); });
    expect(screen.queryByRole('button', { name: 'Map' })).toBeNull();
  });

  it('has one more to mark enemies with, as long as there are any to be marked where they are', () => {
    render(h(HUD));
    const button = () => screen.queryByRole('button', { name: 'Mark enemies' });
    expect(button()).toBeNull();
    act(() => { foe(0, -300, 'bandit', 'template-01'); foe(0, -300, 'storm'); });
    expect(button()).toBeNull();
    act(() => { foe(0, -300); });
    // (it does not wait for the finger to be lifted)
    fireEvent.pointerDown(button()!, { pointerType: 'touch' });
    expect(marking.asked).toBe(true);
    marking.asked = false;
    for (const [changes, there] of [[{ buildMode: true }, false], [{ buildMode: false, interior: 'keep' }, false], [{ interior: null }, true]] as const) {
      act(() => useGameStore.setState(changes));
      expect([changes, !!button()]).toEqual([changes, there]);
    }
    act(() => useEnemyStore.getState().clear());
  });

  it('has them on a large tablet too, all of it as in a small window, and takes in hand what they touch', () => {
    act(() => useGameStore.setState({ inventory: { sword: 1, crossbow: 1 } }));
    render(h(HUD));
    expect([...document.querySelectorAll<HTMLElement>('.hud-layer')].map(({ dataset: { fold, touch } }) => [fold, touch])).toEqual(Array(4).fill(['low', 'true']));
    const belt = () => [...document.querySelectorAll('.ui-belt .ui-slot')].map((slot) => slot.tagName);
    expect(belt()).toEqual(['BUTTON', 'BUTTON']);
    // (in a fight the other thumb is on the stick, and of two fingers a browser makes no click)
    expect(combatState.weapon).toBe('melee');
    fireEvent.pointerDown(screen.getByRole('button', { name: /^Crossbow/ }), { pointerType: 'touch' });
    expect(combatState.weapon).toBe('ranged');
    act(() => useAppStore.setState({ settings: { ...settings, inputMode: 'keyboard' } }));
    expect(belt()).toEqual(['DIV', 'DIV']);
    expect(there()).not.toContain('doors');
  });

  it('has all of it over the surface they look round with, which is as large as the window', () => {
    mountGround('template-01', plate(0, 4, 0, 50));
    act(() => useGameStore.setState({ destination: 'template-01', inventory: { sword: 1, crossbow: 1 } }));
    render(h(HUD));
    const deep = readCss(join(import.meta.dirname, 'hud.css')).flatMap(({ selectors, says }) => says.flatMap(([what, value]) => (what === 'z-index' ? [{ at: selectors.join(), value: Number(value) }] : [])));
    const front = (box: Element) => deep.find(({ at }) => box.matches(at))!.value;
    const pressed = [...document.querySelectorAll('button, [role="button"]')], surface = Object.assign(document.createElement('div'), { className: 'hud touch-controls' });
    const names = pressed.map((thing) => thing.getAttribute('aria-label') ?? thing.textContent);
    expect(names).toEqual(['Map', expect.stringMatching(/^Claim /), 'Knight Sword', 'Crossbow, 0', 'Satchel', 'Rest a while', expect.stringMatching(/^First Steps: /)]);
    pressed.forEach((thing, i) => expect(front(thing.closest('.hud-layer')!), `${names[i]}`).toBeGreaterThan(front(surface)));
    unmountGround();
  });
});

describe('the stylesheet', () => {
  it('has a place for every part, and none for what is not there', () => {
    const named = (texts: string[]) => new Set(texts.flatMap((text) => text.match(/(?<![\w-])hud-[a-z-]+/g) ?? []));
    const files = readdirSync(import.meta.dirname).filter((file) => file.endsWith('.tsx')).map((file) => join(import.meta.dirname, file));
    const placed = named(readCss(join(import.meta.dirname, 'hud.css')).flatMap(({ selectors }) => selectors));
    expect([...named(files.flatMap((file) => stringsIn(file).map(({ text }) => text)))].sort()).toEqual([...placed].sort());
  });
});
