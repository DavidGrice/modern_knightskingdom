// Whom the player beats at home, once a jail stands there: left lying, to be bound, struck again or let up to run.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { foe as anywhere } from '@/testing/foes';
import { foe as walking, DT, piece } from '@/testing/foe';
import { begin, game } from '@/testing/session';
import { defenderFoe } from '../defenderTarget';
import { raidField } from '../directors/raidSettle';
import { gameClock } from '../clock';
import { hitboxes, registerHitbox } from '../hitbox';
import { rebuildNav } from '../navgrid';
import { playerState } from '../playerState';
import { useGameStore } from '../store/gameStore';
import type { Prisoner } from '../types';
import { BEATEN_FOR } from './beaten';
import { bite, leapOn } from './bite';
import { useEnemyStore, type EnemyData } from './enemyStore';
import { resolveEnemyKill, type KillCause } from './kill';
import { isBeaten, KNOCK_S, stillDown } from './knockdown';
import { playerAttack } from './melee';
import { combatState } from './state';
import { useRiderless } from './riderless';

const CELL = piece('cell', 'oc6094-2', 40, 40);
const locked = (id: number, jail: string | null = 'cell'): Prisoner => ({ id, kind: 'bandit', name: `No ${id}`, band: null, day: 1, jail });
const enemies = () => useEnemyStore.getState().enemies;
let clock = 0;
/** a raider at home, 2 m before the player, and looking at him */
function raider(o: Partial<EnemyData> = {}): EnemyData {
  const e = Object.assign(anywhere(0, 2, o.kind), { raid: true }, o);
  e.mob.yaw = 0;
  return e;
}
/** a blow that is the end of them, or would be */
function fells(e: EnemyData, by: KillCause['by'] = 'melee'): boolean {
  e.hp = 0;
  const villager = { id: 'v', name: 'Wat' };
  resolveEnemyKill(e, { by, villager } as KillCause);
  return e.mob.state === 'dying';
}
const lieFor = (e: EnemyData, seconds: number) => { for (let t = 0; t < seconds; t += DT) stillDown(e.mob, DT); };

beforeEach(() => {
  for (const heard of ['play', 'playVoice', 'playOnDemand', 'playAt'] as const) vi.spyOn(audio, heard).mockImplementation((() => null) as never);
  vi.spyOn(gameClock, 'now').mockImplementation(() => clock);
  begin({ buildings: [CELL], notify: () => {} });
  useEnemyStore.getState().clear();
  useRiderless.setState({ horses: [] });
  Object.assign(playerState, { x: 0, y: 0, z: 0 });
  return () => { vi.restoreAllMocks(); };
});

describe('the last blow at a raider', () => {
  it('leaves them lying, thrown the way it came, and pays nothing yet', () => {
    const e = raider(), { xp } = game();
    expect(fells(e)).toBe(false);
    expect([isBeaten(e), e.hp, e.mob.knock!.how, game().xp]).toEqual([true, 1, 'backward', xp]);
  });

  it('is the end of them without a jail, with one that takes nobody more, or with somebody led already; of a captain only without a jail', () => {
    const ends = (o: object, who: Partial<EnemyData> = {}) => {
      useEnemyStore.getState().clear();
      begin({ buildings: [CELL], notify: () => {}, ...o });
      return fells(raider(who));
    };
    const captain = { kind: 'captain', leads: 'template-03', who: { name: 'Captain Ulf Longtooth' } } as Partial<EnemyData>, crammed = [1, 2, 3, 4].map((id) => locked(id));
    expect(ends({ buildings: [] })).toBe(true);
    expect(ends({ buildings: [{ ...CELL, built: 0.5 }] })).toBe(true);
    expect(ends({ prisoners: crammed })).toBe(true);
    expect(ends({ prisoners: crammed.slice(1) })).toBe(false); // (one too many there already, but it takes one more)
    expect(ends({ prisoners: [locked(1), locked(2, null)] })).toBe(true);
    expect(ends({ prisoners: crammed }, captain)).toBe(false);
    expect(ends({ buildings: [] }, captain)).toBe(true);
    expect(ends({})).toBe(false);
  });

  it('is the end of who is no raider at home, of whom one cannot bind, and of anybody by another hand', () => {
    for (const o of [{ raid: false }, { world: 'template-03' }, { kind: 'skeleton' }, { kind: 'mountedRaider' }, { who: { name: 'Hob' } }] as Partial<EnemyData>[]) {
      expect(fells(raider(o)), JSON.stringify(o)).toBe(true);
    }
    for (const by of ['defender', 'companion', 'villager', 'emplacement', 'cannonball', 'charge'] as const) expect(fells(raider(), by), by).toBe(true);
    expect(fells(raider(), 'ranged')).toBe(false);
  });

  it('is the end of the next one while one lies there', () => {
    fells(raider());
    expect(fells(raider())).toBe(true);
  });

  it('throws a captain from the saddle, and their horse bolts', () => {
    const e = raider({ kind: 'captain', leads: 'template-03', mountAsset: 'l7339212' });
    registerHitbox(String(e.id), [{ part: 'horse' }, { part: 'body' }] as never);
    expect(fells(e)).toBe(false);
    expect([e.mountAsset, isBeaten(e)]).toEqual([undefined, true]);
    expect(hitboxes[e.id].map(({ part }) => part)).toEqual(['body']);
    expect(useRiderless.getState().horses).toMatchObject([{ asset: 'l7339212', x: 0, z: 2 }]);
  });
});

