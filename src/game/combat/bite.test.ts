// What a weapon does by what it is made of and set with, in a fight as it is fought: the player's own blows and shots, and
// the foe's own frames.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { bareRig, foeFrame, standFoe } from '@/testing/figure';
import { begin, game } from '@/testing/session';
import { gameClock } from '../clock';
import { combatState, cooldownOf, fireArrow, fireBolt, playerAttack, stepBolt, useBoltStore, useEnemyStore, type EnemyData, type EnemyKind } from '../combat';
import { standard, type Design } from '../crafting/designs';
import { BURNS_FOR, SLOWS_FOR, type Jewel } from '../crafting/jewels';
import { numbersOf } from '../crafting/numbers';
import { KIND_XP, KIND_XP_RANGED } from '../data/enemies';
import type { WeaponSlot } from '../data/weapons';
import { stepEnemy } from '../enemyAi/step';
import { hitboxes, unregisterHitbox } from '../hitbox';
import { playerState } from '../playerState';
import { resetRiding } from '../riding';
import { useGameStore } from '../store/gameStore';

let clock = 0;
let notes: string[] = [];

const jewel = (stone: Jewel['stone'], cut: Jewel['cut'] = 'perfect'): Jewel => ({ stone, cut });
/** the player with this one weapon of its kind, in hand; what it does */
function wield(of: Partial<Design> & { kind: WeaponSlot }, condition = 100) {
  const design = { ...standard(of.kind, 'base'), ...of };
  useGameStore.setState({ inventory: { [of.kind]: 1, bolt: 50, arrow: 50 }, pieces: [] });
  useGameStore.setState({ pieces: game().pieces.map((p) => ({ ...p, ...design, condition })) });
  Object.assign(combatState, of.kind === 'crossbow' || of.kind === 'longbow' ? { weapon: 'ranged', rangedWeapon: of.kind } : { weapon: 'melee', meleeWeapon: of.kind });
  return numbersOf(design, { condition });
}
/** somebody two metres before the player, who looks away from him unless told otherwise, and so strong that a blow does not end him */
function foe(kind: EnemyKind, { hp = 100, z = -2, faces = 0 }: { hp?: number; z?: number; faces?: number } = {}): EnemyData {
  useEnemyStore.getState().spawn(kind, 0, z);
  const e = useEnemyStore.getState().enemies.at(-1)!;
  Object.assign(e, { hp, maxHp: hp });
  Object.assign(e.mob, { yaw: faces, attackCd: 99 });
  return e;
}
/** one blow, and what it took off him there and then */
function strike(e: EnemyData): number {
  const before = e.hp;
  Object.assign(combatState, { stamina: combatState.maxStamina, comboCount: 0 });
  playerAttack();
  return before - e.hp;
}
/** a bolt loosed at him, flown until it is stuck; what it took off him */
function shoot(e: EnemyData): number {
  const before = e.hp;
  standFoe(e);
  expect(fireBolt()).toBe(true);
  const bolt = useBoltStore.getState().bolts.at(-1)!;
  while (bolt.stuckAt === undefined && !stepBolt(bolt, 1 / 60));
  return before - e.hp;
}
/** so many seconds of his own */
function live(e: EnemyData, seconds: number, f = foeFrame(e)) {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    clock += 1000 / 60;
    stepEnemy(f, 1 / 60);
  }
  return f;
}

beforeEach(() => {
  clock = 100_000;
  vi.spyOn(gameClock, 'now').mockImplementation(() => clock);
  vi.spyOn(Math, 'random').mockReturnValue(0.999);
  vi.spyOn(audio, 'play').mockReturnValue(null);
  vi.spyOn(audio, 'playAt').mockReturnValue(null as never);
  notes = [];
  begin({ notify: (text: string) => { notes.push(text); }, buildings: [] });
  useEnemyStore.getState().clear();
  useBoltStore.setState({ bolts: [] });
  Object.assign(combatState, { hp: combatState.maxHp, iframeUntil: 0, blocking: false, comboCount: 0, comboWindowUntil: 0 });
  Object.assign(playerState, { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 });
});
afterEach(() => {
  for (const id of Object.keys(hitboxes)) unregisterHitbox(id);
  useEnemyStore.getState().clear();
  Object.assign(combatState, { weapon: 'melee', meleeWeapon: 'sword', rangedWeapon: 'crossbow' });
  resetRiding();
  vi.restoreAllMocks();
});

