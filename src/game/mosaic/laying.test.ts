import { describe, expect, it } from 'vitest';
import { TALENTS } from '../data/skillTree';
import { SKILL_IDS, TALENT_LEVELS } from './plates';
import { FRESH_MOSAIC, has, inHand, levelsOf, lyingOn, mended, platesOf, stonesAt, type Levels, type Mosaic } from './mosaic';
import { bestSpot, givesWay, lay, layAnew, layForMe, takeBack } from './laying';
import { ofOldKnight } from './old';
import { readWorn, talentsOf } from './read';
import { SHIELDS, SHIELD_IDS } from './shields';
import { partOf, pour, pourable, stonesLeft } from './stones';

const levels = (each: number, but: Partial<Levels> = {}): Levels => ({ ...Object.fromEntries(SKILL_IDS.map((id) => [id, each])) as Levels, ...but });
const FULL = 'f'.repeat(100);

/** nothing sticks out, nothing lies over anything else, and every plate that lies is one's own */
function holds(m: Mosaic, at: Levels) {
  for (const id of SHIELD_IDS) {
    const places = Object.entries(m.laid[id] ?? {}).flatMap(([plate, spot]) => stonesAt(plate, spot)!.map(({ place }) => place));
    expect(new Set(places).size, id).toBe(places.length);
    expect(places.every((place) => SHIELDS[id].has[place])).toBe(true);
  }
  const mine = platesOf(m, at);
  expect(new Set(mine).size).toBe(mine.length);
  expect([...Object.keys(lyingOn(m, at)), ...inHand(m, at)].sort()).toEqual([...mine].sort());
  // and it comes back from a save as it went in
  expect(mended(JSON.parse(JSON.stringify(m)))).toEqual(m);
}

describe('the plates one has', () => {
  it('those of the levels, up to the twelfth', () => {
    expect(platesOf(FRESH_MOSAIC, levels(0))).toEqual([]);
    expect(platesOf(FRESH_MOSAIC, levels(0, { combat: 2, fishing: 1 }))).toEqual(['combat.1', 'combat.2', 'fishing.1']);
    expect(platesOf(FRESH_MOSAIC, levels(0, { combat: 40 }))).toHaveLength(12);
    expect(levelsOf({ woodcutting: 0, building: 49, combat: 50, farming: 200, mining: 5000, smithing: 0, fishing: 0 })).toMatchObject({ woodcutting: 0, building: 0, combat: 1, farming: 2, mining: 10 });
  });

  it("the clasps' of the floor that lies, once both neighbors are at level 6", () => {
    const at = levels(5, { combat: 6, smithing: 6, farming: 6 });
    const clasps = (m: Mosaic) => platesOf(m, at).filter((id) => id.startsWith('clasp'));
    expect(clasps(FRESH_MOSAIC)).toEqual(['clasp.combat.smithing', 'clasp.combat.farming']);
    expect(clasps({ ...FRESH_MOSAIC, floor: 'wheel' })).toEqual(['clasp.farming.smithing']);
  });

  it("the quests', and the emblems of finished pictures", () => {
    expect(platesOf({ ...FRESH_MOSAIC, won: ['hook'], poured: { lion: FULL, keep: `${FULL.slice(1)}e` } }, levels(0))).toEqual(['won.hook', 'emblem.lion']);
  });
});

