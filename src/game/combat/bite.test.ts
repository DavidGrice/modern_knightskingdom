// What a weapon does by what it is made of and set with, in a fight as it is fought: the player's own blows and shots, and
// the foe's own frames.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { bareRig, foeFrame, standFoe } from '@/testing/figure';
import { begin, game } from '@/testing/session';
import { gameClock } from '../clock';
import { combatState, cooldownOf, fireArrow, fireBolt, playerAttack, stepBolt, useBoltStore, useEnemyStore, type EnemyData, type EnemyKind } from '../combat';
import { itemOf, standard, type Design } from '../crafting/designs';
import { LEAPS, VENOM_FOR } from '../crafting/elements';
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
  useGameStore.setState({ inventory: { [itemOf(design)]: 1, bolt: 50, arrow: 50 }, pieces: [] });
  useGameStore.setState({ pieces: game().pieces.map((p) => ({ ...p, ...design, condition })) });
  expect(game().pieces).toMatchObject([design]); // (the store makes a plain one of whatever its counts do not know)
  Object.assign(combatState, of.kind === 'crossbow' || of.kind === 'longbow' ? { weapon: 'ranged', rangedWeapon: of.kind } : { weapon: 'melee', meleeWeapon: of.kind });
  return numbersOf(design, { condition });
}
/** somebody two metres before the player, who looks away from him unless told otherwise, and so strong that a blow does not end him */
function foe(kind: EnemyKind, { hp = 100, x = 0, z = -2, faces = 0 }: { hp?: number; x?: number; z?: number; faces?: number } = {}): EnemyData {
  useEnemyStore.getState().spawn(kind, x, z);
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
    cedric.afire = { harm: 20, left: BURNS_FOR, cause: { by: 'melee' } };
    live(cedric, 1);
    expect([cedric.hp, cedric.afire, cedric.mob.state === 'dying']).toEqual([9, undefined, false]);
    // struck again as he runs
    cedric.hp = 4;
    cedric.afire = { harm: 20, left: BURNS_FOR, cause: { by: 'melee' } };
    live(cedric, 1);
    expect([cedric.hp, cedric.afire, cedric.mob.state === 'dying']).toEqual([4, undefined, false]);
  }
  const last = foe('cedric', { hp: 9.5 });
  Object.assign(last, { finalStand: true, afire: { harm: 20, left: BURNS_FOR, cause: { by: 'melee' } } });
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

it('Storm neither burns nor freezes, nor is she poisoned: her duel is over at the first blood', () => {
  for (const element of [undefined, 'venom', 'lightning'] as const) {
    useEnemyStore.getState().clear();
    wield({ kind: 'sword', plan: 'legendary', jewels: [jewel('ruby'), jewel('sapphire')], element });
    const other = foe('bandit', { z: -5 }), storm = foe('storm', { hp: 50 });
    strike(storm);
    expect([storm.afire, storm.chilled, storm.envenomed, other.hp]).toEqual([undefined, undefined, undefined, 100]);
  }
});

describe('a blade of flame or of frost', () => {
  it('does what a ruby and a sapphire do, and more of it with them', () => {
    const { dmg, burn } = wield({ kind: 'sword', element: 'flame' }), e = foe('bandit');
    strike(e);
    expect([burn, e.afire?.harm]).toEqual([0.12, expect.closeTo(dmg * 0.12, 6)]);
    useEnemyStore.getState().clear();
    const both = wield({ kind: 'sword', element: 'frost', jewels: [jewel('sapphire')] }), other = foe('bandit');
    strike(other);
    expect(both.slow).toBeGreaterThan(0.18);
    expect([other.chilled, other.afire]).toEqual([{ by: both.slow, left: SLOWS_FOR }, undefined]);
  });
});

