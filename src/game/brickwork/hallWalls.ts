// What hangs in the great hall of the keep, laid of the original's loose bricks: the shield that one wears, over the throne; the
// pictures that one has, each as large as it is told (mosaic/pictures.ts), a stud to a stone; and on the pillars banners in the
// colours of the shield.
//
// Each hangs on a wall of its own or under the ceiling, and is told here as if it lay on a table: x to the right of whoever
// looks at it, z toward its foot, both in studs from its middle, and `up` in plates out of the wall (`HUNG` says where that is,
// and how it is turned). Its stones lie on dark plates, in a frame of bricks that stands a little higher than they do.
import * as THREE from 'three';
import { memoEach } from '@/lib/memo';
import { mulberry32 } from '@/lib/rng';
import { mixed, tint } from '@/skins/paint';
import type { Brick } from '../data/builds';
import { INTERIORS } from '../data/interiors';
import { SKILL_GLOWS } from '../data/lights';
import { boardOf, has, type Laid, type Mosaic } from '../mosaic/mosaic';
import { PICTURE_IDS, PICTURE_SIZE, PICTURES, pouredIn, type PictureId, type Poured } from '../mosaic/pictures';
import { ALL_SKILLS, plateOf, skillsIn } from '../mosaic/plates';
import type { Reading } from '../mosaic/read';
import { ROW, SHIELDS, type Place, type ShieldId } from '../mosaic/shields';
import type { SkillId } from '../types';
import { PLATE, STUD } from './floors';
import { DYES, HALF, TILE } from './hall';
import { BRICKS, lay, PLATES, small, type Area } from './lay';

export type HungId = 'shield' | PictureId;
/** where the middle of it is, from the middle of the hall (metres); and how it is turned: `yaw` as a room's things are, and `tip`
 *  a quarter for what is on a wall and a half for what looks down from the ceiling */
export interface Hung { at: readonly [x: number, y: number, z: number]; yaw: number; tip: number }

const QUARTER = Math.PI / 2, CEILING = INTERIORS.keep.height;
/** on the wall behind the throne (south) or on the one with the door, so many studs to the side and up */
const onWall = (wall: 'throne' | 'door', x: number, up: number): Hung => {
  const way = wall === 'throne' ? 1 : -1;
  return { at: [x * STUD, up * STUD, way * HALF.z * STUD], yaw: wall === 'throne' ? Math.PI : 0, tip: QUARTER };
};
/** The two pictures that everybody has hang behind the throne, one to either side of the shield, over its steps; the Bull and the
 *  Salmon beside the door; and the Dragon looks down from under the beams, on all who come in. */
export const HUNG: Readonly<Record<HungId, Hung>> = {
  shield: onWall('throne', 0, 17), lion: onWall('throne', 19, 14), keep: onWall('throne', -19, 14),
  bull: onWall('door', -17, 13), salmon: onWall('door', 17, 13), dragon: { at: [0, CEILING, 0], yaw: Math.PI, tip: Math.PI },
};
/** how wide and how high it is with its frame, in studs */
export const sizeOf = (id: HungId, shield: ShieldId): [wide: number, high: number] => (
  id === 'shield' ? [SHIELDS[shield].wide + 2, SHIELDS[shield].high + 2] : [PICTURE_SIZE + 2, PICTURE_SIZE + 2]
);

/* ---------- pictures ---------- */
/** the bed of what is still to come, and how much of its colour shows there */
const BED = '#4b4f54', HINT = 0.3;
const GILT = '#c9a227', DARK = '#2b2e33';
/** a frame of bricks a stud wide, and the plates under all of it: few kinds of either, for each is a thing to draw */
const RAILS = BRICKS.filter(({ w, d }) => Math.min(w, d) === 1 && [1, 2, 6, 8].includes(w * d)), UNDER = small(PLATES, 48).filter(({ w, d }) => [1, 2, 4, 24, 48].includes(w * d));

