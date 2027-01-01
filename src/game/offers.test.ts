import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { plate } from '@/testing/ground';
import { jousting } from '@/testing/joust';
import { ownToWorld } from '@/lib/math';
import { assaultState } from './assault';
import { battle } from './battleGoal';
import { buildChallengeState } from './buildChallenge';
import { defendChallengeState, gatherChallengeState, joustChallengeState } from './challengeModes';
import { castleSiege } from './castleState';
import { CASTLE_AT } from './data/castles';
import { DEFAULT_KEYBINDS } from './data/keybinds';
import { OWN_DESTINATIONS, TEMPLATE_ARRIVAL_SPAWN, WORLD_DESTINATIONS } from './data/worlds';
import { addFolk, removeFolk } from './encounters/folk';
import { worldEnv } from './env';
import { mountGround, unmountGround } from './ground';
import { dropKeys, pressKey, releaseKey } from './hotkeys';
import { HOLD_MS, holdOffer, letOfferGo, offerHeld, offerOf } from './offers';
import { playerState, resetPlayerState } from './playerState';
import { siegeState } from './siegeCamp';
import { useGameStore } from './store/gameStore';
import { useLists } from './tilt/now';
import type { FigureLook } from './types';
import { TRIALS } from './trials';

const HERO = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const APPROACH = 'template-01', FIRST = 'challenge-1';
const game = () => useGameStore.getState();
let notes: [text: string, gold?: boolean][] = [];

/** the player comes to `destination`, whose ground lies 4 m up, and stands at (12, -7) of it */
function come(destination: string | null) {
  useGameStore.setState({ destination });
  Object.assign(playerState, { x: 12, z: -7 });
  if (destination) mountGround(destination, plate(0, 4, 0, 50));
}
const key = (code: string) => ({ code, repeat: false, target: null }) as KeyboardEvent;

beforeEach(() => {
  game().newGame(HERO);
  notes = [];
  useGameStore.setState({ paused: false, panel: 'none', buildMode: false, notify: (text, gold) => { notes.push([text, gold]); } });
  vi.useFakeTimers();
});
afterEach(() => {
  useLists.setState({ joust: null });
  letOfferGo();
  resetPlayerState();
  vi.useRealTimers();
  unmountGround();
  for (const s of [buildChallengeState, gatherChallengeState, defendChallengeState, joustChallengeState]) s.active = false;
});