describe('the player fights with the weapon as it was made', () => {
  it('its harm, its pace and what it costs, sharp and blunt', () => {
    const gold = wield({ kind: 'sword', metal: 'gold', grip: 'oak' }), iron = numbersOf(standard('sword', 'base'));
    expect(gold.dmg).not.toBe(iron.dmg);
    expect(strike(foe('bandit'))).toBeCloseTo(gold.dmg, 6);
    expect(combatState.stamina).toBeCloseTo(combatState.maxStamina - gold.stamina, 6);
    expect(cooldownOf('sword')).toBe(gold.cd);
    useEnemyStore.getState().clear();
    const blunt = wield({ kind: 'sword', metal: 'gold', grip: 'oak' }, 0);
    expect(blunt.dmg).toBeLessThan(gold.dmg);
    expect(strike(foe('bandit'))).toBeCloseTo(blunt.dmg, 6);
  });

  it('the Spear on his shield adds to the first blow or shot at somebody who is still whole, and to no other', () => {
    const sword = wield({ kind: 'sword' }), gifts = { ...game().gifts, firstBlowTimes: 1.5 };
    useGameStore.setState({ gifts });
    const e = foe('bandit');
    const first = strike(e);
    e.mob.z = -2; // (the blow threw him back)
    clock += 1000;
    expect([first, strike(e)]).toEqual([sword.dmg * 1.5, sword.dmg]);
    useEnemyStore.getState().clear();
    const plain = (times: number) => {
      useEnemyStore.getState().clear();
      wield({ kind: 'crossbow' });
      useGameStore.setState({ gifts: { ...gifts, firstBlowTimes: times } });
      const far = foe('bandit', { z: -6 });
      return shoot(far);
    };
    expect(plain(1.5)).toBeCloseTo(plain(1) * 1.5, 6);
  });

  it('and with bare fists it is 1, at the pace of a sword', () => {
    useGameStore.setState({ inventory: {} });
    expect([strike(foe('bandit')), cooldownOf('sword')]).toEqual([1, 0.55]);
  });

  it('it goes blunt as fast as its metal does', () => {
    const wear = (metal: Design['metal']) => { const { wear: times } = wield({ kind: 'sword', metal }); strike(foe('bandit')); return [game().durability.sword, times]; };
    const [[iron], [steel, times]] = [wear('iron'), wear('steel')];
    expect(iron).toBe(98);
    expect(times).toBeLessThan(1);
    expect(steel).toBeCloseTo(100 - 2 * times!, 6);
  });

  it('a shot from a crossbow is as strong as that was made, and one from a longbow by how far it was drawn too', () => {
    const fine = wield({ kind: 'crossbow', plan: 'legendary', metal: 'black' });
    expect(shoot(foe('bandit', { z: -6 }))).toBeCloseTo(fine.dmg, 6);
    useEnemyStore.getState().clear();
    const bow = wield({ kind: 'longbow', plan: 'crested', metal: 'gold', jewels: [jewel('ruby')] });
    expect(bow.dmg).toBeGreaterThan(numbersOf(standard('longbow', 'base')).dmg);
    expect(fireArrow(0.5)).toBe(true);
    expect(useBoltStore.getState().bolts.at(-1)).toMatchObject({ kind: 'arrow', damage: expect.closeTo((bow.snap + bow.dmg) / 2, 6), weapon: { burn: bow.burn } });
  });

  it('a rune is in every blow of its kind of weapon', () => {
    const { dmg } = wield({ kind: 'sword', metal: 'steel' });
    useGameStore.setState((s) => ({ inventory: { ...s.inventory, halberd_rune: 1 } }));
    expect(strike(foe('bandit'))).toBeCloseTo(dmg, 6);
    useEnemyStore.getState().clear();
    useGameStore.setState((s) => ({ inventory: { ...s.inventory, sword_rune: 1 } }));
    expect(strike(foe('bandit'))).toBeCloseTo(dmg * 1.1, 3);
  });

  it('silver bites the dead, and nobody else', () => {
    const { dmg, undead } = wield({ kind: 'sword', metal: 'silver' });
    expect(undead).toBeGreaterThan(1);
    expect(strike(foe('skeleton'))).toBeCloseTo(dmg * undead, 6);
    useEnemyStore.getState().clear();
    expect(strike(foe('bandit'))).toBeCloseTo(dmg, 6);
    useEnemyStore.getState().clear();
    const bow = wield({ kind: 'crossbow', metal: 'silver' });
    expect(shoot(foe('skeleton', { z: -6 }))).toBeCloseTo(bow.dmg * bow.undead, 6);
  });
});

