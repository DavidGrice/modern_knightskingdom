// The pictures of the window of the abilities: shields with their plates and floors, in the stones of a style and in the two
// colours of stronger contrast.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { floorMap, laidOf } from '@/game/mosaic/floorPlan';
import { FLOOR_IDS } from '@/game/mosaic/floors';
import { layForMe } from '@/game/mosaic/laying';
import { FRESH_MOSAIC, lyingOn, type Levels, type Mosaic } from '@/game/mosaic/mosaic';
import { claspOf, plateOf, SKILL_IDS } from '@/game/mosaic/plates';
import { readWorn } from '@/game/mosaic/read';
import { PICTURES, PICTURE_IDS, PICTURE_SIZE, PICTURE_STONES, pouredFrom } from '@/game/mosaic/pictures';
import { SHIELDS, SHIELD_IDS, placeAt } from '@/game/mosaic/shields';
import { stones } from '@/skins/brick/stones';
import { twoColours } from '@/skins/twoColours';
import { browserToPaintIn, pen } from '@/testing/pen';
import { floorFit, paintFloor } from './floors';
import { flyingAt, newlyLaid, paintPicture, pictureAt, pictureFit, POUR } from './pictures';
import { paintPlate, paintRound, paintShield, shieldFit, type Look } from './plates';

const LOOKS: Record<string, Look> = {
  'the stones of a style': { stones },
  'two colours': { stones: twoColours('#102030', '#f0f8ff'), plain: { ink: '#102030', page: '#f0f8ff' } },
};
/** a phone's, a desk's, a tile's, a very wide one, a sliver */
const SHEETS = [[280, 240], [800, 760], [112, 128], [1200, 180], [30, 400]] as const;
const levels = (each: number): Levels => Object.fromEntries(SKILL_IDS.map((id) => [id, each])) as Levels;
const PLATES = [...SKILL_IDS.flatMap((id) => Array.from({ length: 12 }, (_, i) => `${id}.${i + 1}`)), claspOf('mining', 'smithing'), 'won.hook', 'won.ribbon', 'emblem.lion'].map((id) => plateOf(id)!);
const wrong: string[] = [];
beforeAll(() => browserToPaintIn(wrong));
afterAll(() => vi.unstubAllGlobals());

describe('a shield on its sheet', () => {
  it.each(SHIELD_IDS)('has all its places on it, as large as they can be: %s', (id) => {
    const { wide, high } = SHIELDS[id];
    for (const [w, h] of SHEETS) {
      const { s, x, y } = shieldFit(id, w, h), what = `${w} x ${h}`;
      expect(Number.isInteger(s) && Number.isInteger(x) && Number.isInteger(y), what).toBe(true); // (else its stones are blurred)
      if (s === 1) continue;
      expect(x, what).toBeGreaterThanOrEqual(s); // (its rim is a stone wide)
      expect(y, what).toBeGreaterThanOrEqual(s);
      expect(x + (wide + 1) * s, what).toBeLessThanOrEqual(w);
      expect(y + (high + 1) * s, what).toBeLessThanOrEqual(h);
      expect(Math.max((wide + 4) * s, (high + 5.5) * s / (h / w)), what).toBeGreaterThan(w * .7); // (and does not get lost there)
    }
  });
});

