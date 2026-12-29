// A foe who is kept from where he would go: he finds the way there is, and with none he turns on what is in his way. Nobody
// stands before a wall for good, and the raid with them.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { ownToWorld } from '@/lib/math';
import { mulberry32 } from '@/lib/rng';
import { DT, foe, piece, ring, stood } from '@/testing/foe';
import { plate } from '@/testing/ground';
import { useEnemyStore } from '../combat';
import { placedAt } from '../data/buildables';
import { registerDefender, resetDefenders } from '../defenders';
import { mountGround, unmountGround } from '../ground';
import { getNavGrid, navReachable, rebuildNav } from '../navgrid';
import { playerState } from '../playerState';
import { footIsFree, ladderFoot, raiderLadderState, resetRaiderLadder, takesLadder } from '../raiderLadder';
import { useGameStore } from '../store/gameStore';
import type { CharacterConfig, PlacedBuilding } from '../types';
import { newRouteFrame } from './movement';
import { holdBack, stand, turnsOnIt } from './frame';
import { guardOnMyWall, keepInReach, siegeWay } from './targeting';

const HERO: CharacterConfig = { name: 'Held', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const game = () => useGameStore.getState();
const X = 40, Z = -40;
const was = { x: playerState.x, y: playerState.y, z: playerState.z };
const playerAt = (x: number, z: number) => Object.assign(playerState, { x, y: 0, z });
/** the pieces that were wrecked, by their ids */
const wrecked = () => game().buildings.filter((b) => b.built !== 1).map((b) => b.id);
/** so many barrels in a circle about a spot */
const barrels = (x: number, z: number, r: number, n: number) => Array.from({ length: n }, (_, i) => (
  piece(`b${i}`, 'barrel', x + Math.cos((i / n) * 2 * Math.PI) * r, z + Math.sin((i / n) * 2 * Math.PI) * r)
));

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  vi.spyOn(audio, 'playAt').mockImplementation((() => null) as never);
  vi.spyOn(audio, 'playVoice').mockImplementation((() => undefined) as never);
  vi.spyOn(Math, 'random').mockImplementation(mulberry32(7));
  game().newGame(HERO);
  useEnemyStore.getState().clear();
  useGameStore.setState({ nodes: [], notify: () => {}, inventory: { wood: 50 } });
  playerAt(150, -150);
});
afterEach(() => {
  vi.restoreAllMocks();
  newRouteFrame(Infinity);
  unmountGround();
  Object.assign(raiderLadderState, { active: false, planted: false });
  Object.assign(playerState, was);
});

/** round the ring, so many metres from its middle */
const from = (part: number, far: number) => [X + Math.cos(part * 2 * Math.PI) * far, Z + Math.sin(part * 2 * Math.PI) * far] as const;

describe('through an open gate', () => {
  it('all of a pack come in, whichever shoulder of the player they make for', () => {
    playerAt(X, Z);
    stood(ring('mc001', X, Z, 12, { gate: true }));
    for (let id = 7; id < 14; id++) {
      for (const part of [0.1, 0.35, 0.6, 0.85]) {
        const him = foe(...from(part, 21), { id, raid: true }, { alertT: 1e9 });
        expect([id, part, him.until(60, () => him.mob.state === 'attack') < 60, wrecked()]).toEqual([id, part, true, []]);
      }
    }
  });

  it('a thief comes to a store that stands close to the wall, and not to the wrong side of that', () => {
    for (const [x, z] of [[46, -44.5], [34, -45.5], [46.5, -40]]) {
      stood([...ring('palisade', X, Z, 8, { gate: true }), piece('store', 'storehouse', x, z)]);
      const him = foe(X, Z + 26, { raid: true, thief: true });
      expect([x, z, him.until(60, () => !!him.mob.fleeing) < 60, wrecked()]).toEqual([x, z, true, []]);
    }
  });
});

