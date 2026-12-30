// Painting the floors of the great hall (game/mosaic/floorPlan.ts). Measures are in stones, as in plates.ts.
import { ACROSS, coloursOf, floorMap, laidOf, lies, METALS, MID } from '@/game/mosaic/floorPlan';
import { CLASP_LEVEL, type FloorId } from '@/game/mosaic/floors';
import type { Levels } from '@/game/mosaic/mosaic';
import { TALENT_LEVELS } from '@/game/mosaic/plates';
import { disc, polygon, ring, tint, TURN } from '@/skins/paint';
import { SKILL_MARKS, bare, diamond, mark, stone, type Fit, type Look, type Pen } from './plates';

export function floorFit(wide: number, high: number): Fit {
  const room = Math.min(wide, high), s = Math.max(1, Math.floor((room / (ACROSS + 1)) * 2) / 2);
  return { s, x: Math.round((wide - ACROSS * s) / 2), y: Math.round((high - ACROSS * s) / 2) };
}

/** Paints a floor as far as the levels have laid it. `marks`: with its gems and clasps. */
export function paintFloor(g: Pen, look: Look, id: FloorId, levels: Levels, fit: Fit, marks = true): void {
  if (look.plain) { paintPlainly(g, look.plain, id, levels, fit, marks); return; }
  const { s, x, y } = fit, map = floorMap(id), colourOf = coloursOf(look.stones.dyes);
  const middle: [number, number] = [x + (ACROSS / 2) * s, y + (ACROSS / 2) * s];
  disc(g, middle[0], middle[1] + s * .5, (ACROSS / 2 + .4) * s, 'rgba(0,0,0,.35)');
  disc(g, ...middle, (ACROSS / 2 + .4) * s, look.stones.bed);
  for (const it of map.stones) {
    const left = x + it.x * s, top = y + it.y * s, colour = colourOf(it);
    if (lies(it, levels)) { g.drawImage(stone(look, colour, s, 0, it.x + it.y * 5), left, top); continue; }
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