describe.each(Object.entries(LOOKS))('painted in %s', (_, look) => {
  const clean = (paint: (g: CanvasRenderingContext2D) => void) => {
    const paper = pen();
    paint(paper.g);
    expect([...new Set([...paper.wrong, ...wrong])]).toEqual([]);
    expect(paper.depth()).toBe(0);
    return paper.calls;
  };

  it('every shield, bare and laid, has a stone or a place where one could lie on every place', () => {
    for (const shield of SHIELD_IDS) {
      const m: Mosaic = layForMe({ ...FRESH_MOSAIC, shield, poured: { lion: 'f'.repeat(100) } }, levels(12), 2), laid = lyingOn(m, levels(12));
      for (const [w, h] of SHEETS) {
        const bare = clean((g) => paintShield(g, look, shield, {}, shieldFit(shield, w, h)));
        expect(bare.get('drawImage')).toBe(SHIELDS[shield].places.length);
        clean((g) => paintShield(g, look, shield, laid, shieldFit(shield, w, h), readWorn(m, levels(12))));
      }
    }
  });

  it('every plate there is, whichever way it is turned', () => {
    for (const plate of PLATES) {
      plate.turns.forEach((lying, turn) => {
        const calls = clean((g) => paintPlate(g, look, plate.id, [0, 0, turn], 22, 5, 5));
        expect(calls.get('drawImage'), plate.id).toBeGreaterThanOrEqual(lying.length);
      });
    }
  });

  it('a jewel can be told from a stone, and a gem that is open from one that is not', () => {
    const inks = (paint: (g: CanvasRenderingContext2D) => void) => { const calls = clean(paint); return ['stroke', 'fill'].map((it) => calls.get(it) ?? 0); };
    const plate = (id: string) => inks((g) => paintPlate(g, look, id, [0, 0, 0], 22, 5, 5));
    const jeweled = PLATES.find(({ id, turns }) => id.startsWith('mining') && turns[0].some(({ jewel }) => jewel))!, bare = PLATES.find(({ id, turns }) => id.startsWith('mining') && turns[0].length > 1 && !turns[0].some(({ jewel }) => jewel))!;
    expect(plate(jeweled.id)).not.toEqual(plate(bare.id));
    const floor = (each: number) => inks((g) => paintFloor(g, look, 'star', levels(each), floorFit(800, 760), true));
    expect(floor(2)).not.toEqual(floor(12));
  });

  it('every picture: bare, begun with stones in the air and others to come, and whole', () => {
    const all = Array.from({ length: PICTURE_STONES }, (_, place) => place);
    for (const id of PICTURE_IDS) for (const [w, h] of SHEETS) {
      const some = all.filter((place) => PICTURES[id].places[place] !== 'smithing'), at = pictureFit(w, h), of = (lying: Parameters<typeof paintPicture>[3]) => clean((g) => paintPicture(g, look, id, lying, at));
      expect(of({ laid: new Set() }).get('drawImage')).toBe(PICTURE_STONES);
      expect(of({ laid: new Set(all) }).get('drawImage')).toBe(PICTURE_STONES);
      const flying = new Map([[some[0], 0], [some[1], .4]]);
      expect(of({ laid: new Set(some), flying, next: all.filter((place) => !some.includes(place)) }).get('drawImage')).toBe(PICTURE_STONES + (PICTURE_STONES - some.length) + 1);
    }
  });

  it('each color of a picture can be told from the others', () => {
    const dyes = look.plain ? null : new Set(Object.values(look.stones.dyes));
    if (dyes) { expect(dyes.size).toBe(7); return; }
    // (in two colors by how it is hatched)
    const hatched = SKILL_IDS.map((skill) => {
      const id = PICTURE_IDS.find((one) => PICTURES[one].parts[skill])!, one = PICTURES[id].places.indexOf(skill), paint = (laid: number[]) => clean((g) => paintPicture(g, look, id, { laid: new Set(laid) }, pictureFit(800, 760)));
      const [bare, laid] = [paint([]), paint([one])];
      return ['moveTo', 'arc'].map((what) => (laid.get(what) ?? 0) - (bare.get(what) ?? 0)).join();
    });
    expect(Object.fromEntries(SKILL_IDS.map((skill, i) => [skill, hatched[i]]))).toEqual({
      woodcutting: '3,0', mining: '3,0', building: '0,0', farming: '0,4', combat: '2,0', fishing: '2,0', smithing: '4,0',
    });
  });

  it('every floor, from the first level to the last', () => {
    for (const floor of FLOOR_IDS) for (const each of [0, 1, 6, 12, 40]) for (const [w, h] of SHEETS) clean((g) => paintFloor(g, look, floor, levels(each), floorFit(w, h)));
  });
});

