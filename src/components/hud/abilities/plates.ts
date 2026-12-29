// Painting a shield and the plates on it, stone by stone, with the stones of whatever style is worn (skins/skin.ts, `Stones`).
// Every measure is in stones; `s` is how many dots wide one is.
import { MARKS, type MarkName } from '@/lib/marks';
import type { Laid, Spot } from '@/game/mosaic/mosaic';
import { boardOf, stonesAt } from '@/game/mosaic/mosaic';
import { plateOf, skillsIn, type PlateId, type Stone } from '@/game/mosaic/plates';
import type { Reading } from '@/game/mosaic/read';
import { PLACES, ROW, SHIELDS, type Place, type Shield, type ShieldId } from '@/game/mosaic/shields';
import type { SkillId } from '@/game/types';
import { disc, lightness, linear, polygon, radial, ring, tint } from '@/skins/paint';
import { SIDES, type Stones } from '@/skins/skin';

export type Pen = CanvasRenderingContext2D;

/** what the stones are painted with: those of the style, or the two colours of stronger contrast (`ink` is the darker one) */
export interface Look {
  stones: Stones;
  /** there are only two colours: the mark of its skill stands on every stone */
  plain?: { ink: string; page: string };
}

export const SKILL_MARKS: Readonly<Record<SkillId, MarkName>> = {
  woodcutting: 'axe', building: 'keep', combat: 'swords', farming: 'wheat', mining: 'pick', smithing: 'hammer', fishing: 'fish',
};

/* ---------- a stone ---------- */
const kept = new WeakMap<Stones, Map<string, HTMLCanvasElement>>();

/** What `paint` paints on a square of `s` dots, painted once and kept by its name. */
function once(look: Look, name: string, s: number, paint: (g: Pen) => void): HTMLCanvasElement {
  let all = kept.get(look.stones);
  if (!all) kept.set(look.stones, all = new Map());
  const key = `${name}/${s}`;
  let it = all.get(key);
  if (!it) {
    if (all.size > 4000) all.clear(); // (a window that is pulled larger asks for every size there is)
    it = document.createElement('canvas');
    it.width = it.height = Math.max(1, Math.ceil(s));
    const g = it.getContext('2d');
    if (g) paint(g);
    all.set(key, it);
  }
  return it;
}

export function stone(look: Look, colour: string, s: number, on = 0, n = 0): HTMLCanvasElement {
  return once(look, `${colour}${on}.${n % 7}`, s, (g) => look.stones.stone(g, s, colour, on, n % 7));
}
export function bare(look: Look, s: number, n = 0): HTMLCanvasElement {
  return once(look, `bare${n % 7}`, s, (g) => look.stones.bare(g, s, n % 7));
}

/** a stone of one skill, or of two, cut from corner to corner */
function stoneOf(look: Look, of: readonly SkillId[], s: number, on: number, n: number): HTMLCanvasElement {
  const { dyes } = look.stones;
  if (of.length !== 2) return stone(look, of.length ? dyes[of[0]] : dyes.farming, s, on, n);
  return once(look, `${of.join()}${on}.${n % 7}`, s, (g) => {
    g.drawImage(stone(look, dyes[of[0]], s, on, n), 0, 0);
    g.save();
    polygon(g, [[s, 0], [s, s], [0, s]]);
    g.clip();
    g.drawImage(stone(look, dyes[of[1]], s, on, n), 0, 0);
    g.restore();
    g.strokeStyle = look.plain?.ink ?? 'rgba(0,0,0,.5)';
    g.lineWidth = Math.max(1, s * .04);
    g.beginPath();
    g.moveTo(s, 0);
    g.lineTo(0, s);
    g.stroke();
  });
}

const drawn = new Map<MarkName, { body: Path2D; lines: Path2D }>();