describe('with no way in', () => {
  const store = piece('store', 'stockpile', X, Z);
  const thiefGets = (pieces: PlacedBuilding[], part: number) => {
    stood([...pieces, store]);
    useGameStore.setState({ inventory: { wood: 50 } }); // (the thief before him took of it)
    expect(navReachable(...from(part, 20), X, Z)).toBe(false);
    const him = foe(...from(part, 20), { raid: true, thief: true });
    return him.until(90, () => !!him.mob.fleeing) < 90;
  };

  it('a thief breaks into the tightest pen, whatever it is made of', () => {
    for (const part of [0, 0.3, 0.6]) {
      expect(['palisades', part, thiefGets(ring('palisade', X, Z, 2), part), wrecked().length]).toEqual(['palisades', part, true, 1]);
      expect(['barrels', part, thiefGets(barrels(X, Z, 1.8, 14), part)]).toEqual(['barrels', part, true]);
    }
  });

  it('a raider gets at a player who has shut themself in with barrels, over them or through them', () => {
    playerAt(X, Z);
    for (const [r, n, isBroken] of [[1.2, 9, false], [2.6, 20, true]] as const) {
      for (const part of [0, 0.3, 0.6]) {
        stood(barrels(X, Z, r, n));
        const him = foe(...from(part, 14), { raid: true });
        expect([r, part, him.until(60, () => him.mob.state === 'attack' && Math.hypot(him.mob.x - X, him.mob.z - Z) < 2.4) < 60, wrecked().length > 0])
          .toEqual([r, part, true, isBroken]);
      }
    }
  });

  it('goes up to a wall as large as it was built and whichever way it is turned, and gets through it', () => {
    playerAt(X, Z);
    for (const type of ['palisade', 'mc001']) {
      for (const [scale, by] of [[2, 0], [0.6, 0], [1, 0.4], [1, 0.8], [1.5, 0.8]] as const) {
        // (a ring of pieces that are so much larger is so much larger itself)
        const at = (b: PlacedBuilding) => ownToWorld({ x: X, z: Z, turn: by }, (b.x - X) * scale, (b.z - Z) * scale);
        stood(ring(type, X, Z, 8).map((b) => ({ ...b, ...placedAt(type, { ...at(b), y: 0, turn: (b.rot * Math.PI) / 2 + by }), scale })));
        const him = foe(...from(0.3, 14 + 8 * scale), { raid: true }, { alertT: 1e9 });
        expect([type, scale, by, him.until(60, () => him.mob.state === 'attack' && Math.hypot(him.mob.x - X, him.mob.z - Z) < 2.4) < 60, wrecked().length]).toEqual([type, scale, by, true, 1]);
      }
    }
  });

  it('he batters a wall only where there is room for him to stand', () => {
    stood(ring('palisade', X, Z, 8));
    const at = siegeWay(game(), X + 20, Z + 2, X, Z)!.at(-1)!;
    // a barrel stands there, or sticks out of the wall
    for (const dx of [0.2, -0.8]) {
      stood([...ring('palisade', X, Z, 8), piece('b', 'barrel', at.x + dx, at.z)]);
      const other = siegeWay(game(), X + 20, Z + 2, X, Z)!.at(-1)!;
      expect(Math.hypot(other.x - at.x, other.z - at.z)).toBeGreaterThan(2);
    }
  });

  it('a thief leaves the store that he cannot get at, with nothing in his way that he could break', () => {
    // trees, between which nobody gets through
    const nodes = Array.from({ length: 12 }, (_, i) => ({ id: `t${i}`, kind: 'tree', scale: 1, respawnAt: null, x: X + Math.cos((i / 6) * Math.PI) * 3, z: Z + Math.sin((i / 6) * Math.PI) * 3 }));
    useGameStore.setState({ nodes: nodes as never });
    stood([store]);
    const him = foe(...from(0.1, 14), { raid: true, thief: true });
    expect([him.until(60, () => !him.data.thief) < 60, wrecked()]).toEqual([true, []]);
  });

  it('raiders who come for a claimed plot break through the wall round it, and those of no raid do not', () => {
    const world = 'template-01', plot = { x: X, z: Z };
    useGameStore.setState({ destination: world, claimedWorlds: { [world]: plot } } as never);
    mountGround(world, plate(X, 0, Z, 60));
    playerAt(X + 3, Z + 3);
    for (const [sentThere, comes] of [[plot, true], [undefined, false]] as const) {
      stood(ring('palisade', X, Z, 12, { gate: true, world }), { gate: false });
      getNavGrid(world).recentre(X, Z);
      getNavGrid(world).rebuild();
      const him = foe(...from(0.3, 25), { world }, { plot: sentThere, alertT: 1e9 });
      expect([comes, him.until(60, () => Math.hypot(him.mob.x - X, him.mob.z - Z) < 9) < 60, wrecked().length]).toEqual([comes, comes, comes ? 1 : 0]);
    }
  });
});

