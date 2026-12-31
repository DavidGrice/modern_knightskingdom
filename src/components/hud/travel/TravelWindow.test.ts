// @vitest-environment happy-dom
// The travel map: each place has its pin, looking at one goes nowhere, and what is closed says what opens it.
import '@/testing/page';
import { fireEvent, render, screen } from '@testing-library/react';
import { createElement as h } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CAMPAIGN_BEATS, lockReason } from '@/game/data/campaign';
import { DUNGEON_UNLOCK_QUEST } from '@/game/dungeon';
import { CHALLENGE_DESTINATIONS, OWN_DESTINATIONS, TEMPLATE_ARRIVAL_SPAWN, WORLD_DESTINATION_BY_ID, WORLD_DESTINATIONS } from '@/game/data/worlds';
import { freshHideouts, strengthWords } from '@/game/hideouts';
import { playerState } from '@/game/playerState';
import { LOTS, placeOn } from '@/game/realm/plan';
import type { GameState } from '@/game/store/gameStore';
import { horses, stabledHorses } from '@/game/riding';
import { boundFor, showTheWay } from '@/game/travel/bound';
import { stepJourney } from '@/game/travel/journey';
import { SIGNPOST } from '@/game/data/world';
import type { SaveGame } from '@/game/types';
import { farFromLine } from '@/lib/land';
import { begin, game } from '@/testing/session';
import { pen } from '@/testing/pen';
import Panels from '../Panels';
import { EAST, HALF_X, HALF_Z, HOME, SOUTH, SPOTS, theRealm } from './realm';

vi.mock('@/skins/Dressed', () => ({ useSkin: () => ({ map: {} }) }));
vi.mock('@/lib/audio', () => ({ audio: { play() {}, playVoice() {}, stopVoice() {} } }));

/** the whole of a journey */
const there = () => { for (let i = 0; i < 100; i++) stepJourney(0.1); };
beforeEach(() => { at = { x: SIGNPOST.x, z: SIGNPOST.z + 2, pendingTeleport: null }; vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => pen().g as never); });
afterEach(() => { vi.restoreAllMocks(); });

