// A raider beaten, bound, led to a jail and locked up there, or let go on the way, as the player does it.
import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { foe as anywhere } from '@/testing/foes';
import { piece, ring } from '@/testing/foe';
import { begin, game } from '@/testing/session';
import { captainOf } from '../captains';
import { isCaptainOut } from '../combat/captain';
import { combatState, damagePlayer, resolveEnemyKill, useEnemyStore, type EnemyData } from '../combat';
import { raidPlan } from '../directors/state';
import { stepRoads } from '../encounters/director';
import { useRoad } from '../encounters/folk';
import { groundYIn } from '../ground';
import { freshHideouts, hideoutOf } from '../hideouts';
import { findTarget } from '../interaction/findTarget';
import { performAction } from '../interaction/performAction';
import type { Target } from '../interaction/types';
import { rebuildNav } from '../navgrid';
import { playerState } from '../playerState';
import { useGameStore } from '../store/gameStore';
import type { SaveGame } from '../types';
import { ledFolk } from './led';
import { stepPrisoners } from './step';

const RIVER = 'template-03', CELL = piece('cell', 'oc6094-2', 60, 100);
let notes: string[] = [];
const river = () => hideoutOf(game().hideouts, RIVER)!;
const apart = () => Math.hypot(ledFolk()!.x - playerState.x, ledFolk()!.z - playerState.z);
/** so many seconds of the road and of whom the player leads */
const goesOn = (seconds: number) => { for (let t = 0; t < seconds; t += 0.05) { stepRoads(0.05); stepPrisoners(); } };
/** he is elsewhere: in the middle of the river's meadow, say */
const travels = (destination: string | null) => { useGameStore.setState({ destination }); goesOn(0.1); };
const stands = (x: number, z: number, y = 0) => Object.assign(playerState, { x, z, y });
const looksTo = ({ x, z }: { x: number; z: number }) => { playerState.yaw = Math.atan2(playerState.x - x, playerState.z - z); };
/** what the player is offered who stands at (x, z) and looks at (lx, lz) */
function offered(lx: number, lz: number): Target | null {
  const camera = new THREE.PerspectiveCamera(), { x, z } = playerState;
  camera.position.set(x, 1.6, z);
  camera.lookAt(lx, 1.2, lz);
  camera.updateMatrixWorld(true);
  return findTarget({ camera, pos: { current: camera.position.clone() } }, game());
}
const does = (t: Target) => performAction({} as never, t, game());
/** a raider of the river's band who lies beaten 2 m before the player */
function beaten(o: Partial<EnemyData> = {}): EnemyData {
  const e = Object.assign(anywhere(playerState.x, playerState.z + 2, o.kind), { raid: true, hp: 0 }, o);
  e.mob.yaw = 0;
  resolveEnemyKill(e, { by: 'melee' });
  return e;
}
const captain = () => beaten({ kind: 'captain', leads: RIVER, who: { name: captainOf(river())!.called, look: captainOf(river())!.look } as never });
const bindHim = () => does(offered(playerState.x, playerState.z + 2)!);

beforeEach(() => {
  for (const heard of ['play', 'playVoice', 'playOnDemand', 'playAt'] as const) vi.spyOn(audio, heard).mockImplementation((() => null) as never);
  notes = [];
  begin({
    buildings: [CELL], nodes: [], hideouts: freshHideouts(0).map((h) => ({ ...h, scouted: true, strength: 4 })),
    notify: ((text: string) => { notes.push(text); }) as never,
  });
  useEnemyStore.getState().clear();
  useRoad.setState({ folk: [], things: [], talk: null });
  raidPlan.source = { band: RIVER } as never;
  rebuildNav();
  stands(60, 80);
  playerState.yaw = 0;
  combatState.iframeUntil = 0;
  goesOn(0.1);
  return () => { raidPlan.source = null as never; vi.restoreAllMocks(); };
});

