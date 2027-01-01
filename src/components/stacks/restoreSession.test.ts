// @vitest-environment happy-dom
import '@/testing/page';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { currentScreen, useAppStore } from '@/game/store/appStore';
import { restoreSession } from './restoreSession';

const app = () => useAppStore.getState();
const ROWAN = { id: 'u1', username: 'rowan' };
let answers: (body: unknown) => void;

beforeEach(() => {
  app().setUser(null);
  app().resetTo('auth');
  vi.stubGlobal('fetch', () => new Promise((come) => { answers = (body) => come(new Response(JSON.stringify(body))); }));
});

describe('whoever is still signed in', () => {
  it('goes straight to their menu as the page opens; whoever is not stays at the gates', async () => {
    const known = restoreSession();
    answers({ user: ROWAN, hasSave: true });
    await known;
    expect([currentScreen(app()), app().user, app().hasSave]).toEqual(['menu', ROWAN, true]);
    app().setUser(null);
    app().resetTo('auth');
    const nobody = restoreSession();
    answers({ user: null });
    await nobody;
    expect(currentScreen(app())).toBe('auth');
  });

  it('is not torn out of what they have begun meanwhile, if the answer is late', async () => {
    const late = restoreSession();
    app().setGuest(true);
    app().resetTo('menu');
    app().push('game');
    answers({ user: ROWAN, hasSave: true });
    await late;
    expect([app().screens, app().user, app().guest]).toEqual([['menu', 'game'], null, true]);
  });

  it('is no matter if the server cannot be reached', async () => {
    vi.stubGlobal('fetch', async () => { throw new TypeError('Failed to fetch'); });
    await restoreSession();
    expect(currentScreen(app())).toBe('auth');
  });
});
