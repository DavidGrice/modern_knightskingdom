// Painting the floors of the great hall. Each lays itself as the skills grow: every skill has a home on it, a round, a slice or
// a petal with its emblem in it, and every level lays a part of that; the star, sun or rose in the middle and the paving round
// it all follow the levels together. Measures are in stones, as in plates.ts.
import { CLASP_LEVEL, FLOORS, neighborsOn, type FloorId } from '@/game/mosaic/floors';
import { levelsInAll } from '@/game/mosaic/makings';
import type { Levels } from '@/game/mosaic/mosaic';
import { TALENT_LEVELS } from '@/game/mosaic/plates';
import type { SkillId } from '@/game/types';
import { chance, disc, mixed, polygon, ring, tint, TURN } from '@/skins/paint';
import type { Stones } from '@/skins/skin';
import { SKILL_MARKS, bare, diamond, mark, stone, type Fit, type Look, type Pen } from './plates';

/** how many stones a floor is wide, and which is the middle one */
const ACROSS = 49, MID = 24;
/** at so many levels a home is whole; in all, the middle and the paving */
const WHOLE = { home: 10, middle: 24, paving: 70 };

/* ---------- the plan of a floor ---------- */
interface Plan {
  /** how far from the middle the homes lie, and the clasps between them */
  out: number;
  clasp: number;
  /** how far a place is from the middle of a home, 1 at its edge; `u` goes outwards */
  home: (u: number, v: number) => number;
  /** from here on it is the home's ring, and up to here its emblem may be */
  ring: number;
  emblem: number;
  /** where the four gems lie of a home in the direction `a` */
  gems: (a: number) => [x: number, y: number][];
  /** how large what is in the middle is */
  middle: number;
}
const turned = (u: number, v: number, a: number): [number, number] => [u * Math.cos(a) - v * Math.sin(a), u * Math.sin(a) + v * Math.cos(a)];
const PLANS: Readonly<Record<FloorId, Plan>> = {
  star: {
    out: 15.6, clasp: 14.05, home: (u, v) => Math.hypot(u, v) / 6.6, ring: 5.45 / 6.6, emblem: 5.45 / 6.6, middle: 8.3,
    gems: (a) => [-1.35, -.45, .45, 1.35].map((d) => turned(15.6 + 6 * Math.cos(d), 6 * Math.sin(d), a)),
  },
  wheel: {
    out: 14.7, clasp: 21.2, ring: .9, emblem: .93, middle: 6.7,
    home: (u, v) => {
      const r = u + 14.7, far = Math.hypot(r, v), side = Math.abs(v) * Math.cos(Math.PI / 7) - r * Math.sin(Math.PI / 7);
      if (far > 21.6 || far < 7.9 || side > -.95) return 2;
      return far < 8.9 || far > 20.6 || side > -1.95 ? .95 : .2;
    },
    gems: (a) => [-.31, -.105, .105, .31].map((d) => turned(20.4, 0, a + d)),
  },
  rose: {
    out: 14.4, clasp: 19.6, home: (u, v) => Math.hypot(u / 8.4, v / 6.1), ring: .87, emblem: .93, middle: 6.1,
    gems: (a) => [[7.3, -2.7], [8.9, -.95], [8.9, .95], [7.3, 2.7]].map(([u, v]) => turned(13.2 + u, v * 1.18, a)),
  },
};

/** the skills' emblems, eleven stones wide; `ab` and so on are the colours in EMBLEM_DYES */
const EMBLEMS: Readonly<Record<SkillId, readonly string[]>> = {
  woodcutting: ['....aaa....', '..aaaaaaa..', '.aaabaaaaa.', '.aaaaaabaa.', '.abaaaaaaa.', '..aaaabaa..', '...aacaa...', '.....c.....', '.....c.....', '....ccc....'],
  building: ['.....c.....', '.....cc....', '..aa.a.aa..', '..aaaaaaa..', '...aaaaa...', '...aabaa...', '...aabaa...', '...aaaaa...', '...aabaa...', '..aabbbaa..', '..aabbbaa..'],
  mining: ['...........', '...aaaaa...', '..aacbaaa..', '.aa..b..aa.', '.a...b...a.', '.....b.....', '.....b.....', '.....b.....', '.....b.....', '.....b.....'],
  smithing: ['...........', '...b...b...', '.....b.....', '...b...b...', '.aaaaaaaaa.', '.caaaaaaa..', '...caaaa...', '....caa....', '...caaaa...', '..caaaaaa..'],
  combat: ['...........', '.a.......a.', '.aa.....aa.', '..aa...aa..', '...aa.aa...', '....aaa....', '..b.aaa.b..', '...bb.bb...', '...bb.bb...', '..c..b..c..', '.c.......c.'],
  farming: ['.....a.....', '....aca....', '...a.a.a...', '...caaac...', '...a.a.a...', '...caaac...', '...a.a.a...', '....cac....', '.....b.....', '.....b.....', '.....b.....'],
  fishing: ['...........', '...........', '....aaa....', 'a..aaaaaa..', 'aa.aaaaabaa', '.aaaaaaaaaa', 'aa.acacaaa.', 'a..acacac..', '....ccc....'],
};

