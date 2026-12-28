// @vitest-environment happy-dom
// The middle of the view: the mark where the player looks, and the plate over the head of whomever they look at.
import '@/testing/page';
import { act, render, screen } from '@testing-library/react';
import { createElement as h } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { gameClock } from '@/game/clock';
import { combatState } from '@/game/combat';
import { useGameStore } from '@/game/store/gameStore';
import { aimState, type AimTarget } from '@/game/targeting';
import { framesByHand } from '@/testing/frames';
import { begin } from '@/testing/session';
import Aim from './Aim';

vi.mock('@/skins/Dressed', () => ({ useSkin: () => ({ reticle: { ring: 'M0-9v18', dot: 'M-1 0h2' } }) }));

const { later } = framesByHand();
const FOE: AimTarget = { key: 'enemy:3', kind: 'bandit', name: 'Bandit', standing: 'hostile', distance: 11.6, hp: 6, maxHp: 8, x: 0, z: 0, height: 2 };
const see = (target: AimTarget | null) => { aimState.target = target; later(); };

beforeEach(() => {
  begin();
  combatState.drawStart = 0;
  Object.assign(aimState, { target: null, screen: { x: 0, y: 0, vis: false } });
  render(h(Aim));
});

const plate = () => document.querySelector<HTMLElement>('.hud-tag');

describe('where they look', () => {
  it('has corners round a foe, and round nobody else', () => {
    const corners = () => document.querySelectorAll('.ui-reticle .foe').length;
    expect(corners()).toBe(0);
    see(FOE);
    expect(corners()).toBe(1);
    see({ ...FOE, standing: 'friendly' });
    expect(corners()).toBe(0);
  });

  it('has a circle that closes as a bow is drawn', () => {
    const drawn = () => document.querySelector<HTMLElement>('.ui-reticle .full')?.style.getPropertyValue('--drawn');
    expect(drawn()).toBeUndefined();
    combatState.drawStart = gameClock.now() - 550; // (half of what it takes)
    later();
    expect(drawn()).toBe('0.5');
  });
});

describe('the plate over somebody', () => {
  it('says who it is, how far off and how they are, in whole metres', () => {
    see(FOE);
    expect(plate()!.querySelector('.who')!.textContent).toBe('Bandit12 m');
    expect(screen.getByRole('meter', { name: 'Vigour' }).getAttribute('aria-valuenow')).toBe('75');
    see({ ...FOE, name: 'Queen Leonora', kind: 'queen', standing: 'friendly', hp: undefined, maxHp: undefined });
    expect(plate()!.textContent).toBe('Queen Leonora12 m'); // (she is nobody to strike, nor to write up)
    expect(screen.queryByRole('meter')).toBeNull();
    see(null);
    expect(plate()).toBeNull();
  });

  it('says how a foe gets into the book, until they are in it', () => {
    see(FOE);
    expect(plate()!.textContent).toMatch(/F to record$/);
    act(() => useGameStore.setState({ bestiary: ['bandit'] }));
    expect(plate()!.textContent).toMatch(/Recorded$/);
  });

  it('goes with their head from frame to frame, and is not seen while that is out of the view', () => {
    see(FOE);
    expect(plate()!.style.opacity).toBe('0');
    aimState.screen = { x: 420.4, y: 99.7, vis: true };
    later(1);
    expect([plate()!.style.opacity, plate()!.style.transform]).toEqual(['1', 'translate(-50%, -100%) translate(420px, 100px)']);
    aimState.screen = { ...aimState.screen, x: 500 };
    later(1); // (the very next frame)
    expect(plate()!.style.transform).toContain('translate(500px, 100px)');
    aimState.screen = { ...aimState.screen, vis: false }; // (they have turned away from them)
    later(1);
    expect(plate()!.style.opacity).toBe('0');
  });
});
