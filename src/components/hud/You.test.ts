// @vitest-environment happy-dom
// The player in their corner of the view: who they are, how they are, and what they have gathered.
import '@/testing/page';
import { act, render, screen, within } from '@testing-library/react';
import { createElement as h } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { combatState } from '@/game/combat';
import { useGameStore } from '@/game/store/gameStore';
import { framesByHand } from '@/testing/frames';
import { begin, game } from '@/testing/session';
import Goods from './Goods';
import You, { Hurt } from './You';

vi.mock('./Portrait', () => ({ default: ({ rests }: { rests: boolean }) => h('i', { className: rests ? 'rests' : 'moves' }) }));

const { later } = framesByHand();
beforeEach(() => {
  begin();
  Object.assign(combatState, { hp: 10, maxHp: 10, stamina: 100, maxStamina: 100, flash: 0 });
});

const bars = () => screen.getAllByRole('meter').map((bar) => [bar.getAttribute('aria-label'), Number(bar.getAttribute('aria-valuenow'))]);

describe('the player', () => {
  it('is told by name and rank, with the levels of all their skills', () => {
    render(h(You, { rests: false, short: false }));
    expect(document.querySelector('.who')!.textContent).toBe('Rowan Peasant, level\u00a00');
    // three skills at their first level
    act(() => useGameStore.setState({ xp: { ...game().xp, woodcutting: 50, building: 50, combat: 125 } }));
    expect(document.querySelector('.who')!.textContent).toBe('Rowan Laborer, level\u00a03');
    expect(bars().map(([name]) => name)).toEqual(['Vigour', 'Stamina', 'Renown']);
    expect(bars()[2]).toEqual(['Renown', 50]); // (combat is half way to its second)
  });

  it('has their vigour read out in whole numbers, and is at nothing only when they are', () => {
    render(h(You, { rests: false, short: false }));
    const vigour = () => screen.getByRole('meter', { name: 'Vigour' });
    combatState.hp = 6.2;
    later();
    expect([vigour().textContent, vigour().getAttribute('aria-valuenow')]).toEqual(['7/10', '70']);
    combatState.hp = 0.1;
    later();
    expect(vigour().textContent).toBe('1/10');
    combatState.hp = -3;
    later();
    expect(vigour().textContent).toBe('0/10');
    Object.assign(combatState, { stamina: 45, maxStamina: 150 });
    later();
    expect(bars()[1]).toEqual(['Stamina', 30]);
  });

  it('in a small window: only their name and how they are', () => {
    render(h(You, { rests: false, short: true }));
    expect(document.querySelector('.who')!.textContent).toBe('Rowan');
    expect(bars().map(([name]) => name)).toEqual(['Vigour', 'Stamina']);
  });

  it('has a picture that rests when nobody sees them', () => {
    const page = render(h(You, { rests: false, short: false }));
    expect(document.querySelector('.ui-portrait .moves')).toBeTruthy();
    page.rerender(h(You, { rests: true, short: false }));
    expect(document.querySelector('.ui-portrait .rests')).toBeTruthy();
  });
});

describe('a blow', () => {
  it('is seen round the edges, the stronger the fresher it is, and then no more', () => {
    render(h(Hurt));
    const hurt = () => document.querySelector<HTMLElement>('.ui-hurt')?.style.getPropertyValue('--hurt');
    expect(hurt()).toBeUndefined();
    combatState.flash = 0.6;
    later();
    expect(hurt()).toBe('1');
    combatState.flash = 0.2;
    later();
    expect(Number(hurt())).toBeCloseTo(0.34, 1);
    combatState.flash = 0;
    later();
    expect(hurt()).toBeUndefined();
  });
});

describe('what they have gathered', () => {
  const good = (name: string) => screen.getAllByRole('listitem').find((it) => it.querySelector('.ui-unseen')!.textContent === name)!;
  const many = (name: string) => within(good(name)).getByText(/^[\d,]+$/);

  it('is counted, each thing by its name', () => {
    useGameStore.setState({ inventory: { wood: 1234, gold: 5 } });
    render(h(Goods));
    expect(screen.getAllByRole('listitem').map((it) => it.textContent)).toEqual(['1,234Wood Log', '0Stone', '0Iron Bar', '0Wild Herb', '5Gold Coin']);
  });

  it('beats at every change, and at no other time', () => {
    render(h(Goods));
    expect(document.querySelector('.beats')).toBeNull();
    act(() => useGameStore.setState({ inventory: { wood: 1 } }));
    const first = many('Wood Log');
    expect([first.textContent, first.className]).toEqual(['1', 'beats']);
    expect(many('Stone').className).toBe('');
    act(() => useGameStore.setState({ inventory: { wood: 1, stone: 1 } }));
    expect(many('Wood Log')).toBe(first); // (it goes on being the one it is, and beats no second time)
    act(() => useGameStore.setState({ inventory: { stone: 1 } }));
    const second = many('Wood Log');
    expect([second.textContent, second.className]).toEqual(['0', 'beats']);
    expect(second).not.toBe(first); // (put into the page anew: so it beats again)
  });
});