/** every other colour of a floor, mixed from the seven of the skills */
function shades({ dyes: { woodcutting: green, building: silver, combat: red, farming: gold, smithing: black, fishing: blue } }: Stones) {
  const amber = mixed(gold, red, .45), wood = mixed(tint(amber, -.45), black, .25);
  return {
    green, silver, red, gold, black, blue, amber, wood,
    straw: tint(gold, .7), brass: tint(gold, -.12), rust: tint(amber, -.3), wine: tint(red, -.35), blush: mixed(red, silver, .42),
    leaf: tint(green, .28), moss: tint(green, -.3), hedge: tint(green, -.18), navy: tint(blue, -.3), oak: mixed(wood, gold, .35),
    steel: mixed(silver, black, .3), slate: mixed(black, silver, .3), paving: mixed(silver, gold, .16), worn: mixed(tint(silver, -.12), gold, .18),
  };
}
type Shade = keyof ReturnType<typeof shades>;
const EMBLEM_DYES: Readonly<Record<SkillId, Readonly<Record<string, Shade>>>> = {
  woodcutting: { a: 'leaf', b: 'straw', c: 'wood' }, building: { a: 'steel', b: 'black', c: 'red' }, mining: { a: 'silver', b: 'oak', c: 'steel' },
  smithing: { a: 'silver', b: 'amber', c: 'steel' }, combat: { a: 'silver', b: 'gold', c: 'wood' }, farming: { a: 'rust', b: 'green', c: 'oak' },
  fishing: { a: 'silver', b: 'black', c: 'steel' },
};
/** the skills whose own colour is a metal: gold and silver have a dark ring round them, the others one of gold */
const METALS: readonly SkillId[] = ['building', 'farming'];

/* what lies in the middle, by how far from it */
function starAt(x: number, y: number): Shade {
  const point = (u: number, v: number, tip: number, bend: number) => Math.abs(u) ** bend + Math.abs(v) ** bend <= tip ** bend;
  const lit = (u: number, v: number) => (Math.abs(u) > Math.abs(v) ? u * v > 0 : u * v < 0), [u, v] = [(x + y) * Math.SQRT1_2, (x - y) * Math.SQRT1_2];
  if (Math.hypot(x, y) > 7.4) return 'gold';
  if (Math.hypot(x, y) < 1.2) return 'straw';
  if (point(x, y, 7.6, .74)) return lit(x, y) ? 'gold' : 'brass';
  if (point(u, v, 6.9, .8)) return lit(u, v) ? 'red' : 'wine';
  return 'navy';
}
function sunAt(x: number, y: number): Shade {
  const r = Math.hypot(x, y);
  if (r < 3.7) return r < 2.2 ? 'straw' : 'gold';
  if (r > 5.7) return 'rust';
  return Math.cos(Math.atan2(y, x) * 8) > -.1 ? 'amber' : 'red';
}
function roseAt(x: number, y: number): Shade {
  const r = Math.hypot(x, y);
  if (r < 1.2 || r > 5.1) return r < 1.2 ? 'gold' : 'moss';
  if (Math.cos(Math.atan2(y, x) * (r < 3.1 ? 3 : 5) + r * 1.5) > 0) return 'red';
  return r < 3.1 ? 'wine' : 'blush';
}

interface Home { skill: SkillId; a: number; x: number; y: number }
interface Placed { x: number; y: number; of: SkillId | 'middle' | 'paving'; colour: SkillId | Shade; tone: number; share: number }
export interface FloorMap {
  stones: readonly Placed[];
  homes: readonly Home[];
  gems: readonly { skill: SkillId; tier: number; x: number; y: number }[];
  clasps: readonly { pair: readonly [SkillId, SkillId]; x: number; y: number }[];
}

/** what the paving round the homes is, at a place `r` from the middle */
function pavingAt(id: FloorId, x: number, y: number): Shade {
  const dx = x - MID, dy = y - MID, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx), some = chance(x * 3 + y * 17) > .55;
  const edge = r > MID - 1.4, stripe = (Math.round(a * 14) & 1) === 1;
  if (id === 'star') return edge ? (stripe ? 'gold' : 'red') : (x + y) % 4 === 0 && (x - y) % 4 === 0 ? 'slate' : some ? 'paving' : 'worn';
  if (id === 'wheel') return edge ? (stripe ? 'silver' : 'navy') : r > 21.6 ? 'gold' : some ? 'oak' : 'wood';
  if (edge) return stripe ? 'blush' : 'wine';
  if (r < 12) return 'moss';
  return (Math.round((a * 28) / Math.PI + r) & 3) === 0 ? 'leaf' : some ? 'hedge' : 'moss';
}

