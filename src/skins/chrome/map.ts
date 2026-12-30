import type { Box, LandPiece } from '@/lib/land';
import { ownToWorld } from '@/lib/math';
import { builtOf, eachCell, flood, lightOn, strewn, type Cell } from '../land';
import { BEAD_MARKS, chance, disc, emblem, letters, radial, rays } from '../paint';
import type { MapScale, MapStyle, Stand } from '../skin';

type Pen = CanvasRenderingContext2D;

/** the four greys of its screen, from what is lit to what is dark */
const INKS = ['#d3e8ee', '#a9cbd6', '#5f8b9b', '#10212a'] as const;
const LIT = '#eef8fa', DARK = INKS[3], ORANGE = '#e85a00', BLUE = '#0f6fae';
/** a spot is so many times as wide as the finest line; and where it is narrower than this (metres), trees and mountains are seen from the side */
const SPOT = 6, NEAR = 2;

/** How wide a spot is at this scale and how wide the gap between two, which is a whole dot at the least (metres): where that is a large part of
 *  a spot, only so much is seen in it of the glass beneath. */
function spotsAt({ dots, thin }: MapScale) {
  const spot = Math.max(3, Math.round(SPOT * thin * dots)), wide = spot / dots;
  return { wide, near: wide < NEAR, gap: Math.max(1, Math.round(spot / 9)) / dots, between: `rgba(199,223,231,${Math.min(1, spot / 8)})` };
}
const every = (n: number, many: number): boolean => ((n % many) + many) % many === 0;
/** whether a spot is one of a dash `long` spots long, of which there is one somewhere in every block of so many columns and rows */
function isDash(col: number, row: number, cols: number, rows: number, long: number): boolean {
  const c = Math.floor(col / cols), r = Math.floor(row / rows), n = c * 31.17 + r * 57.43, past = col - c * cols - Math.floor(chance(n) * (cols - long));
  return row - r * rows === Math.floor(chance(n + .37) * (rows - 1)) && past >= 0 && past < long;
}
/** and one of the waves on what flows: three spots long, in rows that are shifted by half */
const isWave = (col: number, row: number): boolean => every(row, 3) && [0, 1, 2].some((past) => every(col - past + (row / 3) * 4, 8));

/** which of the greys a spot is: whatever is not plain has a pattern of its own */
function grey(cell: Cell, col: number, row: number, near: boolean): number {
  switch (cell) {
    case 'wall': case 'tower': case 'keep': case 'brick': return 3;
    case 'none': case 'house': return 2;
    case 'bridge': case 'dock': return every(col, 3) ? 3 : 2;
    case 'tent': return (col + row) & 1 ? 2 : 1;
    case 'engine': return (col + row) & 1 ? 3 : 2;
    case 'hedge': return every(row, 3) && every(col + row, 6) ? 3 : 2;
    case 'water': return isWave(col, row) ? 1 : 2;
    case 'lava': return isWave(col, row) ? 0 : 3;
    case 'field': return col & 1;
    case 'rock': case 'ochre': return !near && isDash(col, row, 8, 6, 2) ? 2 : 1;
    case 'earth': return every(row, 2) && every(col + row, 4) ? 1 : 0;
    case 'sand': case 'moss': return isDash(col, row, 6, 5, 1) ? 1 : 0;
    case 'floor': return col & 1 || row & 1 ? 0 : 1;
    case 'snow': return every(col + row * 4, 11) ? 1 : 0;
    default: return 0;
  }
}
/** what a road has no edge against */
const SOLID: readonly Cell[] = ['road', 'wall', 'tower', 'keep', 'house', 'water', 'bridge', 'gate', 'none', 'dock', 'engine', 'tent', 'hedge', 'brick', 'lava'];
/** open ground, on which one sees how it rises: the less light falls on it (`lightOn`), the darker it is, and the last of these is bare rock */
const OPEN: readonly Cell[] = ['grass', 'earth', 'sand', 'path', 'floor', 'moss', 'snow', 'bank'], SLOPES = [.965, .9, .72] as const;
function steepAt(piece: LandPiece, x: number, z: number, ground: Cell = piece.kindAt(x, z)): number {
  if (piece.level || !OPEN.includes(ground)) return 0;
  const light = lightOn(piece.slopeAt(x, z));
  return SLOPES.filter((least) => light < least).length;
}
/** How the spots along the outline of what is only that are set: a fence without a gap, a building's site and the edge of a plot
 *  with one after each. */
