// @vitest-environment happy-dom
// Which style is worn: one is chosen as it is picked, or only on trial, as the address has it; of several the last one picked
// stays; and one that does not come leaves everything as it was.
import '@/testing/page';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { useAppStore } from '@/game/store/appStore';
import { useTrial, useWorn, wear } from './worn';

/** the styles that have been asked for, each to come or to be lost when the test says so */
const { asked } = vi.hoisted(() => ({ asked: new Map<string, { come: () => void; lose: () => void }>() }));
vi.mock('./load', () => ({
  loadSkin: (id: string) => new Promise<void>((come, lose) => { asked.set(id, { come, lose: () => lose(new Error('lost on the way')) }); }),
}));

const chosen = () => useAppStore.getState().settings.uiTheme;
const come = (id: string) => act(async () => { asked.get(id)!.come(); });
/** what is worn, for as long as the test looks at it */
const looking = () => { const { result } = renderHook(useWorn); return () => result.current; };

beforeEach(() => {
  asked.clear();
  useTrial.setState({ skin: null });
  useAppStore.getState().updateSettings({ uiTheme: 'glass' });
});

it('one is chosen, and kept, as soon as it is there and no sooner', async () => {
  const worn = looking(), done = wear('metal');
  expect([worn(), chosen()]).toEqual(['glass', 'glass']);
  await come('metal');
  expect(await done).toBe(true);
  expect([worn(), chosen()]).toEqual(['metal', 'metal']);
  expect(JSON.parse(localStorage.getItem('kk_settings')!).uiTheme).toBe('metal');
});

it('one on trial is worn, but not chosen, until one is picked', async () => {
  const worn = looking();
  act(() => useTrial.setState({ skin: 'vellum' }));
  expect([worn(), chosen()]).toEqual(['vellum', 'glass']);
  void wear('glass'); // (the one that has been chosen all the while)
  await come('glass');
  expect([worn(), chosen()]).toEqual(['glass', 'glass']);
});

it('of several the one that was picked last is worn, in whatever order they come', async () => {
  const worn = looking(), first = wear('metal'), last = wear('rose');
  await come('rose');
  await come('metal');
  expect([await first, await last]).toEqual([true, true]); // (both are there)
  expect([worn(), chosen()]).toEqual(['rose', 'rose']);
});

it('one that cannot be fetched leaves on what was worn, and says so', async () => {
  const worn = looking(), done = wear('leather');
  await act(async () => { asked.get('leather')!.lose(); });
  expect(await done).toBe(false);
  expect([worn(), chosen()]).toEqual(['glass', 'glass']);
});

it('one that the address names is on trial from the start', async () => {
  const begun = async (search: string) => {
    vi.resetModules();
    history.replaceState(null, '', `/${search}`);
    return (await import('./worn')).useTrial.getState().skin;
  };
  expect(await begun('?style=vellum')).toBe('vellum');
  expect(await begun('?style=metal&pointerlock=virtual')).toBe('metal');
  expect(await begun('?style=heraldic')).toBeNull();
  expect(await begun('')).toBeNull();
});