describe('laying by hand', () => {
  const at = levels(3);

  it('lays a plate, moves it, and takes it back', () => {
    const one = lay(FRESH_MOSAIC, at, 'farming.1', [0, 0, 0]);
    expect(lyingOn(one, at)).toEqual({ 'farming.1': [0, 0, 0] });
    expect(inHand(one, at)).not.toContain('farming.1');
    // (one step to the right, over its own old place)
    const two = lay(one, at, 'farming.1', [1, 0, 0]);
    expect(lyingOn(two, at)).toEqual({ 'farming.1': [1, 0, 0] });
    expect(lyingOn(takeBack(two, ['farming.1']), at)).toEqual({});
    expect(takeBack(two, ['farming.2'])).toBe(two);
    expect(FRESH_MOSAIC.laid).toEqual({});
  });

  it('not over the rim, and nothing that one does not have', () => {
    expect(lay(FRESH_MOSAIC, at, 'farming.1', [7, 0, 0])).toBe(FRESH_MOSAIC);
    expect(lay(FRESH_MOSAIC, at, 'farming.1', [0, 9, 0])).toBe(FRESH_MOSAIC);
    expect(lay(FRESH_MOSAIC, at, 'farming.4', [0, 0, 0])).toBe(FRESH_MOSAIC);
    expect(givesWay('knight', {}, 'farming.1', [15, 0, 0])).toBeNull();
    expect(givesWay('knight', {}, 'farming.1', [-1, 0, 0])).toBeNull();
    expect(givesWay('knight', {}, 'farming.1', [-12, 3, 0])).toBeNull(); // (which, as one number, is a place of the row above)
    expect(givesWay('knight', {}, 'made.up', [0, 0, 0])).toBeNull();
  });

  it('what lies in the way goes back into the hand', () => {
    const m = lay(lay(FRESH_MOSAIC, at, 'farming.1', [0, 0, 0]), at, 'combat.1', [3, 0, 0]);
    expect(givesWay('knight', lyingOn(m, at), 'mining.3', [2, 0, 0])).toEqual(['farming.1', 'combat.1']);
    const over = lay(m, at, 'mining.3', [2, 0, 0]);
    expect(Object.keys(lyingOn(over, at))).toEqual(['mining.3']);
    holds(over, at);
  });

  it('each shield remembers how it was laid', () => {
    const m = lay(FRESH_MOSAIC, at, 'farming.1', [0, 0, 0]);
    const other = lay({ ...m, shield: 'round', made: ['round'] }, at, 'farming.1', [2, 2, 1]);
    expect(other.laid).toEqual({ knight: { 'farming.1': [0, 0, 0] }, round: { 'farming.1': [2, 2, 1] } });
  });

  it('a clasp keeps its place while another floor lies, unless something is laid over it', () => {
    const at6 = levels(6), clasp = 'clasp.combat.smithing';
    const m = lay({ ...FRESH_MOSAIC, made: ['wheel'] }, at6, clasp, [0, 0, 0]), wheel: Mosaic = { ...m, floor: 'wheel' };
    expect(lyingOn(wheel, at6)).toEqual({});
    expect(lyingOn({ ...wheel, floor: 'star' }, at6)).toEqual({ [clasp]: [0, 0, 0] });
    const over = lay(wheel, at6, 'farming.1', [2, 0, 0]);
    expect(lyingOn({ ...over, floor: 'star' }, at6)).toEqual({ 'farming.1': [2, 0, 0] });
    holds(over, at6);
  });
});

describe('laying by itself', () => {
  it('finds for one plate the place where it does most good', () => {
    const at = levels(3), m = lay(FRESH_MOSAIC, at, 'farming.1', [0, 0, 0]);
    const best = bestSpot(m, at, 'farming.2')!;
    expect(best.gone).toEqual([]);
    expect(readWorn(lay(m, at, 'farming.2', best.spot), at).fields.farming.counts).toBe(6);
    expect(bestSpot(m, at, 'made.up')).toBeNull();
  });

  it('on a full shield something gives way for a plate, but never an emblem', () => {
    const at = levels(12), m = layForMe({ ...FRESH_MOSAIC, poured: { lion: FULL } }, at), hand = inHand(m, at);
    expect(lyingOn(m, at)).toHaveProperty(['emblem.lion']);
    const big = hand.find((id) => stonesAt(id, [0, 0, 0])!.length >= 3)!;
    const best = bestSpot(m, at, big)!;
    expect(best.gone.length).toBeGreaterThan(0);
    expect(best.gone).not.toContain('emblem.lion');
    holds(lay(m, at, big, best.spot), at);
  });

  it('all at once: what lies stays, and as many talents wake as the levels of a knight in his prime allow', () => {
    const start = lay(FRESH_MOSAIC, levels(1), 'combat.1', [4, 5, 1]);
    // (as many as with today's points up to 28 levels in all, for one that takes no care)
    for (const [each, awake] of [[1, 0], [2, 7], [4, 7], [5, 14], [6, 14]]) {
      const at = levels(each), m = layForMe(start, at);
      expect(lyingOn(m, at)['combat.1']).toEqual([4, 5, 1]);
      expect(talentsOf(m, at).length, `level ${each}`).toBeGreaterThanOrEqual(awake * 0.9);
      expect(layForMe(start, at)).toEqual(m);
      holds(m, at);
    }
  });

  it('anew: never worse than what lay, and the same for the same seed', () => {
    for (const shield of SHIELD_IDS) {
      const at = levels(9), m = layForMe({ ...FRESH_MOSAIC, made: ['kite', 'round', 'builder', 'great'], shield }, at);
      const anew = layAnew(m, at, 3, 800);
      const worth = (it: Mosaic) => talentsOf(it, at).length * 10 + readWorn(it, at).patterns.length * 7;
      expect(worth(anew), shield).toBeGreaterThanOrEqual(worth(m) - 5);
      expect(layAnew(m, at, 3, 800)).toEqual(anew);
      holds(anew, at);
    }
  });

  it('anew: every talent that was awake still is, whatever there would be to gain', () => {
    // (of these the third way to lay it once gave a talent of Combat away for two patterns)
    const at = { ...levels(0), combat: 11, farming: 11, smithing: 10, fishing: 6, woodcutting: 6 };
    const learned = TALENTS.filter(({ skill, tier }) => at[skill] >= TALENT_LEVELS[tier - 1]).map(({ id }) => id), m = ofOldKnight(at, learned);
    let laid = m;
    for (const seed of [1, 2, 3]) {
      const next = layAnew(laid, at, seed);
      expect(talentsOf(next, at), `seed ${seed}`).toEqual(expect.arrayContaining(talentsOf(laid, at)));
      laid = next;
    }
  });

  it('nothing changed is the very same mosaic, so that nobody takes it for a step', () => {
    const at = levels(12), one = lay(FRESH_MOSAIC, at, 'combat.1', [4, 5, 1]), full = layForMe(FRESH_MOSAIC, at);
    expect(lay(one, at, 'combat.1', [4, 5, 1])).toBe(one);
    expect(lay(one, at, 'combat.1', [4, 5, 0])).not.toBe(one);
    expect(inHand(full, at).length).toBeGreaterThan(0);
    expect(layForMe(full, at)).toBe(full);
    const few = layForMe(FRESH_MOSAIC, levels(1));
    expect(layAnew(few, levels(1), 7, 300)).toBe(few);
  });
});

