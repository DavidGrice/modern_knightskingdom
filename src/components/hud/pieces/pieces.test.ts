// @vitest-environment happy-dom
// What can be raised on a foundation, done with a piece that stands, and built in the workshop.
import '@/testing/page';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { createElement as h } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { partsFor } from '@/game/data/keep';
import type { GameState } from '@/game/store/gameStore';
import type { ItemId, PlacedBuilding } from '@/game/types';
import { audio } from '@/lib/audio';
import { SET_PLANS } from '@/lib/setBuild';
import { begin, game } from '@/testing/session';
import { Asking } from '../../ui/kit';
import Panels from '../Panels';

beforeEach(() => { vi.spyOn(audio, 'play').mockImplementation(() => null); return () => { vi.restoreAllMocks(); }; });
const open = (more: Partial<GameState>) => { begin(more); return render(h('div', null, h(Panels), h(Asking))); };
const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;
const press = (name: string | RegExp) => fireEvent.click(button(name));
const plenty = Object.fromEntries((['wood', 'plank', 'stone', 'iron_bar', 'iron_ore', 'gold', 'leather'] as ItemId[]).map((id) => [id, 999]));

describe('a spot on the foundation', () => {
  const keep = { x: 0, z: 0, yaw: 0, y: 0, parts: {}, built: {} } as unknown as GameState['keep'];
  const at = { panel: 'keepSocket' as const, keep, keepSocket: { site: 'keep', socket: 'nw' } };
  const [part] = partsFor('corner');

  it('offers what fits there, and builds it for whoever has what it takes', () => {
    open({ ...at, inventory: {} });
    expect(screen.getAllByRole('button', { name: /^Build it: / }).map((it) => (it as HTMLButtonElement).disabled)).toEqual(partsFor('corner').map(() => true));
    act(() => { game().addItems(plenty, 'grant'); });
    act(() => { game().addItems(part.cost, 'grant'); });
    press(`Build it: ${part.name}`);
    expect(game().keep!.parts.nw).toBe(part.id);
  });

  it('says how far that is which stands there', () => {
    open({ ...at, keep: { ...keep!, parts: { nw: part.id }, built: { nw: 0.4 } } as never });
    expect([screen.getByText(part.name) !== null, screen.getByText('It is 40% built. Work on it with your hammer.') !== null]).toEqual([true, true]);
  });
});

describe('a piece that stands', () => {
  const wall = { id: 'w', type: 'palisade', x: 0, z: 0, rot: 0 } as PlacedBuilding;
  const at = (it: PlacedBuilding, more: Partial<GameState> = {}) => open({ panel: 'buildingMenu', menuBuilding: it.id, buildings: [it], ...more });

  it('is picked up or taken down, and the window is shut', () => {
    const { unmount } = at(wall);
    press('Move it');
    expect([game().movingBuilding?.id ?? game().movingBuilding, game().panel]).toEqual([expect.anything(), 'none']);
    unmount();
    at(wall);
    press('Take it down');
    expect([game().buildings, game().panel]).toEqual([[], 'none']);
  });

  it('stays where a challenge has set it', () => {
    const { unmount } = at({ ...wall, siegeOf: 'x' } as PlacedBuilding);
    expect(screen.queryByRole('button', { name: 'Move it' })).toBeNull();
    unmount();
    at({ ...wall, type: 'c4_cannon', world: 'challenge-4' });
    expect(screen.queryAllByRole('button', { name: /Move it|Take it down/ })).toEqual([]);
    expect(screen.getByText("It is Richard's, and stays where he has set it.")).toBeTruthy();
  });

  it('can have one charge on it, if it is a wall', () => {
    at(wall, { inventory: plenty });
    const charges = () => screen.queryAllByRole('button', { name: /^Put it there: / }) as HTMLButtonElement[];
    expect(charges()).toHaveLength(4);
    act(() => { useIt({ id: 'c', type: 'l394101', x: 0, z: 0, y: 2, rot: 0 } as PlacedBuilding); });
    expect(charges().every(({ disabled }) => disabled)).toBe(true);
    expect(screen.getAllByText('There is a charge on this wall already.')).toHaveLength(4);
  });
});
const useIt = (it: PlacedBuilding) => { begin({ ...game(), buildings: [...game().buildings, it] }); };

describe('the workshop', () => {
  const sets = Object.entries(SET_PLANS), [first] = sets.find(([, { ground }]) => !ground)!;

  it('has every set, and lays one on the bench', () => {
    open({ panel: 'workshop' });
    expect(screen.getAllByRole('button', { name: /^Build / })).toHaveLength(sets.filter(([, { ground }]) => !ground).length);
    press(`Build ${SET_PLANS[first].name}`);
    expect(game().workshop).toEqual({ setNum: first, step: 0 });
  });

  it('asks before what has been built of one is lost', async () => {
    open({ panel: 'workshop', workshop: { setNum: first, step: 3 } });
    press('Clear the bench');
    fireEvent.click(button('Keep it'));
    await act(async () => {});
    expect(game().workshop?.step).toBe(3);
    press('Clear the bench');
    fireEvent.click(screen.getAllByRole('button', { name: 'Clear the bench' }).at(-1)!);
    await act(async () => {});
    expect(game().workshop).toBeNull();
  });
});
