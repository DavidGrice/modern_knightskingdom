// The ground that the original's landscapes leave out.
//
// Each of its eight places is a green bowl and a ring of mountains, set side by side, and where the two do not meet there
// is nothing: holes as long as 190 m. Nor is there anything round the mountains. Whoever walks there needs ground under
// their feet, so what is missing is made here, of the landscape's own grass: a floor to every hole, and a meadow all round.
//
// Both are level with the land where it ends, and in between they lie as a skin does that is stretched from rim to rim:
// smooth, and nowhere higher or lower than those. They are made on squares, of two triangles each. A triangle that a rim
// runs through is cut there, and its other part goes on a little way under the land, for between two cuts the rim may bend.
//
// Where two pieces of a mountain leave a slit up its side, what closes that is as steep as the mountain, and is rock as well:
// grass there was a bright green stripe on it, up to twenty metres high. The two meet in a line as smooth as the skin is.
//
// Three only: a leaf.
import * as THREE from 'three';
import { ROCKS } from '@/lib/landscape';
import { materialsOf, meshesOf } from '@/lib/meshesOf';
import { pictureOn } from '@/lib/modelPictures';
import { indexGround, type GroundIndex, type Survey } from './groundIndex';

/** the pictures it may wear: grass, or snow where a landscape has no grass */
const GRASS = 184, SNOW = 188;
/** how much ground the picture covers from side to side (metres): about as much as on the landscapes' own meadows */
const PICTURE = 100;
/** What goes up more than this for a metre across is the side of a hill, and wears what the land does from whose rim it
 *  hangs, if that is rock or snow. */
const STEEP = 1;
/** how wide the squares are, in the holes and round the land (metres) */
const SQUARE_IN = 2, SQUARE_ROUND = 8;
/** how far the meadow goes on past the farthest of the land: as far as anybody can walk (metres) */
const MEADOW = 40;
/** and how much farther there is some to look at: farther than the haze lets anybody see (metres) */
const SEEN = 900;
/** how far under the land it goes on there, and how much lower than a rim it begins: two surfaces at one height flicker */
const UNDER = 0.1, LOWER = 0.02;
/** where in a metre's way the land begins is looked for by halves, so many times: to half a centimetre */
const HALVES = 8;
/** A skin settles as each of its points goes to the middle of those round it, and this much of the way (which has it there
 *  sooner than going all of it and no farther), over and over: until none is more than a millimetre off, which takes the
 *  widest of them a hundred times, or so many times. */
const OF_THE_WAY = 1.9, SETTLED = 1e-3, TIMES = 300;

/** What is missing from `land` as it stands now, in the world's own coordinates: the `ground` one can walk on, and what is
 *  only to be looked at past that, `far` off. Null for a landscape that has neither grass nor snow to make it of. */
export function missingGround(land: THREE.Object3D, index: GroundIndex = indexGround(land)): { ground: THREE.Mesh; far: THREE.Mesh } | null {
  const all = meshesOf(land).flatMap(materialsOf);
  const material = all.find((m) => pictureOn(m) === GRASS) ?? all.find((m) => pictureOn(m) === SNOW);
  if (!material) return null;
  const survey = index.survey(), what = whatIsWhere(survey), worn: Worn[] = [{ material, picture: PICTURE }];
  const rocks = rocksOf(survey.meshes, worn), ground: Made = { corners: [], rock: [], triangles: [] };
  stretch(ground, index, survey, what, rocks, HOLE, SQUARE_IN, 0);
  const level = stretch(ground, index, survey, what, rocks, ROUND, SQUARE_ROUND, MEADOW);
  return { ground: meshOf(ground, worn), far: meshOf(farOff(survey, level), worn) };
}

/** what is made can wear, and how much ground a picture of it covers from side to side (metres) */
interface Worn { material: THREE.Material; picture: number }

/** Puts the rock and the snow that `land` wears with what can be `worn`, and says for each of its meshes which of those it
 *  wears itself: 0, the first of them, for all that is neither. */
function rocksOf(land: readonly THREE.Mesh[], worn: Worn[]): number[] {
  const known = new Map<THREE.Material, number>();
  return land.map((mesh) => {
    const [material] = materialsOf(mesh), picture = ROCKS.get(pictureOn(material) ?? NaN);
    if (!picture) return 0;
    if (!known.has(material)) {
      // (what is made lies so close under a hill's side that the two would show in stripes: this has the land's before it)
      const behind = Object.assign(material.clone(), { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 });
      known.set(material, worn.push({ material: behind, picture }) - 1);
    }
    return known.get(material)!;
  });
}

/** what there is at a point of the survey: land, a hole in it, or the outside all round it */
const LAND = 0, HOLE = 1, ROUND = 2;

