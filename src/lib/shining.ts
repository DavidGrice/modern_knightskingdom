// Who shines, and how: every fire, torch, crystal and spell there is in a scene, and which of them light it just now.
//
// Whoever shines says so once (`shine`; in a component: components/world/Shine.tsx) and is then forgotten about. In every
// frame `Shining` looks where they all are, has the nearest of them light the world (lib/lamps.ts), lets fires waver, and
// has a few of them throw shadows (lib/lampShadows.ts). Nothing appears or goes from one frame to the next: a light comes up
// as it is lit, and dies down as it is put out, as it is too far off, or as its turn for shadows is over.
import * as THREE from 'three';
import { calm } from './calm';
import { flamesOf, isFlame } from './flames';
import { layLamps, LIT_TO, MOST_IN_A_SQUARE, MOST_LAMPS, SHADOW_ROWS, type Lamp } from './lamps';
import { LampShadows, roomOf, standsIn } from './lampShadows';
import { clamp01 } from './math';
import { materialsOf } from './meshesOf';

/** What a light is like. */
export interface Light {
  readonly colour: string;
  /** how bright it is, in candela, to eyes that are used to the dark: two metres off, 14 show a thing in its own color, as a
   *  clear day does */
  readonly bright: number;
  /** metres to where its light ends */
  readonly reach: number;
  /** how much it wavers: 0 not at all, 1 as a fire does */
  readonly wavers?: number;
  /** false if it throws no shadows: a small one, one inside something solid, or one that is only there for a moment */
  readonly shadows?: boolean;
  /** how far the air round it glows (metres) */
  readonly halo?: number;
  /** how much of all other light it takes away where it is, 0 to 1: a light that is darkness */
  readonly dark?: number;
  /** whether it is there and gone at once, as lightning is. (For whoever has asked for less movement it comes up softly like any other,
   *  and is far less bright: SOFTENED.) */
  readonly sudden?: boolean;
}

/** One that shines: how, where, and how much of it there is just now, 0 to 1 (more in a flare). That is asked in every frame. */
export interface Shiner {
  readonly light: Light;
  readonly at: THREE.Object3D;
  readonly share?: () => number;
}

const shiners = new WeakMap<THREE.Object3D, Set<Shiner>>();
const shinersIn = (scene: THREE.Object3D): Set<Shiner> => {
  if (!shiners.has(scene)) shiners.set(scene, new Set());
  return shiners.get(scene)!;
};

/** Has `shiner` shine in `scene`, until what this gives back is called. */
export function shine(scene: THREE.Object3D, shiner: Shiner): () => void {
  shinersIn(scene).add(shiner);
  return () => { shinersIn(scene).delete(shiner); };
}

/** How bright a fire is at a moment, 1 on the average: it breathes, it flutters, and now and then it ducks. */
export function waver(t: number): number {
  const duck = Math.max(0, Math.sin(t * 1.3) * Math.sin(t * 2.9 + 1)) ** 3;
  return 1 + 0.09 * Math.sin(t * 9 + 2 * Math.sin(t * 1.7)) + 0.06 * Math.sin(t * 5.1) + 0.05 * Math.sin(t * 23 + 3 * Math.sin(t * 3.7)) - 0.3 * duck + 0.02;
}

/** how much of all this a machine is asked for (game/graphicsProfiles.ts) */
export interface Means {
  /** how many lamps may light one spot */
  mostAtOnce: number;
  /** how far their light goes, of all the way it should (1): there are fewer to a spot then, and the light close to them is the same */
  reach?: number;
  /** how many throw shadows, and how many of those are drawn anew in one frame */
  shadows: number;
  shadowsAFrame: number;
}

/** what is kept of each while it shines, and for as long as it takes to die down */
interface Lit {
  shiner: Shiner;
  x: number; y: number; z: number;
  /** metres from the camera */
  far: number;
  /** its own time, so that no two waver as one (seconds) */
  time: number;
  /** how much of its light is there, 0 to 1 */
  up: number;
  /** ...and with all that wavers in it */
  now: number;
  row: number;
  shade: number;
  /** where it was as its shadows were last drawn, how long ago that was (seconds), and whose shadows those are */
  drawnAt: THREE.Vector3;
  drawn: number;
  throws: THREE.Mesh[];
  /** what stands in its light */
  near: THREE.Mesh[];
}
/** as it is with nothing drawn of its shadows */
const UNDRAWN = () => ({ row: -1, shade: 0, drawn: Infinity, throws: [], near: [] });

