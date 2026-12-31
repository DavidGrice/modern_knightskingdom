// The plan of the floors of the great hall. Each lays itself as the skills grow: every skill has a home on it, a round, a slice
// or a petal with its emblem in it, and every level lays a part of that; the star, sun or rose in the middle and the paving
// round it all follow the levels together. The abilities window paints it (components/hud/abilities/floors.ts), and in the hall
// itself it lies stone by stone (brickwork/hall.ts). Measures are in stones, x to the right and y down.
import { chance, mixed, tint, TURN } from '@/skins/paint';
import type { SkillId } from '../types';
import { FLOORS, neighborsOn, type FloorId } from './floors';
import { levelsInAll } from './makings';
import type { Levels } from './mosaic';

/** how many stones a floor is wide, and which is the middle one */
export const ACROSS = 49, MID = 24;
/** at so many levels a home is whole; in all, the middle and the paving */
const WHOLE = { home: 10, middle: 24, paving: 70 };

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

/** each skill's own colour, `#rrggbb`: those of a style of the interface, or of the bricks in the hall */
export type Dyes = Readonly<Record<SkillId, string>>;
/** every other colour of a floor, mixed from the seven of the skills */
function shades({ woodcutting: green, building: silver, combat: red, farming: gold, smithing: black, fishing: blue }: Dyes) {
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
export const METALS: readonly SkillId[] = ['building', 'farming'];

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
export interface Placed { x: number; y: number; of: SkillId | 'middle' | 'paving'; colour: SkillId | Shade; tone: number; share: number }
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

/** the colour of every stone of a floor, once the seven of the skills are known */
export function coloursOf(dyes: Dyes): (it: Pick<Placed, 'of' | 'colour' | 'tone'>) => string {
  const all = { ...dyes, ...shades(dyes) };
  return ({ of, colour, tone }) => (tone ? tint(all[colour], METALS.includes(of as SkillId) ? -.07 : .09) : all[colour]);
}
/** whether it lies by now */
export const lies = (it: Pick<Placed, 'of' | 'share'>, levels: Levels): boolean => it.share <= laidOf(it.of, levels) + 1e-9;
/** how many stones a floor has more once the skills have come from `before` to `now` */
export const newlyLaid = (id: FloorId, before: Levels, now: Levels): number => floorMap(id).stones.filter((it) => lies(it, now) && !lies(it, before)).length;
