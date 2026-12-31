// @vitest-environment happy-dom
// The window of the large map: that it shows the place the player is at, as that is just now, and how near they looked the last time.
import '@/testing/page';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { createElement as h, type RefObject } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Chart } from '@/game/atlas/chart';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import { errorLog } from '@/lib/errorLog';
import { framesByHand } from '@/testing/frames';
import { begin, game } from '@/testing/session';
import type { Gaze } from './gaze';
import MapWindow from './MapWindow';

/** what the window has given to its sheet the last time */
const given = vi.hoisted((): { chart?: RefObject<Chart>; look?: Gaze; name?: string; date?: string } => ({}));
/** how often it was looked up what is on the map */
const asked = vi.hoisted(() => ({ of: [] as unknown[] }));
vi.mock('./MapSheet', () => ({ default: (props: object) => { Object.assign(given, props); return null; } }));
vi.mock('@/game/atlas/chart', () => ({ chartHere: (_: unknown, was?: unknown) => { asked.of.push(was); return { nth: asked.of.length }; } }));

const { later } = framesByHand(), settings = useAppStore.getState().settings;
const WHOLE = { minX: -400, maxX: 400, minZ: -300, maxZ: 300 };
/** the sheet has laid it out: a pixel to a metre shows all of it, and it is opened at 2.56 */
const lay = () => given.look!.lay({ wide: 800, high: 600, pixel: 1, land: WHOLE }, (dots) => dots, { x: 0, z: 0 });
beforeEach(() => {
  asked.of = [];
  useAppStore.setState({ settings });
  begin({ panel: 'map', dayCount: 3, timeOfDay: 0.5 });
});
afterEach(() => { expect(errorLog).toEqual([]); });

describe('the window of the large map', () => {
  it('is one of the windows over the world, and is filled by the map', () => {
    render(h(MapWindow));
    const window = screen.getByRole('dialog', { name: 'Map' });
    expect(window.querySelector('.ui-sheet')!.className).toBe('ui-sheet filled map-sheet');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(game().panel).toBe('none');
  });

  it('says where the player is, and the date', () => {
    render(h(MapWindow));
    expect([given.name, given.date]).toEqual(['The Homestead', 'Day 4, 12:00']);
    act(() => useGameStore.setState({ destination: 'template-01', dayCount: 4, timeOfDay: 0.25 }));
    expect([given.name, given.date]).toEqual(["The King's Approach", 'Day 5, 06:00']);
  });

  it('looks up ten times a second what is on it, and hands on what there was, so that only what is another is painted anew', () => {
    render(h(MapWindow));
    const first = given.chart!.current;
    expect(asked.of).toEqual([undefined]);
    later(16);
    later(50);
    const { length } = asked.of;
    for (let i = 0; i < 20; i++) later(50);
    expect(asked.of.length - length).toBe(10);
    expect([asked.of[1], given.chart!.current]).toEqual([first, { nth: asked.of.length }]);
  });

  it('is as near as it was looked at the last time', () => {
    const { unmount } = render(h(MapWindow));
    lay();
    given.look!.step(1, 0);
    const near = given.look!.near();
    unmount();
    render(h(MapWindow));
    lay();
    expect(given.look!.near()).toBe(near);
  });

  it('comes nearer in a moment, or at once for whoever wants less motion', () => {
    const gliding = () => { document.body.replaceChildren(); render(h(MapWindow)); lay(); const { dots } = given.look!.look(0); given.look!.step(-1, 0); return given.look!.look(0).dots === dots; };
    expect(gliding()).toBe(true);
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);
    expect(gliding()).toBe(false);
    vi.restoreAllMocks();
  });
});
