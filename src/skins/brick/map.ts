import { builtOf, dashed, eachCell, filled, flood, lightOn, plan, type Cell } from '../land';
import { BEAD_MARKS, chance, disc, emblem, letters, polygon, ring, round, tint, TURN } from '../paint';
import type { MapStyle } from '../skin';

type Pen = CanvasRenderingContext2D;

/** what the bricks are cast in, by what they show: whoever builds takes whichever comes to hand */
const BRICKS: Readonly<Partial<Record<Cell | 'wood', readonly string[]>>> = {
  grass: ['#4fb04a', '#58ba52', '#48a544'], wood: ['#1f7a3a', '#24853f', '#1a6c33'], moss: ['#7f9f46', '#8bab50', '#73913d'], bank: ['#8bc34a', '#7fb640'],
  earth: ['#a8743c', '#b5804a', '#9c6a35'], sand: ['#f0dfa4', '#e9d595'], path: ['#dcc48a', '#e6d09a'], road: ['#dcc48a', '#e6d09a'], floor: ['#e8d59a', '#efdfae'],
  rock: ['#8a9197', '#9aa1a7', '#7b8288'], ochre: ['#d08a3e', '#dd9a4e', '#c27d33'], snow: ['#f4f7f9', '#e6edf2'], water: ['#1f78cf', '#2b86de', '#1b6cbc'],
  lava: ['#ff7a1a', '#ffa01f', '#e8420f'], hedge: ['#1f7a3a', '#2b8c49'], wall: ['#9aa1a7', '#a8aeb4'], brick: ['#c9281c', '#f6c915', '#2b86de'],
  field: ['#f6c915', '#eebb0a'], bridge: ['#8a5226', '#96602f'], dock: ['#8a5226', '#96602f'], house: ['#b5641f', '#c4722b'], tent: ['#f2f5f7', '#e0301f'],
  engine: ['#6a4a2a', '#7a5836'], gate: ['#8a5226'], tower: ['#6a7178'], keep: ['#c9281c'],
};
/** where a tree covers the ground it stands on */
const OPEN: readonly Cell[] = ['grass', 'earth', 'sand', 'moss', 'rock', 'ochre', 'snow', 'bank'];
const INK = '#16202a', TABLE = '#1f2a34', YELLOW = '#f6c915', RED = '#e0301f', BLUE = '#2b86de';
/** a stud's plate is so many times as wide as the finest line */
const STUD = 14;

function plate(g: Pen, x: number, z: number, wide: number, colour: string): void {
  g.fillStyle = tint(colour, -.12);
  g.fillRect(x - wide / 2, z - wide / 2, wide * 1.03, wide * 1.03);
  stud(g, x, z, wide * .38, colour);
}
function stud(g: Pen, x: number, z: number, r: number, colour: string): void {
  disc(g, x + r * .16, z + r * .2, r, tint(colour, -.42));
  disc(g, x, z, r, tint(colour, .1));
  g.beginPath();
  g.arc(x, z, r * .84, 3.3, 5.3);
  g.lineWidth = r * .2;
  g.strokeStyle = tint(colour, .62);
  g.stroke();
}
/** a round tile with a dark line about it, lit at its upper left */
function token(g: Pen, r: number, colour: string): void {
  disc(g, r * .12, r * .28, r * 1.12, 'rgba(5,20,35,.5)');
  disc(g, 0, 0, r * 1.12, INK);
  disc(g, 0, 0, r * .9, colour);
  g.beginPath();
  g.arc(0, 0, r * .68, 3.3, 5.2);
  g.lineWidth = r * .15;
  g.lineCap = 'round';
  g.strokeStyle = 'rgba(255,255,255,.75)';
  g.stroke();
}
/** a minifigure's face, awake or asleep */
function face(g: Pen, r: number, colour: string, asleep = false): void {
  token(g, r, colour);
  g.strokeStyle = g.fillStyle = INK;
  g.lineWidth = r * .14;
  for (const side of [-.3, .3]) {
    g.beginPath();
    if (asleep) g.arc(r * side, -r * .16, r * .15, 0, TURN / 2);
    else g.arc(r * side, -r * .12, r * .12, 0, TURN);
    g[asleep ? 'stroke' : 'fill']();
  }
  g.beginPath();
  g.arc(0, r * .02, r * .42, .5, 2.64);
  g.stroke();
}
function crossed(g: Pen, r: number): void {
  token(g, r, RED);
  g.beginPath();
  for (const side of [-1, 1]) { g.moveTo(-r * .34, -r * .34 * side); g.lineTo(r * .34, r * .34 * side); }
  g.lineWidth = r * .28;
  g.lineCap = 'round';
  g.strokeStyle = '#ffffff';
  g.stroke();
}
function heed(g: Pen, r: number): void {
  token(g, r, '#ffffff');
  letters(g, '!', 0, r * .04, `400 ${r * 1.5}px "Lilita One"`, '#c9281c');
}
function tile(g: Pen, mark: Parameters<typeof emblem>[1], ground: string, colour: string): void {
  g.beginPath();
  g.roundRect(-9, -8, 18.6, 18.6, 3);
  g.fillStyle = 'rgba(5,20,35,.45)';
  g.fill();
  g.beginPath();
  g.roundRect(-9, -9, 18, 18, 3);
  g.fillStyle = INK;
  g.fill();
  g.beginPath();
  g.roundRect(-7.2, -7.2, 14.4, 14.4, 1.6);
  g.fillStyle = ground;
  g.fill();
  emblem(g, mark, 0, 0, 11, colour);
}

