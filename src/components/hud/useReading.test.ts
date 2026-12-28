// @vitest-environment happy-dom
import '@/testing/page';
import { render, screen } from '@testing-library/react';
import { createElement as h } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { errorLog } from '@/lib/errorLog';
import { framesByHand } from '@/testing/frames';
import { useRafPoll } from './useRafPoll';
import { useReading } from './useReading';

const { at, waiting } = framesByHand();
const Poller = ({ every, look }: { every: number; look: () => void }) => { useRafPoll(every, look); return null; };

describe('looking now and then', () => {
  it('goes at each one\'s own pace, by one loop for all, which ends when nobody looks any more', () => {
    const often = vi.fn(), seldom = vi.fn();
    const page = render(h('div', null, h(Poller, { every: 0, look: often }), h(Poller, { every: 100, look: seldom })));
    expect(waiting()).toBe(1);
    for (const ms of [1000, 1016, 1050, 1099, 1100, 1116]) at(ms);
    expect([often.mock.calls.length, seldom.mock.calls.length]).toEqual([6, 2]);
    page.rerender(h('div', null, h(Poller, { every: 0, look: often })));
    at(1300);
    expect([often.mock.calls.length, seldom.mock.calls.length]).toEqual([7, 2]);
    page.unmount();
    expect(waiting()).toBe(0);
    const again = render(h(Poller, { every: 0, look: often }));
    at(1400);
    expect(often).toHaveBeenCalledTimes(8);
    again.unmount();
  });

  it('calls the function given last', () => {
    const first = vi.fn(), second = vi.fn();
    const page = render(h(Poller, { every: 0, look: first }));
    page.rerender(h(Poller, { every: 0, look: second }));
    at(1000);
    expect([first.mock.calls.length, second.mock.calls.length]).toEqual([0, 1]);
  });

  it('one that fails is written down and does not keep the others from it, then or later', () => {
    const fine = vi.fn(), before = errorLog.length;
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(h('div', null, h(Poller, { every: 0, look: () => { throw new Error('no such raid'); } }), h(Poller, { every: 0, look: fine })));
    at(1000);
    at(1016);
    expect(fine).toHaveBeenCalledTimes(2);
    expect(errorLog.length).toBeGreaterThan(before);
    expect(errorLog.at(-1)).toMatchObject({ kind: 'poll', message: 'Error: no such raid' });
  });
});

describe('a reading', () => {
  it('is drawn anew when it says something else, and only then', () => {
    const raid = { men: 7, sides: ['north'] };
    const drawn = vi.fn();
    function Banner() {
      const { men, sides } = useReading(() => ({ men: raid.men, sides: [...raid.sides] }));
      drawn();
      return h('p', null, `${men} from the ${sides.join(' and the ')}`);
    }
    render(h(Banner));
    expect(screen.getByText('7 from the north')).toBeTruthy();
    at(1000);
    at(1200);
    expect(drawn).toHaveBeenCalledTimes(1);
    raid.sides.push('east');
    at(1250); // too soon after the last look
    expect(drawn).toHaveBeenCalledTimes(1);
    at(1300);
    expect(screen.getByText('7 from the north and the east')).toBeTruthy();
    at(1400);
    expect(drawn).toHaveBeenCalledTimes(2);
  });

  it('is never behind: a render that comes from elsewhere shows what is so now, and the next look finds nothing new', () => {
    const raid = { men: 7 };
    const drawn = vi.fn();
    function Banner({ word }: { word: string }) {
      const men = useReading(() => raid.men);
      drawn();
      return h('p', null, `${word}: ${men}`);
    }
    const page = render(h(Banner, { word: 'Raiders' }));
    raid.men = 5;
    page.rerender(h(Banner, { word: 'Left' }));
    expect(screen.getByText('Left: 5')).toBeTruthy();
    at(1000);
    expect(drawn).toHaveBeenCalledTimes(2);
  });
});
