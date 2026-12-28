// @vitest-environment happy-dom
// The app from screen to screen: which of them stand at the front door, and what each puts up there. The door itself stays
// while one goes through them, so that neither the cover is painted nor the knight made anew.
import '@/testing/page';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createElement as h, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { currentScreen, useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import type { ScreenName } from '@/game/types';
import { audio } from '@/lib/audio';
import App from './App';

vi.mock('@/skins/Dressed', () => ({ default: ({ children }: { children: ReactNode }) => children, useSkin: () => ({ light: {} }) }));
vi.mock('./door/Cover', () => ({ default: () => null }));
vi.mock('./door/Hero', () => ({ default: () => null }));
vi.mock('./stacks/GameScreen', () => ({ default: () => h('h1', null, 'The world') }));
vi.mock('@/lib/minifig', async (original) => ({ ...(await original<object>()), loadPalette: async () => ({}) }));
vi.mock('@/lib/minifigRig', async (original) => ({ ...(await original<object>()), preloadClip: () => {} }));

const app = () => useAppStore.getState();
const heading = () => screen.getAllByRole('heading', { level: 1 }).at(-1)!.textContent;

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.spyOn(audio, 'preload').mockImplementation(async () => {});
  useGameStore.getState().newGame({ name: 'Rowan', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 });
  app().resetTo('auth');
});

describe('the app', () => {
  it('has a screen for every name there is, all but the world itself before one and the same door', () => {
    const { container } = render(h(App));
    const door = container.querySelector('.door')!;
    const puts = (['auth', 'menu', 'options', 'credits', 'help', 'stats', 'create'] satisfies ScreenName[]).map((name) => {
      act(() => { app().push(name); });
      expect(container.querySelector('.door'), name).toBe(door);
      return [name, container.querySelector<HTMLElement>('.door')!.dataset.stands, heading()];
    });
    expect(puts).toEqual([
      ['auth', 'menu', 'Knights\' Kingdom'], ['menu', 'menu', 'Knights\' Kingdom'], ['options', 'window', 'Options'], ['credits', 'window', 'Credits'],
      ['help', 'window', 'How to play'], ['stats', 'window', 'Your deeds'], ['create', 'stage', 'Your knight'],
    ]);
    act(() => { app().push('game'); });
    expect([container.querySelector('.door'), heading()]).toEqual([null, 'The world']);
  });

  it('goes to the menu if one is still signed in, and stays at the gates if not', async () => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ user: { username: 'rowan' }, hasSave: true })));
    const { unmount } = render(h(App));
    await waitFor(() => { expect(currentScreen(app())).toBe('menu'); });
    expect(app().user).toEqual({ username: 'rowan' });
    unmount();
    act(() => { app().resetTo('auth'); });
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ user: null })));
    render(h(App));
    await act(async () => {});
    expect(currentScreen(app())).toBe('auth');
  });

  it('is as loud as it has been set to be, from the first click on', () => {
    const loud = vi.spyOn(audio, 'setVolumes');
    render(h(App));
    act(() => { app().updateSettings({ masterVolume: .3, sfxVolume: .4, musicVolume: .5, muteBarks: true }); });
    expect(loud).toHaveBeenLastCalledWith(.3, .4, .5);
    expect(audio.barksMuted).toBe(true);
    expect(audio.preload).not.toHaveBeenCalled(); // (no browser plays anything before)
    fireEvent.pointerDown(window);
    fireEvent.keyDown(window, { code: 'KeyW' });
    expect(audio.preload).toHaveBeenCalledTimes(1);
  });
});