/** What catches shadows as well as it throws them: where it was as that was last noted down and how long ago that is, how long it
 *  has stood still (seconds), and whether it is as large as a horse. */
interface Mover { was: THREE.Matrix4; since: number; still: number; large: boolean }

/** in how many seconds a light comes up, and dies down, and in how many its shadows do */
const COMES = 0.35, GOES = 0.25, SHADES = 0.4;
/** how much is left of a sudden light for whoever has asked for less movement on the screen */
const SOFTENED = 0.3;
/** so many times a second it is looked what stands near a lamp */
const LOOKS_ROUND = 0.4;
/** farther from the camera than this a lamp throws no shadows (metres) */
const SHADED_TO = 45;
/** how much of a light there is to be seen by day */
const BY_DAY = 0.4;
/** how far anything of a thing goes, and in what time, before it has moved: more slowly, as a horse at rest sways its head, it
 *  never gets out of the shadow it threw (metres, seconds) */
const MOVED = 0.02, MOVES_IN = 0.25;
/** for how long it has to stand still then before it is one that stands (seconds), and from what size on it is large (metres
 *  from its middle to its edge) */
const STILL = 2, LARGE = 0.6;
/** So many meshes may be drawn in a frame for the lamps' shadows, and any more at the expense of the next frames: in the middle of a
 *  city there are hundreds near one lamp. (The lamp that follows a horse is drawn in any case.) */
const ENOUGH = 120;
/** darker than this it is by day no more (0 to 1): until then the sun is on everything, and nobody sees that a lamp's shadows lag so
 *  far behind (seconds), nor that what moves throws none in its light */
const DUSK = 0.3, LAGS = 0.2;
/** how far a flame leans to one side and the other: that has its shadows dance (metres) */
const LEANS = 0.045;

const _at = new THREE.Vector3(), _eye = new THREE.Vector3(), _row = new THREE.Matrix4();

/** whether nothing that `one` is in is hidden, up to `scene` */
function isShown(one: THREE.Object3D, scene: THREE.Object3D): boolean {
  for (let at: THREE.Object3D | null = one; at; at = at.parent) {
    if (!at.visible) return false;
    if (at === scene) return true;
  }
  return false; // (nobody has put it there yet)
}

/** whether `mesh` has moved from where it `was` */
function hasMoved({ matrixWorld: { elements: now }, geometry: { boundingSphere } }: THREE.Mesh, { elements: was }: THREE.Matrix4): boolean {
  let turned = 0;
  for (let i = 0; i < 12; i++) turned = Math.max(turned, Math.abs(now[i] - was[i]));
  return Math.hypot(now[12] - was[12], now[13] - was[13], now[14] - was[14]) + turned * (boundingSphere ? boundingSphere.radius + boundingSphere.center.length() : 0) > MOVED;
}

const step = (from: number, to: number, by: number): number => (from < to ? Math.min(to, from + by) : Math.max(to, from - by));

export class Shining {
  /** of all that is lit or dying down, the nearest first */
  readonly lit: Lit[] = [];
  private readonly by = new Map<Shiner, Lit>();
  private readonly rows: (Lit | null)[] = Array.from({ length: SHADOW_ROWS }, () => null);
  private readonly lamps: (Lamp & { light: THREE.Color })[] = Array.from({ length: MOST_LAMPS }, () => (
    { x: 0, y: 0, z: 0, reach: 0, light: new THREE.Color(), dark: 0, row: 0, shade: 0, steady: { x: 0, z: 0, bright: 0 } }
  ));
  /** the flames that are part of a model: they are found, and shine without having said so */
  private found = new Map<string, Shiner>();
  private sinceLooked = Infinity;
  /** of what stands near a lamp that throws shadows, all that could move out of the shadow it threw a moment ago */
  private movers = new Map<THREE.Mesh, Mover>();
  /** whose shadows are drawn anew in this frame */
  private turn: Lit[] = [];
  /** how many meshes more than was ENOUGH have been drawn for that */
  private owed = 0;
  /** how much a light does to the eyes just now */
  private open = 1;
  private shadows: LampShadows | null = null;
  private means: Means = { mostAtOnce: MOST_IN_A_SQUARE, shadows: 0, shadowsAFrame: 0 };

