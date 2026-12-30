// @vitest-environment happy-dom
// What the player is told: what there is to do (Task), what is cried out (Events), what has happened (Notices), who is
// speaking (Subtitles), and how matters stand (Status). What the words are, taskWords.test.ts and eventWords.test.ts say.
import '@/testing/page';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { createElement as h } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildChallengeState } from '@/game/buildChallenge';
import { CAMPAIGN, CAMPAIGN_BEATS } from '@/game/data/campaign';
import { QUESTS } from '@/game/data/quests';
import { defenderOrders } from '@/game/defenders';
import { raidPlan, resetDirectors } from '@/game/directors/state';
import { fortState } from '@/game/fort';
import { fpsMeter } from '@/game/fpsMeter';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import { useSubtitle } from '@/game/subtitles';
import { startTrial } from '@/game/trials';
import type { Villager } from '@/game/types';
import { framesByHand } from '@/testing/frames';
import { begin, game } from '@/testing/session';
import Events from './Events';
import Notices from './Notices';
import Status from './Status';
import Subtitles from './Subtitles';
import Task from './Task';

vi.mock('@/components/ui/icons/Icon', () => ({ default: ({ name }: { name: string }) => h('i', { className: 'ico', 'data-name': name }) }));
const { walls } = vi.hoisted(() => ({ walls: { closed: false } }));
vi.mock('@/game/fort', async (original) => {
  const fort = await original<typeof import('@/game/fort')>();
  return { ...fort, refreshFort: () => { fort.fortState.enclosed = walls.closed; } };
});

const { later } = framesByHand();
const settings = useAppStore.getState().settings;
beforeEach(() => {
  begin();
  useAppStore.setState({ settings });
  walls.closed = fortState.enclosed = false;
});
afterEach(() => {
  resetDirectors();
  Object.assign(defenderOrders, { order: 'patrol', overrides: {} });
  useSubtitle.setState({ line: null });
});
/** which mark stands before some words */
const mark = (el: Element) => el.querySelector('.ico')?.getAttribute('data-name');

describe('what there is to do', () => {
  const FLOWERS = 'Chop trees to find 2 bundles of wildflowers for the court';
  /** (only what is in the satchel still counts: goal.ts) */
  const errand = (have: number) => act(() => useGameStore.setState((st) => ({ sideQuest: { npcId: 'queen', questId: 'q_flowers', have }, trackedQuest: 'side', inventory: { ...st.inventory, flowers: have } })));
  const steps = () => screen.getAllByRole('listitem').map((step) => step.textContent);

  it('is told step by step, with a tick at what is done', () => {
    render(h(Task, { short: false, folds: false }));
    expect(screen.getByRole('heading').textContent).toBe(QUESTS[0].name);
    errand(1);
    later();
    expect([screen.getByRole('heading').textContent, steps()]).toEqual(['An errand for Queen Leonora', [`${FLOWERS} 1/2`]]);
    errand(2);
    later();
    expect(steps()).toEqual([`${FLOWERS}, done`, 'Take it to Queen Leonora 0/1']);
  });

  it('is only the next step in a small window, and its title is still read out', () => {
    errand(2);
    render(h(Task, { short: true, folds: false }));
    expect(screen.queryByRole('heading')).toBeNull();
    expect(document.querySelector('.hud-task .ui-unseen')!.textContent).toBe('An errand for Queen Leonora: ');
    expect(steps()).toEqual(['Take it to Queen Leonora 0/1']);
  });

  it('is folded to its first lines on a small touch screen, until a finger opens it, and folded again when it is another', () => {
    const page = render(h(Task, { short: true, folds: true })), card = () => screen.getByRole('button'), folded = () => [card().classList.contains('folded'), card().getAttribute('aria-expanded')];
    expect(folded()).toEqual([true, 'false']);
    expect(card().textContent).toContain(QUESTS[0].objectives[0].label); // (whoever has it read out hears all of it)
    fireEvent.click(card());
    expect(folded()).toEqual([false, 'true']);
    fireEvent.click(card());
    expect(folded()).toEqual([true, 'false']);
    fireEvent.click(card());
    errand(1);
    later();
    expect(folded()).toEqual([true, 'false']);
    page.rerender(h(Task, { short: true, folds: false }));
    expect(screen.queryByRole('button')).toBeNull();
    expect(document.querySelector('.folded')).toBeNull();
  });

  it('is nothing once it has all been done', () => {
    act(() => useGameStore.setState({ completedQuests: QUESTS.map(({ id }) => id) }));
    render(h(Task, { short: false, folds: false }));
    expect(document.querySelector('.ui-card')).toBeNull();
  });

  it('names the controls it takes as the player has them', () => {
    useAppStore.setState({ settings: { ...settings, keybinds: { ...settings.keybinds, interact: 'KeyY' } } });
    const FOURTH = 'challenge-4', at = CAMPAIGN_BEATS[FOURTH].findIndex(({ step }) => CAMPAIGN[FOURTH].steps[step].objective.startsWith('Man '));
    act(() => useGameStore.setState({ destination: FOURTH, campaign: { [FOURTH]: at } }));
    render(h(Task, { short: false, folds: false }));
    expect(document.querySelector('.hud-task')!.textContent).toBe("Challenge IVMan Richard's cannon, on the road below the castle wall's tower, where he stands (Y)");
  });
});