const mapped = new Map<FloorId, FloorMap>();
/** Every stone of a floor: where it lies, what it belongs to, its colour, and at which share of that it is laid. */
export function floorMap(id: FloorId): FloorMap {
  let map = mapped.get(id);
  if (map) return map;
  const plan = PLANS[id], floor = FLOORS[id];
  const homes = floor.order.map((skill, i): Home => {
    const a = -TURN / 4 + (i * TURN) / 7;
    return { skill, a, x: MID + plan.out * Math.cos(a), y: MID + plan.out * Math.sin(a) };
  });
  const near = (home: Home, x: number, y: number) => plan.home(...turned(x - home.x, y - home.y, -home.a));
  const found: (Omit<Placed, 'share'> & { order: number })[] = [];
  for (let y = 0; y < ACROSS; y++) {
    for (let x = 0; x < ACROSS; x++) {
      const dx = x - MID, dy = y - MID, r = Math.hypot(dx, dy);
      if (r > MID + .35) continue;
      const [home, d] = homes.map((it): [Home, number] => [it, near(it, x, y)]).reduce((best, it) => (it[1] < best[1] ? it : best));
      if (d > 1) {
        if (r <= plan.middle) found.push({ x, y, of: 'middle', colour: ({ star: starAt, wheel: sunAt, rose: roseAt })[id](dx, dy), tone: 0, order: r });
        else found.push({ x, y, of: 'paving', colour: pavingAt(id, x, y), tone: 0, order: r });
        continue;
      }
      const { skill } = home, hx = x - home.x, hy = y - home.y, letter = EMBLEMS[skill][Math.round(hy) + 5]?.[Math.round(hx) + 5] ?? '.', out = Math.hypot(hx, hy);
      const it = letter !== '.' && d <= plan.emblem
        ? { colour: EMBLEM_DYES[skill][letter], tone: 0, order: out }
        : d > plan.ring // (the ring goes round once, from its outermost point)
          ? { colour: METALS.includes(skill) ? 'black' as const : 'gold' as const, tone: 0, order: 200 + ((Math.atan2(hy, hx) - home.a + 3 * Math.PI) % TURN) }
          : { colour: skill, tone: chance(x * 7 + y * 13) > .7 ? 1 : 0, order: 50 + out };
      found.push({ x, y, of: skill, ...it });
    }
  }
  const stones = [...new Set(found.map(({ of }) => of))].flatMap((of) => (
    found.filter((it) => it.of === of).sort((a, b) => a.order - b.order).map(({ order: _, ...it }, i, all): Placed => ({ ...it, share: (i + 1) / all.length }))
  ));
  map = {
    stones, homes,
    gems: homes.flatMap(({ skill, a }) => plan.gems(a).map(([x, y], tier) => ({ skill, tier, x: MID + x, y: MID + y }))),
    clasps: neighborsOn(floor).map((pair, i) => {
      const a = homes[i].a + Math.PI / 7;
      return { pair, x: MID + plan.clasp * Math.cos(a), y: MID + plan.clasp * Math.sin(a) };
    }),
  };
  mapped.set(id, map);
  return map;
}

/** how much of a part of the floor lies, 0 to 1 */
export function laidOf(of: Placed['of'], levels: Levels): number {
  if (of === 'middle' || of === 'paving') return levelsInAll(levels) / WHOLE[of];
  return levels[of] / WHOLE.home;
}

/* ---------- painting it ---------- */
export function floorFit(wide: number, high: number): Fit {
  const room = Math.min(wide, high), s = Math.max(1, Math.floor((room / (ACROSS + 1)) * 2) / 2);
  return { s, x: Math.round((wide - ACROSS * s) / 2), y: Math.round((high - ACROSS * s) / 2) };
}

