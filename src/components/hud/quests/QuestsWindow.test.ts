// @vitest-environment happy-dom
// The window of the quests: the story with what is next, the errands with whoever has them, and which of two one follows.
import '@/testing/page';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createElement as h } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QUESTS } from '@/game/data/quests';
import { GUILDS } from '@/game/data/guilds';
import { INTERIOR_RESIDENTS, NPCS, sideQuestsOf } from '@/game/data/npcs';
import { useGameStore, type GameState } from '@/game/store/gameStore';
import { begin, game } from '@/testing/session';
import Panels from '../Panels';
import { chaptersFor, errandsOf, giverOf, wordsOf } from './errandBook';

function open(more: Partial<GameState> = {}) {
  begin({ panel: 'quests', ...more });
  return render(h(Panels));
}
beforeEach(() => { vi.stubGlobal('innerWidth', 1600); vi.stubGlobal('innerHeight', 900); });
afterEach(() => vi.unstubAllGlobals());

const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;
const press = (name: string | RegExp) => fireEvent.click(button(name));
const page = (name: string) => fireEvent.click(screen.getByRole('tab', { name }));
const shown = () => document.querySelector('.shown h2')!.textContent;
const told = () => screen.getByRole('group', { name: 'What it is about' }).textContent;
const under = (heading: string) => within(screen.getByRole('region', { name: heading })).queryAllByRole('button').map((it) => it.textContent);
const FIRST = sideQuestsOf('alric')[0] ?? sideQuestsOf(NPCS.find(({ world, sideQuests }) => !world && sideQuests.length)!.id)[0];
const HOST = NPCS.find(({ world, sideQuests }) => !world && sideQuests.length)!;
const ALL_QUESTS = QUESTS.map(({ id }) => id);

describe('the story', () => {
  it('opens at the quest that is next, with how far each thing has got', () => {
    open({ completedQuests: ['first_steps'], questProgress: { cozy_beginnings: { planks: 3, fire: 1 } } });
    expect(shown()).toBe('Cozy Beginnings');
    expect([...document.querySelectorAll('.shown .ui-steps li')].map((it) => it.textContent)).toEqual(['Craft 4 planks 3/4', 'Build a Campfire, done', 'Build a Workbench 0/1']);
    expect(told()).toContain('Press B to build.'); // (their own key)
    expect(told()).toContain('What it brings you: Unlocks Fishing and sturdier walls.');
    expect([under('Now'), under('Still to come').length]).toEqual([['Cozy Beginnings'], QUESTS.length - 2]);
  });

  it('gives away of those that come later no more than what comes before them', () => {
    open();
    press(/^Stone Age/);
    expect(told()).toMatch(/^It begins once you have finished ".+"\.$/);
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('has what is done behind a switch', () => {
    open({ completedQuests: ['first_steps'] });
    expect(screen.queryByRole('region', { name: 'Done' })).toBeNull();
    fireEvent.click(screen.getByRole('switch', { name: 'Show what is done (1)' }));
    press(/^First Steps/);
    expect(told()).toContain('You have done it. It brought you: Woodcutting XP and some gold.');
  });

  it('comes to an end', () => {
    open({ completedQuests: ALL_QUESTS });
    expect([!!screen.getByText(/^You have done all there is to do in this story/), under('Done').length]).toEqual([true, QUESTS.length]);
  });
});

describe('the errands', () => {
  it('are those of everybody who has any, each in one place', () => {
    begin({ alliance: 'cedric', guild: GUILDS[0].id });
    const givers = chaptersFor(game()).flatMap((chapter) => chapter.givers);
    const everybody = [...NPCS.filter(({ sideQuests }) => sideQuests.length).map(({ id }) => id), ...Object.values(INTERIOR_RESIDENTS).map(({ npc }) => npc.id), 'cedric', GUILDS[0].id];
    expect([...givers].sort()).toEqual([...new Set(everybody)].sort());
    expect(new Set(givers).size).toBe(givers.length);
    begin();
    expect(chaptersFor(game()).map(({ id }) => id)).not.toEqual(expect.arrayContaining(['cedric']));
  });

  it('are told of in plain and whole sentences, whatever they ask, give or wait for', () => {
    begin({ alliance: 'cedric', guild: GUILDS[0].id });
    for (const completedSideQuests of [[], chaptersFor(game()).flatMap(({ givers }) => givers.flatMap((id) => sideQuestsOf(id).map((def) => def.id)))]) {
      useGameStore.setState({ completedSideQuests });
      const said = chaptersFor(game()).flatMap(({ givers }) => givers).flatMap((id) => errandsOf(id, game()).flatMap((errand) => wordsOf(errand, game())));
      expect(said.length).toBeGreaterThan(60);
      expect(said.filter((words) => /undefined|[—–’×]|\.\.|\bnull\b/.test(words) || !/^["A-Z].*[.!?]$/.test(words))).toEqual([]);
    }
  });

  it('are taken up and handed in elsewhere: here one reads where to go', () => {
    open({ completedQuests: ALL_QUESTS });
    page('Errands');
    const one = errandsOf(HOST.id, game()).find(({ stage }) => stage === 'open')!, at = within(screen.getByRole('region', { name: HOST.name }));
    fireEvent.click(at.getByRole('button', { name: new RegExp(`^${one.def.label}`) }));
    expect([shown(), told()]).toEqual([one.def.label, expect.stringContaining(`Go and see ${HOST.name} to take it up.`)]);
    act(() => useGameStore.setState({ sideQuest: { npcId: 'leo', questId: 'x', have: 0 } as never }));
    expect(told()).toContain('You have an errand in hand. Finish that one first.');
  });

  it('say of whoever is not to be met yet when that will be, and nothing of what they want', () => {
    begin();
    const hidden = NPCS.filter(({ revealAfterQuest, sideQuests }) => revealAfterQuest && sideQuests.length);
    expect(hidden.length).toBeGreaterThan(0);
    for (const { id } of hidden) expect(giverOf(id, game()).hidden).toMatch(/^You meet them once you have finished the quest "[^"]+"\.$/);
    open();
    page('Errands');
    expect(within(screen.getByRole('region', { name: hidden[0].name })).queryAllByRole('button')).toEqual([]);
  });

  it('open at the one in hand, and one chooses there whether the card on the screen follows it', () => {
    open({ completedQuests: ['first_steps'], sideQuest: { npcId: HOST.id, questId: FIRST.id, have: 0 } as never, trackedQuest: 'side' });
    expect([screen.getByRole('tab', { selected: true }).textContent, shown()]).toEqual(['Errands', FIRST.label]);
    expect(button('You follow this one').getAttribute('aria-pressed')).toBe('true');
    page('The story');
    press('Follow this one');
    expect(game().trackedQuest).toBe('main');
    act(() => useGameStore.setState({ sideQuest: null }));
    expect(screen.queryByRole('button', { name: /this one$/ })).toBeNull(); // (there is nothing to choose between)
  });

  it('say what they do to where one stands between the two houses, and show it', () => {
    open({ completedQuests: ALL_QUESTS });
    page('Errands');
    expect(within(screen.getByRole('region', { name: 'Between the two houses' })).getByRole('meter')).toBeTruthy();
    const pulls = NPCS.flatMap(({ id }) => errandsOf(id, game())).find(({ def }) => (def.allegiance ?? 0) > 0)!;
    expect(wordsOf(pulls, game())).toContain(`It brings you ${pulls.def.allegiance} nearer to King Leo.`);
  });
});
