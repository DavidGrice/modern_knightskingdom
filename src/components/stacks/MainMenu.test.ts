// @vitest-environment happy-dom
// The menu and the saved game: one goes on with what is there now, what is the matter with it is told for what it is and
// never taken for "no save" (CLN-09), a new game takes its place only after a yes, and what a crash left is offered (F-08b).
import '@/testing/page';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createElement as h, Fragment } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QUESTS } from '@/game/data/quests';
import { SKILLS, xpForLevel } from '@/game/data/ranks';
import { levelsOf } from '@/game/mosaic/mosaic';
import { talentsOf } from '@/game/mosaic/read';
import { consumeNewGamePlus } from '@/game/ngPlus';
import { currentScreen, useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import type { SaveGame } from '@/game/types';
import { persistSave, readRecoverySave, writeRecoverySave } from '@/lib/save';
import { Asking } from '../ui/kit';
import MainMenu from './MainMenu';

const ROWAN = { name: 'Rowan', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const app = () => useAppStore.getState(), game = () => useGameStore.getState();
const at = () => currentScreen(app());

/** a game of Rowan's, on its twelfth day unless something else is said of it */
function saved(more: Partial<SaveGame> = {}): SaveGame {
  game().newGame(ROWAN);
  return { ...game().toSave(), dayCount: 11, savedAt: 1000, ...more };
}

/** what the server answers when it is asked for the save: its body, and what kind of answer it is */
let answer: { status?: number; body?: unknown } | 'nothing';
const posted: string[] = [];

beforeEach(() => {
  localStorage.clear();
  posted.length = 0;
  answer = { body: { save: null } };
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (init?.method) {
      posted.push(`${init.method} ${url}`);
      if (init.method === 'PUT') answer = { body: { save: JSON.parse(String(init.body)) } }; // (it keeps what it is sent)
      return new Response('{}');
    }
    if (answer === 'nothing') throw new TypeError('Failed to fetch');
    return new Response(JSON.stringify(answer.body ?? {}), { status: answer.status ?? 200 });
  });
  consumeNewGamePlus();
  useGameStore.setState({ character: null, dirty: false });
  app().resetTo('menu');
});
afterEach(() => { vi.unstubAllGlobals(); });

const open = () => { render(h(Fragment, null, h(MainMenu), h(Asking))); };
const signedIn = (hasSave: boolean) => app().setUser({ id: 'u1', username: 'rowan' }, hasSave);
const asGuest = () => { app().setUser(null); app().setGuest(true); };
const button = (name: RegExp | string) => screen.findByRole<HTMLButtonElement>('button', { name });
const missing = (name: RegExp | string) => expect(screen.queryByRole('button', { name })).toBeNull();
const press = async (name: RegExp | string) => { fireEvent.click(await button(name)); };

const GO_ON = /^Return to the realm/, ANEW = 'Begin a new tale', PLUS = 'Begin New Game+', LOST = /^Restore lost session/;

describe('whoever has no saved game', () => {
  it('can only begin one, and is asked nothing first', async () => {
    asGuest();
    open();
    expect((await button(ANEW)).className).toContain('main');
    missing(GO_ON);
    missing(LOST);
    await press(ANEW);
    expect(at()).toBe('create');
  });

  it("signed in it is the same, whatever a guest has kept in this browser", async () => {
    await persistSave(saved(), true);
    signedIn(false);
    open();
    await button(ANEW);
    missing(GO_ON);
    expect(screen.getByText('Welcome, rowan of the realm')).toBeTruthy();
  });
});

