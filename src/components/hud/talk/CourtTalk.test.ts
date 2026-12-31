// @vitest-environment happy-dom
// A talk with one of the court: their story the first time, then all there is to talk about, and that each of it does what it did.
import '@/testing/page';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { createElement as h } from 'react';
import { Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { menuPads } from '@/components/fps/GamepadMenuController';
import { CARAVAN_ROUTES, caravanQuoteGold, caravanRouteKey } from '@/game/data/caravan';
import { CAMPAIGN } from '@/game/data/campaign';
import { NPC_BY_ID, sideQuestOffers, sideQuestsOf } from '@/game/data/npcs';
import { QUESTS } from '@/game/data/quests';
import { xpForLevel } from '@/game/data/ranks';
import { PHASES } from '@/game/data/phases';
import { SETTLEMENT_FOUNDING } from '@/game/data/settlements';
import { performAction } from '@/game/interaction/performAction';
import { useGameStore, type GameState } from '@/game/store/gameStore';
import type { Villager } from '@/game/types';
import { audio } from '@/lib/audio';
import { begin, game } from '@/testing/session';
import { Asking } from '../../ui/kit';
import Panels from '../Panels';

vi.mock('../../character/VillagerPortrait', () => ({ PortraitFactory: () => null, usePortrait: () => null }));

const voice = vi.fn();
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'Date'] });
  vi.spyOn(audio, 'play').mockImplementation(() => null);
  vi.spyOn(audio, 'playVoice').mockImplementation(voice as never);
  voice.mockClear();
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

/** one talks to them, and the moment in which nothing is an answer has passed */
function talk(id: string, more: Partial<GameState> = {}) {
  begin({ loreSeen: [id], ...more, panel: 'dialogue', dialogueNpc: id });
  const page = render(h('div', null, h(Panels), h(Asking)));
  vi.advanceTimersByTime(400);
  return page;
}
const words = () => document.querySelector('.talk-words')!.textContent;
const more = () => [...document.querySelectorAll('.talk-more > p')].map((p) => p.textContent);
const answers = () => [...document.querySelectorAll('.talk-answers > .ui-btn')].map((b) => b.querySelector('span')!.textContent);
const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;
function say(name: string | RegExp) {
  fireEvent.click(button(name));
  vi.advanceTimersByTime(400);
}
const errands = () => answers().filter((it) => it!.startsWith('An errand: ')).map((it) => it!.slice(11));

describe('the first talk with somebody who has a story', () => {
  const lore = NPC_BY_ID.king.loreLines!;

  it('is told line by line, each in his own voice, and never again', () => {
    talk('king', { loreSeen: [] });
    expect([words(), answers()]).toEqual([lore[0].text, ['Go on.', 'I have heard enough.']]);
    lore.slice(1).forEach(({ text }) => { say('Go on.'); expect(words()).toBe(text); });
    expect(voice.mock.calls.map(([sound]) => sound)).toEqual(lore.map(({ sound }) => sound));
    say('I see.');
    expect([game().loreSeen, answers().at(-1)]).toEqual([['king'], 'Farewell.']);
  });

  it('can be left out', () => {
    talk('king', { loreSeen: [] });
    say('I have heard enough.');
    expect([game().loreSeen, lore.some(({ text }) => text === words())]).toEqual([['king'], false]);
  });
});

describe('King Leo', () => {
  it('names the next royal quest, with the player\'s own keys in it', () => {
    const last = QUESTS.find(({ id }) => id === 'paladins_keep')!;
    talk('king', { completedQuests: QUESTS.slice(0, QUESTS.indexOf(last)).map(({ id }) => id) });
    expect(last.description).toContain('{build}');
    expect(more()[0]).toBe(`Your next quest is "${last.name}". ${last.description.replace('{build}', 'B')}`);
  });

  it('takes the oath of a knight who has sworn to nobody, once he has asked', () => {
    talk('king', { completedQuests: ['knights_arms'] });
    say('I want to be your sworn knight.');
    expect(game().alliance).toBeNull();
    say('I swear it.');
    expect([game().alliance, game().panel]).toEqual(['leo', 'none']);
  });

  it('and not of one who has broken it', () => {
    talk('king', { completedQuests: ['knights_arms'], betrayedLeo: true });
    say('I want to be your sworn knight.');
    expect(answers()).toEqual(['Let us talk about something else.']);
  });
});

describe('the court met at a challenge ground before its own reveal', () => {
  it('gives no errand there: once the challenge is done he is gone again until then, and it could not be handed in', () => {
    let checked = 0;
    for (const id of Object.keys(CAMPAIGN['challenge-1'].cast)) {
      const reveal = NPC_BY_ID[id].revealAfterQuest!;
      expect(reveal).toBeTruthy();
      begin();
      const offers = sideQuestOffers(id, [], [reveal], game().allegiance, game().alliance, 0).map((q) => q.label);
      if (!offers.length) continue;
      checked++;
      for (const [completedQuests, to] of [[[reveal], offers], [[], []]] as const) {
        const { unmount } = talk(id, { destination: 'challenge-1', completedQuests: [...completedQuests] });
        expect(errands()).toEqual(to);
        unmount();
      }
    }
    expect(checked).toBeGreaterThan(0);
  });
});

