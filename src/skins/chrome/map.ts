import { ownToWorld } from '@/lib/math';
import { builtOf, eachCell, flood, lightOn, type Cell } from '../land';
import { BEAD_MARKS, disc, emblem, letters, radial, rays } from '../paint';
import type { MapStyle } from '../skin';

type Pen = CanvasRenderingContext2D;

/** the four greys of its screen, from what is lit to what is dark, and what shows between two spots */
const INKS = ['#d3e8ee', '#a9cbd6', '#5f8b9b', '#10212a'] as const, BETWEEN = '#c7dfe7';
const LIT = '#eef8fa', DARK = INKS[3], ORANGE = '#e85a00', BLUE = '#0f6fae';
/** a spot is so many times as wide as the finest line */
const SPOT = 6;

/** which of the greys a spot is: whatever is not plain has a pattern of its own */
function grey(cell: Cell, col: number, row: number): number {
  const every = (n: number, shift = 0) => (((col + row * shift) % n) + n) % n === 0;
  switch (cell) {
    case 'wall': case 'tower': case 'keep': case 'brick': return 3;
    case 'none': return 2;
    case 'bridge': case 'dock': return every(3) ? 3 : 2;
    case 'house': return 2;
    case 'tent': return (col + row) & 1 ? 2 : 1;
    case 'engine': return (col + row) & 1 ? 3 : 2;
    case 'hedge': return (col + row) & 1 ? 2 : 3;
    case 'water': return row % 3 === 0 && every(5, 2) ? 1 : 2;
    case 'lava': return row % 3 === 0 && every(5, 2) ? 0 : 3;
    case 'field': return col & 1 ? 1 : 0;
    case 'rock': case 'ochre': return col & 1 || row & 1 ? 1 : 2;
    case 'earth': return every(4, 2) && row % 2 === 0 ? 1 : 0;
    case 'sand': case 'moss': return every(6, 3) && row % 2 === 0 ? 1 : 0;
    case 'floor': return col & 1 || row & 1 ? 0 : 1;
    case 'snow': return every(11, 4) ? 1 : 0;
    default: return 0;
  }
}
/** How the spots along the outline of what is only that are set: a fence without a gap, a building's site and the edge of a plot
 *  with one after each. */
const LINES = { fence: [3, 3], site: [3, 0], pen: [1, 0] } as const;
/** what a road has no edge against */
const SOLID: readonly Cell[] = ['road', 'wall', 'tower', 'keep', 'house', 'water', 'bridge', 'gate', 'none', 'dock', 'engine', 'tent', 'hedge', 'brick', 'lava'];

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
  land(g, piece, { dots, thin }) {
    const spot = Math.max(3, Math.round(SPOT * thin * dots)), wide = spot / dots, full = (spot - Math.max(1, Math.round(spot / 6))) / dots;
    flood(g, piece.box, BETWEEN);
    const paint = (col: number, row: number, ink: number) => { g.fillStyle = INKS[ink]; g.fillRect(col * wide, row * wide, full, full); };
    eachCell(piece, wide, (col, row, cell, at) => {
      let ink = grey(cell, col, row);
      if (!SOLID.includes(cell) && [at(col - 1, row), at(col + 1, row), at(col, row - 1), at(col, row + 1)].includes('road')) ink = 2;
      else if (ink === 0 && cell !== 'road' && !piece.level) {
        const light = lightOn(piece.slopeAt((col + .5) * wide, (row + .5) * wide));
        if (light < .72) ink = (col + row) & 1 ? 1 : 2;
        else if (light < .9) ink = (col + row) & 1;
        else if (light < .965) ink = Number((col + row * 2) % 4 === 0);
      }
      paint(col, row, ink);
    });
    for (const kind of ['pen', 'site', 'fence'] as const) {
      for (const b of builtOf(piece, kind)) {
        const { halfX: x, halfZ: z } = b, corners = kind !== 'fence' ? [[-x, -z], [x, -z], [x, z], [-x, z], [-x, -z]] : x > z ? [[-x, 0], [x, 0]] : [[0, -z], [0, z]];
        for (let i = 1; i < corners.length; i++) {
          const [[fromU, fromV], [toU, toV]] = [corners[i - 1], corners[i]], many = Math.max(1, Math.ceil(Math.hypot(toU - fromU, toV - fromV) / wide));
          for (let k = 0; k <= many; k++) {
            const at = ownToWorld(b, fromU + ((toU - fromU) * k) / many, fromV + ((toV - fromV) * k) / many), col = Math.floor(at.x / wide), row = Math.floor(at.z / wide);
            paint(col, row, LINES[kind][(col + row) & 1]);
          }
        }
      }
    }
    for (const { x, z, r } of piece.fewerTrees(4 * wide)) {
      const col = Math.floor(x / wide), row = Math.floor(z / wide), large = r > 1.6 * wide;
      for (const [u, v] of large ? [[0, -2], [-1, -1], [0, -1], [1, -1], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [-1, 1], [0, 1], [1, 1], [0, 2]] : [[0, -1], [-1, 0], [0, 0], [1, 0], [0, 1]]) {
        paint(col + u, row + v, large && u + v === -1 && u <= 0 && v < 0 ? 1 : 2);
      }
    }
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
