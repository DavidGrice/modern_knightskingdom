// A joust as the player's own frame moves it on: from Richard's offer to whoever wins.
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { wrapAngle } from '@/lib/math';
import { mulberry32 } from '@/lib/rng';
import { SADDLE_Y } from '@/lib/horses';
import { UNIT } from '@/lib/scale';
import { foe } from '@/testing/foes';
import { piece } from '@/testing/foe';
import { plate } from '@/testing/ground';
import { begin, game } from '@/testing/session';
import { combatState, useEnemyStore } from '../combat';
import { castIn } from '../data/npcs';
import { prizeFor, RICHARD as HIM, RIVALS } from '../data/tilt';
import { EYE_HEIGHT } from '../data/world';
import { placeAt } from '../data/worlds';
import { yawTo } from '../facing';
import { mountGround, unmountGround } from '../ground';
import { leftAlone } from '../herd';
import { playerHolds } from '../inHand';
import { findTarget } from '../interaction/findTarget';
import { performAction } from '../interaction/performAction';
import { runKnockOutHooks } from '../knockOutHooks';
import { relocate } from '../playerPhysics/locomotion';
import { playerState } from '../playerState';
import { eyeHeight, horses, mountHorse, registerHorse, resetRiding, ridingState, seesFromWithin } from '../riding';
import { useGameStore } from '../store/gameStore';
import { meetAt } from './course';
import { LISTS, LISTS_WORLD } from './grounds';
import { endTilt, rider, rideTheLists, startTilt, tiltOffer } from './lists';
import { joustNow } from './now';
import { UNSTEADY, wander } from './rules';

/** (he comes to the Grounds once this is done) */
const DONE = ['forge_ahead'];
const STEED = 'horse2', HOME = placeAt(LISTS_WORLD, 'steed'), RICHARD = placeAt(LISTS_WORLD, 'richard'), GROUND = 4;
/** the middle of his chest over his saddle (metres) */
const CHEST = 22.5 * UNIT;
/** what the dice say of Richard's blow */
const HE = { falls: 0.01, hitsTheChest: 0.2, misses: 0.95 };
let dice = HE.misses, said: string[] = [];

const camera = new THREE.PerspectiveCamera(), pos = { current: camera.position }, yaw = { current: 0 }, pitch = { current: 0 };
const ctx = { camera, pos, yaw, grounded: { current: true }, talkCooldown: { current: 0 }, vel: { current: new THREE.Vector3() } };
const offered = () => { camera.rotation.set(pitch.current, yaw.current, 0, 'YXZ'); camera.updateMatrixWorld(true); return findTarget(ctx, game()); };

beforeEach(() => {
  begin({ destination: LISTS_WORLD, completedQuests: DONE, notify: (text) => { said.push(text); } });
  registerHorse(STEED, 'l7339200', HOME.x, HOME.z, LISTS_WORLD);
  mountGround(LISTS_WORLD, plate(LISTS.x, GROUND, LISTS.z, 120));
  Object.assign(combatState, { blocking: false, flash: 0 });
  dice = HE.misses;
  said = [];
  vi.spyOn(Math, 'random').mockImplementation(() => dice);
});
afterEach(() => {
  vi.restoreAllMocks();
  endTilt('left');
  resetRiding();
  delete horses[STEED];
  unmountGround();
  useEnemyStore.getState().clear();
  playerState.pendingTeleport = null;
});

/** looks at Richard's chest from where the rider is now, so far beside it (radians to the left) and over it */
function aim(aside = 0, over = 0) {
  const { tilt } = joustNow()!, me = rider(tilt, 'mine'), he = rider(tilt, 'his');
  yaw.current = yawTo(me, he) + aside;
  pitch.current = Math.atan2(CHEST - EYE_HEIGHT, Math.hypot(he.x - me.x, he.z - me.z)) + over;
}
/** one frame, as components/fps/PlayerController.tsx has it */
function frame(dt: number, hand?: () => void) {
  relocate(pos, yaw);
  hand?.();
  rideTheLists(pos, yaw, pitch, dt);
}
/** goes on until it is over, or for so many seconds; `each` sees every frame */
function ride({ fps = 60, hand, seconds = 200, each }: { fps?: number; hand?: () => void; seconds?: number; each?: () => void } = {}) {
  for (let i = 0; i < seconds * fps && joustNow(); i++) {
    frame(1 / fps, hand);
    if (joustNow()) each?.();
  }
}
const start = () => tiltOffer(game())!.accept!();
/** until the two meet, and no farther */
const untilMet = (how: Parameters<typeof ride>[0] = {}) => { const { tilt } = joustNow()!; while (!tilt.met) ride({ ...how, seconds: 1 / 60 }); return tilt.met; };