function whatIsWhere({ cols, rows, heights }: Survey): Uint8Array {
  const what = new Uint8Array(heights.length), round = new Int32Array(heights.length);
  let count = 0;
  const visit = (at: number) => {
    if (what[at] !== HOLE) return;
    what[at] = ROUND;
    round[count++] = at;
  };
  for (let at = 0; at < what.length; at++) what[at] = Number.isNaN(heights[at]) ? HOLE : LAND;
  visit(0); // (all along its edge a survey has no land, so that the outside hangs together)
  for (let i = 0; i < count; i++) {
    const at = round[i], col = at % cols;
    if (col > 0) visit(at - 1);
    if (col < cols - 1) visit(at + 1);
    if (at >= cols) visit(at - cols);
    if (at < cols * (rows - 1)) visit(at + cols);
  }
  return what;
}

/** A mesh in the making: its corners, three numbers each, which rock there is at each of them (rocksOf, or 0), and its
 *  triangles, three corners each. */
interface Made { corners: number[]; rock: number[]; triangles: number[] }

/** how many squares `wide` metres wide lie side by side from `past` metres before the first of so many points to as far past
 *  the last, or a little farther */
const squares = (points: number, wide: number, past: number): number => Math.ceil((points + 2 * past) / wide);

/** Stretches a skin over all that is `kind` there, on squares `wide` metres wide and as far as `past` metres past the
 *  survey. How high it is along its outer edge, where it is level: half of the rims it hangs from are higher, half lower. */
function stretch(
  { corners, rock, triangles }: Made, { heightAt }: GroundIndex, survey: Survey, what: Uint8Array, rocks: readonly number[],
  kind: number, wide: number, past: number,
): number {
  const { x0, z0 } = survey;
  const isKind = (col: number, row: number): boolean => (
    col >= 0 && col < survey.cols && row >= 0 && row < survey.rows ? what[row * survey.cols + col] : ROUND) === kind;
  const landAt = (col: number, row: number): number => survey.heights[row * survey.cols + col] ?? NaN;
  const rockAt = (col: number, row: number): number => (Number.isNaN(landAt(col, row)) ? 0 : rocks[survey.on[row * survey.cols + col]]);
  const add = (col: number, y: number, row: number, rockThere: number): number => {
    corners.push(x0 + col, y, z0 + row);
    return rock.push(rockThere) - 1;
  };

  // the points where the squares meet, and which of them are out over nothing
  const cols = squares(survey.cols, wide, past) + 1, rows = squares(survey.rows, wide, past) + 1;
  const colOf = (n: number) => (n % cols) * wide - past, rowOf = (n: number) => Math.floor(n / cols) * wide - past;
  const out = new Uint8Array(cols * rows), heights = new Float32Array(cols * rows).fill(NaN);
  for (let row = 0, n = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++, n++) out[n] = Number(isKind(col * wide - past, row * wide - past));
  }

  /** the corner on the rim between two neighbouring points, `from` out over nothing and `to` not: at the first land on the way */
  const rims = new Map<number, number>();
  const rim = (from: number, to: number): number => {
    const key = Math.min(from, to) * 3 + [1, cols, cols + 1].indexOf(Math.abs(from - to)), known = rims.get(key);
    if (known !== undefined) return known;
    const right = Math.sign(colOf(to) - colOf(from)), down = Math.sign(rowOf(to) - rowOf(from));
    let col = colOf(from), row = rowOf(from);
    for (let i = 1; i < wide && isKind(col + right, row + down); i++) { col += right; row += down; }
    let nothing = 0, land = 1, y = landAt(col + right, row + down);
    for (let i = 0; i < HALVES; i++) {
      const half = (nothing + land) / 2, here = heightAt(x0 + col + right * half, z0 + row + down * half);
      if (here === null) nothing = half; else { land = half; y = here; }
    }
    const corner = add(col + right * land, (Number.isNaN(y) ? heights[from] : y) - LOWER, row + down * land, rockAt(col + right, row + down));
    rims.set(key, corner);
    return corner;
  };

  // It hangs from the rims: a point on land beside others that are not is taken to be as high as the rim between them.
  const free: number[] = [], hung = new Map<number, number[]>(), hungFrom = new Uint8Array(out.length);
  for (let n = 0; n < out.length; n++) {
    const col = n % cols;
    if (!out[n] || col === 0 || col === cols - 1 || n < cols || n >= cols * (rows - 1)) continue;
    free.push(n);
    for (const to of [n - 1, n + 1, n - cols, n + cols]) {
      if (out[to]) continue;
      const corner = rim(n, to);
      hung.set(to, [...hung.get(to) ?? [], corners[3 * corner + 1]]);
      hungFrom[to] ||= rock[corner];
    }
  }
  for (const [n, by] of hung) heights[n] = by.reduce((sum, y) => sum + y, 0) / by.length;
  const all = [...hung.values()].flat().sort((a, b) => a - b), level = all[all.length >> 1] ?? 0;
  for (let n = 0; n < out.length; n++) if (out[n]) heights[n] = level;
  settle(heights, free, cols);
  const above = follow(1, heights, free, cols, hungFrom), below = follow(-1, heights, free, cols, hungFrom);

  const made = new Map<number, number>();
  const corner = (n: number): number => {
    let at = made.get(n);
    if (at === undefined) {
      const col = colOf(n), row = rowOf(n), under = [landAt(col, row), heights[n]].filter((y) => !Number.isNaN(y));
      made.set(n, at = out[n] ? add(col, heights[n], row, above[n] || below[n]) : add(col, Math.min(...under) - UNDER, row, rockAt(col, row)));
    }
    return at;
  };
  const triangle = (...of: Three): void => {
    triangles.push(...cut(of, (n) => out[n] === 1, (p, q) => (out[p] ? rim(p, q) : rim(q, p)), corner).flat());
  };
  // the squares in which anything is missing, each known by its first corner
  const wanted = new Uint8Array(cols * rows);
  for (let row = 0, n = 0; row < rows - 1; row++, n++) {
    for (let col = 0; col < cols - 1; col++, n++) wanted[n] = out[n] | out[n + 1] | out[n + cols] | out[n + cols + 1];
  }
  for (let row = 0, at = 0; row < survey.rows; row++) {
    const r = Math.floor((row + past) / wide), onLine = (row + past) % wide === 0; // (what lies on the line between two squares is missing in both)
    for (let col = 0; col < survey.cols; col++, at++) {
      if (what[at] !== kind) continue;
      const c = Math.floor((col + past) / wide), n = r * cols + c;
      wanted[n] = 1;
      if (onLine && r > 0) wanted[n - cols] = 1;
      if ((col + past) % wide === 0 && c > 0) wanted[n - 1] = 1;
    }
  }
  for (let n = 0; n < cols * (rows - 1); n++) {
    if (n % cols === cols - 1 || !wanted[n]) continue;
    triangle(n, n + cols, n + cols + 1);
    triangle(n, n + cols + 1, n + 1);
  }
  return level;
}

