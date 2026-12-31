// What hangs in the great hall: that it could be laid so, that there is room for it where it hangs, that whoever stands before it
// sees it the right way round, and who is taken for looking at it.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { clashes, falling, takes } from '@/testing/bricks';
import { MADE } from '../data/dressing';
import { INTERIORS } from '../data/interiors';
import { SKILL_GLOWS } from '../data/lights';
import { layForMe } from '../mosaic/laying';
import { FRESH_MOSAIC, lyingOn, type Levels, type Mosaic } from '../mosaic/mosaic';
import { PICTURES, PICTURE_IDS, PICTURE_SIZE, PICTURE_STONES, placesFor, pouredFrom } from '../mosaic/pictures';
import { SKILL_IDS } from '../mosaic/plates';
import { readShield } from '../mosaic/read';
import { SHIELDS, SHIELD_IDS, type ShieldId } from '../mosaic/shields';
import { PLATE, STUD } from './floors';
import { DYES, HALF, PANE, WINDOWS } from './hall';
import { BANNERS, bannerStones, coloursOn, HUNG, lookedAt, pictureFrame, pictureStones, shieldFrame, shieldStones, sizeOf, type Hung, type HungId } from './hallWalls';
import { BRICK } from './lay';

const all = (level: number): Levels => Object.fromEntries(SKILL_IDS.map((skill) => [skill, level])) as unknown as Levels;
const ALL = new Set(Array.from({ length: PICTURE_STONES }, (_, i) => i)), OWNED: Mosaic = { ...FRESH_MOSAIC, made: ['dragon', 'bull', 'salmon', 'great'] };
/** a shield laid by itself by somebody whose skills are all so far, and what is to be seen of it */
function worn(id: ShieldId, level: number) {
  const levels = all(level), laid = lyingOn(layForMe({ ...FRESH_MOSAIC, shield: id, made: [id] }, levels), levels), reading = readShield(id, laid, levels);
  return { laid, reading, shown: shieldStones(id, laid, reading) };
}

/** where a spot of something that hangs is in the hall (metres): `right` and `down` in studs from its middle, for whoever looks at it */
function inHall({ at, yaw, tip }: Hung, right: number, down: number, out = 0): THREE.Vector3 {
  return new THREE.Vector3(right * STUD, out * PLATE, down * STUD).applyEuler(new THREE.Euler(tip, yaw, 0, 'YXZ')).add(new THREE.Vector3(...at));
}
/** all the room that so much of it takes in the hall */
function roomOf(hung: Hung, wide: number, high: number, out = 4): THREE.Box3 {
  return new THREE.Box3().setFromPoints([-1, 1].flatMap((x) => [-1, 1].flatMap((z) => [0, out].map((up) => inHall(hung, x * wide / 2, z * high / 2, up)))));
}
const roomFor = (id: HungId, shield: ShieldId = 'great') => roomOf(HUNG[id], ...sizeOf(id, shield));

describe('the pictures', () => {
  it.each(PICTURE_IDS)('"%s" can be laid as it is told, on plates that hold it, however many of its stones there are', (id) => {
    const some = new Set(placesFor(PICTURES[id], PICTURES[id].places[0]));
    for (const poured of [undefined, pouredFrom(some), pouredFrom(ALL)]) {
      const { laid, bare } = pictureStones(id, poured), its = [...pictureFrame(id), ...laid, ...bare];
      expect([laid.length, laid.length + bare.length]).toEqual([poured ? (poured === pouredFrom(ALL) ? PICTURE_STONES : some.size) : 0, PICTURE_STONES]);
      expect(clashes(its)).toEqual([]);
      expect(falling(its)).toEqual([]);
      expect(laid.every(({ colour }) => Object.values(DYES).includes(colour!))).toBe(true);
    }
    // ...as large as it is said to be
    const rooms = pictureFrame(id).map(takes);
    expect([Math.min(...rooms.map(({ x0 }) => x0)), Math.max(...rooms.map(({ x1 }) => x1)), Math.min(...rooms.map(({ z0 }) => z0)), Math.max(...rooms.map(({ z1 }) => z1))]).toEqual([-11, 11, -11, 11]);
  });

  it('hint at the colour of a stone that is still to come', () => {
    const [first] = pictureStones('salmon', undefined).bare, blue = parseInt(first.colour!.slice(5), 16), red = parseInt(first.colour!.slice(1, 3), 16);
    expect(PICTURES.salmon.places[0]).toBe('fishing');
    expect(first.colour).not.toBe(DYES.fishing);
    expect(blue).toBeGreaterThan(red + 30);
  });
});

