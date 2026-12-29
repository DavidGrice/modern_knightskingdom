// The key that marks the enemies in sight, from its press to what comes of it.
import { createElement as h } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bark } from '@/game/barks';
import { gameClock } from '@/game/clock';
import { useEnemyStore, type EnemyData } from '@/game/combat';
import { act } from '@/game/hotkeys';
import { clearMarks, pointedOut } from '@/game/markedFoes';
import { marking } from '@/game/marking';
import { playerState } from '@/game/playerState';
import { useGameStore, type GameState } from '@/game/store/gameStore';
import { runSessionResetHooks } from '@/game/store/sessionHooks';
import type { Villager } from '@/game/types';
import { audio } from '@/lib/audio';
import { foe } from '@/testing/foes';
import { mountScene, type Mounted } from '@/testing/scene';
import { begin } from '@/testing/session';
import Marking from './Marking';

vi.mock('@/game/barks', async (original) => ({ ...(await original<object>()), bark: vi.fn() }));

let world: Mounted, notes: [string, unknown][];
const GUARD = { id: 'ada', name: 'Ada', job: 'defender' } as Villager;
const press = async (changes: Partial<GameState> = {}) => {
  notes = [];
  useGameStore.setState(changes);
  act('mark');
  await world.frames(1);
  gameClock.advance(1);
};

beforeEach(async () => {
  begin({ notify: (text, _gold, mark) => { notes.push([text, mark]); } });
  useEnemyStore.getState().clear();
  clearMarks();
  Object.assign(playerState, { x: 0, y: 0, z: 0 });
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  vi.mocked(bark).mockClear();
  world = await mountScene(h(Marking));
  world.camera.position.set(0, 1.6, 0);
  world.camera.lookAt(0, 1.6, -10);
});
afterEach(async () => {
  await world.unmount();
  vi.restoreAllMocks();
});

describe('a press of it', () => {
  it('marks whoever is in sight, says whom, and is heard', async () => {
    const one = foe(0, -10);
    await press();
    expect([pointedOut(one.id), notes]).toEqual([true, [['Marked a Bandit.', 'marked']]]);
    expect(vi.mocked(audio.play).mock.calls.map(([name]) => name)).toEqual(['brick_link']);
    foe(2, -10, 'royal');
    foe(3, -10);
    await press();
    expect(notes).toEqual([['Marked 2 enemies.', 'marked']]); // (whoever comes new)
    await press();
    expect(notes).toEqual([]);
    expect(audio.play).toHaveBeenCalledTimes(3);
  });

  it('calls somebody of the road by the name they go by', async () => {
    foe(0, -10).who = { name: 'the highwaywoman' } as EnemyData['who'];
    await press();
    expect(notes).toEqual([['Marked the highwaywoman.', 'marked']]);
  });

  it('says so when there is nobody, but once', async () => {
    await press();
    expect([notes, vi.mocked(audio.play).mock.calls]).toEqual([[['There is nobody to mark here.', undefined]], []]);
    await press({ notifications: [{ id: 1, text: 'There is nobody to mark here.' }] });
    expect(notes).toEqual([]);
  });

  it('is answered by the defenders, if there are any and the player is at home with them', async () => {
    foe(0, -10);
    foe(0, -10, 'bandit', 'template-01');
    await press();
    expect(bark).not.toHaveBeenCalled();
    await press({ villagers: [GUARD] });
    expect(bark).toHaveBeenCalledExactlyOnceWith('orderHeard');
    await press({ destination: 'template-01' });
    expect(bark).toHaveBeenCalledTimes(1);
  });

  it('does nothing while a window is open, in the build view, in a photograph, in a room or in a pause', async () => {
    const one = foe(0, -10), playing = { panel: 'none', buildMode: false, photoMode: false, interior: null, paused: false } as const;
    for (const changes of [{ panel: 'skills' }, { buildMode: true }, { photoMode: true }, { interior: 'keep' }, { paused: true }] as Partial<GameState>[]) {
      await press({ ...playing, ...changes });
      expect([changes, pointedOut(one.id), notes]).toEqual([changes, false, []]);
    }
    await press(playing);
    expect(pointedOut(one.id)).toBe(true);
  });

  it('is forgotten if a window opens before anybody has looked, or another game begins', async () => {
    const one = foe(0, -10);
    act('mark');
    useGameStore.setState({ panel: 'inventory' });
    await world.frames(1);
    useGameStore.setState({ panel: 'none' });
    await world.frames(1);
    gameClock.advance(1);
    expect(pointedOut(one.id)).toBe(false);
    act('mark');
    runSessionResetHooks();
    expect(marking.asked).toBe(false);
  });
});