/** A mark, its middle at x, y, so many dots wide: cut into what it stands on, or in one colour. */
export function mark(g: Pen, name: MarkName, x: number, y: number, wide: number, ground: string, colour?: string): void {
  let it = drawn.get(name);
  if (!it) {
    const { fill, cut, line } = MARKS[name] as { fill?: string; cut?: string; line?: string };
    drawn.set(name, it = { body: new Path2D(fill ?? ''), lines: new Path2D([cut, line].filter(Boolean).join('')) });
  }
  const light = lightness(ground) > .42, times = wide / 24;
  g.save();
  g.translate(x - wide / 2, y - wide / 2);
  g.scale(times, times);
  g.lineJoin = g.lineCap = 'round';
  if (colour) {
    g.strokeStyle = colour;
    g.lineWidth = 2.2;
  } else { // a line of light at its lower edge, as if it were pressed in
    g.lineWidth = 2.6;
    g.strokeStyle = light ? 'rgba(255,255,255,.55)' : 'rgba(0,0,0,.5)';
    g.translate(.9, 1.1);
    g.stroke(it.body);
    g.stroke(it.lines);
    g.translate(-.9, -1.1);
    g.strokeStyle = light ? 'rgba(20,14,8,.8)' : 'rgba(255,255,255,.9)';
  }
  g.stroke(it.body);
  g.stroke(it.lines);
  g.restore();
}

/** a jewel in two colours: a line round the mark in it, or whole where it is too small for one (`line` nought) */
export function diamond(g: Pen, x: number, y: number, r: number, ink: string, line: number): void {
  polygon(g, [[x, y - r], [x + r, y], [x, y + r], [x - r, y]]);
  g.fillStyle = g.strokeStyle = ink;
  g.lineWidth = line;
  if (line) g.stroke();
  else g.fill();
}

/** a jewel, which counts double */
function jewel(g: Pen, look: Look, x: number, y: number, r: number, on: string): void {
  const { combat, farming, building } = look.stones.dyes, colour = on === combat || on === building ? '#4fd0f5' : on === farming ? combat : farming;
  const at = [[0, -1], [.82, 0], [0, 1], [-.82, 0]].map(([u, v]) => [x + u * r, y + v * r] as const);
  const face = (from: number, to: number, light: number) => {
    polygon(g, [[x, y], at[from], at[to]]);
    g.fillStyle = tint(colour, light);
    g.fill();
  };
  disc(g, x, y + r * .18, r * 1.12, 'rgba(0,0,0,.34)');
  face(3, 0, .85);
  face(0, 1, .4);
  face(1, 2, -.32);
  face(2, 3, .06);
  polygon(g, at);
  g.strokeStyle = 'rgba(20,14,4,.8)';
  g.lineWidth = Math.max(.7, r * .14);
  g.stroke();
}

/* ---------- a plate ---------- */
/** Paints a plate where it lies on a shield whose first place is at x, y. */
export function paintPlate(g: Pen, look: Look, id: PlateId, spot: Spot, s: number, x: number, y: number): void {
  const plate = plateOf(id), stones = stonesAt(id, spot);
  if (!plate || !stones) return;
  const own = new Map(stones.map(({ place, stone: it }) => [place, it]));
  const emblem = plate.kind === 'emblem';
  const left = (place: Place) => x + (place % ROW) * s, top = (place: Place) => y + (place >> 4) * s;
  for (const { place, stone: it } of stones) {
    const on = (own.has(place - 1) ? SIDES.left : 0) | (own.has(place - ROW) ? SIDES.above : 0)
      | (own.has(place + 1) ? SIDES.right : 0) | (own.has(place + ROW) ? SIDES.below : 0);
    g.drawImage(stoneOf(look, emblem ? [] : skillsIn(it.of), s, on, (place % ROW) * 3 + (place >> 4) * 5), left(place), top(place));
  }
  const middle = (place: Place): [number, number] => [left(place) + s * .5, top(place) + s * .5];
  if (emblem) {
    mark(g, 'crown', ...middle(stones[4].place), s * 2, look.stones.dyes.farming, look.plain?.ink);
    return;
  }
  // its sign, on the stone that the light falls on first; what is of two skills has both
  const signed = signsOf(stones);
  for (const { place, of } of look.plain ? stones.flatMap(({ place: at, stone: it }) => skillsIn(it.of).map((skill) => ({ place: at, of: skill }))) : signed) {
    const [mx, my] = middle(place), { of: all, jewel: set } = own.get(place)!, two = skillsIn(all), shift = two.length > 1 ? (two.indexOf(of) ? .2 : -.2) * s : 0;
    if (s > 12) mark(g, SKILL_MARKS[of], mx + shift, my + shift, s * (two.length > 1 || set ? .4 : .56), look.stones.dyes[of], look.plain?.ink);
  }
  for (const { place, stone: it } of stones) if (it.jewel && look.plain) diamond(g, ...middle(place), s * .47, look.plain.ink, s > 12 ? Math.max(1, s * .06) : 0);
  else if (it.jewel) jewel(g, look, ...middle(place), s * .3, look.stones.dyes[skillsIn(it.of)[0]]);
}