describe('how he takes it', () => {
  const wall = () => stood(ring('palisade', X, Z, 8));
  /** he goes at the south wall for so long, before it, and gets nowhere */
  const goesAtIt = (him: ReturnType<typeof foe>, seconds: number) => {
    for (let t = 0; t < seconds; t += DT) {
      him.mob.z -= 0.05;
      holdBack(him.frame, DT);
      stand(him.frame.group.current!, him.mob, 0);
    }
    return turnsOnIt(him.frame, DT, () => true);
  };
  const comes = (state: 'chase' | 'attack' = 'chase') => {
    const him = foe(X, Z + 8.9, { raid: true }, { state });
    stand(him.frame.group.current!, him.mob, 0);
    return him;
  };

  it('turns on what keeps him from his way for some seconds, till he is somewhere else', () => {
    wall();
    const him = comes();
    expect([goesAtIt(him, 1.5), goesAtIt(him, 1)]).toEqual([false, true]);
    Object.assign(him.mob, { z: Z + 14 });
    holdBack(him.frame, DT);
    expect(turnsOnIt(him.frame, DT, () => true)).toBe(false);
  });

  it('starts anew once he has come to blows', () => {
    wall();
    const him = comes();
    expect(goesAtIt(him, 1.5)).toBe(false);
    him.mob.state = 'attack';
    holdBack(him.frame, DT);
    him.mob.state = 'chase';
    expect(goesAtIt(him, 1)).toBe(false);
  });

  it('waits his turn behind his own, which nobody is to pay for', () => {
    stood([]);
    const waits = (isShoved: boolean) => {
      const him = comes();
      for (let t = 0; t < 6; t += DT) holdBack(him.frame, DT, isShoved);
      return turnsOnIt(him.frame, DT, () => true);
    };
    expect([waits(true), waits(false)]).toEqual([false, true]);
  });

  it('batters even an open gate, if that is all that bars him, and any wall before it', () => {
    const target = (pieces: PlacedBuilding[], batters: number) => {
      stood(pieces, { gate: true });
      const { data, frame } = foe(X, Z + 1, { raid: true });
      return keepInReach(data, game(), true, { ...frame.path.current, batters }).target?.buildingId;
    };
    const gate = piece('gate', 'gate', X, Z), wallBeside = piece('w', 'palisade', X + 4, Z + 0.5);
    expect([target([gate], 0), target([gate], 5), target([gate, { ...wallBeside, x: X + 2.4 }], 5)]).toEqual([undefined, 'gate', 'w']);
  });
});

describe('up on the wall', () => {
  afterEach(() => resetDefenders(new Set()));
  it('he goes only for a guard who is on the same floor as he, and near enough', () => {
    const villagers = [{ id: 'g1', job: 'defender' }] as never;
    const finds = (y: number, x: number, elevated = true) => {
      Object.assign(registerDefender('g1', x, y, 0), { x, y, elevated });
      return guardOnMyWall({ x: 0, z: 0, elevated: true, postY: 3.84 } as never, { villagers }).id;
    };
    expect([finds(3.84, 4), finds(7.68, 4), finds(3.84, 9), finds(3.84, 4, false)]).toEqual(['g1', '', '', '']);
  });
});

describe("the raiders' ladder", () => {
  /** the player's castle, with a walk on all but its north side, and this besides */
  const castle = (...pieces: PlacedBuilding[]) => {
    game().foundKeep(0, 0, 0);
    const parts = { nw: 'corner_turret', ne: 'corner_turret', sw: 'corner_turret', se: 'corner_turret', e: 'wall_crenel', s: 'wall_crenel', w: 'wall_crenel', n: 'gatehouse' };
    useGameStore.setState({ buildings: [...game().buildings, ...pieces], keep: { ...game().keep!, parts, built: Object.fromEntries(Object.keys(parts).map((k) => [k, 1])) } });
    rebuildNav();
  };

  it('comes for no wall that something was built before, and nobody waits at its foot if that is built later', () => {
    castle();
    expect(['n', 'e', 's', 'w'].map(takesLadder)).toEqual([false, true, true, true]);
    resetRaiderLadder('e');
    Object.assign(raiderLadderState, { planted: true, x: raiderLadderState.baseX, z: raiderLadderState.baseZ });
    const foot = ladderFoot({ x: 0, z: 0 });
    const climber = foe(24, 3, { raid: true });
    expect(climber.until(60, () => !!climber.mob.elevated)).toBeLessThan(20);

    // nor where there is room for whoever climbs it, and none for the ladder itself
    castle(piece('b', 'barrel', raiderLadderState.baseX - 0.6, raiderLadderState.baseZ + 0.9));
    expect([takesLadder('e'), footIsFree()]).toEqual([false, true]);
    castle(piece('house', 'storehouse', foot.x + 0.5, foot.z));
    expect([takesLadder('e'), footIsFree()]).toEqual([false, false]);
    playerAt(24, 12);
    const him = foe(24, 0, { raid: true });
    expect(him.until(20, () => him.mob.state === 'attack')).toBeLessThan(20);
  });

  it.each([['with the player in there', 1, 1], ['wherever the player is', 150, -150]])('may stand behind a shut gate: they break in to get to it, %s', (_, x, z) => {
    castle(...ring('palisade', 0, 0, 16, { gate: true }));
    useGameStore.setState({ gateOpen: { gate: false } });
    rebuildNav();
    playerAt(x, z);
    resetRaiderLadder('s');
    Object.assign(raiderLadderState, { planted: true, x: raiderLadderState.baseX, z: raiderLadderState.baseZ });
    const pack = [0, 1].map((i) => foe(i * 2 - 1, 24, { id: 11 + i, raid: true }));
    useEnemyStore.setState({ enemies: pack.map(({ data }) => data) });
    const isUp = () => pack.every(({ mob }) => !!mob.elevated);
    let seconds = 0;
    for (; seconds < 90 && !isUp(); seconds++) {
      for (let n = 0; n < 1 / DT; n++) for (const him of pack) if (!him.mob.elevated) him.frames(1);
      rebuildNav();
    }
    expect([seconds < 90, wrecked()]).toEqual([true, ['gate']]);
  });
});