const REALM = Object.keys(LOTS);
function open(more: Partial<GameState> = {}, first = () => {}) { begin({ visitedWorlds: REALM, inventory: { ...game().inventory, gold: 50 }, ...more, panel: 'travel' });
  Object.assign(playerState, at);
  first();
  return render(h(Panels));
}
/** where the player is: by the signpost at home */
let at = { x: 0, z: 0, pendingTeleport: null };
const pins = () => screen.getAllByRole('button').map((it) => it.getAttribute('aria-label') ?? '').filter((name) => /, (you|yours|not open|open to|King Leo's|Cedric's)/.test(name));
const lookAt = (name: string) => fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${name}, `) }));
const shown = () => screen.getByRole('region', { name: 'The place you look at' });
const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;
const locked = () => CHALLENGE_DESTINATIONS.map(({ name }) => pins().find((pin) => pin.startsWith(`${name},`))!.includes('not open to you yet'));

describe('the realm as it is drawn', () => {
  it('has every place there is, on the map and out of the way of the others', () => {
    const ids = [...WORLD_DESTINATIONS.filter(({ id }) => id !== 'template-09'), ...OWN_DESTINATIONS, ...CHALLENGE_DESTINATIONS].map(({ id }) => id);
    expect(Object.keys(SPOTS).sort()).toEqual([...ids, 'home', 'dungeon', 'arena'].sort());
    const all = Object.values(SPOTS).map(({ at }) => at);
    for (const [x, z] of all) expect([Math.abs(x) < HALF_X - 10, Math.abs(z) < HALF_Z - 10]).toEqual([true, true]);
    const nearest = Math.min(...all.flatMap(([x, z], i) => all.slice(i + 1).map(([ox, oz]) => Math.hypot(x - ox, z - oz))));
    expect(nearest).toBeGreaterThan(20); // (on a phone 29 pixels, a pin and a little more: a finger finds each)
  });

  it('has them where they lie: as one would walk to them from home', () => {
    for (const [id, { x, z }] of Object.entries(LOTS)) {
      const { at: [px, pz] } = SPOTS[id];
      expect(Math.hypot(px * EAST - x, pz * SOUTH - z), id).toBeLessThan(180);
      expect(placeOn(px * EAST, pz * SOUTH)).toBe(id);
    }
  });

  it('has room for their names below them, and none on another or on a pin', () => {
    // (at 44 rem across, the least at which they show, .875 rem high; a letter is half as wide as that, or a little more)
    const unit = (HALF_X * 2) / 44, named = Object.entries(SPOTS).filter(([, { no }]) => !no), name = (id: string) => WORLD_DESTINATION_BY_ID[id]?.name ?? 'Your home';
    const boxes = named.map(([id, { at: [x, z] }]) => ({ id, x, z: z + 1.6 * unit, half: (name(id).length * 0.24 * unit) }));
    for (const [i, a] of boxes.entries()) {
      expect(Math.abs(a.x) + a.half).toBeLessThan(HALF_X);
      for (const b of boxes.slice(i + 1)) expect([a.id, b.id, Math.abs(a.x - b.x) > a.half + b.half || Math.abs(a.z - b.z) > unit]).toEqual([a.id, b.id, true]);
      for (const [id, { at: [x, z] }] of Object.entries(SPOTS)) if (id !== a.id) expect([a.id, id, Math.abs(a.x - x) > a.half + unit || Math.abs(a.z - z) > 1.5 * unit]).toEqual([a.id, id, true]);
    }
  });

  it('has a road from home to every place on the mainland, and no tree on it', () => {
    const { ways, trees } = theRealm();
    expect(ways.map(({ line }) => [line[0], line.at(-1)])).toEqual(Object.keys(LOTS).filter((id) => id !== 'ember-isle').map((id) => [HOME, SPOTS[id].at]));
    expect(trees.length).toBeGreaterThan(60);
    for (const { line } of ways) for (const { x, z, r } of trees) line.slice(1).forEach((to, i) => expect(farFromLine(line[i], to, x, z)).toBeGreaterThan(r));
  });
});

describe('the travel map', () => {
  it('goes nowhere until one says so', () => {
    open();
    expect(pins()).toHaveLength(Object.keys(SPOTS).length);
    lookAt('The River Landing');
    expect([game().destination, shown().textContent]).toEqual([null, expect.stringContaining('A quiet place on the river')]);
    fireEvent.click(button(/^Take the cart for \d gold/));
    there();
    expect([game().destination, game().panel]).toEqual(['template-03', 'none']);
  });

  it('takes nobody where they have never been, but shows them the way there', () => {
    open({ visitedWorlds: [] });
    lookAt('The River Landing');
    expect(shown().textContent).toMatch(/\d kilometers by road\. You have never been there/);
    expect((shown().querySelector('.tr-goes button') as HTMLButtonElement | null)?.disabled).not.toBe(false);
    fireEvent.click(button('Show me the way'));
    expect([game().destination, game().panel, boundFor()]).toEqual([null, 'none', 'template-03']);
    showTheWay(null);
  });

  it('says from where the cart goes to whoever is at no signpost, and has no horse there', () => {
    at = { ...at, x: 60, z: -40 };
    const { unmount } = open({ visitedWorlds: ['template-03'] });
    lookAt('The River Landing');
    expect([shown().textContent, button('Ride there').disabled]).toEqual([expect.stringContaining('leaves from the signposts'), true]);
    unmount();
    open({ visitedWorlds: ['template-03'] }, () => {
      horses.h1 = { id: 'h1', x: 62, z: -40, world: null, mounted: false } as never;
      stabledHorses.ids.push('h1');
    });
    lookAt('The River Landing');
    expect([shown().textContent, button('Ride there').disabled]).toEqual([expect.stringMatching(/you would be there at about \d\d:\d0/), false]);
    stabledHorses.ids.length = 0;
    delete horses.h1;
  });

  it('has home on it as well, for whoever is away', () => {
    at = { ...TEMPLATE_ARRIVAL_SPAWN['template-02'], pendingTeleport: null };
    open({ destination: 'template-02' });
    lookAt('Your home');
    fireEvent.click(button(/^Take the cart/));
    there();
    expect([game().destination, playerState.pendingTeleport && Math.hypot(playerState.pendingTeleport.x, playerState.pendingTeleport.z) < 80]).toEqual([null, true]);
  });

  it('opens where one is, and does not go there again', () => {
    open({ destination: 'template-02' });
    expect([shown().querySelector('h2')!.textContent, button(/^You are here/).disabled]).toEqual(['The Tourney Grounds', true]);
  });

  it('goes straight to somebody, who has no name before one has met them', () => {
    open({ completedQuests: ['knights_arms', 'castle_rising', DUNGEON_UNLOCK_QUEST] });
    lookAt('The River Landing');
    const all = [...shown().querySelectorAll('.tr-goes button')].map((it) => it.textContent);
    expect(all).toContain('Somebody you have not met yet');
    fireEvent.click(shown().querySelector('.tr-goes button')!);
    there();
    expect([game().destination, game().discoveredPois.length]).toEqual(['template-03', 1]);
  });

  it('leaves out whoever is at a place that is closed', () => {
    open({ destination: 'challenge-3' });
    expect(shown().querySelector('.tr-goes')).toBeNull();
    lookAt('Challenge Ground I');
    expect(shown().querySelector('.tr-goes')!.textContent).toBe("Richard's post");
  });

  it('tells of outlaws where they have been found, with how strong they are and what that does', () => {
    const river = (strength: number, scouted: boolean) => freshHideouts(0).map((h) => ({ ...h, strength: h.destination === 'template-03' ? strength : 0, scouted }));
    const at = (strength: number, scouted: boolean) => { const { unmount } = open({ destination: 'template-03', hideouts: river(strength, scouted) }), says = shown().textContent!; unmount(); return says; };
    expect(at(3, false)).not.toContain('Reed Wolves');
    expect(at(3, true)).toContain(`The Reed Wolves, a band of outlaws, hide here: a strong band. ${strengthWords(3).effect}`);
    expect(at(4, true)).toContain('they bring a ram');
    expect(at(0, true)).toContain('beaten');
  });

  it('has the crypt and the arena closed for whoever is no knight, and open from home alone', () => {
    const { unmount } = open();
    lookAt('The Sealed Crypt');
    expect([shown().textContent, button(/^Go down/).disabled]).toEqual([expect.stringContaining('closed until you are a knight'), true]);
    unmount();
    const away = open({ completedQuests: [DUNGEON_UNLOCK_QUEST], destination: 'template-02' });
    lookAt('The Endless Arena');
    expect([shown().textContent, button('Enter the Frozen Ring').disabled]).toEqual([expect.stringContaining('only go there from your homestead'), true]);
    away.unmount();
    open({ completedQuests: [DUNGEON_UNLOCK_QUEST] });
    lookAt('The Endless Arena');
    fireEvent.click(button('Enter the Frozen Ring'));
    expect(game().destination).toBe('arena');
  });
});

describe('a later challenge ground needs the one before it', () => {
  it('in a new game all but the first are closed, and travel to one is refused', () => {
    open();
    expect(locked()).toEqual([false, true, true, true, true, true]);
    game().travelTo('challenge-4');
    expect(game().destination).toBeNull();
  });

  // (Challenge V opens once IV is done, no longer once IV was been to: such a save finds V closed again, campaign4.test.ts)
  it('in a save from before that has been to IV, that one is open, and II, III and V are not', () => {
    begin();
    const save = JSON.parse(JSON.stringify(game().toSave())) as SaveGame;
    delete save.campaign;
    save.visitedWorlds = ['challenge-4'];
    game().loadFromSave(save);
    game().setPanel('travel');
    render(h(Panels));
    expect(locked()).toEqual([false, true, true, false, true, true]);
    game().travelTo('challenge-4');
    expect(game().destination).toBe('challenge-4');
  });

  it('and says what opens it', () => {
    const { unmount } = open({ visitedWorlds: ['challenge-2'] });
    lookAt('Challenge Ground III');
    expect(shown().textContent).toContain(lockReason('challenge-3'));
    expect(button(/^Ride there/).disabled).toBe(true);
    unmount();
    open({ campaign: { 'challenge-2': CAMPAIGN_BEATS['challenge-2'].length } });
    lookAt('Challenge Ground III');
    expect(button('Show me the way').disabled).toBe(false);
  });
});

describe('the places on no old map', () => {
  it('are open to everybody from the first day, with a picture that is drawn', () => {
    open({ visitedWorlds: [] });
    for (const { name } of OWN_DESTINATIONS) {
      lookAt(name);
      expect([button('Show me the way').disabled, shown().querySelector('canvas')!.getAttribute('aria-label')]).toEqual([false, name]);
    }
  });

  it('take whoever goes there to the way in, and give something to a guest who comes for the first time', () => {
    for (const { id, loot } of OWN_DESTINATIONS) {
      begin();
      const [[what, some]] = Object.entries(loot!), had = () => game().inventory[what as keyof GameState['inventory']] ?? 0, before = had();
      game().travelTo(id);
      expect([game().destination, playerState.pendingTeleport, had() - before]).toEqual([id, TEMPLATE_ARRIVAL_SPAWN[id], some]);
      game().returnHome();
      game().travelTo(id);
      expect(had() - before).toBe(some);
    }
  });
});
