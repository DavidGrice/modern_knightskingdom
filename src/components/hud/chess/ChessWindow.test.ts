// @vitest-environment happy-dom
// The window of the living chessboard: whom one can choose, where they can go, and what is sent to the board.
import '@/testing/page';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createElement as h } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Asking } from '@/components/ui/kit';
import { Board, living, type Yours } from '@/game/chess/board';
import { leavePanel } from '@/game/hotkeys';
import { worldEnv } from '@/game/env';
import { begin, game } from '@/testing/session';
import Panels from '../Panels';

const WHITE: Yours = { side: 'white', against: 'page' };
const thinker = { ask: () => new Promise<null>(() => {}), hurry: () => {}, close: () => {} };
let sent: string[];
function open(moves: string, yours: Yours | null = WHITE): Board {
  const board = living.board = new Board(thinker, moves, yours), send = board.send.bind(board);
  board.send = (move) => { const isMove = send(move); if (isMove) sent.push(move); return isMove; };
  begin({ panel: 'chess', destination: 'queens-gardens' });
  render([h(Panels, { key: 'panels' }), h(Asking, { key: 'asking' })]);
  return board;
}
beforeEach(() => { sent = []; worldEnv.night = 0; vi.stubGlobal('innerWidth', 1600); vi.stubGlobal('innerHeight', 900); });
afterEach(() => { living.board = null; worldEnv.night = 0; vi.unstubAllGlobals(); });

const board = () => screen.getByRole('group', { name: 'The board' });
const squares = () => within(board()).getAllByRole('button') as HTMLButtonElement[];
const on = (square: string) => squares().find((it) => it.getAttribute('aria-label')!.startsWith(`${square}:`))!;
const press = (square: string) => fireEvent.click(on(square));
const ways = () => squares().filter((it) => it.classList.contains('way')).map((it) => it.getAttribute('aria-label')!.slice(0, 2)).sort();
const canPress = () => squares().filter((it) => !it.disabled).length;