describe('what is cried out', () => {
  const banner = () => document.querySelector('.ui-banner');

  it('is there as long as it goes on, and the seconds are not read out one by one', () => {
    render(h(Events));
    expect(banner()).toBeNull();
    Object.assign(raidPlan, { incoming: 24, sides: [0] });
    later();
    expect(screen.getByRole('alert').textContent).toBe('Raiders on the roadThey come from the east in 24 seconds');
    expect(banner()!.querySelector('[aria-hidden]')!.textContent).toBe(' in 24 seconds');
    const before = banner();
    raidPlan.incoming = 1;
    later();
    expect(banner()).toBe(before); // (the one banner all the time)
    expect(banner()!.querySelector('[aria-hidden]')!.textContent).toBe(' in 1 second');
    raidPlan.incoming = 0;
    later();
    expect(banner()).toBeNull();
  });

  it('says of a trial how long there is left for it, and how far it has got', () => {
    const FIRST = 'challenge-1';
    act(() => useGameStore.setState({ destination: FIRST }));
    startTrial(FIRST);
    buildChallengeState.built = 3;
    render(h(Events));
    expect(screen.getByRole('status').textContent).toBe('Build 6 pieces3 of 6 built, 90 seconds left');
    expect(banner()!.querySelector('[aria-hidden]')!.textContent).toBe(', 90 seconds left');
    expect(banner()!.querySelector<HTMLElement>('.ui-bar')!.style.getPropertyValue('--v')).toBe('0.5');
    buildChallengeState.active = false;
  });

  it('is said more calmly where nothing is at stake', () => {
    act(() => useGameStore.setState({ ceremony: { rank: 'Knight' } }));
    render(h(Events));
    expect(screen.getByRole('status').textContent).toBe('KnightKing Leo gives you a new rank');
    expect([screen.queryByRole('meter'), banner()!.querySelector('[aria-hidden]')]).toEqual([null, null]);
  });
});

describe('what has happened', () => {
  it('is told with the newest first, each with its mark, and a star at what is worth gold', () => {
    act(() => useGameStore.setState({ notifications: [
      { id: 1, text: 'The gate is up.' },
      { id: 2, text: 'You found a herb.', mark: 'herb' },
      { id: 3, text: 'You are a Squire now!', gold: true },
      { id: 4, text: 'The King thanks you.', gold: true, mark: 'crown' },
      { id: 5, text: 'Press {inventory} to see it.' },
    ] }));
    render(h(Notices));
    const told = [...screen.getByRole('log', { name: 'What has happened' }).children];
    expect(told.map((it) => [it.textContent, it.classList.contains('gold')])).toEqual([
      ['Press I to see it.', false], ['The King thanks you.', true], ['You are a Squire now!', true], ['You found a herb.', false], ['The gate is up.', false],
    ]);
    expect(told.map(mark)).toEqual([undefined, 'crown', 'star', 'herb', undefined]);
  });

  it('comes from whoever has something to tell, with the mark they give it', () => {
    render(h(Notices));
    act(() => { game().notify('The horn sounds.', false, 'horn'); game().notify('A crown for you.', true, 'crown'); });
    expect([...document.querySelectorAll('.ui-notice')].map((it) => [it.textContent, it.classList.contains('gold'), mark(it)])).toEqual([
      ['A crown for you.', true, 'crown'], ['The horn sounds.', false, 'horn'],
    ]);
  });
});

