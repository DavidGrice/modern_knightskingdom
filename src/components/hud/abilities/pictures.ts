// Painting the pictures of the great hall: twenty by twenty stones in a frame, as many of them as are laid. Measures are in
// stones, as in plates.ts.
import { PICTURES, PICTURE_SIZE, pouredIn, type PictureId, type Poured } from '@/game/mosaic/pictures';
import type { SkillId } from '@/game/types';
import { chance, disc, linear, tint } from '@/skins/paint';
import { bare, stone, type Fit, type Look, type Pen } from './plates';

/** how wide the frame is */
const FRAME = .9;
/** a stone that comes flying is so much larger as it sets out than as it lies */
const FLIES = .7;

/** How a picture fits a sheet of so many dots: how wide a stone is, and where the first place lies. */
export function pictureFit(wide: number, high: number): Fit {
  const s = Math.max(1, Math.floor(Math.min(wide, high) / (PICTURE_SIZE + 2 * FRAME + .3)));
  return { s, x: Math.round((wide - PICTURE_SIZE * s) / 2), y: Math.round((high - PICTURE_SIZE * s) / 2) };
}

/** the place that lies at x, y on a sheet, or null where none does */
export function pictureAt({ s, x: left, y: top }: Fit, x: number, y: number): number | null {
  const u = Math.floor((x - left) / s), v = Math.floor((y - top) / s), isOn = (at: number) => at >= 0 && at < PICTURE_SIZE;
  return isOn(u) && isOn(v) ? v * PICTURE_SIZE + u : null;
}

/* ---------- stones on their way ---------- */
/** a pour is over after so long, whatever its size, and each of its stones is so long in the air (milliseconds) */
export const POUR = 620, FLIGHT = 170;
const across = (place: number) => place % PICTURE_SIZE, down = (place: number) => Math.floor(place / PICTURE_SIZE);
const MIDDLE = (PICTURE_SIZE * PICTURE_SIZE + PICTURE_SIZE) / 2;

/** the places that have a stone now and had none before, in the order in which it comes to them: from where it was poured */
export function newlyLaid(before: Poured, now: Poured, from: number | null): number[] {
  const had = pouredIn(before), to = from ?? MIDDLE, far = (place: number) => Math.hypot(across(place) - across(to), down(place) - down(to));
  return [...pouredIn(now)].filter((place) => !had.has(place)).sort((a, b) => far(a) - far(b));
}
/** Which of these stones have not landed yet, so many milliseconds after they were poured, and how far each has come: 0 to 1. */
export function flyingAt(stones: readonly number[], since: number): Map<number, number> {
  return new Map(stones.flatMap((place, i): [number, number][] => {
    const share = (since - (i * (POUR - FLIGHT)) / stones.length) / FLIGHT;
    return share < 1 ? [[place, Math.max(0, share)]] : [];
  }));
}

/* ---------- painting it ---------- */
export interface Lying {
  /** the places that have their stone */
  laid: ReadonlySet<number>;
  /** those whose stone is still in the air: how far it has come, 0 to 1 (at 0 it has not set out) */
  flying?: ReadonlyMap<number, number>;
  /** those that would be filled next */
  next?: readonly number[];
}

export function paintPicture(g: Pen, look: Look, id: PictureId, { laid, flying, next = [] }: Lying, fit: Fit): void {
  const { s, x, y } = fit, { places } = PICTURES[id], { dyes, rim: [a, b, c, d] } = look.stones, wide = PICTURE_SIZE * s;
  const corner = (place: number): [number, number] => [x + across(place) * s, y + down(place) * s];
  // the frame, from its shadow inwards
  const square = (out: number, fill: string | CanvasGradient, below = 0) => { g.fillStyle = fill; g.fillRect(x - out * s, y - (out - below) * s, wide + 2 * out * s, wide + 2 * out * s); };
  if (!look.plain) square(FRAME, 'rgba(0,0,0,.3)', .22);
  square(FRAME, look.plain ? a : linear(g, x, y, x + wide, y + wide, [0, a], [.3, b], [.55, c], [1, d]));
  if (look.plain) square(.62, look.plain.page);
  square(.22, look.plain?.ink ?? tint(d, -.5));

  const lay = (place: number) => {
    const skill = places[place], [left, top] = corner(place);
    if (look.plain) { g.drawImage(stone(look, dyes[skill], s, 0, 0), left, top); hatch(g, skill, left, top, s, look.plain.ink); return; }
    const luck = chance(place * 3 + id.length);
    g.drawImage(stone(look, tint(dyes[skill], luck < .3 ? -.08 : luck > .72 ? .1 : 0), s, 0, place), left, top);
  };
  places.forEach((skill, place) => {
    if (laid.has(place) && !flying?.has(place)) { lay(place); return; }
    const [left, top] = corner(place);
    g.drawImage(bare(look, s, place), left, top);
    if (look.plain) return;
    g.globalAlpha = .3; // (what is to come there shows through)
    g.fillStyle = dyes[skill];
    g.fillRect(left, top, s, s);
    g.globalAlpha = 1;
  });
  if (look.plain) outlines(g, places, fit, look.plain.ink);
  if (next.length) {
    g.globalAlpha = look.plain ? 1 : .72;
    next.forEach(lay);
    g.globalAlpha = 1;
    const lines = [[.2, look.plain?.page ?? 'rgba(20,14,4,.75)'], [.09, look.plain?.ink ?? '#fffbe8']] as const;
    for (const [thick, colour] of lines) roundThem(g, next, fit, Math.max(1, s * thick), colour);
  }
  flying?.forEach((share, place) => {
    if (!share) return;
    const [left, top] = corner(place), times = 1 + FLIES * (1 - share) ** 2;
    g.save();
    g.translate(left + s / 2, top + s / 2);
    g.scale(times, times);
    g.translate(-left - s / 2, -top - s / 2);
    lay(place);
    g.restore();
  });
}