describe('a blade of venom', () => {
  const venom = (more: Partial<Design> = {}) => wield({ kind: 'sword', element: 'venom', ...more });

  it('works in him for as much of the blow over again, evenly, in six seconds and no longer', () => {
    const { dmg, venom: share } = venom(), e = foe('bandit');
    strike(e);
    expect(e.envenomed).toEqual({ harm: expect.closeTo(dmg * share, 6), left: VENOM_FOR, cause: { by: 'melee' } });
    const from = e.hp;
    live(e, VENOM_FOR / 3);
    expect(from - e.hp).toBeCloseTo(dmg * share / 3, 4);
    live(e, VENOM_FOR);
    expect([from - e.hp, e.envenomed]).toEqual([expect.closeTo(dmg * share, 6), undefined]);
  });

  it('begins anew with another blow, and no two are in him at once: he who waits gets more out of it', () => {
    const { dmg, venom: share } = venom(), e = foe('bandit'), f = foeFrame(e);
    strike(e);
    live(e, VENOM_FOR / 2, f);
    Object.assign(e.mob, { x: 0, z: -2 });
    strike(e);
    expect(e.envenomed).toMatchObject({ harm: expect.closeTo(dmg * share, 6), left: VENOM_FOR });
    live(e, VENOM_FOR + 0.1, f);
    expect(100 - e.hp).toBeCloseTo(dmg * (2 + 1.5 * share), 4);
    // a weaker blow does not make the venom weaker that is in him
    e.envenomed = { harm: 50, left: 1, cause: { by: 'melee' } };
    Object.assign(e.mob, { x: 0, z: -2 });
    strike(e);
    expect(e.envenomed).toMatchObject({ harm: 50, left: VENOM_FOR });
  });

  it('does nothing to the dead, and as much less as a shield keeps off', () => {
    const { dmg, venom: share } = venom(), dead = foe('skeleton');
    strike(dead);
    expect(dead.envenomed).toBeUndefined();
    useEnemyStore.getState().clear();
    const e = foe('shieldedElite', { faces: Math.PI });
    strike(e);
    expect(e.envenomed?.harm).toBeCloseTo(dmg * 0.3 * share, 6);
  });

  it('is at work beside fire, and one whom either ends is the kill of whoever struck him, once', () => {
    const { dmg, burn, venom: share } = venom({ jewels: [jewel('ruby')] }), e = foe('bandit');
    strike(e);
    live(e, VENOM_FOR + 0.1);
    expect([100 - e.hp, e.burnt]).toEqual([expect.closeTo(dmg * (1 + burn + share), 4), expect.closeTo(dmg * (burn + share), 4)]);
    useEnemyStore.getState().clear();
    const weak = foe('bandit', { hp: dmg + 0.05 }), { combat } = game().xp;
    strike(weak);
    expect(weak.mob.state).not.toBe('dying');
    live(weak, VENOM_FOR);
    expect([weak.mob.state, game().xp.combat - combat, notes.filter((n) => n.startsWith('A Bandit')).length]).toEqual(['dying', KIND_XP.bandit, 1]);
  });

  it('does not end Cedric while he may still get away', () => {
    const cedric = foe('cedric', { hp: 9.5 });
    cedric.envenomed = { harm: 20, left: VENOM_FOR, cause: { by: 'melee' } };
    live(cedric, VENOM_FOR / 2);
    expect([cedric.hp, cedric.envenomed]).toEqual([9, undefined]);
  });
});