describe('an errand', () => {
  const garrick = (more: Partial<GameState> = {}) => talk('garrick', { completedSideQuests: ['camp_shore'], ...more });
  const wheel = sideQuestsOf('garrick').find(({ says }) => says?.includes('Show me two crafts of yours'))!.label;

  it('is told of in its giver\'s own words, with what it gives, and is taken up', () => {
    garrick();
    say(`An errand: ${wheel}`);
    expect(words()).toContain('Show me two crafts of yours that get along as well.');
    expect(more()).toContain('You get 60 experience in Smithing, 10 Stone and the plan of the Floor of the Wheel for it.');
    say('I will do it.');
    expect(game().sideQuest).toMatchObject({ npcId: 'garrick', have: 0 });
    expect(answers()[0]).toBe(`My errand: ${wheel}`);
  });

  it('does not promise what one has already', () => {
    garrick({ xp: { ...useGameStore.getInitialState().xp, combat: xpForLevel(20) } }); // (the plan comes with 20 levels in all)
    say(`An errand: ${wheel}`);
    expect(more()).toContain('You get 60 experience in Smithing and 10 Stone for it.');
  });

  it('is handed in where it is done, and given up only after a question', async () => {
    talk('farmer_alric', { completedSideQuests: [] });
    const [first] = errands();
    say(`An errand: ${first}`);
    say('I will do it.');
    say(`My errand: ${first}`);
    expect(answers()).toEqual(['I give it up.', 'Let us talk about something else.']);
    say('I give it up.');
    fireEvent.click(button('Keep it'));
    await act(async () => {});
    expect(game().sideQuest).not.toBeNull();
    const { questId } = game().sideQuest!;
    act(() => { useGameStore.setState({ sideQuest: { ...game().sideQuest!, have: 999 }, inventory: { wood: 999, stone: 999, wheat: 999, bread: 999, herb: 999 } }); });
    say('Hand it in.');
    expect([game().sideQuest, game().completedSideQuests]).toEqual([null, [questId]]);
  });

  it('of somebody else is to be finished first', () => {
    garrick({ sideQuest: { npcId: 'farmer_alric', questId: 'fa_wood', have: 0 } as never });
    expect(errands()).toEqual([]);
    expect(more().at(-1)).toMatch(/^You have an errand for .* in hand\. Finish that one first/);
  });
});

describe('Alric and Beda', () => {
  it('come to live at the homestead for a few goods', () => {
    talk('farmer_alric', { inventory: { wood: 5 } });
    say('Alric, will you live at my homestead?');
    expect(button(/^Come and live with us/).disabled).toBe(true);
    act(() => { useGameStore.setState({ inventory: { wood: 6 } }); });
    say(/^Come and live with us/);
    expect([game().villagers.map(({ id }) => id), game().inventory.wood, game().panel]).toEqual([['farmer_alric'], 0, 'none']);
  });

  it('can be told of their errand when they have come to live there meanwhile', () => {
    begin({ inventory: { stone: 6 }, completedSideQuests: ['bd_timber'], loreSeen: ['miller_beda'] });
    game().acceptSideQuest('miller_beda', 'bd_stone');
    game().recruitVillageFolk('miller_beda');
    performAction({ pos: { current: new Vector3() }, talkCooldown: { current: 0 } } as never, { id: 'miller_beda', kind: 'villager', duration: 0, actionable: true, label: 'Talk to Beda' }, game());
    expect([game().panel, game().dialogueNpc]).toEqual(['dialogue', 'miller_beda']);
    render(h(Panels));
    expect(answers().filter((it) => /errand|homestead/.test(it!))).toHaveLength(1);
  });
});