describe('the window of the living chessboard', () => {
  it('shows who stands where, from the side the player is on', () => {
    open('');
    expect([squares().length, squares()[0].getAttribute('aria-label'), squares()[63].getAttribute('aria-label')]).toEqual([64, 'a8: Stout Osric, a black rook', 'h1: Little Barnaby, your rook']);
    expect(on('e4').getAttribute('aria-label')).toBe('e4: nobody');
    expect([on('a1').classList.contains('dark'), on('h1').classList.contains('light')]).toEqual([true, true]);
    expect(board().querySelectorAll('svg').length).toBe(32);
  });

  it('is turned round for whoever plays black', () => {
    open('e2e4', { side: 'black', against: 'squire' });
    expect(squares()[0].getAttribute('aria-label')).toBe('h1: Little Barnaby, a white rook');
    press('e7');
    press('e5');
    expect(sent).toEqual(['e7e5']);
  });

  it('lets one choose only those who can go somewhere, marks where, sends them, and shuts', () => {
    open('');
    expect(canPress()).toBe(10); // (eight pawns and two knights)
    press('g1');
    expect(ways()).toEqual(['f3', 'h3']);
    expect(screen.getByText(/^Where is Cuthbert to go\?/)).toBeTruthy();
    press('e2'); // (somebody else after all)
    expect(ways()).toEqual(['e3', 'e4']);
    press('e4');
    expect([sent, game().panel]).toEqual([['e2e4'], 'none']);
  });

  it('lets go of whoever is chosen before it shuts', () => {
    open('');
    press('e2');
    act(() => leavePanel());
    expect([ways(), game().panel]).toEqual([[], 'chess']);
    press('e2');
    press('e2');
    expect(ways()).toEqual([]);
    act(() => leavePanel());
    expect(game().panel).toBe('none');
  });

  it('goes from square to square by the arrow keys, past those that cannot be pressed', () => {
    open('');
    on('b1').focus();
    fireEvent.keyDown(on('b1'), { key: 'ArrowRight' });
    expect(document.activeElement).toBe(on('g1'));
    fireEvent.keyDown(on('g1'), { key: 'ArrowUp' });
    expect(document.activeElement).toBe(on('g2'));
    fireEvent.keyDown(on('g2'), { key: 'ArrowUp' });
    expect(document.activeElement).toBe(on('g2'));
  });

  it('keeps the keyboard on the board when the square it is on can no longer be pressed', () => {
    open('');
    press('d2');
    on('d3').focus();
    act(() => leavePanel());
    expect(document.activeElement).toBe(on('d2'));
  });

  it('asks what a pawn is to become who has come all the way', () => {
    open('a2a4 b7b5 a4b5 a7a6 b5a6 c8b7 a6b7 h7h6');
    press('b7');
    press('a8');
    expect([sent, screen.getByRole('region', { name: 'What is Noll to become?' })]).toEqual([[], expect.anything()]);
    act(() => leavePanel());
    expect(screen.queryByRole('region', { name: 'What is Noll to become?' })).toBeNull();
    press('a8');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Queen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Knight' }));
    expect(sent).toEqual(['b7a8n']);
  });

  it('tells what was played last and who is beside the board, and warns of a check', () => {
    open('e2e4 d7d5 e4d5 d8d5 b1c3 d5e5');
    expect(screen.getByText('Check! Your king is in danger. It is your move. You play white.')).toBeTruthy();
    expect(screen.getByText('Old Wystan sent Morwenna from d5 to e5.')).toBeTruthy();
    expect(on('e1').classList.contains('check')).toBe(true);
    expect(within(screen.getByRole('region', { name: 'Your people beside the board' })).getByText('Jory, a pawn')).toBeTruthy();
    expect(within(screen.getByRole('region', { name: 'His people beside the board' })).getAllByRole('listitem')).toHaveLength(1);
  });

  it('lets nobody go while it is not the player\'s move, by night, or without a game', () => {
    const it_ = open('e2e4');
    expect([canPress(), !!screen.getByText('Old Wystan thinks about his move.')]).toEqual([0, true]);
    expect(it_.isYourMove).toBe(false);
  });
  it('...while they go to their places, and shows none of the game that was there before', () => {
    const it_ = open('e2e4 d7d5 e4d5', null);
    act(() => { it_.begin(WHITE); it_.over = { winner: 'white' }; game().setPanel('none'); });
    act(() => game().setPanel('chess'));
    expect(screen.getByText('They are on their way to their places.')).toBeTruthy();
    expect([canPress(), on('e2').getAttribute('aria-label'), screen.queryByText(/ sent /), screen.queryByText(/beside the board/), screen.queryByRole('button', { name: 'Give up' })]).toEqual([0, 'e2: Jory, your pawn', null, null, null]);
  });
  it('...once it has been given up', () => {
    const it_ = open('');
    act(() => { it_.giveUp(); game().setPanel('none'); });
    act(() => game().setPanel('chess'));
    expect([canPress(), !!screen.getByText('This game is over.'), screen.queryByRole('button', { name: 'Give up' })]).toEqual([0, true, null]);
  });
  it('...by night', () => {
    worldEnv.night = 1;
    open('');
    expect([canPress(), !!screen.getByText(/all of them are asleep/)]).toEqual([0, true]);
  });
  it('...or without a game', () => {
    open('', null);
    expect(screen.getByText(/Old Wystan is always glad of a game/)).toBeTruthy();
  });

  it('gives the game up only when one is sure', async () => {
    const it_ = open(''), givesUp = vi.spyOn(it_, 'giveUp');
    // (happy-dom does not open a dialog by itself)
    fireEvent.click(screen.getByRole('button', { name: 'Give up' }));
    const dialog = document.querySelector('dialog')!;
    await act(async () => { fireEvent.click(within(dialog).getByText('Go back')); });
    expect([givesUp.mock.calls.length, game().panel]).toEqual([0, 'chess']);
    fireEvent.click(screen.getByRole('button', { name: 'Give up' }));
    await act(async () => { fireEvent.click(within(document.querySelector('dialog')!).getByText('Give up')); });
    expect([givesUp.mock.calls.length, game().panel]).toEqual([1, 'none']);
  });
});