describe('what a place offers', () => {
  it('is its ground, until it is claimed: round the player, at the height they stand at', () => {
    come(APPROACH);
    const claim = offerOf(game())!;
    expect([claim.mark, claim.words, claim.more]).toEqual(['flag', "Claim the King's Approach", 'You get a plot to build on, right where you stand']);
    claim.accept();
    expect(game().claimedWorlds).toEqual({ [APPROACH]: { x: 12, z: -7, groundY: 4 } });
    expect(notes).toEqual([['This land is yours! You can build here now ({build}).', true]]);
    expect(offerOf(game())).toBeNull();
  });

  it('waits for the ground to be there: the one before it is another place\'s', () => {
    come(APPROACH);
    useGameStore.setState({ destination: 'template-02' });
    expect(offerOf(game())).toBeNull();
    mountGround('template-02', plate(0, 1, 0, 50));
    expect(offerOf(game())!.words).toBe('Claim the Tourney Grounds');
  });

  it('is nothing in the middle of a siege or a battle', () => {
    useGameStore.setState({ destination: 'template-05' });
    mountGround('template-05', plate(0, 1, 0, 50));
    castleSiege.on = { stage: 'camp' } as never;
    try { expect(offerOf(game())).toBeNull(); } finally { castleSiege.on = null; }
    battle.now = { title: '', words: '', have: 0, need: 1 };
    try { expect(offerOf(game())).toBeNull(); } finally { battle.now = null; }
    siegeState.on = { destination: 'template-05', stage: 'camp' } as never;
    try { expect(offerOf(game())).toBeNull(); } finally { siegeState.on = null; }
    assaultState.on = { world: 'template-05' } as never;
    try { expect(offerOf(game())).toBeNull(); } finally { assaultState.on = null; }
    // (one that goes on elsewhere is nothing to this place)
    siegeState.on = { destination: 'template-06', stage: 'camp' } as never;
    try { expect(offerOf(game())!.words).toBe('Claim the Rival Castle'); } finally { siegeState.on = null; }
  });

  it('is the ground of a world only where people could live: down in its valley, not on the hills beyond it', () => {
    const { x, z } = TEMPLATE_ARRIVAL_SPAWN[APPROACH], valley = plate(x, 4, z, 40);
    valley.add(...plate(x + 60, 30, z, 20).children); // (up a cliff)
    useGameStore.setState({ destination: APPROACH });
    mountGround(APPROACH, valley);
    const offeredAt = (dx: number) => { Object.assign(playerState, { x: x + dx, z }); return offerOf(game())?.words ?? null; };
    expect([0, 35, 60, 35].map(offeredAt)).toEqual(["Claim the King's Approach", "Claim the King's Approach", null, "Claim the King's Approach"]);
  });

  it('is not where something stands already: neither the hall of a castle, nor its bridge, nor what is beneath them', () => {
    const { x, z, turn } = CASTLE_AT[APPROACH];
    useGameStore.setState({ destination: APPROACH });
    mountGround(APPROACH, plate(x, 4, z, 60));
    /** so many metres in from the foot of the bridge, and up from the ground */
    const offeredAt = (inward: number, up: number) => {
      Object.assign(playerState, ownToWorld({ x, z, turn }, 0, -inward), { y: 4 + up });
      return offerOf(game())?.words ?? null;
    };
    expect([[2, 0.8], [7, 2.7], [7, 0]].map(([inward, up]) => offeredAt(inward, up))).toEqual([null, null, null]);
    // before it and behind it, also in the middle of a jump
    const claim = "Claim the King's Approach";
    expect([offeredAt(-5, 0), offeredAt(-5, 0.9), offeredAt(20, 0)]).toEqual([claim, claim, claim]);
  });

  it('is nothing at home, in the Crypt, in the arena, and where the game has laid a place itself: those are nobody\'s to claim', () => {
    for (const at of [null, 'dungeon', 'arena', ...OWN_DESTINATIONS.map(({ id }) => id)]) {
      come(at);
      expect(offerOf(game()), String(at)).toBeNull();
    }
    const claimable = WORLD_DESTINATIONS.filter((d) => { come(d.id); return offerOf(game()) !== null; });
    expect(claimable).toHaveLength(WORLD_DESTINATIONS.length);
  });

  it('is a feast by the fire at home, unless somebody of the road stands so near that he may offer something himself', () => {
    game().newGame(HERO);
    useGameStore.setState({ inventory: { bread: 10 }, buildings: [{ id: 'f', type: 'campfire', x: 2, z: 2, rot: 0, built: 1 }] });
    Object.assign(playerState, { x: 2, z: 4 });
    worldEnv.time = 0.5;
    expect(offerOf(game())).toMatchObject({ mark: 'horn', words: 'Call a feast' });
    const near = addFolk({ name: 'Bram', what: 'a peddler', look: {} as FigureLook }, { x: 4, z: 6 }, null, 0, { do: 'stand' });
    near.offers = { label: 'Talk to Bram', take: () => {} };
    expect(offerOf(game())).toBeNull();
    near.z = 14;
    expect(offerOf(game())?.words).toBe('Call a feast');
    playerState.z = 12;
    expect(offerOf(game())).toBeNull(); // (away from the fire)
    removeFolk([near]);
    useGameStore.setState({ inventory: { bread: 9 } });
    playerState.z = 4;
    expect(offerOf(game())).toBeNull();
  });

  it('is nothing while there is a joust on: a key pressed in the lists is to claim no land', () => {
    come('template-02');
    expect(offerOf(game())!.words).toBe('Claim the Tourney Grounds');
    jousting();
    expect(offerOf(game())).toBeNull();
    useLists.setState({ joust: null });
    expect(offerOf(game())).not.toBeNull();
  });

  it('is its trial at a challenge ground that is claimed, but not while that runs', () => {
    come(FIRST);
    expect(offerOf(game())!.words).toBe('Claim Challenge Ground I');
    offerOf(game())!.accept();
    notes = [];
    expect(offerOf(game())).toMatchObject({ mark: 'hammer', words: 'Ring the bell', more: 'Build 6 pieces in 90 seconds' });
    offerOf(game())!.accept();
    expect([buildChallengeState.active, notes]).toEqual([true, [[TRIALS.build.toast, true]]]);
    expect(offerOf(game())).toBeNull();
    buildChallengeState.active = false;
    expect(offerOf(game())).not.toBeNull(); // as often as they like
    expect([TRIALS.gather, TRIALS.defend, TRIALS.joust].map(({ words, more }) => `${words} | ${more}`)).toEqual([
      'Run the gathering race | Reach 6 markers in 75 seconds', 'Raise the banner | Keep your foes away from it for 90 seconds', 'Run the ring race | Ride or run through 5 rings while they are gold',
    ]);
  });
});