describe('a raider who lies beaten', () => {
  it('is bound by a player who looks at them: no foe any more, worth what a fallen one is but for the purse, and led', () => {
    const e = beaten({ inventory: { gold: 5 } }), { gold = 0 } = game().inventory, { xp } = game();
    expect(offered(60, 82)).toMatchObject({ kind: 'bind', label: 'Bind the Bandit', duration: 1 });
    bindHim();
    expect(useEnemyStore.getState().enemies).not.toContain(e);
    expect([game().inventory.gold ?? 0, game().xp === xp]).toEqual([gold, false]);
    const [p] = game().prisoners;
    expect(p).toMatchObject({ id: 1, kind: 'bandit', band: RIVER, jail: null, day: expect.any(Number) });
    expect(notes).toEqual([`You have bound ${p.name} the Bandit. Lead him to a jail of yours.`]);
    expect(ledFolk()).toMatchObject({ name: p.name, held: 'bound', x: 60, z: 82 });
    expect(ledFolk()!.gesture!.clip).toBe('anim_g_standfromfallbackward');
  });

  it('gets up with their hands bound, turned the way they lay', () => {
    const e = beaten();
    Object.assign(e.mob, { yaw: 3 });
    e.mob.knock!.how = 'forward';
    bindHim();
    expect(ledFolk()!.gesture).toMatchObject({ clip: 'anim_g_standfromfallforward', from: 0, timeScale: expect.any(Number) });
    goesOn(1);
    expect([ledFolk()!.yaw, ledFolk()!.z]).toEqual([3, 82]);
  });

  it('is out of the hands of who stands up on a wall, or behind it', () => {
    beaten();
    stands(60, 80, 3.84);
    expect(offered(60, 82)).toBeNull();
    stands(60, 80);
    expect(offered(60, 82)?.kind).toBe('bind');
    useGameStore.setState({ buildings: [CELL, piece('wall', 'stonewall', 60, 81)] });
    rebuildNav();
    expect(offered(60, 82)?.kind).not.toBe('bind');
  });

  it('gives back what they had taken from the stores', () => {
    const { wood = 0 } = game().inventory;
    beaten({ thief: true, carried: { wood: 6 } });
    bindHim();
    expect(game().inventory.wood).toBe(wood + 6);
    expect(notes[0]).toBe('You take back what was stolen: 6 Wood Logs.');
  });

  it('who is a captain is a prisoner under their own name, and the band has to find another', () => {
    const { called } = captainOf(river())!;
    captain();
    expect(offered(60, 82)!.label).toBe(`Bind ${called}`);
    bindHim();
    expect(game().prisoners[0]).toMatchObject({ kind: 'captain', name: called, band: RIVER, captain: { n: 0, rank: 1 } });
    expect(captainOf(river())!.called).not.toBe(called);
    expect(river().fallen).toMatchObject([{ n: 0, taken: true }]);
    expect(notes.at(-1)).toMatch(new RegExp(`^You have bound ${called}\\.`));
  });
});

