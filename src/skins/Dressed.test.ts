// @vitest-environment happy-dom
// How the chosen style is put on: nothing is shown undressed, one is not taken off before the next is there, and one that
// does not come is not put on.
import '@/testing/page';
import { act, render, screen } from '@testing-library/react';
import { Component, createElement as h, type ReactNode } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import { useAppStore } from '@/game/store/appStore';
import Dressed, { useSkin } from './Dressed';
import { SKINS, type SkinId } from './rows';
import type { Skin } from './skin';
import { useTrial } from './worn';

/** the styles that have been asked for, each to come or to be lost when the test says so */
const { asked } = vi.hoisted(() => ({ asked: new Map<string, { come: (skin: unknown) => void; lose: (e: Error) => void }>() }));
vi.mock('./load', () => ({ loadSkin: (id: string) => new Promise((come, lose) => { asked.set(id, { come, lose }); }) }));

const page = document.documentElement;
const set = (settings: Parameters<ReturnType<typeof useAppStore.getState>['updateSettings']>[0]) => act(() => { useAppStore.getState().updateSettings(settings); });
const wear = (id: SkinId) => set({ uiTheme: id });
const come = (id: SkinId, more: Partial<Skin> = {}) => act(async () => { asked.get(id)!.come({ faces: [id], ...more }); });
const Said = () => h('p', null, `in ${useSkin().faces[0]}`);

beforeEach(() => {
  asked.clear();
  delete page.dataset.skin;
  document.head.innerHTML = '<meta name="theme-color" content="#000000">';
  useTrial.setState({ skin: null });
  wear('glass');
});

it('shows a plaque until the first style is there, and then the game in it', async () => {
  render(h(Dressed, null, h(Said)));
  expect(screen.getByRole('status').textContent).toBe('Saddling up');
  expect(screen.queryByText(/^in/)).toBeNull();
  await come('glass');
  expect(screen.getByText('in glass')).toBeTruthy();
  expect(screen.queryByRole('status')).toBeNull();
  expect(page.dataset.skin).toBe('glass');
  expect(document.querySelector('meta')!.content).toBe(SKINS.find(({ id }) => id === 'glass')!.ground);
});

it('keeps the old one on until the new one has come, and passes over one that is no longer wanted', async () => {
  render(h(Dressed, null, h(Said)));
  await come('glass');
  wear('metal');
  wear('leather');
  expect(screen.getByText('in glass')).toBeTruthy();
  expect(page.dataset.skin).toBe('glass');
  await come('leather');
  expect(screen.getByText('in leather')).toBeTruthy();
  await come('metal'); // (late)
  expect(screen.getByText('in leather')).toBeTruthy();
  expect(page.dataset.skin).toBe('leather');
});

it('stays in the old one if the new one does not come', async () => {
  render(h(Dressed, null, h(Said)));
  await come('glass');
  wear('chrome');
  await act(async () => { asked.get('chrome')!.lose(new Error('lost on the way')); });
  expect(screen.getByText('in glass')).toBeTruthy();
  expect(page.dataset.skin).toBe('glass');
});

it('says so if there is none to put on at all', async () => {
  class Boundary extends Component<{ children: ReactNode }> {
    override state = { said: '' };
    static getDerivedStateFromError = (e: Error) => ({ said: e.message });
    override render() { return this.state.said || this.props.children; }
  }
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
  const { container } = render(h(Boundary, null, h(Dressed, null, h(Said))));
  await act(async () => { asked.get('glass')!.lose(new Error('lost on the way')); });
  expect(container.textContent).toBe('lost on the way');
  quiet.mockRestore();
});

it('puts on the one that is on trial before the one that is chosen', async () => {
  useTrial.setState({ skin: 'vellum' });
  render(h(Dressed, null, h(Said)));
  expect([...asked.keys()]).toEqual(['vellum']);
  await come('vellum');
  expect(screen.getByText('in vellum')).toBeTruthy();
  act(() => useTrial.setState({ skin: null }));
  await come('glass');
  expect(screen.getByText('in glass')).toBeTruthy();
});

it('has the words as large and as strong as they are set, from the first moment on', () => {
  const says = () => [page.style.getPropertyValue('--ui-size'), page.dataset.contrast];
  set({ wordSize: 1.25, strongContrast: true });
  render(h(Dressed, null, h(Said))); // (there is no style yet)
  expect(says()).toEqual(['1.25', 'more']);
  set({ wordSize: 1 });
  expect(says()).toEqual(['1', 'more']);
  set({ strongContrast: false });
  expect(says()).toEqual(['1', undefined]);
});

it('lays out the dyes of a style whose marks ask for them by name', async () => {
  const { container } = render(h(Dressed, null, h(Said)));
  await come('glass', { dyes: { steel: ['#111111', '#222222', '#333333'] } as never });
  const stops = [...container.querySelectorAll('#dye-steel stop')].map((stop) => [stop.getAttribute('offset'), stop.getAttribute('stop-color')]);
  expect(stops).toEqual([['0', '#fff'], ['0.3', '#111111'], ['0.62', '#222222'], ['1', '#333333']]);
});