/** which stones of a plate the marks of its skills stand on: of each skill the first one without a jewel */
function signsOf(stones: readonly { place: Place; stone: Stone }[]): { place: Place; of: SkillId }[] {
  const signs = new Map<SkillId, Place>();
  for (const { place, stone: it } of [...stones].sort((a, b) => a.place - b.place)) {
    if (!it.jewel) for (const skill of skillsIn(it.of)) if (!signs.has(skill)) signs.set(skill, place);
  }
  return [...signs].map(([of, place]) => ({ of, place }));
}

/* ---------- a shield ---------- */
type Shape = 'heater' | 'kite' | 'round' | 'square';
const SHAPES: Readonly<Record<ShieldId, Shape>> = { knight: 'heater', kite: 'kite', round: 'round', builder: 'square', great: 'heater' };
/** how much room there is round the places, and below the last row for a shield's point */
const EDGE = 1.2, POINT: Readonly<Record<Shape, number>> = { heater: 1.3, kite: 1.1, round: 0, square: 0 };

/** How a shield fits a sheet of so many dots: how wide a stone is, and where the first place lies. */
export interface Fit { s: number; x: number; y: number }
export function shieldFit(id: ShieldId, wide: number, high: number): Fit {
  const shield = SHIELDS[id], across = shield.wide + 2 * EDGE, down = shield.high + 2 * EDGE + POINT[SHAPES[id]];
  const s = Math.max(1, Math.floor(Math.min(wide / across, high / down)));
  return { s, x: Math.round((wide - across * s) / 2 + EDGE * s), y: Math.round((high - down * s) / 2 + EDGE * s) };
}

/** a shield's outline, `out` stones outside of its places */
function outline(g: Pen, id: ShieldId, { s, x, y }: Fit, out: number): void {
  const { wide: w, high: h, lines } = SHIELDS[id], shape = SHAPES[id], a = .42 + out;
  const X = (n: number) => x + n * s, Y = (n: number) => y + n * s;
  g.beginPath();
  if (shape === 'round') {
    g.arc(X(w / 2), Y(h / 2), (5.02 + a * .75) * s, 0, 7);
  } else if (shape === 'square') {
    g.roundRect(X(-a), Y(-a), (w + 2 * a) * s, (h + 2 * a) * s, (.35 + out) * s);
  } else if (shape === 'kite') {
    g.moveTo(X(w / 2), Y(-a - .12));
    g.bezierCurveTo(X(w - .6), Y(-a - .12), X(w + a), Y(.2), X(w + a), Y(2.4));
    g.lineTo(X(w + a), Y(6.4));
    g.bezierCurveTo(X(w + a), Y(8.6), X(w / 2 + 1.7 + a * .8), Y(10.9), X(w / 2), Y(h + .55 + a * 1.35));
    g.bezierCurveTo(X(w / 2 - 1.7 - a * .8), Y(10.9), X(-a), Y(8.6), X(-a), Y(6.4));
    g.lineTo(X(-a), Y(2.4));
    g.bezierCurveTo(X(-a), Y(.2), X(.6), Y(-a - .12), X(w / 2), Y(-a - .12));
  } else {
    const full = lines.rows.length - .8;
    g.moveTo(X(-a), Y(-a));
    g.lineTo(X(w + a), Y(-a));
    g.lineTo(X(w + a), Y(full));
    g.bezierCurveTo(X(w + a), Y(full + 2.2 + a * .4), X(w - 1.7 + a * .6), Y(h + a * .7), X(w / 2), Y(h + .45 + a * 1.25));
    g.bezierCurveTo(X(1.7 - a * .6), Y(h + a * .7), X(-a), Y(full + 2.2 + a * .4), X(-a), Y(full));
  }
  g.closePath();
}

/** where the rivets of a shield's rim are */
function rivets({ wide: w, high: h, lines }: Shield, shape: Shape): [number, number][] {
  const e = .57;
  if (shape === 'round') return Array.from({ length: 12 }, (_, i) => [w / 2 + 5.5 * Math.sin(i * Math.PI / 6), h / 2 - 5.5 * Math.cos(i * Math.PI / 6)]);
  if (shape === 'square') return [[-e, -e], [w / 2, -e], [w + e, -e], [-e, h / 2], [w + e, h / 2], [-e, h + e], [w / 2, h + e], [w + e, h + e]];
  if (shape === 'kite') return [[w / 2, -.68], [-e, 3], [w + e, 3], [-e, 6.4], [w + e, 6.4], [w / 2, h + 1.05]];
  const down = lines.rows.length * .62;
  return [[-e, -e], [w / 2, -e], [w + e, -e], [-e, down], [w + e, down], [w / 2, h + 1.02]];
}