describe('loose stones', () => {
  it('ten a level, and those that came besides, until they lie in a picture', () => {
    const at = levels(0, { combat: 5 }), m: Mosaic = { ...FRESH_MOSAIC, extra: { combat: 7 } };
    expect(stonesLeft(m, at, 'combat')).toBe(57);
    const after = pour(m, at, 'lion', 'combat');
    expect(partOf(after, 'lion', 'combat')).toEqual([52, 52]);
    expect(stonesLeft(after, at, 'combat')).toBe(5);
    expect(partOf(pour(after, at, 'keep', 'combat'), 'keep', 'combat')).toEqual([5, 20]);
    expect(pour(after, at, 'lion', 'combat')).toBe(after);
    expect(pour(m, at, 'lion', 'farming')).toBe(m);
    // (levels never fall, but if they did, one would owe nothing)
    expect(stonesLeft(after, levels(0), 'combat')).toBe(0);
  });

  it('roll to where one points, and no farther than they reach', () => {
    const at = levels(1), places = pourable(FRESH_MOSAIC, at, 'lion', 'fishing', 19);
    expect(places).toHaveLength(10);
    expect(places[0]).toBe(19);
    expect(places.every((place) => place % 20 > 12 && place < 120)).toBe(true);
    expect(pourable(pour(FRESH_MOSAIC, at, 'lion', 'fishing', 19, 4), at, 'lion', 'fishing', 19)).toHaveLength(6);
  });

  it('a level of every skill up to the twelfth fills two pictures and a bit', () => {
    let m: Mosaic = { ...FRESH_MOSAIC };
    const at = levels(12);
    for (const picture of ['lion', 'keep'] as const) for (const skill of SKILL_IDS) m = pour(m, at, picture, skill);
    expect(SKILL_IDS.reduce((sum, skill) => sum + stonesLeft(m, at, skill), 0)).toBeGreaterThan(40);
  });
});

describe('what a save holds', () => {
  it('comes back whole, whatever it is', () => {
    for (const it of [undefined, null, 0, 'x', true, [], {}, { laid: [], poured: 'x', made: {}, won: 3, extra: null, old: [1] }]) expect(mended(it)).toEqual(FRESH_MOSAIC);
  });

  it('without what one does not have, what there is not, and what lies wrong', () => {
    const it = JSON.parse(`{
      "floor": "wheel", "shield": "constructor", "made": ["round", "round", "lion", "x", 4], "won": ["hook", "constructor"], "old": ["combat3", "combat5", "x1", "farming1"],
      "laid": {
        "knight": { "farming.1": [0, 0, 0], "combat.1": [2, 0, 0], "combat.2": [0, 1, 4], "combat.3": [0, 1.5, 0], "combat.4": [8, 8, 0], "combat.5": "x", "__proto__": [0, 0, 0], "x": [0, 0, 0], "mining.2": [-1, 5, 0], "mining.1": [99, 0, 0], "mining.5": [16, 7, 0], "mining.3": [4, 4, 0] },
        "x": { "farming.1": [0, 0, 0] }, "round": 7
      },
      "poured": { "lion": "8", "keep": "zz", "bull": 5, "dragon": "f" }, "extra": { "combat": 12, "farming": -3, "mining": 1.5, "x": 9 }
    }`);
    expect(mended(it)).toEqual({
      floor: 'star', shield: 'knight', made: ['round'], won: ['hook'], old: ['combat3', 'farming1'],
      laid: { knight: { 'farming.1': [0, 0, 0], 'mining.3': [4, 4, 0] } },
      poured: { lion: `8${'0'.repeat(99)}` }, extra: { combat: 12 },
    });
    expect(has(mended(it), 'round')).toBe(true);
    expect(has(mended(it), 'wheel')).toBe(false);
    expect(has(mended(it), 'lion')).toBe(true);
  });
});

