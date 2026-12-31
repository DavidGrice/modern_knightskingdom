// @vitest-environment happy-dom
// The window of a riddle: bricks chosen, turned, laid and taken back, and what comes of it once all of them lie.
import '@/testing/page';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { createElement as h } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { atTable } from '@/game/wilds/field/now';
import { answerTo, RIDDLE_BY_ID, type RiddleId } from '@/game/wilds/field/riddles';
import { begin, game } from '@/testing/session';
import Panels from '../Panels';

function open(id: RiddleId): void {
  atTable.id = id;
  begin({ panel: 'riddle', destination: 'builders-field' });
  render(h(Panels));
}
beforeEach(() => { vi.spyOn(audio, 'play').mockImplementation((() => null) as never); vi.stubGlobal('innerWidth', 1600); vi.stubGlobal('innerHeight', 900); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const table = () => screen.getByRole('group', { name: 'The table' });
const stud = (x: number, z: number) => within(table()).getAllByRole('button').find((it) => it.getAttribute('aria-label')!.startsWith(`Row ${z + 1}, stud ${x + 1}:`))!;
const hand = () => screen.queryAllByRole('button', { name: /^A brick of/ });
const press = (it: HTMLElement) => fireEvent.click(it);

describe('the window of a riddle', () => {
  it('shows the shape and the bricks that belong in it', () => {
    open('gate');
    expect([within(table()).getAllByRole('button').length, hand().length]).toEqual([28, 6]);
    press(stud(0, 0));
    expect(screen.getByText('Choose a brick first.')).toBeTruthy();
  });

  it('lays the brick one has chosen, and gives it back when it is pressed', () => {
    open('gate');
    press(screen.getByRole('button', { name: 'A brick of 8 by 1' }));
    press(stud(0, 0));
    expect([hand().length, stud(7, 0).getAttribute('aria-label')]).toEqual([5, 'Row 1, stud 8: a brick of 8 by 1']);
    press(stud(4, 0));
    expect([hand().length, stud(7, 0).getAttribute('aria-label')]).toEqual([6, 'Row 1, stud 8: bare']);
    expect(screen.getByRole('button', { name: 'A brick of 8 by 1' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('says so when a brick does not fit, and turns it', () => {
    open('gate');
    press(screen.getByRole('button', { name: 'A brick of 8 by 1' }));
    press(screen.getByRole('button', { name: 'Turn it' }));
    press(stud(0, 0));
    expect(screen.getByText('It does not fit there.')).toBeTruthy();
  });

  it.each(['gate', 'tower', 'crown'] as const)('is solved once all bricks of the %s lie, and then it shuts', (id) => {
    open(id);
    const riddle = RIDDLE_BY_ID[id], gold = game().inventory.gold ?? 0;
    answerTo(riddle)!.forEach(({ x, z, across }, i) => {
      const { w, d } = riddle.pieces[i], chosen = () => hand().find((it) => it.getAttribute('aria-pressed') === 'true');
      if (chosen()?.getAttribute('aria-label') !== `A brick of ${w} by ${d}`) press(screen.getAllByRole('button', { name: `A brick of ${w} by ${d}` })[0]);
      const isTurned = () => { const { style } = chosen()!.querySelector<HTMLElement>('.rd-brick')!; return style.getPropertyValue('--w') !== String(w); };
      if (w !== d && isTurned() !== across) press(screen.getByRole('button', { name: 'Turn it' }));
      press(stud(x, z));
    });
    expect([game().places.riddles, game().panel, (game().inventory.gold ?? 0) - gold]).toEqual([[id], 'none', 40]);
  });
});