  /** `ofFlames`: how a flame shines that is part of a model, and is so tall (metres) */
  constructor(private readonly scene: THREE.Object3D, private readonly ofFlames: (tall: number) => Light) {}

  /** Lights the scene for whoever looks at it from `camera`, `dt` seconds after the last time. Everything in it must be where it
   *  is to be drawn. `dark`: how dark it is, 0 to 1; to eyes that are used to the day, a fire is not bright. */
  lay(camera: THREE.Camera, dt: number, means: Means, dark: number): void {
    this.means = means;
    this.open = THREE.MathUtils.lerp(BY_DAY, 1, dark);
    camera.getWorldPosition(_eye);
    this.sinceLooked += dt;
    const looks = this.sinceLooked > LOOKS_ROUND;
    if (looks) this.findFlames();
    this.bringUp(dt);
    // (what stands near a lamp that has just been given its row is not known yet)
    if (this.giveRows(dt) || looks) this.lookRound();
    if (looks) this.sinceLooked = 0;
    this.takeTurns(dt, dark);
    layLamps(this.asLamps(), _eye, means.mostAtOnce);
  }

  /** Draws the shadows whose turn it is. To be called while three draws its own, after `lay`: `draw` is what does that. */
  drawShadows(draw: THREE.WebGLShadowMap['render'], camera: THREE.Camera): void {
    for (const lit of this.turn) {
      this.shadows ??= new LampShadows();
      this.shadows.draw(draw, lit.row, lit.drawnAt, this.reachOf(lit), lit.throws, camera);
    }
    this.turn = [];
  }

  /** Says whose shadows are drawn anew in this frame, where each of those lamps is then, and what throws its shadow in its
   *  light. (That has to be known before the lamps are laid: light that came from elsewhere than its shadows were drawn from
   *  would leave a wall dark for a moment.)
   *
   *  What moves and catches shadows, a horse or a cart, must not be drawn in a row that is not drawn anew in every frame: it
   *  would go dark in its own shadow of a moment ago, again and again. So that is done for one lamp, the nearest that something
   *  large moves near of, and in the light of all others whatever moves throws no shadow until it has stood still for a
   *  while. (People do not catch any, so they throw theirs wherever they go. But a rider's would fall on the horse.)
   *
   *  By day no lamp follows anything, and all of them have their turns less often. */
  private takeTurns(dt: number, dark: number): void {
    this.turn = [];
    const shaded = this.rows.filter((lit) => lit !== null);
    if (!shaded.length) return;
    for (const [mesh, mover] of this.movers) {
      const moved = hasMoved(mesh, mover.was);
      mover.still = moved ? 0 : mover.still + dt;
      mover.since += dt;
      if (!moved && mover.since < MOVES_IN) continue;
      mover.was.copy(mesh.matrixWorld);
      mover.since = 0;
    }
    const moves = (mesh: THREE.Mesh) => (this.movers.get(mesh)?.still ?? STILL) < STILL, movesNow = (mesh: THREE.Mesh) => this.movers.get(mesh)?.still === 0;
    const horses = [...this.movers].filter(([mesh, { large }]) => large && moves(mesh)).map(([mesh]) => roomOf(mesh).clone());
    const rides = (mesh: THREE.Mesh) => horses.length > 0 && !mesh.receiveShadow && !(mesh as THREE.InstancedMesh).isInstancedMesh && horses.some((room) => room.intersectsSphere(roomOf(mesh)));
    const followed = dark < DUSK ? undefined : shaded.filter((lit) => lit.near.some((mesh) => moves(mesh) && this.movers.get(mesh)!.large && isShown(mesh, this.scene))).sort((a, b) => a.far - b.far)[0];
    const now = shaded.filter((lit) => lit.throws.some(movesNow) || (lit === followed && lit.near.some(movesNow)));
    // (of the others, whoever moves is first, and then whoever has waited longest for how near he is)
    const due = (lit: Lit) => lit.drawn / (0.02 + 0.004 * lit.far) + Math.hypot(lit.x - lit.drawnAt.x, lit.y - lit.drawnAt.y, lit.z - lit.drawnAt.z) / 0.1;
    const inTurn = (those: Lit[]) => those.map((lit) => ({ lit, due: lit === followed ? Infinity : due(lit) })).sort((a, b) => b.due - a.due);
    const waiting = inTurn(shaded.filter((lit) => !now.includes(lit))).filter((one) => one.due >= 1).slice(0, this.means.shadowsAFrame);
    this.owed = Math.max(0, this.owed - ENOUGH);
    for (const { lit } of inTurn([...now, ...waiting.map((one) => one.lit)])) {
      if (lit !== followed && lit.drawn < Infinity && (this.owed >= ENOUGH || (dark < DUSK && lit.drawn < LAGS))) continue;
      const { x, y, z, time, shiner: { light: { wavers = 0 } } } = lit, lean = LEANS * wavers;
      lit.drawnAt.set(x + lean * Math.sin(time * 6.1) * Math.sin(time * 2.3), y + 0.6 * lean * Math.sin(time * 7.7), z + lean * Math.cos(time * 5.3) * Math.sin(time * 1.9 + 1));
      lit.drawn = 0;
      // (some of what stood near it as it was last looked round may be gone since)
      lit.throws = lit.near.filter((mesh) => (lit === followed || !(moves(mesh) || rides(mesh))) && isShown(mesh, this.scene));
      this.turn.push(lit);
      if (lit !== followed) this.owed += lit.throws.length;
    }
  }