const LINES = { fence: [3, 3], site: [3, 0], pen: [1, 0] } as const;

/** What stands up: `#` is dark, a digit one of the greys, and nothing at a dot. Trees have a light edge that parts one from the next, and
 *  mountains hide what is behind them. */
const PICTURES: Readonly<Record<string, readonly string[]>> = {
  sapling: ['...0...', '..0#0..', '.0###0.', '0#####0', '000#000'],
  tree: ['...0...', '..0#0..', '.0###0.', '0#####0', '.0###0.', '0#####0', '#######', '000#000'],
  pine: ['....0....', '...0#0...', '..0###0..', '.0#####0.', '..0###0..', '.0#####0.', '0#######0', '.0#####0.', '0#######0', '#########', '0000#0000'],
  rock: ['.2.', '212'],
  crag: ['..2..', '.212.', '21122'],
  peak: ['...2...', '..212..', '.21122.', '2111222'],
};
/** `each` for the spots of a picture, from its foot: which column, which row, and which of the greys */
function eachSpot(picture: string, each: (col: number, row: number, ink: number) => void): void {
  const rows = PICTURES[picture];
  rows.forEach((spotsOf, row) => [...spotsOf].forEach((spot, col) => { if (spot !== '.') each(col - (spotsOf.length >> 1), row - rows.length, spot === '#' ? 3 : Number(spot)); }));
}

/** All the spots of a piece, each in one of the greys: first they are set, the later over the earlier, and then they are painted. */
function screenOf({ minX, maxX, minZ, maxZ }: Box, wide: number) {
  const west = Math.floor(minX / wide), north = Math.floor(minZ / wide), cols = Math.ceil(maxX / wide) - west, rows = Math.ceil(maxZ / wide) - north, inks = new Uint8Array(cols * rows);
  return {
    set(col: number, row: number, ink: number): void { if (col >= west && row >= north && col < west + cols && row < north + rows) inks[(row - north) * cols + col - west] = ink; },
    paint(g: Pen, gap: number, between: string): void {
      INKS.forEach((colour, ink) => {
        g.fillStyle = colour;
        for (let row = 0; row < rows; row++) {
          for (let col = 0, from = -1; col <= cols; col++) { // (spots of one grey side by side are painted at once)
            const isIt = col < cols && inks[row * cols + col] === ink;
            if (isIt && from < 0) from = col;
            if (isIt || from < 0) continue;
            g.fillRect((west + from) * wide, (north + row) * wide, (col - from) * wide, wide);
            from = -1;
          }
        }
      });
      g.fillStyle = between;
      for (let col = west + 1; col <= west + cols; col++) g.fillRect(col * wide - gap, minZ - 1, gap, maxZ - minZ + 2);
      for (let row = north + 1; row <= north + rows; row++) g.fillRect(minX - 1, row * wide - gap, maxX - minX + 2, gap);
    },
  };
}