/** plates under all of `is`, and a rail along whatever of it is `rim` */
function bedOf(area: Area, seed: number, colour: string, is: (x: number, z: number) => boolean, rim: (x: number, z: number) => boolean): Brick[] {
  const rnd = mulberry32(seed);
  return [...lay(UNDER, area, 0, [DARK], rnd, is), ...lay(RAILS, area, 1, [colour, tint(colour, -0.12)], rnd, (x, z) => is(x, z) && rim(x, z))];
}
const HALF_OF_IT = PICTURE_SIZE / 2;
export const pictureFrame = memoEach((id: PictureId): Brick[] => bedOf(
  { x: -HALF_OF_IT - 1, z: -HALF_OF_IT - 1, w: PICTURE_SIZE + 2, d: PICTURE_SIZE + 2 }, 300 + PICTURE_IDS.indexOf(id), GILT, () => true,
  (x, z) => [x, z].some((at) => at < -HALF_OF_IT || at >= HALF_OF_IT),
));

export interface Stones { laid: Brick[]; bare: Brick[] }
/** The stones of a picture: those that have been poured, and the beds of the others, which hint at what comes there. */
export function pictureStones(id: PictureId, poured: Poured | undefined): Stones {
  const lie = pouredIn(poured), all: Stones = { laid: [], bare: [] };
  PICTURES[id].places.forEach((skill, place) => {
    const at: Brick['at'] = [(place % PICTURE_SIZE) - HALF_OF_IT + 0.5, 1, Math.floor(place / PICTURE_SIZE) - HALF_OF_IT + 0.5];
    if (lie.has(place)) all.laid.push({ what: TILE, at, colour: DYES[skill] });
    else all.bare.push({ what: TILE, at, colour: mixed(BED, DYES[skill], HINT) });
  });
  return all;
}

/* ---------- the shield ---------- */
const spotOn = (id: ShieldId, place: Place): [x: number, z: number] => [(place % ROW) - SHIELDS[id].wide / 2 + 0.5, (place >> 4) - SHIELDS[id].high / 2 + 0.5];

/** its rim: whatever is beside a place of it, or across from one, and is none itself */
export const shieldFrame = memoEach((id: ShieldId): Brick[] => {
  const { wide, high, has: isOn } = SHIELDS[id], [x0, z0] = [-wide / 2, -high / 2];
  // (a half stud to the side where it is an odd number of them wide: bricks are laid by whole ones)
  const isPlace = (x: number, y: number) => x >= 0 && y >= 0 && x < wide && y < high && isOn[x + ROW * y] === 1;
  const near = (x: number, y: number) => [-1, 0, 1].some((i) => [-1, 0, 1].some((k) => isPlace(x + i, y + k)));
  const its = bedOf({ x: -1, z: -1, w: wide + 2, d: high + 2 }, 900 + wide * high, GILT, near, (x, y) => !isPlace(x, y));
  return its.map((brick) => ({ ...brick, at: [brick.at[0] + x0, brick.at[1], brick.at[2] + z0] }));
});

export interface Shown extends Stones {
  /** its jewels: those of a field with a talent awake shine */
  jewels: Brick[];
  awake: Brick[];
}
const JEWEL = 'castle_accessories/00_l3015300';
/** how deep a jewel is let in (plates) */
const SET = 0.2;
/** each plate a little lighter or darker than the next, so that one sees where it ends */
const toneOf = (plate: string): number => ([...plate].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % 3 - 1) * 0.09;

/** The stones that lie on a shield, as the abilities window shows them. A plate of two skills has a stone of the one and a stone
 *  of the other in turns, and an emblem is of gold. */
export function shieldStones(id: ShieldId, laid: Laid, { fields }: Reading): Shown {
  const board = boardOf(laid), all: Shown = { laid: [], bare: [], jewels: [], awake: [] };
  for (const place of SHIELDS[id].places) {
    const it = board[place], [x, z] = spotOn(id, place), at: Brick['at'] = [x, 1, z];
    if (!it) { all.bare.push({ what: TILE, at, colour: BED }); continue; }
    const of = skillsIn(it.of), skill = of[(it.x + it.y) % of.length];
    if (it.jewel) {
      const shines = fields[skill].awake > 0 && fields[skill].places.includes(place);
      all[shines ? 'awake' : 'jewels'].push({ what: JEWEL, at: [x, SET, z], colour: shines ? SKILL_GLOWS[skill] : tint(SKILL_GLOWS[skill], -0.45) });
    } else all.laid.push({ what: TILE, at, colour: tint(it.of === ALL_SKILLS ? GILT : DYES[skill], toneOf(it.plate)) });
  }
  return all;
}

/** The two colours of a shield: those of the skills that have the most stones on it. One that is bare has the blue and the red of
 *  King Leo's lion. */