/** Brick by Brick: the land built on a baseplate, a stud to a few paces. */
export const map: MapStyle = {
  land(g, piece, { dots, thin }) {
    const wide = Math.max(4, Math.round(STUD * thin * dots)) / dots, wood = new Set<string>();
    for (const { x, z, r } of piece.trees) {
      for (let row = Math.floor((z - r) / wide); row <= Math.floor((z + r) / wide); row++) {
        for (let col = Math.floor((x - r) / wide); col <= Math.floor((x + r) / wide); col++) {
          if (Math.hypot((col + .5) * wide - x, (row + .5) * wide - z) <= Math.max(r, wide * .71)) wood.add(`${col},${row}`);
        }
      }
    }
    flood(g, piece.box, TABLE);
    eachCell(piece, wide, (col, row, cell) => {
      const x = (col + .5) * wide, z = (row + .5) * wide, wooded = OPEN.includes(cell) && wood.has(`${col},${row}`);
      const set = BRICKS[wooded ? 'wood' : cell];
      if (!set) return;
      const colour = cell === 'tent' ? set[(col + row) & 1] : set[Math.floor(chance(col * 3.17 + row * 7.43) * set.length)];
      if (piece.level) { plate(g, x, z, wide, colour); return; }
      plate(g, x, z, wide, tint(colour, Math.max(-.5, (lightOn(piece.slopeAt(x, z)) - 1) * .9) + Math.min(.22, Math.max(0, piece.heightAt(x, z)) / 260)));
    });
    // (too fine for a plate of their own)
    dashed(g, plan(builtOf(piece, 'pen')), '#eef6fa', 1.4 * thin, 3 * thin, 3 * thin);
    const sites = plan(builtOf(piece, 'site')), fences = builtOf(piece, 'fence');
    filled(g, sites, '#b4babf');
    dashed(g, sites, INK, 1.6 * thin, 3 * thin, 2 * thin);
    filled(g, plan(fences, 1.8 * thin), INK);
    filled(g, plan(fences, .9 * thin), '#c4722b');
  },

  signs: {
    folk: (g) => face(g, 5.2, YELLOW),
    ally(g) { token(g, 5.2, BLUE); disc(g, 0, 0, 1.7, '#ffffff'); },
    foe: (g) => crossed(g, 5.6),
    goal: (g) => heed(g, 7.4),
    you(g) {
      polygon(g, [[0, -10], [7.6, 1.2], [3.4, 1.2], [3.4, 7.6], [-3.4, 7.6], [-3.4, 1.2], [-7.6, 1.2]]);
      g.lineJoin = 'round';
      for (const [wide, colour] of [[4.4, INK], [1.8, '#ffffff']] as const) { g.lineWidth = wide; g.strokeStyle = colour; g.stroke(); }
      g.fillStyle = YELLOW;
      g.fill();
    },
  },
  pin: (g, mark, hostile) => tile(g, mark, hostile ? RED : '#eef6fa', hostile ? '#ffffff' : INK),
  find(g, mark) {
    emblem(g, mark, 0, 0, 9.5, '#ffffff', 8);
    emblem(g, mark, 0, 0, 9.5, INK, 2.6);
  },
  marked(g, strength) {
    g.globalAlpha *= strength;
    ring(g, 0, 0, 9.6, 3.4, INK);
    ring(g, 0, 0, 9.6, 1.6, '#ffffff');
  },

  dial(g) {
    round(32, (angle, i) => {
      if ((i + 1) % 8 > 2) stud(g, Math.cos(angle) * 115, Math.sin(angle) * 115, 8, '#b4babf');
    }, -TURN / 4);
  },
  letter: (g, wind) => letters(g, wind, 0, 1, '400 22px "Lilita One"', wind === 'N' ? '#ff5a48' : '#ffffff', INK, 5),
  light(g, night) {
    if (night) face(g, 11, '#cfe0f2', true);
    else face(g, 11, YELLOW);
  },
  bead(g, what) {
    if (what === 'foe') crossed(g, 7.8);
    else if (what === 'goal') heed(g, 8.4);
    else { token(g, 8.4, what === 'raid' ? '#f07a12' : BLUE); emblem(g, BEAD_MARKS[what]!, 0, 0, 10, '#ffffff', 2.8); }
  },
};
