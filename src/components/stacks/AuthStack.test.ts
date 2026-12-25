// @vitest-environment happy-dom
// The gates: whom they let in, what they say to whom they do not, and that a save nobody could ask about counts as one.
import '@/testing/page';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createElement as h } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { currentScreen, useAppStore } from '@/game/store/appStore';
import AuthStack from './AuthStack';

const app = () => useAppStore.getState();
const ROWAN = { id: 'u1', username: 'rowan' };
type Answer = { status?: number; body?: unknown } | 'nothing';

/** how the server answers whoever knocks, and whoever asks who they are now */
let gate: Answer, me: Answer;
const sent: { url: string; body: unknown }[] = [];
const reply = (answer: Answer) => {
  if (answer === 'nothing') throw new TypeError('Failed to fetch');
  return new Response(JSON.stringify(answer.body), { status: answer.status ?? 200 });
};

beforeEach(() => {
  sent.length = 0;
  gate = { body: { user: ROWAN } };
  me = { body: { user: ROWAN, hasSave: false } };
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (url === '/api/auth/me') return reply(me);
    sent.push({ url, body: JSON.parse(String(init?.body)) });
    return reply(gate);
  });
  app().setUser(null);
  app().resetTo('auth');
  render(h(AuthStack));
});
afterEach(() => { vi.unstubAllGlobals(); });

const enter = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });
const write = (name: string, secret: string) => {
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: name } });
  fireEvent.change(screen.getByLabelText('Secret word'), { target: { value: secret } });
};
const inside = () => waitFor(() => expect(currentScreen(app())).toBe('menu'));

it('lets in whoever gives a name and their secret word, and knows whether they have a saved game', async () => {
  expect(enter('Enter the kingdom').disabled).toBe(true);
  write('rowan', '');
  expect(enter('Enter the kingdom').disabled).toBe(true);
  write('rowan', 'castle');
  me = { body: { user: ROWAN, hasSave: true } };
  fireEvent.click(enter('Enter the kingdom'));
  await inside();
  expect(sent).toEqual([{ url: '/api/auth/login', body: { username: 'rowan', password: 'castle' } }]);
  expect([app().user, app().guest, app().hasSave]).toEqual([ROWAN, false, true]);
});

it('makes an account for a new name, and has the browser offer no old secret word for it', async () => {
  expect(screen.getByLabelText('Secret word').getAttribute('autocomplete')).toBe('current-password');
  fireEvent.click(screen.getByRole('tab', { name: 'Create account' }));
  expect(screen.getByLabelText('Secret word').getAttribute('autocomplete')).toBe('new-password');
  write('rowan', 'castle');
  fireEvent.click(enter('Swear the oath'));
  await inside();
  expect(sent[0].url).toBe('/api/auth/register');
  expect(app().hasSave).toBe(false);
});

it('says why it stays shut, and forgets that as one turns to the other tab', async () => {
  gate = { status: 401, body: { error: 'Wrong name or password.' } };
  write('rowan', 'moat');
  fireEvent.click(enter('Enter the kingdom'));
  await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Wrong name or password.'));
  gate = 'nothing';
  fireEvent.click(enter('Enter the kingdom'));
  await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Could not reach the castle gates. Try again.'));
  expect(currentScreen(app())).toBe('auth');
  expect(enter('Enter the kingdom').disabled).toBe(false);
  fireEvent.click(screen.getByRole('tab', { name: 'Create account' }));
  expect(screen.getByRole('alert').textContent).toBe('');
});

it('counts a save it could not ask about as one, so that no new game is written over it unasked (CLN-09)', async () => {
  me = 'nothing';
  write('rowan', 'castle');
  fireEvent.click(enter('Enter the kingdom'));
  await inside();
  expect(app().hasSave).toBe(true);
});

it('lets a guest through, who is nobody the server knows', () => {
  act(() => app().setUser(ROWAN, true));
  fireEvent.click(enter('Play as guest, saved in this browser'));
  expect([currentScreen(app()), app().user, app().guest, app().hasSave]).toEqual(['menu', null, true, false]);
});