describe('whoever lies beaten', () => {
  it('is spared by the blow that follows at once, and by everybody else for good; the next of the player ends it', () => {
    const e = raider();
    fells(e);
    expect(fells(e)).toBe(false);
    lieFor(e, 2);
    expect([fells(e, 'defender'), fells(e, 'emplacement'), e.hp]).toEqual([false, false, 1]);
    expect(fells(e)).toBe(true);
  });

  it('neither burns nor has venom in them any more, and lightning passes them by', () => {
    const e = raider();
    Object.assign(e, { afire: { harm: 9, left: 3, cause: { by: 'melee' } }, envenomed: { harm: 9, left: 6, cause: { by: 'melee' } } });
    fells(e);
    expect([e.afire, e.envenomed, e.hp]).toEqual([undefined, undefined, 1]);
    const next = Object.assign(anywhere(0, 5), { hp: 100, maxHp: 100 }), struck = Object.assign(anywhere(0, 3), { hp: 100, maxHp: 100 });
    leapOn(bite(struck, 10, { undead: 1, pierce: 0, burn: 0, slow: 0, leap: 0.5, venom: 0, grim: 0 }, 'melee')!);
    expect([e.hp, struck.hp, next.hp]).toEqual([1, 90, 95]);
  });

  it('a captain is beaten by the blow that strikes them, though the lightning of it ends one of their band: one at a time', () => {
    const captain = raider({ kind: 'captain', leads: 'template-03', who: { name: 'Captain Ulf Longtooth' }, hp: 0.5, maxHp: 100 } as Partial<EnemyData>), weak = raider({ hp: 0.1 });
    Object.assign(captain.mob, { x: 0, z: -1.6 });
    Object.assign(weak.mob, { x: 0, z: -4 });
    useGameStore.setState({ inventory: { sword: 1 } });
    useGameStore.setState({ pieces: game().pieces.map((piece) => ({ ...piece, element: 'lightning' })) });
    Object.assign(combatState, { stamina: 100, weapon: 'melee', meleeWeapon: 'sword', comboCount: 0 });
    playerState.yaw = 0;
    playerAttack();
    expect([isBeaten(captain), captain.mob.state === 'dying', isBeaten(weak), weak.mob.state === 'dying']).toEqual([true, false, false, true]);
  });

  it('gets up after a while and runs', () => {
    const { data: e, mob, frames } = walking(0, 2, { raid: true });
    fells(e);
    frames(Math.round((BEATEN_FOR - 0.5) / DT));
    expect([isBeaten(e), mob.fleeing]).toEqual([true, undefined]);
    frames(Math.round((KNOCK_S + 1.5) / DT));
    expect([isBeaten(e), mob.knock, mob.fleeing]).toEqual([false, undefined, true]);
  });

  it('who was on the way in is not any more', () => {
    const e = raider();
    Object.assign(e.mob, { approaching: true });
    fells(e);
    lieFor(e, BEATEN_FOR + 1);
    expect([e.mob.approaching, e.mob.fleeing]).toEqual([false, true]);
  });

  it('leaves the wall alone they lay beside', () => {
    const damageBuilding = vi.fn();
    begin({ buildings: [CELL, piece('wall', 'wall', 1, 3)], notify: () => {}, damageBuilding });
    rebuildNav();
    const { data: e, mob, frames } = walking(0, 30, { raid: true });
    Object.assign(mob, { x: 1, z: 2 });
    fells(e);
    frames(Math.round((BEATEN_FOR + KNOCK_S + 4) / DT));
    expect([mob.fleeing, Math.hypot(mob.x - 1, mob.z - 2) > 8]).toEqual([true, true]);
    expect(damageBuilding).not.toHaveBeenCalled();
  });

  it('is struck by a sword only where nobody else is within its reach', () => {
    const e = raider(), up = raider();
    Object.assign(e.mob, { x: 0, z: -1 });
    Object.assign(up.mob, { x: 0, z: -1.9 });
    fells(e);
    lieFor(e, 2);
    Object.assign(combatState, { stamina: 100, weapon: 'melee', meleeWeapon: 'sword' });
    playerState.yaw = 0;
    const { hp } = up;
    playerAttack();
    expect([isBeaten(e), e.mob.state === 'dying', up.hp < hp]).toEqual([true, false, true]);
    useEnemyStore.getState().remove(up.id);
    clock += 5000;
    combatState.stamina = 100;
    playerAttack();
    expect(e.mob.state).toBe('dying');
  });

  it('is no foe to the garrison any more, and counts for nothing in a raid that is settled without the player', () => {
    const beaten = raider(), up = raider();
    up.mob.x = 6;
    const here = { x: 0, z: 0 }, watched = () => defenderFoe(enemies(), { order: 'attack', rally: null, me: here, player: here, range: 2, posted: false, bow: false });
    expect(watched()).toBe(beaten);
    fells(beaten);
    const { raiders } = raidField(game(), enemies());
    expect(raiders.map(({ breaksAt }) => breaksAt === Infinity)).toEqual([true, false]);
    expect(watched()).toBe(up);
  });
});
