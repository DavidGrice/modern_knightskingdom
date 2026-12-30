import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { useGameStore } from '@/game/store/gameStore';
import { NPC_BY_ID, sideQuestOffers } from '@/game/data/npcs';
import { CAMPAIGN } from '@/game/data/campaign';
import { QUESTS } from '@/game/data/quests';
import { xpForLevel } from '@/game/data/ranks';
import type { CharacterConfig } from '@/game/types';
import { performAction } from '@/game/interaction/performAction';
import DialoguePanel from './DialoguePanel';

// G-12a · the court Richard's Challenge I stands at its ground is there whatever its reveal (presence.ts's castIn), so a
// fresh game meets the King, the Queen, John and Richard there before it meets them at home.

// a server render reads a store's initial state: the panel here reads the store as it stands
vi.mock('@/game/store/gameStore', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/game/store/gameStore')>();
  const store = real.useGameStore;
  return { ...real, useGameStore: Object.assign((pick: (s: ReturnType<typeof store.getState>) => unknown) => pick(store.getState()), store) };
});

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const game = () => useGameStore.getState();

/** the errands his dialogue offers, by their labels (his lore heard: a first meeting's lore comes before them), with the
 *  apostrophes as they were written: the markup has them as an entity */
function offered(npcId: string, completedQuests: string[]): string[] {
  game().newGame(HERO);
  useGameStore.setState({ destination: 'challenge-1', completedQuests, panel: 'dialogue', dialogueNpc: npcId, loreSeen: [npcId] });
  const markup = renderToStaticMarkup(createElement(DialoguePanel));
  return [...markup.matchAll(/<div class="q-name">❓ ([^<]*)<\/div>/g)].map((m) => m[1].replaceAll('&#x27;', "'"));
}

describe('King Leo', () => {
  it('names the next royal quest, with the player\'s own keys in it', () => {
    game().newGame(HERO);
    const last = QUESTS.at(-1)!;
    useGameStore.setState({ completedQuests: QUESTS.slice(0, -1).map(({ id }) => id), panel: 'dialogue', dialogueNpc: 'king', loreSeen: ['king'] });
    const markup = renderToStaticMarkup(createElement(DialoguePanel));
    expect(last.description).toContain('{build}');
    expect(markup).toContain(last.description.replace('{build}', 'B'));
    expect(markup).not.toMatch(/\{\w+\}/);
  });
});

describe('the court met at a challenge ground before its own reveal', () => {
  it('gives no errand there — once the challenge is done he is gone again until then, and it could not be handed in', () => {
    const cast = Object.keys(CAMPAIGN['challenge-1'].cast);
    let checked = 0;
    for (const id of cast) {
      const npc = NPC_BY_ID[id];
      const reveal = npc.revealAfterQuest!;
      expect(reveal).toBeTruthy();
      const st = game();
      const offers = sideQuestOffers(id, [], [reveal], st.allegiance, st.alliance, 0).map((q) => q.label);
      if (!offers.length) continue;
      checked++;
      // met at the ground with his reveal done: his errands, as at home
      expect(offered(id, [reveal])).toEqual(offers);
      // met at the ground before it: none
      expect(offered(id, [])).toEqual([]);
    }
    expect(checked).toBeGreaterThan(0);
  });
});

describe('an errand of the great hall', () => {
  const garrick = () => {
    useGameStore.setState({ panel: 'dialogue', dialogueNpc: 'garrick', loreSeen: ['garrick'], completedSideQuests: ['camp_shore'] });
    return renderToStaticMarkup(createElement(DialoguePanel));
  };

  it('is offered with its giver\'s own words, and tells what it gives beside experience and goods', () => {
    game().newGame(HERO);
    const markup = garrick();
    expect(markup).toContain('Show me two crafts of yours that get along as well.');
    expect(markup).toContain('Reward: 60 smithing XP · 10× Stone · the plan of the Floor of the Wheel');
  });

  it('does not promise what one has already', () => {
    game().newGame(HERO);
    useGameStore.setState({ xp: { ...game().xp, combat: xpForLevel(20) } }); // (the plan comes with 20 levels in all)
    const markup = garrick();
    expect(markup).toContain('Reward: 60 smithing XP · 10× Stone');
    expect(markup).not.toContain('the plan of');
  });
});

describe('Beda', () => {
  it('can be told of her errand when she has come to live at the homestead meanwhile', () => {
    game().newGame(HERO);
    useGameStore.setState({ inventory: { stone: 6 }, completedSideQuests: ['bd_timber'], loreSeen: ['miller_beda'] });
    game().acceptSideQuest('miller_beda', 'bd_stone');
    game().recruitVillageFolk('miller_beda');
    expect(game().villagers.map(({ id }) => id)).toContain('miller_beda');
    performAction({ pos: { current: new Vector3() }, talkCooldown: { current: 0 } } as never, { id: 'miller_beda', kind: 'villager', duration: 0, actionable: true, label: 'Talk to Beda' }, game());
    expect([game().panel, game().dialogueNpc]).toEqual(['dialogue', 'miller_beda']);
    const markup = renderToStaticMarkup(createElement(DialoguePanel));
    expect(markup).toContain('Abandon');
    expect(markup).not.toContain('Join the Homestead');
  });
});