describe('whom the player leads', () => {
  beforeEach(() => { beaten(); bindHim(); goesOn(4); });

  it('keeps behind him, near but not in his way, and faster when he is', () => {
    stands(60, 96);
    goesOn(1.5);
    expect(apart()).toBeGreaterThan(3);
    goesOn(6);
    expect(apart()).toBeLessThan(3.3);
    const { x, z } = ledFolk()!;
    stands(playerState.x + 0.5, playerState.z);
    goesOn(1);
    expect([ledFolk()!.x, ledFolk()!.z], 'a step of his does not have them set out').toEqual([x, z]);
  });

  it('is beside him again after a journey, a load, or if he left them far behind', () => {
    stands(-60, 80);
    goesOn(0.1);
    expect(apart()).toBeLessThan(4);
    travels(RIVER);
    expect(ledFolk()).toMatchObject({ region: RIVER });
    expect(useRoad.getState().folk.filter((f) => f.what === 'your prisoner')).toHaveLength(1);
    travels('dungeon');
    expect(ledFolk()).toBeNull();
    travels(null);
    expect(ledFolk()).toMatchObject({ region: null });
    const save = JSON.parse(JSON.stringify(game().toSave())) as SaveGame;
    begin();
    goesOn(0.1);
    expect([game().prisoners, ledFolk()]).toEqual([[], null]);
    game().loadFromSave(save);
    stands(60, 80);
    goesOn(0.1);
    expect(ledFolk()!.name).toBe(save.prisoners![0].name);
  });

  it('waits outside of a house', () => {
    const { x, z } = ledFolk()!;
    useGameStore.setState({ interior: 'cell' });
    stands(900, 900);
    goesOn(1);
    expect(ledFolk()).toMatchObject({ x, z });
  });

  it('stays where he was last while he is up in a castle, or on its bridge', () => {
    travels(RIVER);
    goesOn(3);
    const { x, z } = ledFolk()!;
    stands(x + 12, z, groundYIn(RIVER, x + 12, z) + 3);
    goesOn(3);
    expect(Math.hypot(ledFolk()!.x - x, ledFolk()!.z - z)).toBeLessThan(3);
    stands(x + 12, z, groundYIn(RIVER, x + 12, z));
    goesOn(5);
    expect(apart()).toBeLessThan(3.3);
  });

  it('stands still when they can come no nearer', () => {
    useGameStore.setState({ buildings: [CELL, ...ring('stonewall', 100, 100, 12)] });
    rebuildNav();
    stands(80, 100);
    goesOn(8);
    stands(100, 100);
    goesOn(10);
    const f = ledFolk()!, from = { x: f.x, z: f.z };
    expect(apart()).toBeGreaterThan(7);
    goesOn(3);
    expect([f.going, Math.hypot(f.x - from.x, f.z - from.z) < 0.2]).toEqual([0, true]);
  });

  it('is locked up at a jail, which is no door while they are at his back', () => {
    stands(60, 97);
    expect(offered(60, 100)).toMatchObject({ kind: 'lock_up', label: `Wait for ${game().prisoners[0].name}`, actionable: false });
    goesOn(5);
    expect(offered(60, 100)).toMatchObject({ kind: 'lock_up', label: 'Lock him in the Jail Cell', duration: 1 });
    const { name } = game().prisoners[0];
    does(offered(60, 100)!);
    goesOn(0.1);
    expect(game().prisoners[0].jail).toBe('cell');
    expect(ledFolk()).toBeNull(); // (they walk in by themselves: inmates.test.ts)
    expect(notes.at(-1)).toBe(`${name} is locked up in the Jail Cell.`);
    expect(offered(60, 100)?.kind).not.toBe('lock_up');
  });

  it('goes into a jail that is full as well, though they may all break out of it then, but not into one that is crammed', () => {
    const [led] = game().prisoners, others = (many: number) => Array.from({ length: many }, (_, i) => ({ ...led, id: 50 + i, name: `Man ${i}`, jail: 'cell' }));
    stands(60, 97);
    goesOn(5);
    const label = (many: number) => { useGameStore.setState({ prisoners: [...others(many), led] }); const t = offered(60, 100)!; return [t.label, t.actionable]; };
    expect([1, 2, 3, 4].map(label)).toEqual([
      ['Lock him in the Jail Cell', true], ['Lock him in the Jail Cell. It is full: they may break out.', true], ['Lock him in the Jail Cell. It is full: they may break out.', true],
      ['The Jail Cell cannot hold one more', false],
    ]);
    game().lockUp('cell');
    expect(game().prisoners.at(-1)!.jail).toBeNull();
    // (from near by he can go in and make room, with the one he leads left at the door)
    stands(60, 97.6);
    expect(offered(60, 100)).toMatchObject({ kind: 'interior_enter', label: 'Enter the Jail Cell', actionable: true });
    stands(60, 97);
    label(2);
    does(offered(60, 100)!);
    expect(notes.at(-1)).toBe(`${led.name} is locked up in the Jail Cell. It holds two. One night they may break out.`);
  });

  it('comes round the corner of a house, however he goes about it', () => {
    for (const [x, z] of [[66, 100], [60, 106], [54, 100], [60, 94], [60, 107]]) {
      stands(x, z);
      goesOn(5);
      expect(apart(), `${x}, ${z}`).toBeLessThan(3.3);
    }
  });

  it('is let go if he looks at them and says so, and runs', () => {
    const f = ledFolk()!;
    expect(offered(playerState.x, playerState.z - 9)?.kind).not.toBe('let_go');
    const t = offered(f.x, f.z)!;
    expect(t).toMatchObject({ kind: 'let_go', label: 'Let him go', duration: 1.5 });
    does(t);
    expect(game().prisoners).toEqual([]);
    goesOn(3);
    expect([f.held, Math.hypot(f.x - playerState.x, f.z - playerState.z) > 10]).toEqual([undefined, true]);
    looksTo(f);
    useGameStore.setState({ buildings: [] }); // (behind the jail nobody would see them)
    goesOn(6);
    expect(useRoad.getState().folk, 'he looks after them').toContain(f);
    playerState.yaw += Math.PI;
    goesOn(1);
    expect(useRoad.getState().folk).not.toContain(f);
  });

  it('is not gone before his eyes, wherever they are let go', () => {
    useGameStore.setState({ buildings: ring('stonewall', 60, 80, 28) });
    rebuildNav();
    game().loseLed('let go', isCaptainOut);
    stepPrisoners();
    const f = useRoad.getState().folk.find(({ what }) => what === 'your prisoner')!;
    for (let t = 0; t < 60; t++) { looksTo(f); goesOn(1); }
    expect(useRoad.getState().folk).toContain(f);
  });

  it('runs off when he is struck down', () => {
    const { name } = game().prisoners[0];
    damagePlayer(999);
    expect([game().prisoners, notes[1]]).toEqual([[], `${name} ran off while you lay senseless.`]);
  });

  it('is the only one', () => {
    const e = beaten();
    expect(e.mob.state).toBe('dying');
    game().takePrisoner({ kind: 'bandit', band: null });
    expect(game().prisoners).toHaveLength(1);
  });
});