const sidesOf = (place: number, isOther: (place: number) => boolean): [boolean, boolean, boolean, boolean] => {
  return [across(place) === 0 || isOther(place - 1), across(place) === PICTURE_SIZE - 1 || isOther(place + 1), isOther(place - PICTURE_SIZE), isOther(place + PICTURE_SIZE)];
};
/** a line along every side of a place that `isOther` says there is something else behind */
function linesWhere(g: Pen, all: readonly number[], { s, x, y }: Fit, isOther: (place: number, beside: number) => boolean): void {
  g.beginPath();
  for (const place of all) {
    const left = x + across(place) * s, top = y + down(place) * s;
    const [west, east, north, south] = sidesOf(place, (beside) => isOther(place, beside));
    if (west) { g.moveTo(left, top); g.lineTo(left, top + s); }
    if (east) { g.moveTo(left + s, top); g.lineTo(left + s, top + s); }
    if (north) { g.moveTo(left, top); g.lineTo(left + s, top); }
    if (south) { g.moveTo(left, top + s); g.lineTo(left + s, top + s); }
  }
}
function roundThem(g: Pen, some: readonly number[], fit: Fit, wide: number, colour: string): void {
  const all = new Set(some);
  linesWhere(g, some, fit, (_, beside) => !all.has(beside));
  g.lineCap = 'round';
  g.lineWidth = wide;
  g.strokeStyle = colour;
  g.stroke();
}
/** In two colours: where one part ends and another begins, for a picture that is hardly begun would not be there to be seen. */
function outlines(g: Pen, places: readonly SkillId[], fit: Fit, ink: string): void {
  linesWhere(g, places.map((_, place) => place), fit, (place, beside) => places[beside] !== places[place]);
  g.lineCap = 'butt';
  g.lineWidth = Math.max(1, fit.s * .12);
  g.strokeStyle = ink;
  g.stroke();
}

/** In two colours a stone is hatched as heralds print a coat of arms in black and white: gold is dotted, silver left blank, red
 *  has upright lines, blue level ones, black both, green lines down to the right and purple down to the left. */
function hatch(g: Pen, skill: SkillId, x: number, y: number, s: number, ink: string): void {
  if (skill === 'building') return;
  const near = s * .25, far = s * .75, r = Math.max(.75, s * .09);
  if (skill === 'farming') {
    for (const [u, v] of [[near, near], [far, near], [near, far], [far, far]]) disc(g, x + u, y + v, r, ink);
    return;
  }
  g.beginPath();
  const line = (x0: number, y0: number, x1: number, y1: number) => { g.moveTo(x + x0, y + y0); g.lineTo(x + x1, y + y1); };
  for (const at of [near, far]) {
    if (skill === 'combat' || skill === 'smithing') line(at, 0, at, s);
    if (skill === 'fishing' || skill === 'smithing') line(0, at, s, at);
  }
  if (skill === 'woodcutting') { line(0, 0, s, s); line(s / 2, 0, s, s / 2); line(0, s / 2, s / 2, s); }
  if (skill === 'mining') { line(s, 0, 0, s); line(s / 2, 0, 0, s / 2); line(s, s / 2, s / 2, s); }
  g.lineCap = 'butt';
  g.lineWidth = Math.max(1, s * .1);
  g.strokeStyle = ink;
  g.stroke();
}
