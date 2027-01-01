// @vitest-environment happy-dom
// What is opened out of the game (the options, one's deeds, the help) lies over it: the world stays as it is under them, rests
// for as long, and goes on from there. (The world itself is a stand-in here, which tells how often it was made.)
import '@/testing/page';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { createElement as h, useEffect, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const world = vi.hoisted(() => ({ made: 0, gone: 0, frameloop: '' }));
vi.mock('@/skins/Dressed', () => ({ default: ({ children }: { children: ReactNode }) => children, useSkin: () => ({ light: {} }) }));
vi.mock('./door/Cover', () => ({ default: () => null }));
vi.mock('./door/Hero', () => ({ default: () => null }));
vi.mock('./world/GameWorld', () => ({
  default: function World() {
    useEffect(() => { world.made++; return () => { world.gone++; }; }, []);
    return h('button', null, 'The world');
  },
}));
vi.mock('@react-three/fiber', async (original) => ({
  ...(await original<object>()), useFrame: () => {},
  Canvas: ({ frameloop, children }: { frameloop: string; children: ReactNode }) => { world.frameloop = frameloop; return children; },
}));
for (const part of ['HUD', 'TouchControls', 'Panels', 'build/BuildView', 'PerfOverlay']) vi.doMock(`./hud/${part}`, () => ({ default: () => null }));
vi.mock('@/ai/debug/AIDebugOverlay', () => ({ default: () => null }));
vi.mock('@/game/preload', () => ({ preloadCommonAssets: () => {} }));

import { stopSessionFlush } from '@/game/sessionFlush';
import { currentScreen, useAppStore } from '@/game/store/appStore';
import { begin, game } from '@/testing/session';
import { audio } from '@/lib/audio';

const app = () => useAppStore.getState();
const press = (code: string) => act(() => { fireEvent.keyDown(window, { code }); fireEvent.keyUp(window, { code }); });
const button = (name: string) => screen.queryByRole('button', { name });
const resting = () => ({ paused: game().paused, frames: world.frameloop, silent: vi.mocked(audio.hold).mock.lastCall![0] });
const REST = { paused: true, frames: 'demand', silent: true }, PLAY = { paused: false, frames: 'always', silent: false };

beforeEach(async () => {
  Object.assign(world, { made: 0, gone: 0 });
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.spyOn(audio, 'preload').mockImplementation(async () => {});
  vi.spyOn(audio, 'hold').mockImplementation(() => {});
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  begin();
  app().setGuest(true);
  app().resetTo('game');
  const { default: App } = await import('./App');
  await act(async () => { render(h(App)); });
});
afterEach(() => { vi.useRealTimers(); stopSessionFlush(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it('time played is counted while the game is on and to be seen, and not while it rests or its tab is hidden', () => {
  let hidden = false;
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden);
  const played = () => { const was = game().stats.playtimeSec; act(() => { vi.advanceTimersByTime(60_000); }); return game().stats.playtimeSec - was; };
  expect(played()).toBe(60);
  hidden = true;
  expect(played()).toBe(0);
  hidden = false;
  expect(played()).toBe(60);
  press(app().settings.keybinds.help);
  expect(played()).toBe(0);
});

describe('a screen opened out of the game', () => {
  it.each([['Options', 'options'], ['Your deeds', 'stats'], ['How to play', 'help']])('%s, from the pause: the same world is there after it, still at rest', (name, to) => {
    expect(resting()).toEqual(PLAY);
    press('Escape');
    fireEvent.click(button(name)!);
    expect([currentScreen(app()), resting()]).toEqual([to, REST]);
    // nothing of the game can be seen, reached or heard read out, and the pause's own card is away
    expect([button('The world'), button('Resume')]).toEqual([null, null]);
    expect(screen.getByText('The world').closest('[inert]')).not.toBeNull();

    press('Escape'); // (which is the other screen's, and not the game's as well)
    expect([currentScreen(app()), resting()]).toEqual(['game', REST]);
    expect(button('The world')!.closest('[inert]')).toBeNull();
    expect(document.activeElement!.textContent).toBe('Resume');
    press('Escape');
    expect(resting()).toEqual(PLAY);
    expect([world.made, world.gone]).toEqual([1, 0]);
  });

  it("the help, by its own key in the middle of the game: the world rests under it, and one is back in play after", () => {
    press(app().settings.keybinds.help);
    expect([currentScreen(app()), resting()]).toEqual(['help', REST]);
    press(app().settings.keybinds.inventory); // (no order to a game that one does not see)
    press('Escape');
    expect([currentScreen(app()), resting(), game().panel, world.made]).toEqual(['game', PLAY, 'none', 1]);
  });

  it('leaves nothing of the game behind once one goes to the menu', () => {
    press('Escape');
    act(() => { app().resetTo('menu'); });
    expect([world.gone, button('Resume'), button('Options') !== null]).toEqual([1, null, true]);
  });
});