describe('the shield', () => {
  it.each(SHIELD_IDS)('"%s" has a stone or a bed on each of its places, in a rim that goes all round', (id) => {
    const { shown: { laid, bare, jewels, awake } } = worn(id, 6), frame = shieldFrame(id), flat = [...laid, ...bare];
    expect(laid.length + jewels.length + awake.length).toBeGreaterThan(30);
    expect(flat.length + jewels.length + awake.length).toBe(SHIELDS[id].places.length);
    // (a jewel is let into the plate under it)
    expect(clashes([...frame, ...flat])).toEqual([]);
    expect(falling([...frame, ...flat])).toEqual([]);
    const spots = new Set([...frame.filter(({ at }) => at[1] === 1), ...flat, ...jewels, ...awake].flatMap((brick) => {
      const { x0, x1, z0, z1 } = takes(brick);
      return Array.from({ length: Math.round((x1 - x0) * (z1 - z0)) }, (_, i) => `${x0 + 0.5 + (i % Math.round(x1 - x0))} ${z0 + 0.5 + Math.floor(i / Math.round(x1 - x0))}`);
    }));
    for (const { at: [x, , z] } of [...flat, ...jewels, ...awake]) for (const [i, k] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) expect(spots.has(`${x + i} ${z + k}`)).toBe(true);
  });

  it('is bare for whoever has laid nothing', () => {
    expect(shieldStones('knight', {}, readShield('knight', {}, all(0)))).toMatchObject({ laid: [], jewels: [], awake: [], bare: { length: SHIELDS.knight.places.length } });
  });

  it('has the jewels shine whose talents are awake, and no others', () => {
    const { laid, reading, shown } = worn('great', 8), levels = all(8);
    expect(shown.awake.length).toBeGreaterThan(0);
    const glows = new Set(SKILL_IDS.filter((skill) => reading.fields[skill].awake).map((skill) => SKILL_GLOWS[skill]));
    expect(shown.awake.every(({ colour }) => glows.has(colour!))).toBe(true);
    // (the same plates for somebody who has not come so far)
    const asleep = shieldStones('great', laid, readShield('great', laid, { ...levels, ...all(1) }));
    expect([asleep.awake.length, asleep.jewels.length]).toEqual([0, shown.awake.length + shown.jewels.length]);
  });

  it('lays what is of two skills in the colours of both', () => {
    const laid = { 'clasp.mining.smithing': [2, 2, 0] } as const, { laid: stones } = shieldStones('knight', laid, readShield('knight', laid, all(6)));
    const lightness = stones.sort((a, b) => a.at[0] - b.at[0]).map(({ colour }) => parseInt(colour!.slice(5), 16));
    expect(stones).toHaveLength(3);
    // purple, black, purple, or the other way about
    expect(Math.abs(lightness[0] - lightness[1])).toBeGreaterThan(60);
    expect(lightness[2]).toBe(lightness[0]);
  });
});