describe('a settlement', () => {
  const [here, there] = Object.keys(CARAVAN_ROUTES)[0].split('|'), giver = Object.values(NPC_BY_ID).find(({ world }) => world === here)!.id;
  const { cost, requiredQuestId } = SETTLEMENT_FOUNDING[here], one = { lastCollectedAt: 0 } as never;

  it('is founded by whoever has done what it takes and can pay', () => {
    talk(giver, { destination: here, completedSideQuests: [requiredQuestId], inventory: cost });
    say('May I start a settlement here?');
    say('I pay for the deed.');
    expect([here in game().settlements, game().inventory.gold, game().panel]).toEqual([true, 0, 'none']);
  });

  it('says how it can grow and what that takes, and builds once it has it', () => {
    const folk = Array.from({ length: PHASES[2].needs.folk }, (_, i) => ({ id: `f${i}`, name: `Wat ${i}`, job: 'farmer', world: here }) as Villager), grown = { ...(one as object), growthTier: 1, laid: 1 } as never;
    talk(giver, { destination: here, settlements: { [here]: grown }, villagers: folk, inventory: { plank: 39, stone: 60 } });
    say('How can this place grow?');
    expect(button('Take it, and build.').hasAttribute('disabled') || button('Take it, and build.').getAttribute('aria-disabled') === 'true').toBe(true);
    act(() => { useGameStore.setState({ inventory: { plank: 45, stone: 60 } }); });
    say('Take it, and build.');
    expect([game().inventory, game().settlements[here].growing?.to, game().panel]).toEqual([{ plank: 5, stone: 40 }, 2, 'none']);
  });

  it('sends a caravan to another with what one has chosen, and it brings its gold', () => {
    const carter = { id: 'c', name: 'Cob', job: 'merchant', world: here, gear: { carrier: 'cart' } } as Villager;
    talk(giver, { destination: here, settlements: { [here]: one, [there]: one }, villagers: [carter], inventory: { wood: 40, gold: 500 } });
    say(/^Send a caravan to /);
    fireEvent.click(button(/Wood Log$/));
    fireEvent.change(screen.getByRole('slider', { name: 'How many' }), { target: { value: '8' } });
    fireEvent.click(screen.getByRole('switch', { name: 'Guards for the way' }));
    const pays = caravanQuoteGold('wood', 8, { wit: 0, silverTongue: false, honestWeight: false, floor: 0 } as never);
    say('Send it off with 8 Wood Logs.');
    const run = game().caravans[caravanRouteKey(here, there)];
    expect([run.item, run.amount, run.insured, game().inventory.wood, game().inventory.gold]).toEqual(['wood', 8, true, 32, 500 - Math.ceil(pays * 0.2)]);
    expect(more().at(-1)).toMatch(/^A caravan is on the road between here and /);
    vi.advanceTimersByTime(run.etaMs + 1);
    act(() => { useGameStore.setState({ dirty: true, allegiance: 1 }); });
    expect(answers().filter((it) => it!.includes('caravan'))).toEqual([expect.stringMatching(/^The caravan to .* is there\. Collect its gold\.$/)]);
    say(/^The caravan to /);
    expect([game().caravans, game().inventory.gold! > 500]).toEqual([{}, true]);
  });

  it('has how many it takes moved by the d-pad of a gamepad, a step at a press, and on and on while it is held', () => {
    const held = new Set<number>(), tick = menuPads(), poll = (...these: number[]) => { held.clear(); these.forEach((n) => held.add(n)); act(tick); };
    vi.stubGlobal('navigator', { ...navigator, getGamepads: () => [{ buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: held.has(i) })) }] });
    talk(giver, { destination: here, settlements: { [here]: one, [there]: one }, villagers: [{ id: 'c', name: 'Cob', job: 'merchant', world: here, gear: { carrier: 'cart' } } as Villager], inventory: { wood: 9, gold: 500 } });
    say(/^Send a caravan to /);
    fireEvent.click(button(/Wood Log$/));
    const many = screen.getByRole('slider', { name: 'How many' }) as HTMLInputElement;
    poll();
    for (let n = 0; n < 30 && document.activeElement !== many; n++) { poll(13); poll(); }
    expect([document.activeElement, many.value]).toEqual([many, '9']);
    poll(14);
    poll(14);
    expect(many.value).toBe('8');
    vi.advanceTimersByTime(450);
    poll(14);
    expect(many.value).toBe('7');
    poll();
    poll(15);
    expect(many.value).toBe('8');
    vi.unstubAllGlobals();
  });
});

describe('a parley with Cedric', () => {
  const parley = (more: Partial<GameState>) => { begin({ ...more, panel: 'parley' }); render(h(Panels)); vi.advanceTimersByTime(400); };

  it('makes a rebel of whoever takes his hand, sworn or not', () => {
    for (const [alliance, asks, hand] of [[null, 'I want to join you.', 'Here is my hand.'], ['leo', 'I leave the King and join you.', 'I break my oath. I ride with you.']] as const) {
      const { unmount } = (begin({ alliance, panel: 'parley' }), render(h(Panels)));
      vi.advanceTimersByTime(400);
      say(asks);
      expect(game().alliance).toBe(alliance);
      say(hand);
      expect([game().alliance, game().panel, game().betrayedLeo]).toEqual(['cedric', 'none', alliance === 'leo']);
      unmount();
    }
  });

  it('has errands for his own man, who can turn against him', () => {
    parley({ alliance: 'cedric' });
    expect(errands().length).toBeGreaterThan(0);
    say('I am done with you, Cedric.');
    say('I turn against you.');
    expect([game().alliance, game().betrayedCedric]).toEqual([null, true]);
  });

  it('takes nobody back who has', () => {
    parley({ betrayedCedric: true });
    say('I want to join you.');
    expect(answers()).toEqual(['Let us talk about something else.']);
  });
});

it('goes back from a page with Escape, and only then is it shut', async () => {
  const { leavePanel } = await import('@/game/hotkeys');
  talk('farmer_alric');
  say('Alric, will you live at my homestead?');
  act(leavePanel);
  expect([game().panel, answers().at(-1)]).toEqual(['dialogue', 'Farewell.']);
  act(leavePanel);
  expect(game().panel).toBe('none');
});
