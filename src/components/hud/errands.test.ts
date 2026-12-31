// @vitest-environment happy-dom
// An errand is taken back by whoever gave it, whatever has become of them, or of the player, since.
import '@/testing/page';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { createElement as h } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GUILD_BY_ID } from '@/game/data/guilds';
import { inTalk } from '@/game/encounters/folk';
import { performAction, type ActionCtx } from '@/game/interaction/performAction';
import { useGameStore, type GameState } from '@/game/store/gameStore';
import type { Villager } from '@/game/types';
import { villagerMobs } from '@/game/villagerMobs';
import { begin, game } from '@/testing/session';
import { Asking } from '../ui/kit';
import GuildWindow from './shop/GuildWindow';
import CourtTalk from './talk/CourtTalk';

vi.mock('../character/VillagerPortrait', () => ({ PortraitFactory: () => null, usePortrait: () => null }));
vi.mock('@/lib/audio', () => ({ audio: { play() {}, playVoice() {}, stopVoice() {} } }));

const ALRIC: Villager = { id: 'farmer_alric', name: 'Alric', job: 'farmer' };
const errand = (npcId: string, questId: string, have = 0): Partial<GameState> => ({ sideQuest: { npcId, questId, have }, trackedQuest: 'side' });
/** one answers, after the moment in which nothing is taken for an answer */
function say(name: string | RegExp) { vi.advanceTimersByTime(400); fireEvent.click(screen.getByRole('button', { name })); }
const buttons = () => screen.getAllByRole('button').map((one) => one.textContent);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['performance'] });
  begin({ nodes: [], buildings: [], villagers: [ALRIC], loreSeen: ['farmer_alric'] });
});
afterEach(() => { vi.useRealTimers(); delete villagerMobs.farmer_alric; inTalk.with = null; });

describe('somebody who has joined the homestead since they gave it', () => {
  const talk = () => { performAction({} as ActionCtx, { id: ALRIC.id, kind: 'villager', label: '', duration: 0, actionable: true }, game()); return game().panel; };

  it('is asked about that as long as it goes on, and talks of other things after it', () => {
    villagerMobs.farmer_alric = { x: 1, z: 1 };
    useGameStore.setState(errand('farmer_alric', 'al_fence', 4));
    expect([talk(), game().dialogueNpc]).toEqual(['dialogue', 'farmer_alric']);
    const { unmount } = render(h(CourtTalk));
    say(/^It is done: /);
    say('Hand it in.');
    expect([game().sideQuest, game().completedSideQuests]).toEqual([null, ['al_fence']]);
    unmount();
    game().setPanel('none');
    expect(talk()).toBe('meeting');
  });

  it('can be told that it will not be done', async () => {
    useGameStore.setState(errand('farmer_alric', 'al_fence', 1));
    talk();
    render(h('div', null, h(CourtTalk), h(Asking)));
    say(/^My errand: /);
    say('I give it up.');
    fireEvent.click(screen.getByRole('button', { name: 'Give it up' }));
    await act(async () => {});
    expect(game().sideQuest).toBeNull();
  });
});

describe('the hall of a guild that the player has left since', () => {
  const { id, world } = GUILD_BY_ID.woodsmen;

  it('takes its own work back, and has none to give', () => {
    useGameStore.setState({ ...errand(id, 'wm_haul', 10), inventory: { wood: 12 }, guild: 'miners', destination: world, panel: 'guild' });
    render(h(GuildWindow));
    fireEvent.click(screen.getByRole('tab', { name: 'Work' }));
    fireEvent.click(screen.getByRole('button', { name: 'Hand it in.' }));
    expect([game().sideQuest, game().inventory.wood, screen.queryByRole('tab', { name: 'Work' })]).toEqual([null, 2, null]);
    expect(buttons().filter((words) => /Hand it in|give it up|will do it/.test(words!))).toEqual([]);
  });

  it('has nothing to do with the work of another', () => {
    useGameStore.setState({ ...errand('miners', 'mn_haul', 10), guild: 'miners', destination: world, panel: 'guild' });
    render(h(GuildWindow));
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['The guild']);
  });
});