describe('taking an offer up', () => {
  const claimed = () => APPROACH in game().claimedWorlds;

  it('is done by holding its key for a moment, and once', () => {
    come(APPROACH);
    pressKey(key(DEFAULT_KEYBINDS.accept));
    expect(offerHeld()).toBe(0);
    vi.advanceTimersByTime(300);
    expect([offerHeld(), claimed()]).toEqual([0.5, false]);
    vi.advanceTimersByTime(300);
    expect([offerHeld(), claimed()]).toEqual([0, true]);
    vi.advanceTimersByTime(HOLD_MS * 3);
    expect(notes).toHaveLength(1);
  });

  it('begins anew at each press, and is never more than full, however late it comes', () => {
    come(APPROACH);
    holdOffer();
    vi.advanceTimersByTime(HOLD_MS / 2);
    holdOffer(); // (on a pad as well as on the keyboard, say)
    vi.advanceTimersByTime(HOLD_MS * 0.75);
    expect([offerHeld(), claimed()]).toEqual([0.75, false]);
    const late = vi.spyOn(performance, 'now').mockReturnValue(performance.now() + HOLD_MS);
    expect(offerHeld()).toBe(1);
    late.mockRestore();
  });

  it('comes to nothing when the key comes up too soon, or the window is left', () => {
    come(APPROACH);
    for (const stop of [() => releaseKey(key(DEFAULT_KEYBINDS.accept)), dropKeys]) {
      pressKey(key(DEFAULT_KEYBINDS.accept));
      vi.advanceTimersByTime(HOLD_MS - 1);
      releaseKey(key('KeyW')); // (another key coming up is not it)
      expect(offerHeld()).toBeGreaterThan(0.9);
      stop();
      vi.advanceTimersByTime(HOLD_MS * 2);
      expect([offerHeld(), claimed()]).toEqual([0, false]);
    }
  });

  it('comes to nothing when the game is paused or a window opens meanwhile, and does not begin in one', () => {
    come(APPROACH);
    for (const busy of [{ paused: true }, { panel: 'quests' as const }, { buildMode: true }]) {
      holdOffer();
      useGameStore.setState(busy);
      vi.advanceTimersByTime(HOLD_MS);
      expect(claimed()).toBe(false);
      holdOffer();
      expect(offerHeld()).toBe(0);
      vi.advanceTimersByTime(HOLD_MS);
      useGameStore.setState({ paused: false, panel: 'none', buildMode: false });
      expect(claimed()).toBe(false);
    }
  });

  it('takes up what was offered as the key went down, and nothing that has come in its place since', () => {
    come(FIRST);
    holdOffer();
    vi.advanceTimersByTime(HOLD_MS / 2);
    offerOf(game())!.accept(); // (claimed by a tap on the words, say)
    vi.advanceTimersByTime(HOLD_MS);
    expect([FIRST in game().claimedWorlds, buildChallengeState.active]).toEqual([true, false]);
  });

  it('with nothing on offer the key does nothing', () => {
    come(null);
    holdOffer();
    expect(offerHeld()).toBe(0);
    vi.advanceTimersByTime(HOLD_MS);
    expect(notes).toEqual([]);
  });
});