describe('a picture on its sheet', () => {
  it('is all there with its frame, as large as it can be, and each of its places is found where it is painted', () => {
    for (const [w, h] of SHEETS) {
      const fit = pictureFit(w, h), { s, x, y } = fit, what = `${w} x ${h}`;
      expect(Number.isInteger(s) && Number.isInteger(x) && Number.isInteger(y), what).toBe(true);
      if (s > 1) {
        expect(Math.min(x, y), what).toBeGreaterThanOrEqual(Math.floor(s * .9));
        expect(PICTURE_SIZE * (s + 1), what).toBeGreaterThan(Math.min(w, h) * .85);
      }
      for (const place of [0, 19, 210, 399]) expect(pictureAt(fit, x + ((place % 20) + .5) * s, y + (Math.floor(place / 20) + .5) * s), what).toBe(place);
      for (const [u, v] of [[-.5, 3], [20.5, 3], [3, -.5], [3, 20.5]]) expect(pictureAt(fit, x + u * s, y + v * s), what).toBeNull();
    }
  });
});

describe('stones that are poured', () => {
  it('come one after another from where they were poured, to the places that had none, and all have landed in the end', () => {
    const before = pouredFrom(new Set([0, 21])), now = pouredFrom(new Set([0, 21, 399, 22, 45, 20]));
    expect(newlyLaid(before, now, 21)).toEqual([20, 22, 45, 399].sort((a, b) => a - b));
    expect(newlyLaid(before, now, 399)[0]).toBe(399);
    expect(newlyLaid(now, before, null)).toEqual([]);
    const all = Array.from({ length: 144 }, (_, i) => i), left = [0, .4, .6, .8, 1].map((share) => flyingAt(all, share * POUR).size);
    expect(left[0]).toBe(144);
    for (let i = 1; i < left.length; i++) expect(left[i]).toBeLessThan(left[i - 1]);
    expect(left.at(-1)).toBe(0);
    expect([...flyingAt(all, 0).values()].every((share) => share === 0)).toBe(true);
  });
});

describe('a line round some places', () => {
  it('goes along their outer sides, and not between them', () => {
    const sides = (...places: number[]) => { const { g, calls } = pen(); paintRound(g, places, { s: 10, x: 0, y: 0 }, 2, '#ffffff'); return calls.get('lineTo') ?? 0; };
    expect(sides(placeAt(2, 2))).toBe(4);
    expect(sides(placeAt(2, 2), placeAt(3, 2))).toBe(6);
    expect(sides(placeAt(2, 2), placeAt(3, 2), placeAt(2, 3), placeAt(3, 3))).toBe(8);
    expect(sides()).toBe(0);
  });
});

describe('the plan of a floor', () => {
  it.each(FLOOR_IDS)('has a home for every skill with its four gems, the clasps between them, and no stone twice: %s', (id) => {
    const { stones: all, homes, gems, clasps } = floorMap(id);
    expect(new Set(all.map(({ x, y }) => x * 100 + y)).size).toBe(all.length);
    expect(all.length).toBeGreaterThan(1700);
    expect(homes.map(({ skill }) => skill).sort()).toEqual([...SKILL_IDS].sort());
    expect(clasps).toHaveLength(7);
    for (const skill of SKILL_IDS) {
      expect(gems.filter((gem) => gem.skill === skill).map(({ tier }) => tier)).toEqual([0, 1, 2, 3]);
      expect(all.filter(({ of }) => of === skill).length, skill).toBeGreaterThan(90);
    }
    // what one can press lies on the floor, and nothing of it right over another
    const spots = [...gems, ...clasps];
    for (const { x, y } of spots) expect(Math.hypot(x - 24, y - 24)).toBeLessThan(24);
    const near = spots.flatMap((a, i) => spots.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y)));
    expect(Math.min(...near)).toBeGreaterThan(1.6);
  });

  it('is laid stone by stone as the levels come: nothing at first, a home at level 10, all of it in the end', () => {
    const laid = (at: Levels) => floorMap('star').stones.filter(({ of, share }) => share <= laidOf(of, at) + 1e-9).length, all = floorMap('star').stones.length;
    expect(laid(levels(0))).toBe(0);
    expect(laid(levels(10))).toBe(all);
    const steps = Array.from({ length: 11 }, (_, each) => laid(levels(each)));
    for (let each = 1; each < steps.length; each++) expect(steps[each]).toBeGreaterThan(steps[each - 1]);
    expect(laidOf('combat', { ...levels(0), combat: 5 })).toBe(.5);
    expect(laidOf('middle', { ...levels(0), combat: 12 })).toBe(.5);
  });
});