describe('whoever has one', () => {
  it('sees what is in it, and goes on with it', async () => {
    await persistSave(saved({ completedQuests: QUESTS.slice(0, 2).map(({ id }) => id), inventory: { gold: 1250 } }), true);
    asGuest();
    open();
    const go = await button(GO_ON);
    expect(go.textContent).toBe('Return to the realmRowan, day 12');
    expect(go.className).toContain('main');
    expect(screen.getByRole('heading', { name: 'Rowan' })).toBeTruthy();
    expect(screen.getByText('Peasant, day 12')).toBeTruthy();
    expect(screen.getByText(`Chapter 3: ${QUESTS[2].name}`)).toBeTruthy();
    expect(screen.getByText('1,250')).toBeTruthy();
    expect(screen.getByText(/^Kept in this browser only/)).toBeTruthy();
    fireEvent.click(go);
    await waitFor(() => expect(at()).toBe('game'));
    expect(game().character?.name).toBe('Rowan');
    expect(game().dayCount).toBe(11);
  });

  it('sees how far they are in the chronicle, to its very end', async () => {
    const far = async (quests: number) => {
      await persistSave(saved({ completedQuests: QUESTS.slice(0, quests).map(({ id }) => id) }), true);
      const { container, unmount } = render(h(MainMenu));
      await button(GO_ON);
      const bar = Number(container.querySelector<HTMLElement>('.ui-bar')!.style.getPropertyValue('--v')), told = screen.queryByText('The chronicle is told');
      unmount();
      return [bar, !!told];
    };
    asGuest();
    expect(await far(0)).toEqual([0, false]);
    expect(await far(QUESTS.length / 2)).toEqual([expect.closeTo(.5, 1), false]);
    expect(await far(QUESTS.length)).toEqual([1, true]);
  });

  it('goes on with the save as it is by then, not as it was when the menu opened', async () => {
    answer = { body: { save: saved() } };
    signedIn(true);
    open();
    await screen.findByText('Peasant, day 12');
    answer = { body: { save: saved({ dayCount: 30 }) } };
    await press(GO_ON);
    await waitFor(() => expect(at()).toBe('game'));
    expect(game().dayCount).toBe(30);
  });

  it('is told that it is the one before the latest, if that is all that could be read', async () => {
    answer = { body: { save: saved(), restored: true } };
    signedIn(true);
    open();
    expect(await screen.findByText(/^The latest save could not be read/)).toBeTruthy();
    await button(GO_ON);
  });

  it('is told if something in it was damaged and had to be left out, by the server or here', async () => {
    const save = saved();
    for (const body of [{ save, damaged: true }, { save: { ...save, buildings: [null] } }]) {
      answer = { body };
      signedIn(true);
      open();
      expect(await screen.findByText(/^Some of it was damaged/)).toBeTruthy();
      cleanup();
    }
  });

  it('finds the one that only this browser has yet, and the server is told of it (F-08b)', async () => {
    localStorage.setItem('kk_shadow_u1', JSON.stringify(saved({ dayCount: 20 })));
    signedIn(false);
    open();
    expect((await button(GO_ON)).textContent).toContain('day 21');
    expect(posted).toEqual(['PUT /api/save']);
    await press(ANEW);
    expect(screen.getByRole('dialog', { description: /^Rowan's holdfast makes room/ })).toBeTruthy();
  });

  it('sees their own, though the answer about somebody else comes after it', async () => {
    const answers: ((save: SaveGame) => void)[] = [];
    vi.stubGlobal('fetch', () => new Promise((resolve) => { answers.push((save) => resolve(new Response(JSON.stringify({ save })))); }));
    signedIn(true);
    open();
    act(() => app().setUser({ id: 'u2', username: 'wat' }, true));
    await waitFor(() => expect(answers).toHaveLength(2));
    answers[1](saved({ dayCount: 4 }));
    await screen.findByText('Peasant, day 5');
    await act(async () => { answers[0](saved({ dayCount: 29 })); });
    expect(screen.getByText('Peasant, day 5')).toBeTruthy();
  });

  it('has to say yes before a new game takes its place', async () => {
    await persistSave(saved(), true);
    asGuest();
    open();
    await button(GO_ON);
    await press(ANEW);
    expect(screen.getByRole('dialog', { description: /^Rowan's holdfast makes room/ })).toBeTruthy();
    await press('Keep it');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(at()).toBe('menu');
    await press(ANEW);
    await press('Begin anew');
    await waitFor(() => expect(at()).toBe('create'));
  });

  it('begins again with what they have learned, once they stand at the top', async () => {
    const xp = Object.fromEntries(SKILLS.map(({ id }) => [id, xpForLevel(7)])) as SaveGame['xp'];
    const top = saved({ xp, skillTree: ['fishing1', 'fishing2'], mosaic: undefined, completedQuests: ['knights_arms', 'paladins_keep'], cedricCaptures: 1 });
    await persistSave({ ...top, cedricCaptures: 0 }, true);
    asGuest();
    open();
    await button(GO_ON);
    missing(PLUS); // (a Paladin)
    cleanup();

    await persistSave(top, true);
    open();
    expect(await screen.findByText('Marshal, day 12')).toBeTruthy();
    await press(PLUS);
    await press('Begin anew');
    await waitFor(() => expect(at()).toBe('create'));
    // (it was saved before there were shields: what had been learned lies on one now)
    const carried = consumeNewGamePlus()!;
    expect(carried.xp).toEqual(xp);
    expect(talentsOf(carried.mosaic, levelsOf(xp))).toEqual(expect.arrayContaining(['fishing1', 'fishing2']));
  });
});

describe('a save there is trouble with', () => {
  it('that cannot be fetched just now is not taken for none: it can be tried again, and a new game asks first', async () => {
    answer = 'nothing';
    signedIn(true);
    open();
    const card = await screen.findByRole('alert');
    expect(card.textContent).toContain('The server could not be reached. Nothing has been changed.');
    await press(ANEW);
    expect(screen.getByRole('dialog', { description: /^The holdfast you have saved makes room/ })).toBeTruthy();
    await press('Keep it');
    answer = { body: { save: saved() } };
    await press('Try again');
    expect(await screen.findByText('Peasant, day 12')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('that cannot be read is left as it is, and one cannot go on with it', async () => {
    localStorage.setItem('kk_guest_save', '{"version": 5, "char');
    asGuest();
    open();
    expect((await screen.findByRole('alert')).textContent).toContain('It has been left untouched.');
    missing(GO_ON);
    missing('Try again');
    await press(ANEW);
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(at()).toBe('menu');
    expect(localStorage.getItem('kk_guest_save')).toBe('{"version": 5, "char');
  });

  it('nor with one the server says it cannot read', async () => {
    answer = { body: { save: null, problem: 'it is cut short' } };
    signedIn(true);
    open();
    expect((await screen.findByRole('alert')).textContent).toContain('It is cut short. It has been left untouched.');
    missing(GO_ON);
  });

  it('that turns up only on the way back in keeps one at the menu', async () => {
    answer = { body: { save: saved() } };
    signedIn(true);
    open();
    await screen.findByText('Peasant, day 12');
    answer = { status: 500 };
    await press(GO_ON);
    expect((await screen.findByRole('alert')).textContent).toContain('The server answered 500');
    expect(at()).toBe('menu');
    expect(game().character?.name).toBe('Rowan'); // (saved() played it: nothing was begun over it)
    await button(GO_ON); // it is still there to go on with
  });
});

describe('what a crash left', () => {
  const crash = (savedAt: number) => writeRecoverySave(saved({ savedAt, dayCount: 14 }), null);

  it('is offered beside the older save, and taken up it is what gets saved', async () => {
    await persistSave(saved(), true);
    crash(2000);
    asGuest();
    open();
    expect((await button(LOST)).textContent).toContain('day 15');
    await button(GO_ON);
    useGameStore.setState({ dirty: false });
    await press(LOST);
    // (it says that it is on its way before the page stands still for it)
    expect(await button(/^Reading the chronicles…/)).toHaveProperty('disabled', true);
    expect([at(), await button(LOST)]).toEqual(['menu', expect.objectContaining({ disabled: true })]);
    await waitFor(() => expect(at()).toBe('game'));
    expect([game().dayCount, game().dirty]).toEqual([14, true]);
    expect(readRecoverySave(null)).toBeNull();
  });

  it('is offered when there is no save at all', async () => {
    crash(2000);
    asGuest();
    open();
    await button(LOST);
    missing(GO_ON);
  });

  it('is not, once there is a later save', async () => {
    await persistSave(saved({ savedAt: 3000 }), true);
    crash(2000);
    asGuest();
    open();
    await button(GO_ON);
    missing(LOST);
  });

  it('nor while nobody knows how old the save is', async () => {
    writeRecoverySave(saved({ savedAt: 2000 }), 'u1');
    answer = 'nothing';
    signedIn(true);
    open();
    await screen.findByRole('alert');
    missing(LOST);
  });
});

it('one can sign out', async () => {
  signedIn(false);
  open();
  await press('Sign out');
  await waitFor(() => expect(at()).toBe('auth'));
  expect(posted).toEqual(['POST /api/auth/logout']);
  expect(app().user).toBeNull();
});