type Three = [number, number, number];

/** A triangle cut in two where `is` is so of some of its corners `of` and not of the others: the part of the one that differs,
 *  and the other as two triangles. `at` gives the corner on the cut between two of them, and `itself` each of them. */
function cut(of: Three, is: (n: number) => boolean, at: (p: number, q: number) => number, itself: (n: number) => number = (n) => n): Three[] {
  const so = of.map(is), alone = so.findIndex((it, i) => it !== so[(i + 1) % 3] && it !== so[(i + 2) % 3]);
  if (alone < 0) return [of.map(itself) as Three];
  const [p, q, r] = [of[alone], of[(alone + 1) % 3], of[(alone + 2) % 3]], pq = at(p, q), pr = at(p, r);
  return [[itself(p), pq, pr], [pq, itself(q), itself(r)], [pq, itself(r), pr]];
}

/** has the `free` ones of these points, `cols` to a row, come to lie in the middle of the four round them */
function settle(heights: Float32Array, free: readonly number[], cols: number): void {
  for (let time = 0, most = Infinity; most > SETTLED && time < TIMES; time++) {
    most = 0;
    for (const n of free) {
      const off = (heights[n - 1] + heights[n + 1] + heights[n - cols] + heights[n + cols]) / 4 - heights[n];
      heights[n] += OF_THE_WAY * off;
      most = Math.max(most, Math.abs(off));
    }
  }
}

/** Which rock there is at the rim that one comes to from each of the `free` points by always going on to the highest of the
 *  four round it (`way` 1), or to the lowest (-1): since each lies in the middle of those, there is a way on until one is there. */
function follow(way: 1 | -1, heights: Float32Array, free: readonly number[], cols: number, atTheRims: Uint8Array): Uint8Array {
  const rock = atTheRims.slice();
  for (const n of [...free].sort((p, q) => way * (heights[q] - heights[p]))) {
    rock[n] = rock[[n - 1, n + 1, n - cols, n + cols].reduce((best, to) => (way * (heights[to] - heights[best]) > 0 ? to : best))];
  }
  return rock;
}

/** The meadow past where anybody can walk: a level frame round the other one. Along that it has every corner that the other
 *  has there, so that not so much as a dot of nothing shows between the two. */