export function coloursOn(laid: Laid): [field: SkillId, charge: SkillId] {
  const many = new Map<SkillId, number>();
  for (const id in laid) {
    const plate = plateOf(id);
    if (plate && plate.kind !== 'emblem') for (const { of } of plate.turns[0]) for (const skill of skillsIn(of)) many.set(skill, (many.get(skill) ?? 0) + 1);
  }
  const [first, second] = [...many].sort((a, b) => b[1] - a[1]).map(([skill]) => skill);
  if (!first) return ['fishing', 'combat'];
  return [first, second ?? (first === 'farming' ? 'combat' : 'farming')];
}

/* ---------- the banners ---------- */
/** the pillars along a wall, by how far their middles are along it, in metres */
const PILLARS = INTERIORS.keep.furniture.filter(({ what, x }) => what === 'pillar' && x > 0);
/** how far the round shaft of a pillar comes out from its wall (studs): a banner hangs before it, from the square head */
const SHAFT = 3, HEAD = 54, LONG = 12, BROAD = 4;
/** where the banners of either side hang: all of them as one, their middle in the middle of that wall */
export const BANNERS: Readonly<Record<'west' | 'east', Hung>> = {
  west: { at: [-(HALF.x - SHAFT) * STUD, HEAD * PLATE - LONG * STUD / 2, 0], yaw: QUARTER, tip: QUARTER },
  east: { at: [(HALF.x - SHAFT) * STUD, HEAD * PLATE - LONG * STUD / 2, 0], yaw: -QUARTER, tip: QUARTER },
};
/** Whether a banner is there at a spot of its cloth, so many studs from its left side and from its top (it ends in two tails), and
 *  whether that is of the second colour: a chevron, and another, and another. */
const isCloth = (x: number, y: number) => y < LONG - 1 || x === 0 || x === BROAD - 1;
const isCharge = (x: number, y: number) => (y - (x === 0 || x === BROAD - 1 ? 0 : 1)) % 4 === 1 && y > 0;
/** the banners along one wall */
export function bannerStones([field, charge]: readonly [SkillId, SkillId]): { under: Brick[]; laid: Brick[] } {
  const all = { under: [] as Brick[], laid: [] as Brick[] };
  for (const { z } of PILLARS) {
    const left = Math.round(z / STUD) - BROAD / 2, rnd = mulberry32(77);
    all.under.push(...lay(UNDER, { x: left, z: -LONG / 2, w: BROAD, d: LONG }, 0, [DARK], rnd, (x, y) => isCloth(x - left, y + LONG / 2)));
    for (let y = 0; y < LONG; y++) {
      for (let x = 0; x < BROAD; x++) if (isCloth(x, y)) all.laid.push({ what: TILE, at: [left + x + 0.5, 1, y - LONG / 2 + 0.5], colour: DYES[isCharge(x, y) ? charge : field] });
    }
  }
  return all;
}

/* ---------- looking at them ---------- */
/** from how far off one is taken for looking at one of them (metres) */
const LOOKED_AT = 9;
const _turn = new THREE.Quaternion(), _euler = new THREE.Euler(), _from = new THREE.Vector3(), _way = new THREE.Vector3();
/** which of what hangs there somebody looks at, from a spot told from the middle of the hall */
export function lookedAt(m: Mosaic, from: THREE.Vector3Like, way: THREE.Vector3Like): HungId | null {
  for (const id of ['shield', ...PICTURE_IDS] as const) {
    if (id !== 'shield' && !has(m, id)) continue;
    const { at, yaw, tip } = HUNG[id], [wide, high] = sizeOf(id, m.shield);
    _turn.setFromEuler(_euler.set(tip, yaw, 0, 'YXZ')).invert();
    _from.set(from.x - at[0], from.y - at[1], from.z - at[2]).applyQuaternion(_turn);
    _way.copy(way as THREE.Vector3).normalize().applyQuaternion(_turn);
    if (_way.y > -1e-6 || _from.y < 0) continue; // (it is behind them, or they look past it)
    const far = -_from.y / _way.y;
    if (far > LOOKED_AT || Math.abs(_from.x + far * _way.x) > wide * STUD / 2 || Math.abs(_from.z + far * _way.z) > high * STUD / 2) continue;
    return id;
  }
  return null;
}