describe('a diamond', () => {
  it('goes through some of a shield, by hand and from afar; from behind there is no shield', () => {
    for (const kind of ['sword', 'crossbow'] as const) {
      const hit = kind === 'sword' ? strike : shoot, z = kind === 'sword' ? -2 : -6;
      const at = (of: Partial<Design>, faces: number) => {
        useEnemyStore.getState().clear();
        const { dmg } = wield({ kind, ...of });
        return hit(foe('shieldedElite', { z, faces })) / dmg;
      };
      const plain = at({}, Math.PI), through = at({ jewels: [jewel('diamond')] }, Math.PI);
      expect([plain, through], kind).toEqual([expect.closeTo(0.3, 6), expect.closeTo(0.3 + 0.7 * 0.2, 6)]);
      expect(at({ jewels: [jewel('diamond')] }, 0), kind).toBeCloseTo(1, 6);
    }
  });
});

describe('a captain of the outlaws', () => {
  it('who fights behind a shield is hardly hurt from the front, whatever is on it; one who only carries it is', () => {
    const { dmg } = wield({ kind: 'sword' });
    const hit = (way: EnemyData['way'], faces: number) => {
      useEnemyStore.getState().clear();
      return strike(Object.assign(foe('captain', { faces }), { way })) / dmg;
    };
    expect([hit('shield', Math.PI), hit('shield', 0), hit('coward', Math.PI), hit(undefined, Math.PI)])
      .toEqual([expect.closeTo(0.3, 6), expect.closeTo(1, 6), expect.closeTo(1, 6), expect.closeTo(1, 6)]);
  });
});

describe('an emerald', () => {
  it('gives health back for each blow or shot that lands, once however many it lands on, and never more than there is room for', () => {
    const { heal } = wield({ kind: 'halberd', jewels: [jewel('emerald')] });
    expect(heal).toBeGreaterThan(0);
    combatState.hp = 5;
    foe('bandit'); foe('skeleton');
    strike(foe('bandit'));
    expect(combatState.hp).toBeCloseTo(5 + heal, 9);
    useEnemyStore.getState().clear();
    playerAttack(); // (at nobody)
    expect(combatState.hp).toBeCloseTo(5 + heal, 9);
    combatState.hp = combatState.maxHp - heal / 2;
    strike(foe('bandit'));
    expect(combatState.hp).toBe(combatState.maxHp);

    useEnemyStore.getState().clear();
    const bow = wield({ kind: 'crossbow', jewels: [jewel('emerald')] });
    combatState.hp = 5;
    shoot(foe('bandit', { z: -6 }));
    expect(combatState.hp).toBeCloseTo(5 + bow.heal, 9);
  });
});

describe('a ruby', () => {
  const embers = () => wield({ kind: 'sword', metal: 'gold', jewels: [jewel('ruby')] });

  it('burns him for as much of the blow over again, evenly, in three seconds and no longer', () => {
    const { dmg, burn } = embers(), e = foe('bandit');
    strike(e);
    expect([e.afire?.harm, e.afire?.left]).toEqual([expect.closeTo(dmg * burn, 6), BURNS_FOR]);
    const from = e.hp;
    live(e, BURNS_FOR / 2);
    expect(from - e.hp).toBeCloseTo(dmg * burn / 2, 4);
    live(e, BURNS_FOR);
    expect([from - e.hp, e.afire]).toEqual([expect.closeTo(dmg * burn, 6), undefined]);
  });

  it('a blow into the fire adds to it: nothing of the first is lost', () => {
    const { dmg, burn } = embers(), e = foe('bandit'), f = foeFrame(e);
    strike(e);
    live(e, 1, f);
    Object.assign(e.mob, { x: 0, z: -2 });
    strike(e);
    live(e, BURNS_FOR + 0.1, f);
    expect(100 - e.hp).toBeCloseTo(2 * dmg * (1 + burn), 6);
  });

  it('burns only as hard as what came through his shield', () => {
    const { dmg, burn } = embers(), e = foe('shieldedElite', { faces: Math.PI });
    strike(e);
    expect(e.afire?.harm).toBeCloseTo(dmg * 0.3 * burn, 6);
  });

  it('one the fire ends is the kill of whoever lit it, once, with his purse and what a blow or a shot teaches', () => {
    for (const kind of ['sword', 'crossbow'] as const) {
      useEnemyStore.getState().clear();
      notes = [];
      const { dmg } = wield({ kind, metal: 'gold', jewels: [jewel('ruby')] });
      const e = foe('bandit', { hp: dmg + 0.05, z: kind === 'sword' ? -2 : -6 });
      const { xp: { combat: before }, inventory: { gold = 0 } } = game();
      e.inventory = { gold: 7 };
      (kind === 'sword' ? strike : shoot)(e);
      expect(e.mob.state).not.toBe('dying');
      live(e, BURNS_FOR);
      expect(e.mob.state).toBe('dying');
      expect(game().xp.combat - before).toBe((kind === 'sword' ? KIND_XP : KIND_XP_RANGED).bandit);
      expect(game().inventory.gold).toBe(gold + 7);
      expect(notes.filter((n) => n.startsWith('A Bandit')), kind).toEqual([expect.stringMatching(kind === 'sword' ? /^A Bandit is defeated!/ : /^A Bandit is shot down!/)]);
    }
  });
});