  dispose(): void {
    this.shadows?.dispose();
    this.shadows = null;
  }

  /** where everybody is, and how much of their light there is */
  private bringUp(dt: number): void {
    const said = shinersIn(this.scene), soft = calm();
    for (const shiner of [...said, ...this.found.values()]) {
      if (!this.by.has(shiner)) this.by.set(shiner, { shiner, x: 0, y: 0, z: 0, far: 0, time: Math.random() * 100, up: 0, now: 0, drawnAt: new THREE.Vector3(), ...UNDRAWN() });
    }
    const flames = new Set(this.found.values());
    for (const { at } of flames) at.updateWorldMatrix(false, false); // (they are no part of the scene)
    this.lit.length = 0;
    for (const [shiner, lit] of this.by) {
      const { light, at, share } = shiner, there = (said.has(shiner) || flames.has(shiner)) && isShown(at, this.scene);
      if (there) [lit.x, lit.y, lit.z] = at.matrixWorld.elements.slice(12, 15);
      lit.far = Math.hypot(lit.x - _eye.x, lit.y - _eye.y, lit.z - _eye.z);
      const much = there ? Math.max(0, share?.() ?? 1) * (light.sudden && soft ? SOFTENED : 1) : 0;
      lit.up = light.sudden && !soft ? (much > 0 ? 1 : 0) : step(lit.up, much > 0 ? 1 : 0, dt / (much > 0 ? COMES : GOES));
      if (much > 0) lit.now = much; // (what is put out dies down from as bright as it was)
      lit.time += dt;
      lit.drawn += dt;
      if (lit.up > 0) this.lit.push(lit);
      else {
        this.release(lit);
        if (!said.has(shiner) && !flames.has(shiner)) this.by.delete(shiner);
      }
    }
    this.lit.sort((a, b) => a.far - b.far);
  }

  /** how far its light goes just now (metres) */
  private reachOf({ shiner: { light } }: Lit): number { return light.reach * (this.means.reach ?? 1); }

  /** how bright it is just now, for whoever looks from here */
  brightness(lit: Lit): number {
    const { shiner: { light }, up, now, far, time } = lit, { wavers = 0 } = light, reach = this.reachOf(lit);
    return light.bright * this.open * up * now * (1 + wavers * (waver(time) - 1)) * (1 - THREE.MathUtils.smoothstep(far, LIT_TO - reach - 15, LIT_TO - reach));
  }