describe('a blade of lightning', () => {
  const lightning = (more: Partial<Design> = {}) => wield({ kind: 'sword', element: 'lightning', ...more });

  it('goes on to whoever is nearest to the one it strikes, and to nobody further off than four metres', () => {
    const { dmg, leap } = lightning(), far = foe('bandit', { z: -5.6 }), near = foe('bandit', { z: -4.5 }), e = foe('bandit');
    strike(e);
    expect([e, near, far].map(({ hp }) => 100 - hp)).toEqual([expect.closeTo(dmg, 6), expect.closeTo(dmg * leap, 6), 0]);
    expect([near.leapt, e.leapt, far.leapt]).toEqual([{ at: clock, from: { x: 0, y: expect.any(Number), z: -2 } }, undefined, undefined]);
    useEnemyStore.getState().clear();
    const [out, alone] = [foe('bandit', { z: -2 - LEAPS - 0.1 }), foe('bandit')];
    strike(alone);
    expect(out.hp).toBe(100);
    // (as far as that upwards, too)
    useEnemyStore.getState().clear();
    const [over, high, under] = [foe('bandit', { z: -2.5 }), foe('bandit', { z: -3 }), foe('bandit')];
    [over.mob.standY, high.mob.standY] = [LEAPS + 0.1, LEAPS - 0.5];
    strike(under);
    expect([over.leapt, high.leapt?.at]).toEqual([undefined, clock]);
  });

  it('goes round a shield; and the dead are struck by it as anybody is', () => {
    const { dmg, leap } = lightning({ metal: 'silver' });
    const shield = foe('shieldedElite', { z: -4, faces: Math.PI }), e = foe('bandit');
    strike(e);
    expect(100 - shield.hp).toBeCloseTo(dmg * leap, 6);
    useEnemyStore.getState().clear();
    const dead = foe('skeleton', { z: -4 }), other = foe('bandit');
    strike(other);
    expect(100 - dead.hp).toBeCloseTo(dmg * leap, 6);
  });

  it('does not touch who has fallen, or who has given up, or Storm, and stops where Cedric breaks off', () => {
    lightning();
    const fallen = foe('bandit', { z: -3 }), storm = foe('storm', { hp: 50, z: -3 }), next = foe('bandit', { z: -5 }), e = foe('bandit');
    fallen.mob.state = 'dying';
    strike(e);
    expect([fallen.leapt, storm.leapt, next.leapt?.from.z]).toEqual([undefined, undefined, -2]);
    useEnemyStore.getState().clear();
    const cedric = foe('cedric', { hp: 9.2, z: -4 }), other = foe('bandit');
    strike(other);
    expect([cedric.hp, cedric.mob.state === 'dying']).toEqual([9, false]);
  });

  it('goes on from each whom one sweep strikes, when all of them have been struck', () => {
    const { dmg, leap } = lightning({ kind: 'halberd' });
    const [left, right, behind] = [foe('bandit', { x: -1.5, z: -2 }), foe('bandit', { x: 1.5, z: -2 }), foe('bandit', { z: -4 })];
    strike(left);
    expect([left, right, behind].map(({ hp }) => 100 - hp)).toEqual([dmg, dmg, 2 * dmg * leap].map((n) => expect.closeTo(n, 6)));
    // so the other one is whole still as the blow comes to him, which the Spear on the shield asks for
    useEnemyStore.getState().clear();
    useGameStore.setState({ gifts: { ...game().gifts, firstBlowTimes: 1.5 } });
    const pair = [foe('bandit', { x: -1.5 }), foe('bandit', { x: 1.5 })];
    strike(pair[0]);
    expect(pair.map(({ hp }) => 100 - hp)).toEqual([1, 1].map(() => expect.closeTo(1.5 * dmg * (1 + leap), 6)));
  });

  it('carries on only what came through a shield, and stays in the world it is in', () => {
    const { dmg, leap } = lightning(), next = foe('bandit', { z: -4 });
    strike(foe('shieldedElite', { faces: Math.PI }));
    expect(100 - next.hp).toBeCloseTo(0.3 * dmg * leap, 6);
    useEnemyStore.getState().clear();
    const elsewhere = Object.assign(foe('bandit', { z: -3 }), { world: 'template-05' });
    useEnemyStore.setState((s) => ({ enemies: [...s.enemies] }));
    strike(foe('bandit'));
    expect([elsewhere.hp, elsewhere.leapt]).toEqual([100, undefined]);
  });

  it('one whom it ends is a kill as any other', () => {
    const { dmg, leap } = lightning({ kind: 'halberd' });
    const weak = foe('bandit', { hp: dmg * leap - 0.01, z: -5.5 }), e = foe('bandit', { z: -2.4 }), { combat } = game().xp;
    weak.inventory = { gold: 7 };
    const { gold = 0 } = game().inventory;
    strike(e);
    expect([weak.mob.state, game().xp.combat - combat, (game().inventory.gold ?? 0) - gold]).toEqual(['dying', KIND_XP.bandit, 7]);
  });
});

describe('a blade of light, and one of the dark', () => {
  it('the one is worse for the dead, and nobody else', () => {
    const { dmg } = wield({ kind: 'sword', element: 'light' });
    expect([strike(foe('skeleton')), (useEnemyStore.getState().clear(), strike(foe('bandit')))]).toEqual([expect.closeTo(dmg * 1.25, 6), expect.closeTo(dmg, 6)]);
  });

  it('the other is worse for whoever has less than two fifths of his health left', () => {
    const { dmg, grim } = wield({ kind: 'sword', element: 'dark' }), dealt = (left: number) => {
      useEnemyStore.getState().clear();
      return strike(Object.assign(foe('bandit'), { hp: left })) / dmg;
    };
    expect([100, 60, 40, 39.9, 10].map(dealt)).toEqual([1, 1, 1, 1 + grim, 1 + grim].map((n) => expect.closeTo(n, 6)));
  });
});
