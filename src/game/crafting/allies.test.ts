// What a guard and Tam do with the very piece that they were given, and what their armor keeps off them.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { begin, game } from '@/testing/session';
import { useEnemyStore, type EnemyData, type EnemyKind } from '../combat';
import { biteOf, leapOn, smart } from '../combat/bite';
import { companionStrike } from '../companion';
import { COMBAT } from '@/ai/config';
import { DEFENDER_CD, defenderStrike } from '../defenders';
import { defenderFighter } from '../garrisonBalance';
import { raidField } from '../directors/raidSettle';
import type { Villager } from '../types';
import { comesThrough, guardWields, weaponOf, wielded } from './allies';
import { everyDesign, standard, type Design, type Making } from './designs';
import { METALS } from './materials';
import { ARMORY, TAM, heldBy, type Piece } from './pieces';
import { forThem } from './words';

const EDDA: Villager = { id: 'v1', name: 'Edda', job: 'defender', level: 1 };
const one = (id: string, make: Making, at = ARMORY): Piece => ({ ...make, id, condition: 100, at });
const made = (kind: Making['kind'], more: Partial<Making> = {}): Making => ({ ...standard(kind, 'base'), ...more });
/** a game in which these lie in the Armory */
function armory(...pieces: Piece[]) {
  const stock: Record<string, number> = {};
  for (const { kind, plan } of pieces) { const item = kind === 'crossbow' || plan === 'base' ? kind : `${kind}_${plan}`; stock[item] = (stock[item] ?? 0) + 1; }
  begin({ villagers: [EDDA, { ...EDDA, id: 'v2', name: 'Wat' }], armory: stock, pieces, notify: (text: string) => { notes.push(text); } });
}
let notes: string[] = [];
beforeEach(() => { notes = []; vi.spyOn(audio, 'play').mockReturnValue(null); vi.spyOn(Math, 'random').mockReturnValue(0.999); });
afterEach(() => { useEnemyStore.getState().clear(); vi.restoreAllMocks(); });
const has = (who: string, kind: Making['kind']) => heldBy(game().pieces, who, kind)?.id;
const edda = () => game().villagers[0];

describe('the very piece', () => {
  it('goes to whom it is given, and what they had of its kind goes back', () => {
    armory(one('m1', made('sword')), one('m2', made('sword', { metal: 'star', element: 'flame' })), one('m3', made('sword', { plan: 'crested', metal: 'steel' })), one('m4', made('shield')), one('m5', made('shield', { metal: 'gold' })));
    game().setDefenderLoadout('v1', 'sword_shield', 'base', 'm2');
    expect([has('v1', 'sword'), edda().loadoutTier, notes.at(-1)]).toEqual(['m2', undefined, 'Edda takes the Star Iron Flame Sword from the Armory.']);
    game().setDefenderLoadout('v1', 'sword_shield', 'base', 'm1'); // (one that is counted as the same)
    expect([has('v1', 'sword'), game().pieces.find(({ id }) => id === 'm2')?.at, game().armory]).toMatchObject(['m1', ARMORY, { sword: 1, sword_crested: 1, shield: 1 }]);
    game().setDefenderLoadout('v1', 'sword_shield', 'crested', 'm3');
    expect([has('v1', 'sword'), edda().loadoutTier, game().armory]).toMatchObject(['m3', 'crested', { sword: 2, sword_crested: 0, shield: 1 }]);
    const other = has('v1', 'shield') === 'm4' ? 'm5' : 'm4';
    game().changeShield('v1', other);
    expect([has('v1', 'shield'), game().armory.shield]).toEqual([other, 1]);
    game().changeShield('v2', 'm4'); // (who carries none is not given one by that)
    expect(has('v2', 'shield')).toBeUndefined();
  });

  it('armor as well, and to Tam, who can have a finer weapon now, too', () => {
    armory(
      one('m1', made('helmet')), one('m2', made('helmet', { metal: 'silver' })), one('m3', made('chestplate', { metal: 'black' })), one('m4', made('chestplate')),
      one('m5', made('halberd', { plan: 'legendary', metal: 'gold', jewels: [{ stone: 'ruby', cut: 'clear' }] })), one('m6', made('sword')), one('m7', made('shield')),
    );
    game().equipVillagerGear('v1', 'helmet', 'm2');
    game().equipVillagerChestplate('v1', 'iron', 'm4');
    game().equipVillagerChestplate('v1', 'iron', 'm3');
    expect([has('v1', 'helmet'), has('v1', 'chestplate'), game().armory, notes.at(-1)]).toMatchObject(['m2', 'm3', { helmet: 1, chestplate: 1 }, 'Edda puts on the Black Iron Chestplate.']);
    game().equipCompanionHelmet('m1');
    game().equipCompanionChestplate('iron', 'm4');
    game().setCompanionLoadout('halberd', 'legendary', 'm5');
    expect([has(TAM, 'helmet'), has(TAM, 'chestplate'), has(TAM, 'halberd'), game().companion]).toMatchObject(['m1', 'm4', 'm5', { loadout: 'halberd', loadoutTier: 'legendary' }]);
    // it is in the save, and he has it again
    const saved = JSON.parse(JSON.stringify(game().toSave()));
    begin();
    game().loadFromSave(saved);
    expect([has(TAM, 'halberd'), game().companion.loadoutTier]).toEqual(['m5', 'legendary']);
    game().setCompanionLoadout('sword_shield');
    expect([has(TAM, 'sword'), game().companion.loadoutTier, game().armory.halberd_legendary]).toEqual(['m6', undefined, 1]);
    game().unequipCompanionLoadout();
    expect(game().armory).toMatchObject({ sword: 1, shield: 1 });
  });

  it('is laid into the Armory out of the satchel, that one and no other', () => {
    begin({ inventory: { sword: 2 }, pieces: [one('m1', made('sword'), 'satchel'), { ...one('m2', made('sword', { metal: 'star' }), 'satchel'), chosen: true }], notify: (text: string) => { notes.push(text); } });
    game().donateToArmory('sword', 1, 'm2');
    expect([game().pieces.find(({ id }) => id === 'm2'), notes.at(-1)]).toEqual([one('m2', made('sword', { metal: 'star' })), 'You put a Star Iron Sword in the Armory.']);
    game().donateToArmory('sword', 1, 'm2'); // (it is not there any more)
    expect(game().inventory.sword).toBe(1);
  });
});