/** Spots in rows, each by its letter: `#` in the sign's own colour, `o` lit, and nothing at a dot. Their middle is at nought. */
function spots(g: Pen, rows: readonly string[], colour: string, wide = 3): void {
  rows.forEach((spotsOf, row) => [...spotsOf].forEach((spot, col) => {
    if (spot === '.') return;
    g.fillStyle = spot === '#' ? colour : LIT;
    g.fillRect((col - spotsOf.length / 2) * wide, (row - rows.length / 2) * wide, wide - .5, wide - .5);
  }));
}
/** a ball of see-through plastic with a lamp in it */
function lamp(g: Pen, r: number, colour: string, dark: string): void {
  disc(g, 0, 0, r + 1, dark);
  disc(g, 0, 0, r, radial(g, 0, r * .5, 0, r * 1.5, [0, '#ffffff'], [.25, colour], [1, dark]));
  g.beginPath();
  g.ellipse(-r * .2, -r * .48, r * .5, r * .28, -.3, 0, 7);
  g.fillStyle = 'rgba(255,255,255,.9)';
  g.fill();
}
/** a key of the handheld with a mark on it */
function key(g: Pen, mark: Parameters<typeof emblem>[1], ground: string, colour: string): void {
  g.beginPath();
  g.roundRect(-8.5, -8.5, 17, 17, 3);
  g.fillStyle = LIT;
  g.fill();
  g.beginPath();
  g.roundRect(-7.5, -7.5, 15, 15, 2);
  g.fillStyle = ground;
  g.fill();
  emblem(g, mark, 0, 0, 11, colour);
}

