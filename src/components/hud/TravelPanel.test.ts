import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { useGameStore } from '@/game/store/gameStore';
import { CHALLENGE_DESTINATIONS, OWN_DESTINATIONS, TEMPLATE_ARRIVAL_SPAWN } from '@/game/data/worlds';
import { playerState } from '@/game/playerState';
import type { CharacterConfig, SaveGame } from '@/game/types';
import { CAMPAIGN_BEATS, lockReason } from '@/game/data/campaign';
import TravelPanel from './TravelPanel';

// G-12a · the travel map's challenge grounds.

// a server render reads a store's initial state: the panel here reads the store as it stands (its actions included)
vi.mock('@/game/store/gameStore', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/game/store/gameStore')>();
  const store = real.useGameStore;
  return { ...real, useGameStore: Object.assign((pick: (s: ReturnType<typeof store.getState>) => unknown) => pick(store.getState()), store) };
});

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const game = () => useGameStore.getState();
const render = () => renderToStaticMarkup(createElement(TravelPanel));

/** each challenge ground's pin on the map, open tag to its label: [name, locked] */
function groundPins(markup: string): [string, boolean][] {
  const region = markup.slice(markup.indexOf('tm-region-frontier'), markup.indexOf('tm-region-landmarks'));
  return [...region.matchAll(/<div class="tm-pin( [^"]*)?">.*?<span class="tm-pin-label">([^<]*)<\/span>/g)].map((m) => [m[2], !!m[1]?.includes('locked')]);
}

/** the detail card: the panel's last part */
const card = (markup: string) => markup.slice(markup.indexOf('tm-detail'));

// golden, written and run on the unchanged base (wave 75.2's merge): the six grounds, every one open to a fresh game.
// Changed on purpose by the wave: a later ground needs the one before it (the tests below).
describe('golden: the challenge grounds on the travel map', () => {
  it('six grounds, in order, by name', () => {
    expect(CHALLENGE_DESTINATIONS.map((d) => [d.id, d.name])).toEqual([
      ['challenge-1', 'Challenge Ground I'], ['challenge-2', 'Challenge Ground II'], ['challenge-3', 'Challenge Ground III'],
      ['challenge-4', 'Challenge Ground IV'], ['challenge-5', 'Challenge Ground V'], ['challenge-6', 'Challenge Ground VI'],
    ]);
  });

  it('a fresh game sees all six pinned, and can travel to the first', () => {
    game().newGame(HERO);
    const pins = groundPins(render());
    expect(pins.map(([name]) => name)).toEqual(CHALLENGE_DESTINATIONS.map((d) => d.name));
    expect(pins[0][1]).toBe(false);
    game().travelTo('challenge-1');
    expect(game().destination).toBe('challenge-1');
  });

  // (base: every pin unlocked, and travelTo('challenge-4') went there — the lock below replaced both)
});

describe('a later ground needs the one before it', () => {
  it('a fresh game: II-VI pinned locked, and travel to one is refused', () => {
    game().newGame(HERO);
    expect(groundPins(render()).map(([, locked]) => locked)).toEqual([false, true, true, true, true, true]);
    game().travelTo('challenge-4');
    expect(game().destination).toBeNull();
  });

  // G-13 · with Challenge IV scripted, V opens once it is done, no longer once IV was been to: such a save finds V locked
  // again (campaign4.test.ts)
  it('a save from before the lock that has been to Challenge Ground IV: IV open, II, III and V not', () => {
    game().newGame(HERO);
    const save = JSON.parse(JSON.stringify(game().toSave())) as SaveGame;
    delete save.campaign;
    save.visitedWorlds = ['challenge-4'];
    game().loadFromSave(save);
    expect(groundPins(render()).map(([, locked]) => locked)).toEqual([false, true, true, false, true, true]); // base: V open
    game().travelTo('challenge-4');
    expect(game().destination).toBe('challenge-4');
    // standing there, its card is open
    expect(card(render())).toContain('You are here');
    expect(card(render())).not.toContain('tm-detail-locked');
  });

  it('the card of a locked ground says what opens it', () => {
    game().newGame(HERO);
    // the card opens on where he stands, the one card a server render can show: stand him on III, which nothing has
    // opened. (Its button reads 'You are here', disabled whatever the lock — the lock's own disabled 'Locked' button,
    // on a card picked from the map, is the live run's to show.)
    useGameStore.setState({ destination: 'challenge-3' });
    const markup = card(render());
    expect(markup).toContain(`🔒 ${lockReason('challenge-3').replace("'", '&#x27;')}`);
    // G-12b · II been to is not enough now its challenge is scripted: with Challenge II done, III is open
    useGameStore.setState({ visitedWorlds: ['challenge-2'] });
    expect(card(render())).toContain('tm-detail-locked');
    useGameStore.setState({ campaign: { 'challenge-2': CAMPAIGN_BEATS['challenge-2'].length } });
    expect(card(render())).not.toContain('tm-detail-locked');
  });
});

describe('the places on no old map', () => {
  it('have a pin each, open to everybody from the first day', () => {
    game().newGame(HERO);
    const markup = render(), region = markup.slice(markup.indexOf('tm-region-own'), markup.indexOf('tm-region-frontier'));
    expect([...region.matchAll(/tm-pin-label">([^<]*)</g)].map((m) => m[1])).toEqual(['The Queen&#x27;s Gardens', 'The Jewel Deeps']);
    expect(region).not.toContain('locked');
  });

  it('take whoever goes there to the way in, and give something to a guest who comes for the first time', () => {
    for (const { id, loot } of OWN_DESTINATIONS) {
      game().newGame(HERO);
      const [[what, some]] = Object.entries(loot!), had = () => game().inventory[what as keyof ReturnType<typeof game>['inventory']] ?? 0, before = had();
      game().travelTo(id);
      expect([game().destination, playerState.pendingTeleport, had() - before]).toEqual([id, TEMPLATE_ARRIVAL_SPAWN[id], some]);
      game().returnHome();
      game().travelTo(id);
      expect(had() - before).toBe(some);
    }
  });

  it('have a card with a picture that is drawn, for there is no file with one', () => {
    game().newGame(HERO);
    game().travelTo('jewel-deeps');
    expect(card(render())).toMatch(/<canvas[^>]*class="tm-detail-thumb"[^>]*aria-label="The Jewel Deeps"/);
    expect(card(render())).not.toContain('<img');
    game().travelTo('template-01');
    expect(card(render())).toContain('<img');
    expect(card(render())).not.toContain('<canvas');
  });
});