/** Paints a floor as far as the levels have laid it. `marks`: with its gems and clasps. */
export function paintFloor(g: Pen, look: Look, id: FloorId, levels: Levels, fit: Fit, marks = true): void {
  if (look.plain) { paintPlainly(g, look.plain, id, levels, fit, marks); return; }
  const { s, x, y } = fit, map = floorMap(id), colours = { ...look.stones.dyes, ...shades(look.stones) };
  const middle: [number, number] = [x + (ACROSS / 2) * s, y + (ACROSS / 2) * s];
  disc(g, middle[0], middle[1] + s * .5, (ACROSS / 2 + .4) * s, 'rgba(0,0,0,.35)');
  disc(g, ...middle, (ACROSS / 2 + .4) * s, look.stones.bed);
  for (const it of map.stones) {
    const left = x + it.x * s, top = y + it.y * s, own = colours[it.colour], colour = it.tone ? tint(own, METALS.includes(it.of as SkillId) ? -.07 : .09) : own;
    if (it.share <= laidOf(it.of, levels) + 1e-9) { g.drawImage(stone(look, colour, s, 0, it.x + it.y * 5), left, top); continue; }
    g.drawImage(bare(look, s, it.x + it.y * 5), left, top);
    if (it.of === 'paving') continue; // (what is to come there shows through)
    g.globalAlpha = .28;
    g.fillStyle = colour;
    g.fillRect(left, top, s, s);
    g.globalAlpha = 1;
  }
  if (!marks) return;
  const at = (it: { x: number; y: number }): [number, number] => [x + (it.x + .5) * s, y + (it.y + .5) * s], dark = tint(look.stones.dyes.smithing, -.5);
  for (const clasp of map.clasps) {
    const [px, py] = at(clasp), shut = clasp.pair.every((skill) => levels[skill] >= CLASP_LEVEL);
    disc(g, px, py, s * 1.55, dark);
    clasp.pair.forEach((skill, i) => {
      g.beginPath();
      g.arc(px, py, s * 1.2, (i ? -1 : 1) * TURN / 4, (i ? 1 : 3) * TURN / 4);
      g.globalAlpha = shut ? 1 : .4;
      g.fillStyle = tint(look.stones.dyes[skill], .12);
      g.fill();
      g.globalAlpha = 1;
    });
    if (shut) disc(g, px, py, s * .5, '#fffdf0');
    else { g.fillStyle = dark; g.fillRect(px - s * .16, py - s * 1.3, s * .32, s * 2.6); }
  }
  for (const gem of map.gems) {
    const [px, py] = at(gem), colour = tint(look.stones.dyes[gem.skill], METALS.includes(gem.skill) ? 0 : .25);
    disc(g, px, py, s * 1.2, dark);
    if (levels[gem.skill] < TALENT_LEVELS[gem.tier]) {
      disc(g, px, py, s * .9, tint(dark, .16));
      for (let i = 0; i <= gem.tier; i++) disc(g, px + (i - gem.tier / 2) * s * .42, py, s * .16, tint(dark, .62));
      continue;
    }
    const r = s * 1.05, corner = [[px, py - r], [px + r * .84, py], [px, py + r], [px - r * .84, py]] as const;
    [.75, .3, -.3, .05].forEach((much, i) => {
      polygon(g, [[px, py], corner[(i + 3) % 4], corner[i]]);
      g.fillStyle = tint(colour, much);
      g.fill();
    });
  }
}

/** In two colours a floor of so many stones says nothing: each skill's mark in a round instead, with a line round it as far as
 *  it has come, and between two of them a clasp, whole once it is closed. */
function paintPlainly(g: Pen, { ink, page }: { ink: string; page: string }, id: FloorId, levels: Levels, { s, x, y }: Fit, marks: boolean): void {
  const at = (it: { x: number; y: number }): [number, number] => [x + (it.x + .5) * s, y + (it.y + .5) * s], { homes, clasps, gems } = floorMap(id);
  const middle = at({ x: MID, y: MID });
  disc(g, ...middle, (ACROSS / 2) * s, page);
  ring(g, ...middle, (ACROSS / 2 - .3) * s, Math.max(1, s * .6), ink);
  for (const { skill, x: hx, y: hy } of homes) {
    const [px, py] = at({ x: hx, y: hy }), share = Math.min(1, laidOf(skill, levels));
    ring(g, px, py, 5.6 * s, Math.max(1, s * .25), ink);
    g.beginPath();
    g.arc(px, py, 4.9 * s, -TURN / 4, -TURN / 4 + share * TURN);
    g.lineWidth = 1.3 * s;
    g.strokeStyle = ink;
    if (share) g.stroke();
    mark(g, SKILL_MARKS[skill], px, py, 5.4 * s, page, ink);
  }
  if (!marks) return;
  for (const gem of gems) { // (whole once the talent is open)
    const [px, py] = at(gem);
    disc(g, px, py, 1.5 * s, page);
    diamond(g, px, py, 1.15 * s, ink, levels[gem.skill] < TALENT_LEVELS[gem.tier] ? Math.max(1, s * .3) : 0);
  }
  for (const clasp of clasps) {
    const [px, py] = at(clasp);
    disc(g, px, py, 1.4 * s, clasp.pair.every((skill) => levels[skill] >= CLASP_LEVEL) ? ink : page);
    ring(g, px, py, 1.4 * s, Math.max(1, s * .35), ink);
  }
}
