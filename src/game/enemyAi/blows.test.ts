import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { audio } from '@/lib/audio';
import { block, plate } from '@/testing/ground';
import { combatState, useBoltStore, useEnemyStore, type EnemyData } from '../combat';
import { companionCombatState } from '../companion';
import { standard } from '../crafting/designs';
import { TAM } from '../crafting/pieces';
import { COMPANION_ID } from '../data/companion';
import { registerDefender, resetDefenders, type DefenderState } from '../defenders';
import { layHomeGround, mountGround, unmountGround } from '../ground';
import { playerState } from '../playerState';
import { useGameStore } from '../store/gameStore';
import type { CharacterConfig, PlacedBuilding } from '../types';
import { villagerCombatState } from '../villagerCombat';
import { blowAtGuard, blowAtTam, blowAtVillager, fireAtPlayer } from './blows';
import { rangedProfileOf } from './engage';

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const RUINS = 'template-08';
const game = () => useGameStore.getState();
/** where all of them stand who are shot at */
const THERE = { x: 0, z: 0 };
let guard: DefenderState;

/** a raider 12 m south of them, his feet at `y`, with a crossbow (or not) */
function raider(y = 0, over: Partial<EnemyData> = {}): EnemyData {
  useEnemyStore.getState().spawn('bandit', 0, 12);
  const e = useEnemyStore.getState().enemies.at(-1)!;
  Object.assign(e, { ranged: true, ...over });
  e.mob.standY = y;
  return e;
}
/** who of them a shot of his at each hurts */
function hurt(e: EnemyData): string[] {
  const hp = () => ({ guard: guard.hp, Tam: companionCombatState[COMPANION_ID].hp, villager: villagerCombatState.v1.hp, player: combatState.hp });
  const before = hp();
  blowAtGuard(e, game(), guard, 'g1', false);
  blowAtTam(e, game(), THERE);
  blowAtVillager(e, game(), { id: 'v1', ...THERE });
  fireAtPlayer(e, rangedProfileOf(e));
  const after = hp();
  return (Object.keys(before) as (keyof typeof before)[]).filter((k) => after[k] < before[k]);
}
const EVERYBODY = ['guard', 'Tam', 'villager', 'player'];

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  game().newGame(HERO);
  useGameStore.setState({ notify: () => {}, buildings: [] } as never);
  useEnemyStore.getState().clear();
  resetDefenders(new Set());
  guard = registerDefender('g1', THERE.x, 0, THERE.z);
  Object.assign(guard, { hp: 100, maxHp: 100 });
  companionCombatState[COMPANION_ID] = { hp: 100, maxHp: 100, state: 'ok', downedUntil: 0 } as never;
  villagerCombatState.v1 = { hp: 100, maxHp: 100, state: 'ok', downedUntil: 0 } as never;
  Object.assign(playerState, { ...THERE, y: 0 });
  Object.assign(combatState, { hp: combatState.maxHp, iframeUntil: 0, blocking: false });
});
afterEach(() => {
  layHomeGround(null);
  unmountGround();
  delete villagerCombatState.v1;
  vi.restoreAllMocks();
});

describe("a raider's crossbow", () => {
  it('strikes whomever it is shot at over level ground, and nobody behind a hill', () => {
    expect(hurt(raider())).toEqual(EVERYBODY);
    layHomeGround(block(0, 6, 6, 2, 5));
    expect(hurt(raider())).toEqual([]);
    expect(hurt(raider(0, { ranged: false }))).toEqual(EVERYBODY); // (a blade is swung at whoever is within its reach)
  });

  it('strikes from where he stands and where they stand: up on a hill, at the foot of it', () => {
    // he on a hill 6 m high that reaches to his feet's edge, they below it
    layHomeGround(block(0, 14, 6, 2.2, 6));
    expect(hurt(raider(6))).toEqual(EVERYBODY);
    // and they on one 6 m high, he below
    layHomeGround(block(0, -2, 6, 2.2, 6));
    guard.y = 6;
    playerState.y = 6;
    expect(hurt(raider())).toEqual(EVERYBODY);
  });

  it('strikes nobody through a wall in another world, 15 m up as that is', () => {
    const wall = { id: 'w', type: 'stonewall', x: 0, y: 15, z: 6, rot: 0, built: 1, world: RUINS } as PlacedBuilding;
    mountGround(RUINS, new THREE.Group().add(plate(0, 15, 0, 60)));
    useGameStore.setState({ destination: RUINS });
    playerState.y = 15;
    const there = () => hurt(raider(15, { world: RUINS })).filter((who) => who !== 'guard'); // (guards keep watch at home)
    expect(there()).toEqual(['Tam', 'villager', 'player']);
    useGameStore.setState({ buildings: [wall] });
    expect(there()).toEqual([]);
  });
});

describe('what they wear', () => {
  it('keeps some of it off, by its metal and by what struck them: a guard, Tam and a villager alike', () => {
    const lost = (e: EnemyData, metal: 'iron' | 'steel' | 'black' | 'gold') => {
      const plates = [['v2', 'g1'], ['v1', 'v1'], ['t', TAM]].map(([, at], i) => ({ ...standard('chestplate', 'base'), metal, id: `m${i + 1}`, condition: 100, at }));
      const gear = { chestplate: 'iron' } as const;
      useGameStore.setState({ villagers: ['g1', 'v1'].map((id) => ({ id, name: id, job: 'defender', gear })), companion: { xp: 0, level: 0, gear }, pieces: plates });
      const before = [guard.hp, companionCombatState[COMPANION_ID].hp, villagerCombatState.v1.hp];
      hurt(e);
      return [guard.hp, companionCombatState[COMPANION_ID].hp, villagerCombatState.v1.hp].map((hp, i) => before[i] - hp);
    };
    const share = (e: EnemyData, metal: 'steel' | 'black' | 'gold') => { const [is, was] = [lost(e, metal), lost(e, 'iron')]; return is.map((hp, i) => +(hp / was[i]).toFixed(3)); };
    const [shoots, strikes, casts] = [raider(), raider(0, { ranged: false }), raider(0, { kind: 'caster', ranged: false })];
    expect([share(shoots, 'black'), share(strikes, 'steel'), share(casts, 'gold')]).toEqual([[0.88, 0.88, 0.88], [0.94, 0.94, 0.94], [0.86, 0.86, 0.86]]);
    expect([share(shoots, 'steel'), share(strikes, 'gold')]).toEqual([[1, 1, 1], [1, 1, 1]]);
  });
});

describe('a caster', () => {
  it('casts at a player he sees, and not at the hill between them', () => {
    const cast = () => {
      useBoltStore.setState({ bolts: [] });
      const e = raider(0, { kind: 'caster', ranged: false });
      fireAtPlayer(e, rangedProfileOf(e));
      return useBoltStore.getState().bolts.length;
    };
    expect(cast()).toBe(1);
    layHomeGround(block(0, 6, 6, 2, 5));
    expect(cast()).toBe(0);
  });

  it('may be a captain just as well, by the way they fight', () => {
    useBoltStore.setState({ bolts: [] });
    const e = raider(0, { kind: 'captain', ranged: false, way: 'spell' });
    expect(rangedProfileOf(e)).toEqual(rangedProfileOf(raider(0, { kind: 'caster', ranged: false })));
    expect(rangedProfileOf(raider(0, { kind: 'captain', ranged: false }))).toBeNull();
    fireAtPlayer(e, rangedProfileOf(e));
    expect(useBoltStore.getState().bolts).toHaveLength(1);
  });
});