describe('where they hang', () => {
  const hall = new THREE.Box3(new THREE.Vector3(-HALF.x * STUD, 0, -HALF.z * STUD), new THREE.Vector3(HALF.x * STUD, INTERIORS.keep.height + 6 * PLATE, HALF.z * STUD)).expandByScalar(1e-6);
  const NAMES = Object.keys(HUNG) as HungId[];
  const meets = (a: THREE.Box3, b: THREE.Box3) => a.clone().expandByScalar(-1e-3).intersectsBox(b);

  it('is in the hall, and clear of one another, of the window over the door and of the door', () => {
    const rooms = NAMES.map((id) => roomFor(id));
    rooms.forEach((room, i) => {
      expect(hall.containsBox(room), NAMES[i]).toBe(true);
      for (const other of rooms.slice(i + 1)) expect(meets(room, other), NAMES[i]).toBe(false);
    });
    const [{ at, low }] = WINDOWS, half = (PANE.half + 1) * STUD, wall = -HALF.z * STUD;
    const window = new THREE.Box3(new THREE.Vector3(at * STUD - half, low * BRICK * PLATE, wall - 1), new THREE.Vector3(at * STUD + half, (low + PANE.high + 2) * BRICK * PLATE, wall + 1));
    const door = new THREE.Box3(new THREE.Vector3(-3 * STUD, 0, wall - 1), new THREE.Vector3(3 * STUD, 5 * BRICK * PLATE, wall + 1));
    for (const room of rooms) expect(meets(room, window) || meets(room, door)).toBe(false);
  });

  it('is clear of whatever stands there: the steps, the throne, the pillars, the torches', () => {
    for (const { what, x, z, y = 0, yaw = 0 } of INTERIORS.keep.furniture) {
      if (!(what in MADE)) continue;
      const [w, h, d] = MADE[what as keyof typeof MADE], across = Math.abs(Math.sin(yaw)) > 0.5, [a, b] = across ? [d, w] : [w, d];
      if (what === 'greatDais') continue; // (which has steps: below)
      const thing = new THREE.Box3(new THREE.Vector3(x - a / 2, y, z - b / 2), new THREE.Vector3(x + a / 2, y + h, z + b / 2));
      for (const id of NAMES) expect(meets(roomFor(id), thing), `${id} and ${what}`).toBe(false);
    }
    // the steps are the lower the farther from the middle: 16 studs, 22 and 28 wide, three plates each
    for (const [wide, high] of [[16, 9], [22, 6], [28, 3]]) {
      const steps = new THREE.Box3(new THREE.Vector3(-wide / 2 * STUD, 0, 0), new THREE.Vector3(wide / 2 * STUD, high * PLATE, HALF.z * STUD));
      for (const id of ['lion', 'keep', 'shield'] as const) expect(meets(roomFor(id), steps), id).toBe(false);
    }
  });

  it('is seen the right way round and the right way up by whoever stands before it', () => {
    const corner = (id: HungId) => inHall(HUNG[id], -PICTURE_SIZE / 2, -PICTURE_SIZE / 2), middle = (id: HungId) => inHall(HUNG[id], 0, 0), out = (id: HungId) => inHall(HUNG[id], 0, 0, 10).sub(middle(id));
    for (const id of ['lion', 'keep', 'bull', 'salmon', 'shield'] as const) {
      // to the left of somebody who looks at it from the middle of the hall, and up
      const look = middle(id).setY(0).setX(0).normalize(), left = new THREE.Vector3(0, 1, 0).cross(look), from = corner(id).sub(middle(id));
      expect(from.dot(left), id).toBeGreaterThan(1);
      expect(from.y, id).toBeGreaterThan(1);
      expect(out(id).dot(look), id).toBeLessThan(0); // (its stones look at them)
    }
    // the dragon, over somebody who has come in by the door and looks up: his head is bent back, so what is up is behind him
    const from = corner('dragon').sub(middle('dragon'));
    expect(from.x).toBeGreaterThan(1);
    expect(from.z).toBeLessThan(-1);
    expect(out('dragon').y).toBeLessThan(0);
  });
});