function farOff({ x0, z0, cols, rows }: Survey, level: number): Made {
  const corners: number[] = [], rock: number[] = [], triangles: number[] = [];
  const add = ([x, z]: readonly number[]): number => {
    corners.push(x, level, z);
    return rock.push(0) - 1;
  };
  const west = x0 - MEADOW, north = z0 - MEADOW;
  const across = squares(cols, SQUARE_ROUND, MEADOW), down = squares(rows, SQUARE_ROUND, MEADOW);
  const east = west + across * SQUARE_ROUND, south = north + down * SQUARE_ROUND;
  const within = [[west, north], [west, south], [east, south], [east, north]];
  const without = [[west - SEEN, north - SEEN], [west - SEEN, south + SEEN], [east + SEEN, south + SEEN], [east + SEEN, north - SEEN]].map(add);
  // one side after the other, the way that has them face up
  within.forEach(([x, z], side) => {
    const [x1, z1] = within[(side + 1) % 4], many = side % 2 ? across : down;
    let last = add([x, z]);
    for (let i = 1; i <= many; i++) {
      const next = add([x + ((x1 - x) * i) / many, z + ((z1 - z) * i) / many]);
      triangles.push(last, without[side], next);
      last = next;
    }
    triangles.push(last, without[side], without[(side + 1) % 4]);
  });
  return { corners, rock, triangles };
}

/** what stands square to the triangle of these corners, the longer the larger that is */
function acrossOf(corners: readonly number[], of: Three): THREE.Vector3 {
  const [a, b, c] = of.map((n) => new THREE.Vector3().fromArray(corners, n * 3));
  return b.sub(a).cross(c.sub(a));
}

/** how far it goes up for a metre across at each of these corners: as in the triangles round it, in the larger ones more */
function steepness(corners: readonly number[], triangles: readonly number[]): Float32Array {
  const across = Array.from({ length: corners.length / 3 }, () => new THREE.Vector3());
  for (let t = 0; t < triangles.length; t += 3) {
    const of = triangles.slice(t, t + 3) as Three, its = acrossOf(corners, of);
    for (const n of of) across[n].add(its);
  }
  return Float32Array.from(across, ({ x, y, z }) => Math.hypot(x, z) / Math.max(Math.abs(y), Number.EPSILON));
}

/** which way one looks at it for its picture to lie straight: along x, from above, or along z */
type Along = 0 | 1 | 2;

/** The mesh of what is made: the first of `worn`, the grass, but for what is as steep as a hill's side, and rock. */
function meshOf({ corners, rock, triangles }: Made, worn: readonly Worn[]): THREE.Mesh {
  const steep = steepness(corners, triangles), cuts = new Map<number, number>();
  /** the corner between two others where it is just as steep as that */
  const between = (p: number, q: number): number => {
    const key = Math.min(p, q) * steep.length + Math.max(p, q), known = cuts.get(key), t = (STEEP - steep[p]) / (steep[q] - steep[p]);
    if (known !== undefined) return known;
    for (const i of [0, 1, 2]) corners.push(corners[p * 3 + i] + (corners[q * 3 + i] - corners[p * 3 + i]) * t);
    cuts.set(key, corners.length / 3 - 1);
    return corners.length / 3 - 1;
  };
  const wears: number[][] = worn.map(() => []), position: number[] = [], uv: number[] = [], known = new Map<number, number>();
  /** a corner as those triangles have it that wear the same and are looked at the same way */
  const corner = (of: number, by: number, along: Along): number => {
    const key = (of * worn.length + by) * 3 + along, there = known.get(key);
    if (there !== undefined) return there;
    const x = corners[of * 3], y = corners[of * 3 + 1], z = corners[of * 3 + 2], { picture } = worn[by];
    known.set(key, position.length / 3);
    uv.push((along === 0 ? z : x) / picture, (along === 1 ? z : y) / picture);
    return position.push(x, y, z) / 3 - 1;
  };
  for (let t = 0; t < triangles.length; t += 3) {
    const whole = triangles.slice(t, t + 3) as Three;
    // (that at the highest of its corners where there is any)
    const there = rock[whole.reduce((p, q) => (rock[q] && (!rock[p] || corners[q * 3 + 1] > corners[p * 3 + 1]) ? q : p))];
    const parts = there ? cut(whole, (n) => steep[n] > STEEP, between) : [whole], { x, z } = acrossOf(corners, whole);
    for (const part of parts) {
      const by = there && part.every((n) => n >= steep.length || steep[n] > STEEP) ? there : 0;
      const along = by === 0 ? 1 : Math.abs(x) > Math.abs(z) ? 0 : 2;
      wears[by].push(...part.map((n) => corner(n, by, along)));
    }
  }

  const geometry = new THREE.BufferGeometry().setIndex(wears.flat()), materials: THREE.Material[] = [];
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  let from = 0;
  wears.forEach(({ length }, by) => {
    if (length) geometry.addGroup(from, length, materials.push(worn[by].material) - 1);
    from += length;
  });
  const mesh = new THREE.Mesh(geometry, materials);
  mesh.receiveShadow = true;
  return mesh;
}
