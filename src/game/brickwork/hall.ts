// The great hall of the keep, laid of the original's loose bricks: the floor that the player's skills lay (mosaic/floorPlan.ts),
// of its smooth stones of one stud, and round it flags and a red cloth to the throne; and a window for every skill. The walls
// it all is between are those of the other rooms (rooms.ts). Told in studs and plates about the middle of the room, the top of
// the floor at 0, the door on the north side (-z).
//
// Whoever comes in sees the floor as the abilities window shows it, the way that is up there being the way ahead here. So the
// first of its homes is before the throne, the next three are to the west and the last three to the east.
import { memoEach } from '@/lib/memo';
import { mulberry32 } from '@/lib/rng';
import { mixed, tint } from '@/skins/paint';
import type { Brick } from '../data/builds';
import { WALLS_OUT } from '../data/interiors';
import { RED, STONE } from '../data/laying';
import { KEEP_INTERIOR } from '../data/world';
import { ACROSS, coloursOf, floorMap, laidOf, lies, MID, type Dyes, type Placed } from '../mosaic/floorPlan';
import { CLASP_LEVEL, FLOORS, type FloorId } from '../mosaic/floors';
import type { Levels } from '../mosaic/mosaic';
import { TALENT_LEVELS } from '../mosaic/plates';
import { STUD } from './floors';
import { BRICK, lay, PLATES, small, TILES, type Box } from './lay';

/** from the middle of the hall to the faces of its walls */
export const HALF = { x: Math.round((KEEP_INTERIOR.halfX + WALLS_OUT) / STUD), z: Math.round((KEEP_INTERIOR.halfZ + WALLS_OUT) / STUD) };

/* ---------- the floor ---------- */
/** where the middle stone of the floor lies: nearer to the door than to the throne, whose steps are behind it */
export const FLOOR_AT = { x: 0, z: -5 };
/** where a spot of the plan lies in the hall */
export const onFloor = ({ x, y }: { x: number; y: number }): [x: number, z: number] => [FLOOR_AT.x + MID - x, FLOOR_AT.z + MID - y];
/** how far a stone is from the middle one; the floor is as wide as its plan has it */
const out = (x: number, z: number) => Math.hypot(x - FLOOR_AT.x, z - FLOOR_AT.z), EDGE = MID + 0.35;

/** each skill's own colour, in the plastic of the bricks */
export const DYES: Dyes = {
  woodcutting: '#1f8a3a', building: '#d5dade', combat: '#c01a14', farming: '#f0b400', mining: '#6d2fa3', smithing: '#24282f', fishing: '#1a62c8',
};

export type Way = 'laid' | 'bare';
const TILE = 'tiles/00_l307000', colourOf = coloursOf(DYES);
/** what is seen of a stone that is still to come: the grey of the bed, with a hint of its colour (and none in the paving) */
const hint = (it: Placed): string => (it.of === 'paving' ? '#4b4f54' : mixed('#4b4f54', colourOf(it), 0.16));

/** The stones of a floor, those that lie by now and the others, which are only hinted at. */
export function stonesOf(id: FloorId, levels: Levels): Record<Way, Brick[]> {
  const all: Record<Way, Brick[]> = { laid: [], bare: [] };
  for (const it of floorMap(id).stones) {
    const [x, z] = onFloor(it), on = lies(it, levels);
    all[on ? 'laid' : 'bare'].push({ what: TILE, at: [x, -1, z], colour: on ? colourOf(it) : hint(it) });
  }
  return all;
}

/** What lies round the floor, and under it: flags, a dark ring at its edge, and a red cloth with a hem of gold from there to the
 *  steps of the throne. */
export const flagsRound = memoEach((_hall: 'keep'): Brick[] => {
  const area = { x: -HALF.x - 1.5, z: -HALF.z - 1.5, w: 2 * HALF.x + 3, d: 2 * HALF.z + 3 }, rnd = mulberry32(1909), flags = small(TILES, 4).filter(({ w, d }) => Math.max(w, d) <= 2);
  type Of = 'floor' | 'ring' | 'cloth' | 'hem' | 'flags';
  const what = (cx: number, cz: number): Of => {
    const [x, z] = [cx + 0.5, cz + 0.5], far = out(x, z);
    if (far <= EDGE) return 'floor';
    if (Math.abs(x) <= 3 && z > FLOOR_AT.z) return Math.abs(x) === 3 ? 'hem' : 'cloth';
    return far <= EDGE + 1.2 ? 'ring' : 'flags';
  };
  const of = (kind: Of, colours: readonly string[], from: Box = flags, up = -1) => lay(from, area, up, colours, rnd, (x, z) => what(x, z) === kind);
  return [
    ...of('flags', ['#a3a29a', '#99988f', '#8d8c85', '#a3a29a']), ...of('ring', [STONE[2], '#63666a'], small(TILES, 1)), ...of('hem', ['#c9a227'], small(TILES, 1)),
    ...of('cloth', [RED], small(TILES, 5)), ...of('floor', ['#3c4046'], PLATES, -2),
  ];
});