describe("Richard's offer", () => {
  it('is his alone, and only at the Tourney Grounds', () => {
    expect(tiltOffer(game())).toMatchObject({ title: 'Ride against Richard', button: 'Joust' });
    expect([tiltOffer(game(), 'queen'), tiltOffer({ ...game(), destination: null }), tiltOffer({ ...game(), destination: 'template-01' }), tiltOffer({ ...game(), completedQuests: [] })]).toEqual([null, null, null, null]);
    start();
    expect(tiltOffer(game())).toBeNull();
  });

  it('has no button, but says why not, while they cannot ride', () => {
    const why = () => { const { words, button } = tiltOffer(game())!; expect(button).toBeUndefined(); return words; };
    const off = (dx: number, dz: number) => ({ buildings: [piece('b', 'mc001', LISTS.x + dx, LISTS.z + dz, { world: LISTS_WORLD })] });
    for (const [dx, dz] of [[0, 0], [2, 15], [-2, -18]]) {
      useGameStore.setState(off(dx, dz));
      expect(why()).toMatch(/^You have built where the horses/);
    }
    for (const [dx, dz] of [[9, 0], [0, 30]]) {
      useGameStore.setState(off(dx, dz));
      expect(tiltOffer(game())!.button).toBe('Joust');
    }
    const robber = foe(LISTS.x + 20, LISTS.z, 'bandit', LISTS_WORLD);
    expect(why()).toMatch(/^There are foes about/);
    robber.mob.x += 60;
    expect(tiltOffer(game())!.button).toBe('Joust');
    delete horses[STEED];
    expect(why()).toMatch(/^My horse is not here/);
  });

  it('is made to a rider who comes up to him, too, with the reason if they cannot ride', () => {
    mountHorse(STEED);
    pos.current.set(RICHARD.x, GROUND + eyeHeight(), RICHARD.z - 3);
    expect(offered()).toMatchObject({ kind: 'joust', label: 'Joust with Richard' });
    foe(LISTS.x, LISTS.z, 'bandit', LISTS_WORLD);
    performAction(ctx, offered()!, game());
    expect([joustNow(), said]).toEqual([null, [expect.stringMatching(/^There are foes about/)]]);
    useEnemyStore.getState().clear();
    performAction(ctx, offered()!, game());
    expect(joustNow()).not.toBeNull();
    pos.current.z = RICHARD.z - 30;
    endTilt('left');
    mountHorse(STEED);
    expect(offered()).toMatchObject({ kind: 'dismount' });
  });
});