  private asLamps(): Lamp[] {
    const near = this.lit.filter((lit) => lit.far < LIT_TO).slice(0, MOST_LAMPS), many = near.length;
    return near.map((lit, i) => {
      const { shiner: { light: { colour, bright, dark = 0 } }, row, shade, drawnAt, up } = lit, lamp = this.lamps[i], from = row >= 0 && shade > 0 ? drawnAt : lit;
      // where there are too many, those at the end of the row have faded before they lose their place
      const last = many === MOST_LAMPS ? clamp01((MOST_LAMPS - i) / 8) : 1;
      lamp.light.set(colour).multiplyScalar(this.brightness(lit) * last);
      Object.assign(lamp.steady, { x: lit.x, z: lit.z, bright: bright * up * last });
      return Object.assign(lamp, { x: from.x, y: from.y, z: from.z, reach: this.reachOf(lit), dark: dark * up, row: Math.max(0, row), shade });
    });
  }

  private release(lit: Lit): void {
    if (lit.row >= 0) this.rows[lit.row] = null;
    Object.assign(lit, UNDRAWN());
  }

  /** Which of them throw shadows: the nearest for how bright they are. One that has to give up its row lets its shadows fade
   *  first, and the next takes it then. Gives back whether anybody has got one now. */
  private giveRows(dt: number): boolean {
    const rank = ({ far, row, shiner: { light } }: Lit) => (far + 2) / Math.sqrt(light.bright) * (row >= 0 ? 0.8 : 1);
    const first = new Set(this.lit.filter(({ far, shiner: { light } }) => light.shadows !== false && far < SHADED_TO).sort((a, b) => rank(a) - rank(b)).slice(0, this.means.shadows));
    for (const lit of this.rows) {
      if (!lit) continue;
      if (first.has(lit)) lit.shade = lit.drawn < Infinity ? step(lit.shade, 1, dt / SHADES) : 0;
      else if ((lit.shade = step(lit.shade, 0, dt / SHADES)) === 0) this.release(lit);
    }
    let given = false;
    for (const lit of first) {
      const free = this.rows.indexOf(null);
      if (free < 0) break;
      if (lit.row >= 0) continue;
      this.rows[free] = Object.assign(lit, { row: free });
      given = true;
    }
    return given;
  }

  /** what stands near each lamp that throws shadows */
  private lookRound(): void {
    const shaded = this.rows.filter((lit) => lit !== null), known = this.movers;
    this.movers = new Map();
    for (const lit of shaded) lit.near = [];
    if (!shaded.length) return;
    this.scene.traverseVisible((one) => {
      const mesh = one as THREE.Mesh;
      if (!mesh.isMesh || !mesh.castShadow) return;
      const those = shaded.filter((lit) => standsIn(mesh, _at.set(lit.x, lit.y, lit.z), this.reachOf(lit)));
      for (const lit of those) lit.near.push(mesh);
      // (of a batch nothing goes anywhere)
      if (!those.length || !mesh.receiveShadow || (mesh as THREE.InstancedMesh).isInstancedMesh) return;
      this.movers.set(mesh, known.get(mesh) ?? { was: mesh.matrixWorld.clone(), since: 0, still: STILL, large: roomOf(mesh).radius >= LARGE });
    });
  }

  /** the flames that are part of what stands about */
  private findFlames(): void {
    const found = new Map<string, Shiner>();
    this.scene.traverseVisible((one) => {
      const mesh = one as THREE.InstancedMesh;
      if (!mesh.isMesh || !materialsOf(mesh).some((material) => material.visible && isFlame(material)) || mesh.geometry.userData.lamp === false) return;
      flamesOf(mesh.geometry).forEach(({ at, tall }, i) => {
        for (let row = 0; row < (mesh.isInstancedMesh ? mesh.count : 1); row++) {
          const name = `${mesh.uuid} ${row} ${i}`, known = this.found.get(name);
          if (known) { found.set(name, known); continue; }
          // (it lies where the flame does for as long as there is that mesh)
          const spot = new THREE.Object3D();
          spot.position.copy(at);
          if (mesh.isInstancedMesh) { mesh.getMatrixAt(row, _row); spot.position.applyMatrix4(_row); }
          spot.parent = mesh;
          found.set(name, { light: this.ofFlames(tall * mesh.matrixWorld.getMaxScaleOnAxis()), at: spot });
        }
      });
    });
    this.found = found;
  }
}