/** Where a skill's gems lie, and whether the talent of each is open; */
export const gemsOf = (id: FloorId, levels: Levels) => floorMap(id).gems.map(({ skill, tier, ...at }) => ({ skill, tier, at: onFloor(at), open: levels[skill] >= TALENT_LEVELS[tier] }));
/** ...and the clasps between the homes. One that is shut holds the two together: each of its hands is a stud from its middle, on
 *  the side of its own skill's home. */
export const claspsOf = (id: FloorId, levels: Levels) => {
  const { clasps, homes } = floorMap(id);
  return clasps.map(({ pair, ...on }) => {
    const at = onFloor(on);
    return {
      pair, at, shut: pair.every((skill) => levels[skill] >= CLASP_LEVEL),
      hands: pair.map((skill): [x: number, z: number] => {
        const [hx, hz] = onFloor(homes.find((home) => home.skill === skill)!), [dx, dz] = [hx - at[0], hz - at[1]], far = Math.hypot(dx, dz);
        return [at[0] + 1.6 * dx / far, at[1] + 1.6 * dz / far];
      }),
    };
  });
};

/* ---------- the windows ---------- */
/** the wall a window is in, how far along that its middle is, and the course it begins at */
export interface Window { side: 'west' | 'east' | 'north'; at: number; low: number }
/** Three to either side, between the pillars, and one over the door: each beside the home of its skill, as those lie round the
 *  floor. */
export const WINDOWS: readonly Window[] = [
  { side: 'north', at: 0, low: 7 },
  ...[20, 0, -20].map((at): Window => ({ side: 'west', at, low: 4 })), ...[-20, 0, 20].map((at): Window => ({ side: 'east', at, low: 4 })),
];
/** how far it is from the middle of a window to its side, and how many courses it is high; its arch is two more, and lies on
 *  the wall for a stud to either side */
export const PANE = { half: 3, high: 10 };
/** whether a stud of a wall, in a course, is open for one of its windows (or for the arch over that) */
export const isOpen = ({ at, low }: Window, spot: number, course: number): boolean => (
  course >= low && Math.abs(spot + 0.5 - at) < PANE.half + (course < low + PANE.high ? 0 : 1) && course < low + PANE.high + 2
);

/** the colours of the light that comes through them. (Coal is black: a smith's window shows its glow.) */
export const GLASS: Dyes = {
  woodcutting: '#35b257', building: '#cfe2ff', combat: '#ee3a30', farming: '#ffd047', mining: '#a45fe6', smithing: '#ff8b2e', fishing: '#3a8ff0',
};
const CLEAR = '#8b98a6';

/** The glass of all the windows, brick by brick, a stud behind the face of the wall. What a skill has learned stands in it from
 *  the foot up, in its colour; the rest is clear. */
export function glassOf(id: FloorId, levels: Levels): Brick[] {
  return WINDOWS.flatMap(({ side, at, low }, i) => {
    const skill = FLOORS[id].order[i], full = Math.min(1, laidOf(skill, levels)) * (PANE.high + 2), bricks: Brick[] = [];
    for (let k = -1; k < PANE.high + 3; k++) {
      for (let j = -PANE.half - 1; j < PANE.half + 1; j++) {
        // (panes in lozenges, some lighter and some darker)
        const own = k < full && full > 0 ? GLASS[skill] : CLEAR, lozenge = Math.abs(((j + 8) % 4) - 1.5) + Math.abs(((k + 8) % 4) - 1.5);
        const colour = tint(own, lozenge < 1.5 ? 0.3 : lozenge > 2.5 ? -0.3 : 0), along = at + j + 0.5, up = (low + k) * BRICK;
        bricks.push({ what: 'basic/00_l300500', at: side === 'north' ? [along, up, -HALF.z - 1.5] : [(HALF.x + 1.5) * (side === 'west' ? -1 : 1), up, along], colour });
      }
    }
    return bricks;
  });
}
/** a window's skill, how much of it is lit, and the spot before it from which its light falls into the hall */
export const lightsOf = (id: FloorId, levels: Levels) => WINDOWS.map(({ side, at, low }, i) => {
  const skill = FLOORS[id].order[i], up = (low + PANE.high / 2) * BRICK;
  return { skill, lit: Math.min(1, laidOf(skill, levels)), at: (side === 'north' ? [at, up, -HALF.z + 1] : [(HALF.x - 1) * (side === 'west' ? -1 : 1), up, at]) as [x: number, up: number, z: number] };
});
export { ACROSS };