describe('who is speaking', () => {
  it('is written under them, in a place that is there from the first', () => {
    render(h(Subtitles));
    const place = screen.getByRole('status');
    expect(place.textContent).toBe('');
    act(() => useSubtitle.setState({ line: { speaker: 'King Leo', text: 'Well met!' } }));
    expect(screen.getByRole('status')).toBe(place);
    expect(place.textContent).toBe('King Leo Well met!');
  });
});

describe('how matters stand', () => {
  const show = (of: Partial<Parameters<typeof Status>[0]> = {}) => render(h(Status, { problem: null, today: false, short: false, ...of }));
  const chips = () => [...document.querySelectorAll('.hud-status .ui-chip')].map((chip) => [mark(chip), chip.textContent]);

  it('is not worth a word when all is well', () => {
    show();
    expect(chips()).toEqual([]);
  });

  it('says why the game is not saved, so that everybody hears it', () => {
    show({ problem: 'the server answered 500', short: true });
    expect(chips()).toEqual([['warn', 'Not saved: the server answered 500. Trying again']]);
    expect(screen.getByRole('status').textContent).toContain('Not saved');
  });

  it('says the day and the hour where there is no map to say it', () => {
    act(() => useGameStore.setState({ dayCount: 11, timeOfDay: 0.5 }));
    show({ today: true });
    expect(chips()).toEqual([['sun', 'Day 12, 12:00']]);
    act(() => useGameStore.setState({ timeOfDay: 0.9 }));
    expect(chips()).toEqual([['moon', 'Day 12, 21:30']]);
  });

  it('tells at home that the walls are sound, from when they close until one opens', () => {
    show();
    walls.closed = true;
    later();
    expect(chips()).toEqual([['keep', 'Sound walls: 20% less harm within']]);
    walls.closed = false;
    later();
    expect(chips()).toEqual([]);
  });

  it('tells at home what the defenders have been told, and how many go by orders of their own', () => {
    const who = (id: string, job: Villager['job']): Villager => ({ id, name: id, job } as Villager);
    show();
    act(() => useGameStore.setState({ villagers: [who('v1', 'defender'), who('v2', 'defender'), who('v3', 'farmer')] }));
    later();
    expect(chips()).toEqual([['shield', 'Defenders: Patrol']]);
    Object.assign(defenderOrders, { order: 'follow', overrides: { v2: 'scout' } });
    later();
    expect(chips()).toEqual([['flag', 'Defenders: Follow me, 1 on orders of their own']]);
    act(() => useGameStore.setState({ villagers: [who('v3', 'farmer')] })); // (nobody left to give orders to)
    later();
    expect(chips()).toEqual([]);
  });

  it('leaves out how home stands for whoever is away, and in a small window', () => {
    walls.closed = true;
    act(() => useGameStore.setState({ destination: 'template-01' }));
    const page = show();
    later();
    expect(chips()).toEqual([]);
    act(() => useGameStore.setState({ destination: null }));
    later();
    expect(chips()).toHaveLength(1);
    page.rerender(h(Status, { problem: null, today: false, short: true }));
    expect(chips()).toEqual([]);
  });

  it('counts the frames for whoever has asked for it', () => {
    fpsMeter.value = 59.6;
    show();
    expect(chips()).toEqual([]);
    act(() => useAppStore.setState({ settings: { ...settings, showFps: true } }));
    expect(chips()).toEqual([['cog', '60 FPS']]);
  });
});