describe('a captain who gets away again', () => {
  it('finds the band somebody else\'s, if whoever took over leads it before the player now, or has led it', () => {
    captain();
    bindHim();
    const next = captainOf(river())!.called, was = game();
    const e = anywhere(90, 90, 'captain');
    e.leads = RIVER;
    game().loseLed('let go', isCaptainOut);
    expect([captainOf(river())!.called, notes.at(-1)]).toEqual([next, expect.not.stringMatching(/will lead/)]);
    useEnemyStore.getState().clear();
    useGameStore.setState({ prisoners: was.prisoners, hideouts: was.hideouts });
    game().captainReturns(RIVER, 1, 'escaped');
    game().loseLed('let go', isCaptainOut);
    expect(captainOf(river())!.called).toMatch(new RegExp(next.replace('Captain ', '')));
  });

  it('leads the band as before', () => {
    const { called } = captainOf(river())!;
    captain();
    bindHim();
    game().loseLed('let go', isCaptainOut);
    expect(captainOf(river())!.called).toBe(called);
    expect(river().fallen).toEqual([]);
    expect(notes.at(-1)).toMatch(new RegExp(`^You let ${called} go\\. He will lead the .+ again\\.$`));
  });

  it('but not once whoever took over has fallen as well', () => {
    captain();
    bindHim();
    game().captainFalls(RIVER, false);
    const { called } = captainOf(river())!;
    game().loseLed('ran', isCaptainOut);
    expect(captainOf(river())!.called).toBe(called);
    expect(notes.at(-1)).toMatch(/ran off while you lay senseless\.$/);
  });
});