it('fire does not end Cedric while he may still get away: it goes out where he breaks off, and burns on only in his last fight', () => {
  for (const buildMode of [false, true]) {
    useGameStore.setState({ buildMode });
    useEnemyStore.getState().clear();
    const cedric = foe('cedric', { hp: 9.5 });
    cedric.afire = { harm: 20, left: BURNS_FOR, by: 'melee' };
    live(cedric, 1);
    expect([cedric.hp, cedric.afire, cedric.mob.state === 'dying']).toEqual([9, undefined, false]);
    // struck again as he runs
    cedric.hp = 4;
    cedric.afire = { harm: 20, left: BURNS_FOR, by: 'melee' };
    live(cedric, 1);
    expect([cedric.hp, cedric.afire, cedric.mob.state === 'dying']).toEqual([4, undefined, false]);
  }
  const last = foe('cedric', { hp: 9.5 });
  Object.assign(last, { finalStand: true, afire: { harm: 20, left: BURNS_FOR, by: 'melee' } });
  live(last, BURNS_FOR);
  expect(last.mob.state).toBe('dying');
});

describe('a sapphire', () => {
  const frost = () => wield({ kind: 'sword', jewels: [jewel('sapphire')] });
  /** how fast he comes on (metres a second), with frost in him or not */
  function comesOn(chilled: boolean): number {
    useEnemyStore.getState().clear();
    const e = foe('bandit', { z: -14 }), f = foeFrame(e);
    e.mob.alertT = 99;
    if (chilled) e.chilled = { by: frost().slow, left: SLOWS_FOR };
    live(e, 0.5, f);
    const { x, z } = e.mob;
    live(e, 1 / 60, f);
    return Math.hypot(e.mob.x - x, e.mob.z - z) * 60;
  }

  it('slows his feet by so much, and only for a while', () => {
    const { slow } = frost(), as = comesOn(false);
    expect(as).toBeGreaterThan(1);
    expect(comesOn(true) / as).toBeCloseTo(1 - slow, 6);
    const e = foe('bandit');
    strike(e);
    expect(e.chilled).toEqual({ by: slow, left: SLOWS_FOR });
    live(e, SLOWS_FOR + 0.1);
    expect(e.chilled).toBeUndefined();
  });

  it('and his next blow, and what he is seen to do', () => {
    const { slow } = frost(), e = foe('bandit'), f = foeFrame(e);
    f.rigRef.current = bareRig();
    const { animator } = f.rigRef.current;
    e.mob.attackCd = 50;
    const step = () => { const was = e.mob.attackCd; stepEnemy(f, 0.05); return was - e.mob.attackCd; };
    const [asEver, pace] = [step(), animator.pace];
    strike(e);
    Object.assign(e.mob, { x: 0, z: -2 });
    expect([asEver, pace, step(), animator.pace]).toEqual([expect.closeTo(0.05, 6), 1, expect.closeTo(0.05 * (1 - slow), 6), 1 - slow]);
    e.chilled = undefined;
    step();
    expect(animator.pace).toBe(1);
  });
});

it('Storm neither burns nor freezes: her duel is over at the first blood', () => {
  wield({ kind: 'sword', plan: 'legendary', jewels: [jewel('ruby'), jewel('sapphire')] });
  const storm = foe('storm', { hp: 50 });
  strike(storm);
  expect([storm.afire, storm.chilled]).toEqual([undefined, undefined]);
});