describe('a joust', () => {
  it('puts the two on their horses at either end of the rail, with a lance and a shield, and he is not at his post meanwhile', () => {
    const post = () => castIn(LISTS_WORLD, DONE, {}).some(({ id }) => id === 'richard');
    expect(post()).toBe(true);
    start();
    frame(1 / 60);
    expect([ridingState.horseId, horses[STEED].mounted, post()]).toEqual([STEED, true, false]);
    const { tilt } = joustNow()!, me = rider(tilt, 'mine'), he = rider(tilt, 'his');
    expect([pos.current.x, pos.current.y, pos.current.z]).toEqual([me.x, expect.closeTo(GROUND + SADDLE_Y + EYE_HEIGHT, 6), me.z]);
    expect(Math.hypot(he.x - me.x, he.z - me.z)).toBeGreaterThan(30);
    // (they look at each other, and hold what they need though they own neither)
    expect([wrapAngle(yaw.current - yawTo(me, he)), wrapAngle(he.yaw - me.yaw - Math.PI)]).toEqual([expect.closeTo(0, 1), expect.closeTo(0, 6)]);
    expect(playerHolds()).toMatchObject({ has: 'lance', shield: true });
    endTilt('left');
    expect([post(), playerHolds().shield]).toEqual([true, false]);
  });

  it.each([30, 60, 144])('is won by whoever keeps their lance on him, at %i frames a second, and he falls', (fps) => {
    start();
    const heights = new Set<number>();
    ride({ fps, hand: aim, each: () => heights.add(+pos.current.y.toFixed(3)) });
    // (one pass, as he fell in it)
    expect(said.filter((text) => text.startsWith('You hit him squarely'))).toHaveLength(1);
    expect(said).toContain('You win the joust against Richard! You earn 40 gold.');
    expect([game().inventory.gold, game().reputation.richard]).toEqual([40, 12]);
    expect(game().chronicle).toEqual([expect.objectContaining({ kind: 'joust', name: 'Richard' })]);
    expect([...heights]).toEqual([+(GROUND + SADDLE_Y + EYE_HEIGHT).toFixed(3)]);
    // all is as it was
    expect([joustNow(), ridingState.active, ridingState.heading, ridingState.thrown]).toEqual([null, false, null, null]);
    expect(horses[STEED]).toMatchObject({ mounted: false, out: false, homeX: HOME.x, homeZ: HOME.z, pause: 10 });
  });

  it('lets the steed stand for ten seconds, and then go home, round the end of the rail if it is on the far side of that', () => {
    dice = HE.falls;
    start();
    ride({ hand: () => aim(1) });
    const steed = horses[STEED];
    expect(steed.x).toBeLessThan(LISTS.x);
    vi.mocked(Math.random).mockImplementation(mulberry32(3));
    let stood = 0, x = steed.x, crossed = NaN;
    for (let t = 0; t < 90; t += 1 / 30) {
      if (!leftAlone(steed, game(), 1 / 30) && stood === t) stood = t + 1 / 30;
      if ((x < LISTS.x) !== (steed.x < LISTS.x)) crossed = Math.abs(steed.z - LISTS.z);
      x = steed.x;
    }
    expect(stood).toBeCloseTo(10, 0);
    // (the rail is 14 m long)
    expect(crossed).toBeGreaterThan(7.5);
    expect(Math.hypot(steed.x - HOME.x, steed.z - HOME.z)).toBeLessThan(15);
  });

  it('is no place for a player who does nothing, though their look stays on him of itself: the lance wanders off, and whoever brings it back wins', () => {
    vi.mocked(Math.random).mockImplementation(mulberry32(7));
    /** of 200 jousts, how many are won */
    const won = (hand?: () => void, foe = HIM) => {
      said = [];
      for (let i = 0; i < 200; i++) { startTilt(foe); ride({ fps: 20, hand }); }
      return said.filter((text) => text.startsWith('You win the joust')).length / 200;
    };
    /** a hand that is so many seconds behind the lance, as anybody's is */
    const behind = (seconds: number) => () => {
      const { tilt } = joustNow()!;
      if (tilt.part !== 'rides' || tilt.met) return;
      const now = wander(tilt.at, tilt.seed), was = wander(Math.max(0, tilt.at - seconds), tilt.seed);
      aim(now.yaw - was.yaw, now.pitch - was.pitch);
    };
    const [idle, slow, quick] = [won(), won(behind(0.4)), won(behind(0.2))];
    expect(idle).toBeLessThan(0.3);
    expect([slow > idle + 0.2, quick > slow + 0.1, quick > 0.7]).toEqual([true, true, true]);
    // (and of Cedric's men the one is easier to beat than Richard, and the other harder)
    for (const foe of RIVALS) expect(won(undefined, foe), foe.name).toBeLessThan(0.3);
    const [weezil, gilbert] = RIVALS.map((foe) => won(behind(0.4), foe));
    expect([weezil > slow + 0.08, gilbert < slow - 0.05]).toEqual([true, true]);
  });

  it('is more of a task behind a shield: the lance wanders farther', () => {
    const wandered = (blocking: boolean) => {
      combatState.blocking = blocking;
      start();
      let last = NaN, way = 0;
      const { tilt } = joustNow()!;
      untilMet({ each: () => {
        const off = wrapAngle(yaw.current - yawTo(rider(tilt, 'mine'), rider(tilt, 'his')));
        if (tilt.part === 'rides' && !Number.isNaN(last)) way += Math.abs(off - last);
        if (tilt.part === 'rides') last = off;
      } });
      endTilt('left');
      return way;
    };
    expect(wandered(true) / wandered(false)).toBeGreaterThan(UNSTEADY - 0.2);
  });

  it('gives the same blow to the same hand however many frames a second there are', () => {
    const lands = [20, 30, 60, 144].map((fps) => {
      start();
      const { tilt } = joustNow()!;
      let at = 0;
      // (a hand that turns steadily to the right, by 5 degrees in all)
      ride({ fps, hand: () => { if (tilt.part === 'rides' && !tilt.met) { yaw.current -= 0.03 / fps; at++; } }, seconds: 6 });
      const { mine } = tilt.points;
      endTilt('left');
      return [mine, at > 0];
    });
    expect(new Set(lands.map(String)).size).toBe(1);
  });

  it('goes the way the horse knows, wherever the player looks', () => {
    start();
    const { tilt } = joustNow()!;
    ride({ seconds: 7, hand: () => { yaw.current += 0.3; }, each: () => {
      const me = rider(tilt, 'mine');
      expect([pos.current.x, pos.current.z, ridingState.heading]).toEqual([me.x, me.z, me.yaw]);
    } });
  });

  it('throws the player at a square blow, unless they hold their shield up: they lie there, get up, and have lost', () => {
    dice = HE.falls;
    start();
    const lies = [...Array(2)].map(() => 0);
    untilMet({ hand: () => aim(1) });
    expect([ridingState.active, ridingState.thrown, seesFromWithin(), eyeHeight()]).toEqual([false, 0.45, true, 0.45]);
    const at = { x: pos.current.x, z: pos.current.z };
    expect(horses[STEED].mounted).toBe(false);
    let last = 0;
    ride({ each: () => {
      expect([pos.current.x, pos.current.z]).toEqual([at.x, at.z]);
      expect(pos.current.y).toBeGreaterThanOrEqual(last);
      last = pos.current.y;
      if (ridingState.thrown === 0.45) lies[0]++;
      expect(offered()).toBeNull(); // (nothing is offered to whoever lies on the sand)
    } });
    expect(lies[0] / 60).toBeCloseTo(1.6, 1);
    expect(last).toBeCloseTo(GROUND + EYE_HEIGHT, 6);
    expect([said.at(-1), game().inventory.gold ?? 0, game().chronicle, seesFromWithin()]).toEqual(['Richard wins the joust.', 0, [], false]);
    expect([horses[STEED].homeX, horses[STEED].homeZ]).toEqual([HOME.x, HOME.z]);

    combatState.blocking = true;
    start();
    expect(untilMet({ hand: () => aim(1) })).toEqual({ mine: 'miss', his: 'chest' });
    expect(ridingState.active).toBe(true);
  });

  it('is heard as the horse gallops, and only then, and leaves the player neither at a gallop nor with a dodge to come', () => {
    dice = HE.falls;
    Object.assign(combatState, { galloping: true, sprinting: true });
    const loops = vi.spyOn(audio, 'setLoop'), loud = () => loops.mock.lastCall![1];
    start();
    const { tilt } = joustNow()!, ready: number[] = [], rides: number[] = [], lies: number[] = [];
    ride({ hand: () => aim(1), each: () => { (tilt.met ? lies : tilt.part === 'ready' ? ready : rides).push(loud()); combatState.dodgeQueued = true; } });
    expect([Math.max(...ready), Math.max(...rides), Math.max(...lies), loud()]).toEqual([0, expect.closeTo(0.5, 2), 0, 0]);
    expect(loops.mock.calls.every(([name]) => name === 'canter')).toBe(true);
    expect([combatState.galloping, combatState.sprinting]).toEqual([false, false]);
    start();
    combatState.dodgeQueued = true;
    frame(1 / 60);
    expect(combatState.dodgeQueued).toBe(false);
  });

  it('gives back the horse one came on: it stands where it was mounted', () => {
    Object.assign(registerHorse('horse0', 'l7339211', -50, 8), { x: -50, z: 8 });
    mountHorse('horse0');
    start();
    expect([ridingState.horseId, horses.horse0]).toEqual([STEED, expect.objectContaining({ mounted: false, out: false, x: -50, z: 8 })]);
    delete horses.horse0;
  });

  it('is broken off when the player builds where the horses run, but not once it is decided', () => {
    const build = () => useGameStore.setState({ buildings: [piece('b', 'mc001', LISTS.x, LISTS.z, { world: LISTS_WORLD })] });
    start();
    ride({ seconds: 4 });
    build();
    frame(1 / 60);
    expect([joustNow(), ridingState.active, game().inventory.gold ?? 0]).toEqual([null, false, 0]);
    useGameStore.setState({ buildings: [] });
    start();
    untilMet({ hand: aim });
    build();
    // (nor can it be left then: the prize is all but in one's hand)
    ride({ each: () => expect(offered()).toBeNull() });
    expect(said).toContain('You win the joust against Richard! You earn 40 gold.');
  });

  it('counts for the errands that ask for jousts, by every pass that hits him', () => {
    useGameStore.setState({ sideQuest: { npcId: 'richard', questId: 'r_lists', have: 0 } });
    start();
    untilMet({ hand: aim });
    expect(game().sideQuest!.have).toBe(1);
    endTilt('left');
    start();
    untilMet({ hand: () => aim(1) });
    expect(game().sideQuest!.have).toBe(1);
  });

  it('is won and lost against the others as against Richard, with a prize, a name and words of their own', async () => {
    const { useSubtitle } = await import('../subtitles');
    for (const foe of RIVALS) {
      begin({ destination: LISTS_WORLD, completedQuests: DONE, notify: (text) => { said.push(text); } });
      startTilt(foe);
      expect(useSubtitle.getState().line).toEqual({ speaker: foe.name, text: foe.says.before[0] });
      ride({ hand: aim });
      const gold = prizeFor('won', foe).gold;
      expect(said).toContain(`You win the joust against ${foe.name}! You earn ${gold} gold.`);
      expect([game().inventory.gold, game().reputation, game().chronicle]).toEqual([gold, {}, [expect.objectContaining({ kind: 'joust', name: foe.name })]]);
      const { line } = useSubtitle.getState();
      expect([line!.speaker, foe.says.after.won.down.includes(line!.text)]).toEqual([foe.name, true]);
    }
  });

  it('may be left from the saddle, for no prize and no blame', () => {
    start();
    ride({ seconds: 5 });
    const leave = offered()!;
    expect(leave).toMatchObject({ id: 'leave', kind: 'joust', label: 'Leave the joust' });
    expect(leave.duration).toBeGreaterThan(0.5); // (held, as a press may be a slip)
    const xp = game().xp.combat;
    performAction(ctx, leave, game());
    expect([joustNow(), ridingState.active, game().xp.combat, game().inventory.gold ?? 0, game().chronicle]).toEqual([null, false, xp, 0, []]);
    expect(horses[STEED]).toMatchObject({ out: false, homeX: HOME.x, homeZ: HOME.z });
  });

  it('ends with nothing left of it when the player is knocked out, goes elsewhere, or begins another game', () => {
    const ends: Record<string, () => void> = {
      'knocked out': runKnockOutHooks,
      'gone elsewhere': () => { useGameStore.setState({ destination: null }); frame(1 / 60); },
      'another game': () => begin(),
    };
    for (const [what, end] of Object.entries(ends)) {
      useGameStore.setState({ destination: LISTS_WORLD, completedQuests: DONE });
      start();
      dice = HE.falls;
      untilMet({ hand: () => aim(1) });
      frame(1 / 60);
      expect(ridingState.thrown, what).not.toBeNull();
      end();
      expect([joustNow(), ridingState.heading, ridingState.thrown], what).toEqual([null, null, null]);
    }
  });

  it('meets when the course says so', () => {
    start();
    const { tilt } = joustNow()!;
    untilMet();
    expect(tilt.at - meetAt(...tilt.tops)).toBeLessThan(1 / 60 + 1e-9);
  });
});