describe('a weapon in their hands', () => {
  it('of iron, by whatever drawing, does what it always has for a guard, and for Tam a plain one', () => {
    for (const [kind, loadout] of [['sword', 'sword_shield'], ['halberd', 'halberd']] as const) for (const plan of ['base', 'forged', 'crested', 'legendary'] as const) {
      expect(guardWields([one('m1', made(kind, { plan }), 'v1')], { id: 'v1', loadout })).toMatchObject({ times: 1, pace: 1, weapon: { undead: 1, burn: 0, heal: 0 } });
    }
    expect(guardWields([], EDDA)).toBeNull();
    expect([wielded(standard('sword', 'base') as Design).times, companionStrike()]).toEqual([1, 1.5]);
  });

  it('is of no use to them for what it does about stamina or its edge, but else as in the player\'s hand', () => {
    const steel = wielded(made('sword', { metal: 'steel' }) as Design), blued = wielded(made('sword', { metal: 'blued' }) as Design);
    expect([steel.times, steel.pace, blued.times, blued.pace].map((n) => +n.toFixed(3))).toEqual([1.02, 1, 0.94, 0.86]);
    expect(guardWields([one('m1', made('crossbow', { plan: 'crested' }), 'v1')], { id: 'v1', loadout: 'bow' })!.times).toBeCloseTo(8 / 6, 2);
  });

  it('never has Tam strike as hard, or do as much in a time, as a guard of the first level who has the same', () => {
    const swing = COMBAT.engageCompanion.swingSeconds;
    for (const kind of ['sword', 'halberd'] as const) {
      let i = 0;
      for (const design of everyDesign(kind)) {
        if (i++ % 101) continue;
        const his = wielded(design), hers = guardWields([one('m1', design, 'v1')], { id: 'v1', loadout: kind === 'sword' ? 'sword_shield' : 'halberd' })!;
        const guard = defenderStrike({ ...EDDA, loadout: kind === 'sword' ? 'sword_shield' : 'halberd', loadoutTier: design.plan });
        expect(companionStrike(his.times) / (swing * his.pace)).toBeLessThan((guard * hers.times) / (DEFENDER_CD * hers.pace));
      }
    }
  });

  const foe = (kind: EnemyKind, hp = 100, x = 0): EnemyData => {
    useEnemyStore.getState().spawn(kind, x, 0);
    const e = useEnemyStore.getState().enemies.at(-1)!;
    return Object.assign(e, { hp, maxHp: hp });
  };
  const bites = (e: EnemyData, more: Partial<Making>, harm = 10) => biteOf(e, harm, wielded(made('sword', more) as Design).weapon, { by: 'defender', villager: EDDA });

  it('burns, chills, and is worse for the dead and the wounded; a shield has never kept a guard off', () => {
    begin({ villagers: [EDDA], buildings: [] });
    const [burnt, cold, dead, hurt, behind] = [foe('bandit'), foe('bandit'), foe('skeleton'), foe('bandit'), foe('shieldedElite')];
    bites(burnt, { element: 'flame' });
    bites(cold, { element: 'frost' });
    bites(dead, { metal: 'silver' });
    hurt.hp = 30;
    bites(hurt, { element: 'dark' });
    bites(behind, {});
    expect([burnt.hp, burnt.afire?.cause, cold.chilled !== undefined, dead.hp, hurt.hp, behind.hp]).toEqual([90, { by: 'defender', villager: EDDA }, true, expect.closeTo(88.5), expect.closeTo(16.5), 90]);
  });

  it('teaches the guard whose fire it was, whoever else was there when it ended him', () => {
    begin({ villagers: [EDDA], buildings: [], notify: (text: string) => { notes.push(text); } });
    const e = foe('bandit', 10.5);
    bites(e, { element: 'flame' });
    for (let i = 0; i < 240 && e.mob.state !== 'dying'; i++) smart(e, 1 / 60);
    expect([e.mob.state, game().villagers[0].xp, notes.at(-1)]).toEqual(['dying', 15, 'Edda defeats a Bandit!']);
  });

  it('has its lightning leap on to the next of them', () => {
    begin({ villagers: [EDDA], buildings: [] });
    const [first, next] = [foe('bandit'), foe('bandit', 100, 2)];
    leapOn(bites(first, { element: 'lightning' })!);
    expect([first.hp, next.hp < 100]).toEqual([90, true]);
  });
});