/** Millennium Chrome: four greys on the small screen of a handheld, one square a spot. */
export const map: MapStyle = {
  land(g, piece, scale) {
    const { wide, near, gap, between } = spotsAt(scale), { set, paint } = screenOf(piece.box, wide);
    flood(g, piece.box, INKS[0]);
    eachCell(piece, wide, (col, row, cell, at) => {
      const beside = [at(col - 1, row), at(col + 1, row), at(col, row - 1), at(col, row + 1)], steep = steepAt(piece, (col + .5) * wide, (row + .5) * wide, cell);
      let ink = grey(steep === SLOPES.length ? 'rock' : cell, col, row, near);
      if (beside.includes('road') && !SOLID.includes(cell)) ink = 2;
      else if (cell === 'hedge' && beside.some((one) => one !== cell)) ink = 3;
      else if (steep === 1) ink = Number(every(col + row, 4));
      else if (steep === 2) ink = (col + row) & 1;
      set(col, row, ink);
    });
    for (const kind of ['pen', 'site', 'fence'] as const) {
      for (const b of builtOf(piece, kind)) {
        const { halfX: x, halfZ: z } = b, corners = kind !== 'fence' ? [[-x, -z], [x, -z], [x, z], [-x, z], [-x, -z]] : x > z ? [[-x, 0], [x, 0]] : [[0, -z], [0, z]];
        for (let i = 1; i < corners.length; i++) {
          const [[fromU, fromV], [toU, toV]] = [corners[i - 1], corners[i]], many = Math.max(1, Math.ceil(Math.hypot(toU - fromU, toV - fromV) / wide));
          for (let k = 0; k <= many; k++) {
            const at = ownToWorld(b, fromU + ((toU - fromU) * k) / many, fromV + ((toV - fromV) * k) / many), col = Math.floor(at.x / wide), row = Math.floor(at.z / wide);
            set(col, row, LINES[kind][(col + row) & 1]);
          }
        }
      }
    }
    if (!near) for (const { x, z, r } of piece.fewerTrees(4 * wide)) {
      const col = Math.floor(x / wide), row = Math.floor(z / wide), large = r > 1.6 * wide;
      for (const [u, v] of large ? [[0, -2], [-1, -1], [0, -1], [1, -1], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [-1, 1], [0, 1], [1, 1], [0, 2]] : [[0, -1], [-1, 0], [0, 0], [1, 0], [0, 1]]) {
        set(col + u, row + v, large && u + v === -1 && u <= 0 && v < 0 ? 1 : 2);
      }
    }
    paint(g, gap, between);
  },
  stands(piece, scale) {
    const { wide, near } = spotsAt(scale), stands: Stand[] = [];
    if (!near) return stands;
    const set = (picture: string, x: number, z: number) => {
      const rows = PICTURES[picture];
      stands.push({ picture, x: Math.floor(x / wide) * wide, z: Math.ceil(z / wide) * wide, size: Math.ceil(Math.max(rows[0].length / 2, rows.length / 1.7)) * wide });
    };
    const isRock = (x: number, z: number) => ['rock', 'ochre'].includes(piece.kindAt(x, z)) || steepAt(piece, x, z) === SLOPES.length;
    strewn(piece.box, 10 * wide, wide, (x, z, n) => {
      const by = chance(n + 5);
      for (const picture of by < .2 ? [] : by < .35 ? ['peak', 'crag', 'rock'] : by < .7 ? ['crag', 'rock'] : ['rock']) {
        const half = (PICTURES[picture][0].length / 2 + 1) * wide, high = (PICTURES[picture].length + 1) * wide;
        if (![[-half, wide], [half, wide], [0, -high / 2], [-half, -high], [half, -high]].every(([u, v]) => isRock(x + u, z + v))) continue;
        set(picture, x, z);
        return;
      }
    });
    for (const { x, z, r } of piece.fewerTrees(6 * wide)) set(r < 2.4 * wide ? 'sapling' : r < 4 * wide ? 'tree' : 'pine', x, z);
    return stands;
  },
  stand(g, picture, size, scale) {
    const { wide, gap, between } = spotsAt(scale), foot = 1.7 * size * scale.dots, down = (Math.ceil(foot - .5) - foot) / scale.dots; // (so that its spots are whole dots)
    eachSpot(picture, (col, row, ink) => {
      g.fillStyle = INKS[ink];
      g.fillRect(col * wide, row * wide + down, wide, wide);
      g.fillStyle = between;
      g.fillRect((col + 1) * wide - gap, row * wide + down, gap, wide);
      g.fillRect(col * wide, (row + 1) * wide + down - gap, wide, gap);
    });
  },

  signs: {
    folk: (g) => spots(g, ['oooo', 'o##o', 'o##o', 'oooo'], DARK),
    ally: (g) => spots(g, ['.ooo.', 'oo#oo', 'o###o', 'oo#oo', '.ooo.'], BLUE),
    foe: (g) => spots(g, ['oo.oo', 'o#o#o', '.o#o.', 'o#o#o', 'oo.oo'], ORANGE),
    goal: (g) => spots(g, ['.o###o.', 'o#ooo#o', '#o...o#', '#o.#.o#', '#o...o#', 'o#ooo#o', '.o###o.'], ORANGE),
    you: (g) => spots(g, ['...o...', '..o#o..', '..o#o..', '.o###o.', '.o###o.', 'o#####o', 'o##o##o', '.oo.oo.'], DARK),
  },
  pin: (g, mark, hostile) => key(g, mark, hostile ? '#5a1f00' : DARK, hostile ? '#ffb27a' : INKS[0]),
  find(g, mark) {
    emblem(g, mark, 0, 0, 9, LIT, 7);
    emblem(g, mark, 0, 0, 9, DARK);
  },
  marked(g, strength) {
    g.globalAlpha *= strength;
    spots(g, ['##...##', '#.....#', '.......', '.......', '.......', '#.....#', '##...##'], ORANGE);
  },

  dial(g) {
    g.strokeStyle = '#44525e';
    g.lineWidth = 1.5;
    rays(g, 60, 105, 109, (i) => (i + 1) % 15 < 3);
    g.stroke();
  },
  letter(g, wind) { // (pressed into the metal: a light edge below it)
    letters(g, wind, 0, 1.5, '400 13px Michroma', '#ffffff');
    const colour = wind === 'N' ? '#c94900' : '#1b2831';
    letters(g, wind, 0, .5, '400 13px Michroma', colour, colour, .8);
  },
  light(g, night) {
    lamp(g, 7.4, night ? '#a9c4ff' : '#b6f02c', night ? '#1d3570' : '#3d5600');
    emblem(g, night ? 'moon' : 'sun', 0, 0, 10, night ? '#0c1a40' : '#1f3000');
  },
  bead(g, what) {
    const [colour, dark] = { foe: ['#ff7a12', '#6b2a00'], raid: ['#ff7a12', '#6b2a00'], goal: ['#ffd23a', '#6b4a00'], home: ['#5fb4ea', '#0b3f66'] }[what], mark = BEAD_MARKS[what];
    lamp(g, mark ? 7.6 : 5.6, colour, dark);
    if (mark) emblem(g, mark, 0, 0, 10, '#1b0c00', 2.6);
  },
};