describe('the banners', () => {
  const stones = bannerStones(['mining', 'farming']);
  it('hang from every pillar, before its shaft and under its head', () => {
    expect(clashes([...stones.under, ...stones.laid])).toEqual([]);
    expect(falling([...stones.under, ...stones.laid])).toEqual([]);
    const pillars = INTERIORS.keep.furniture.filter(({ what }) => what === 'pillar');
    for (const [side, way] of [['west', -1], ['east', 1]] as const) {
      const spots = stones.laid.map(({ at: [x, up, z] }) => inHall(BANNERS[side], x, z, up)), its = pillars.filter(({ x }) => x * way > 0);
      expect(its).toHaveLength(4);
      for (const { x, z } of its) {
        const here = spots.filter((spot) => Math.abs(spot.z - z) < MADE.pillar[0] / 2);
        expect(here).toHaveLength(46);
        // the shaft is as far as three studs from the wall, the head as far as four
        expect(here.every((spot) => Math.abs(spot.x) < HALF.x * STUD - 3 * STUD && Math.abs(spot.x) > Math.abs(x) - MADE.pillar[2] / 2)).toBe(true);
        expect(Math.max(...here.map(({ y }) => y))).toBeLessThan(54 * PLATE);
        expect(Math.min(...here.map(({ y }) => y))).toBeGreaterThan(3); // (over the torches, and out of everybody's way)
      }
    }
  });
  it('have the two colours that the shield has most of', () => {
    expect(new Set(stones.laid.map(({ colour }) => colour))).toEqual(new Set([DYES.mining, DYES.farming]));
    const levels: Levels = { ...all(0), combat: 9, fishing: 5, mining: 1 }, laid = lyingOn(layForMe(FRESH_MOSAIC, levels), levels);
    expect(coloursOn(laid)).toEqual(['combat', 'fishing']);
    expect(coloursOn({ 'farming.1': [0, 0, 0] })).toEqual(['farming', 'combat']);
    expect(coloursOn({ 'mining.1': [0, 0, 0] })).toEqual(['mining', 'farming']);
    expect(coloursOn({})).toEqual(['fishing', 'combat']);
  });
});

describe('whoever looks at one', () => {
  const EYE = 1.6, look = (from: [number, number, number], to: THREE.Vector3, m = OWNED) => lookedAt(m, { x: from[0], y: from[1], z: from[2] }, to.sub(new THREE.Vector3(...from)));
  const south = HALF.z * STUD;
  it('means that one, as far as its frame', () => {
    const spots: Record<HungId, [number, number, number]> = {
      shield: [0, EYE, south - 6], lion: [6, EYE, south - 5], keep: [-6, EYE, south - 5], bull: [-6, EYE, 5 - south], salmon: [6, EYE, 5 - south], dragon: [1, EYE, 1],
    };
    for (const [id, from] of Object.entries(spots) as [HungId, [number, number, number]][]) {
      const [wide, high] = sizeOf(id, 'knight');
      expect(look(from, inHall(HUNG[id], 0, 0)), id).toBe(id);
      expect(look(from, inHall(HUNG[id], wide / 2 - 0.2, high / 2 - 0.2)), id).toBe(id);
      expect(look(from, inHall(HUNG[id], wide / 2 + 0.3, 0)), id).not.toBe(id);
    }
  });
  it('has to be near it, and turned to it', () => {
    const lion = () => inHall(HUNG.lion, 0, 0);
    expect(look([6, EYE, south - 12], lion())).toBeNull();
    expect(lookedAt(OWNED, { x: 6, y: EYE, z: south - 5 }, { x: 0, y: 0, z: -1 })).toBeNull();
    // (nobody who looks level sees the ceiling, nor whoever looks at the floor)
    expect(lookedAt(OWNED, { x: 0, y: EYE, z: 0 }, { x: 1, y: 0, z: 0 })).toBeNull();
    expect(lookedAt(OWNED, { x: 0, y: EYE, z: 0 }, { x: 0, y: -1, z: 0 })).toBeNull();
  });
  it('sees only the wall where a picture is still to be made', () => {
    expect(look([-6, EYE, 5 - south], inHall(HUNG.bull, 0, 0), FRESH_MOSAIC)).toBeNull();
    expect(look([6, EYE, south - 5], inHall(HUNG.lion, 0, 0), FRESH_MOSAIC)).toBe('lion');
  });
});