describe('armor on somebody else', () => {
  it('keeps off by its metal what it does on the player', () => {
    const suit = (metal: Making['metal']) => (['shield', 'helmet', 'chestplate'] as const).map((kind, i) => one(`m${i + 1}`, made(kind, { metal }), 'v1'));
    expect([comesThrough(suit('steel'), 'v1', { by: 'blows' }), comesThrough(suit('gold'), 'v1', { by: 'spells' }), comesThrough(suit('silver'), 'v1', { by: 'shots', dead: true })].map((n) => +n.toFixed(4))).toEqual([0.88, 0.72, 0.76]);
    expect([comesThrough(suit('steel'), 'v2', { by: 'blows' }), comesThrough([], 'v1', { by: 'blows' })]).toEqual([1, 1]);
  });

  it('counts when a raid is settled without the player, and so does the weapon', () => {
    armory(one('m1', made('sword', { metal: 'blued', element: 'flame' })), one('m2', made('shield')), one('m3', made('chestplate', { metal: 'steel' })));
    const fighter = () => raidField(game(), []).garrison[0].fighter;
    const bare = fighter();
    expect([bare.dmg, bare.cd, bare.hurt]).toEqual([defenderStrike(EDDA), DEFENDER_CD, 1]);
    game().setDefenderLoadout('v1', 'sword_shield', 'base', 'm1');
    game().equipVillagerChestplate('v1', 'iron', 'm3');
    const plain = defenderFighter(edda()), is = fighter();
    expect([is.dmg / plain.dmg, is.cd / plain.cd, is.hurt]).toEqual([expect.closeTo(0.94 * 1.12, 2), expect.closeTo(0.86, 6), 0.94]);
  });
});

describe('what the roster says of it', () => {
  const says = (weapon: Making | null, ...suit: Making[]) => {
    const pieces = [...(weapon ? [weapon] : []), ...suit].map((it, i) => one(`m${i + 1}`, it, 'v1')), loadout = weapon?.kind === 'crossbow' ? 'bow' : weapon?.kind === 'halberd' ? 'halberd' : weapon ? 'sword_shield' : undefined;
    return forThem(weaponOf(pieces, 'v1', loadout), guardWields(pieces, { id: 'v1', loadout }), suit);
  };

  it('is nothing for plain iron, and else a sentence for each thing that it does for them', () => {
    expect(says(made('sword'), made('helmet'))).toEqual([]);
    expect(says(made('sword', { metal: 'blued', element: 'frost', jewels: [{ stone: 'emerald', cut: 'perfect' }] }))).toMatchInlineSnapshot(`
      [
        "Beside one of iron its blows are 6% softer and come 16% more often.",
        "It slows them by 18% for 2 seconds, their feet and their next blow.",
        "Every 25 blows that land give whoever wields it a point of health back.",
      ]
    `);
    expect(says(made('crossbow', { metal: 'gold' }), made('chestplate', { metal: 'black' }), made('helmet', { metal: 'blued' }))).toMatchInlineSnapshot(`
      [
        "Beside one of iron its bolts are 10% harder and come 7% less often.",
        "The armor takes 12% off a bolt or an arrow.",
      ]
    `);
  });

  it('is plain, whatever it is', () => {
    for (const metal of METALS) for (const kind of ['sword', 'halberd', 'crossbow'] as const) for (const line of says(made(kind, { metal, plan: 'crested', element: 'venom' }), made('chestplate', { metal }))) {
      expect(line).toMatch(/^[A-Z][^–—]*\.$/);
      expect(line).not.toMatch(/undefined|NaN|\b0%/);
    }
  });
});