/** One light for each talent that is awake, on the stones nearest to the middle of its field; a jewel's stone and one with a
 *  mark on it are left free as long as there are others. */
function lightsOf(laid: Laid, { fields }: Reading): Place[] {
  const board = boardOf(laid), signed = new Set(Object.entries(laid).flatMap(([id, spot]) => signsOf(stonesAt(id, spot) ?? []).map(({ place }) => place)));
  return Object.values(fields).flatMap(({ places, awake }) => {
    const mx = places.reduce((sum, at) => sum + at % ROW, 0) / places.length, my = places.reduce((sum, at) => sum + (at >> 4), 0) / places.length;
    const far = (at: Place) => Math.hypot(at % ROW - mx, (at >> 4) - my) + (signed.has(at) ? PLACES : 0);
    return places.filter((at) => !board[at]?.jewel).sort((a, b) => far(a) - far(b)).slice(0, awake);
  });
}
function light(g: Pen, look: Look, x: number, y: number, s: number): void {
  if (look.plain) {
    disc(g, x, y, s * .3, look.plain.ink);
    disc(g, x, y, s * .16, look.plain.page);
    return;
  }
  disc(g, x, y, s * .62, radial(g, x, y, 0, s * .62, [0, 'rgba(255,246,200,.95)'], [.4, 'rgba(255,226,120,.6)'], [1, 'rgba(255,214,90,0)']));
  disc(g, x, y, s * .17, '#fffdf0');
  ring(g, x, y, s * .17, Math.max(.7, s * .03), 'rgba(120,80,0,.6)');
}

/** Paints a shield: its rim, its places, what lies on them, and the lights of whatever is awake if there is a reading of it. */
export function paintShield(g: Pen, look: Look, id: ShieldId, laid: Laid, fit: Fit, reading?: Reading): void {
  const shield = SHIELDS[id], { s, x, y } = fit, [a, b, c, d] = look.stones.rim, { plain } = look;
  const fill = (out: number, paint: string | CanvasGradient) => { outline(g, id, fit, out); g.fillStyle = paint; g.fill(); };
  if (!plain) {
    g.save();
    g.translate(0, s * .16);
    fill(.3, 'rgba(0,0,0,.3)');
    g.restore();
  }
  fill(.3, plain ? a : linear(g, x, y, x + shield.wide * s, y + shield.high * s, [0, a], [.3, b], [.55, c], [1, d]));
  fill(-.08, plain ? plain.page : tint(d, -.45));
  fill(-.16, look.stones.bed);
  if (!plain && s > 5) {
    for (const [u, v] of rivets(shield, SHAPES[id])) {
      disc(g, x + (u + .02) * s, y + (v + .03) * s, s * .1, 'rgba(0,0,0,.4)');
      disc(g, x + u * s, y + v * s, s * .09, tint(a, .4));
    }
  }
  for (const place of shield.places) g.drawImage(bare(look, s, (place % ROW) * 3 + (place >> 4) * 5), x + (place % ROW) * s, y + (place >> 4) * s);
  for (const plate in laid) paintPlate(g, look, plate, laid[plate], s, x, y);
  if (reading) for (const place of lightsOf(laid, reading)) light(g, look, x + (place % ROW + .5) * s, y + ((place >> 4) + .5) * s, s);
}

/** Paints a line round some places, as round a field: along every side of them where none of the others lies. */
export function paintRound(g: Pen, places: readonly Place[], { s, x, y }: Fit, wide: number, colour: string): void {
  const all = new Set(places);
  g.beginPath();
  for (const place of places) {
    const left = x + (place % ROW) * s, top = y + (place >> 4) * s;
    if (!all.has(place - 1)) { g.moveTo(left, top); g.lineTo(left, top + s); }
    if (!all.has(place + 1)) { g.moveTo(left + s, top); g.lineTo(left + s, top + s); }
    if (!all.has(place - ROW)) { g.moveTo(left, top); g.lineTo(left + s, top); }
    if (!all.has(place + ROW)) { g.moveTo(left, top + s); g.lineTo(left + s, top + s); }
  }
  g.lineWidth = wide;
  g.lineCap = 'round';
  g.strokeStyle = colour;
  g.stroke();
}
