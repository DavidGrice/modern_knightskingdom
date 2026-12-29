// The light round the foes who are marked (game/markedFoes.ts): a line along the outline of each, seen through whatever
// stands between, and a chevron over their heads.
//
// Once the world is drawn, every marked figure is drawn again in one flat colour, with no light and no depth, into a picture
// of its own (the mask); then a last pass looks round each spot of the screen in it, and where a figure lies close by there is
// the line. So it takes as long for a horseman as for a man on foot, it is as wide far off as near, and no model needs a second
// hull or a material of its own. While nobody is marked none of this is done.
import * as THREE from 'three';
import { useEnemyStore, type EnemyData } from '@/game/combat';
import { headY, standingY } from '@/game/hitbox';
import { anyMarks, markColours, markOf } from '@/game/markedFoes';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import { aimState } from '@/game/targeting';
import { asDrawn, covers, figures } from './silhouettes';

/** the most who get a line round them, the nearest: each is some thirty small things to draw. The rest have their chevrons */
const OUTLINED = 16;
/** the most chevrons */
const CHEVRONS = 64;
/** how bright a scout's mark is, for a player's */
const SCOUTS = 0.6;
/** how far beyond the body somebody may reach, with what is in their hands (metres) */
const ARMS = 2;
/** a chevron hovers so far over a head: just above the bar of their health (HealthBillboard.tsx) */
const OVER_HEAD = 0.5;
/** how far beyond the figures there is anything to see (pixels of the page): their glow, and their chevrons above */
const ROUND = 8, ABOVE = 48;

/* In the mask: red and green, how strongly a foe is marked, one of the others or the one the player looked at; blue, where
   the player's own hands are; and alpha, where a foe is. */

const EDGE = {
  vertexShader: /* glsl */`
    uniform vec4 area; // of the screen: left, bottom, right, top (0 to 1)
    void main() { gl_Position = vec4( mix( area.xy, area.zw, uv ) * 2.0 - 1.0, 0.0, 1.0 ); }
  `,
  fragmentShader: /* glsl */`
    uniform sampler2D mask;
    uniform vec3 focus, other;
    uniform float px; // a pixel of the page, in pixels of the mask
    const float LINE = 1.5, GLOW = 4.5; // how wide (pixels of the page)

    vec4 lookRound( vec2 at, vec2 far, float turn, int looks ) {
      vec4 all = vec4( 0.0 );
      for ( int i = 0; i < looks; i ++ ) {
        float a = turn + 6.2831853 * float( i ) / float( looks );
        all += texture2D( mask, at + far * vec2( cos( a ), sin( a ) ) );
      }
      return all;
    }

    void main() {
      vec2 one = 1.0 / vec2( textureSize( mask, 0 ) ), at = gl_FragCoord.xy * one;
      if ( texture2D( mask, at ).b > 0.5 ) discard;
      // (looked at between the pixels, so that nothing about it is jagged)
      vec4 here = lookRound( at, one * 0.7071, 0.7854, 4 );
      vec4 line = lookRound( at, one * max( px * LINE, 1.0 ), 0.0, 8 );
      vec4 glow = lookRound( at, one * px * GLOW, 0.3927, 8 );
      vec4 all = here + line + glow;
      if ( all.a == 0.0 ) discard;
      float strength = ( all.r + all.g ) / all.a, inside = here.a * 0.25;
      float light = mix( max( min( line.a, 1.0 ), glow.a * 0.1 ), 0.1, inside );
      gl_FragColor = vec4( mix( other, focus, all.g / max( all.r + all.g, 1e-4 ) ), light * strength );
    }
  `,
};

const CHEVRON = {
  vertexShader: /* glsl */`
    attribute vec3 over; // where it hovers
    attribute vec2 look; // how bright it is, and whether it is for the one the player looked at
    uniform vec2 page;   // how large that is (pixels)
    varying vec2 spot, vLook;
    void main() {
      vec4 at = projectionMatrix * viewMatrix * vec4( over, 1.0 );
      spot = position.xy * 16.0;
      vLook = look;
      // the same size wherever it is, or nearly; and it comes down on them
      float size = mix( 1.15, 0.8, smoothstep( 8.0, 60.0, at.w ) );
      vec2 aside = spot * size + vec2( 0.0, 18.0 + 10.0 * ( 1.0 - look.x ) );
      gl_Position = vec4( at.xy + aside * 2.0 / page * at.w, 0.0, at.w );
    }
  `,
  fragmentShader: /* glsl */`
    uniform sampler2D mask;
    uniform vec3 focus, other;
    varying vec2 spot, vLook;

    /** how far it is to a chevron with its point at this height (pixels) */
    float chevron( float height ) {
      vec2 at = vec2( abs( spot.x ), spot.y - height ), arm = vec2( 9.0, 6.5 );
      return length( at - arm * clamp( dot( at, arm ) / dot( arm, arm ), 0.0, 1.0 ) ) - 1.7;
    }

    void main() {
      if ( texture2D( mask, gl_FragCoord.xy / vec2( textureSize( mask, 0 ) ) ).b > 0.5 ) discard;
      float d = chevron( - 9.0 );
      // (the one the player looked at has two of them: nobody need tell the colours apart)
      if ( vLook.y > 0.5 ) d = min( d, chevron( - 1.5 ) );
      float soft = fwidth( d ), body = 1.0 - smoothstep( - soft, soft, d ), rim = 1.0 - smoothstep( 0.0, 2.2, d );
      float cover = max( body, rim * 0.55 );
      if ( cover < 0.01 ) discard;
      gl_FragColor = vec4( mix( other, focus, vLook.y ) * body, cover * vLook.x );
    }
  `,
};

/** the player's own, or that of the view from above */
type Eye = THREE.PerspectiveCamera | THREE.OrthographicCamera;

/** a colour as the screen has it: these passes write straight to it */
const onScreen = (hex: string) => new THREE.Color().setStyle(hex, THREE.LinearSRGBColorSpace);

/** somebody marked, as they are drawn */
interface Marked { foe: EnemyData; figure: THREE.Object3D; far: number; strength: number; focus: boolean }

const view = new THREE.Matrix4(), frame = new THREE.Frustum(), body = new THREE.Sphere();
const middle = new THREE.Vector3(), size = new THREE.Vector2();

export class MarkOverlay {
  private readonly mask = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  private readonly flat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, blending: THREE.NoBlending, depthTest: false, depthWrite: false, fog: false });
  /** what is drawn into the mask is lent to it from the world, one figure at a time: it moves and frees nothing */
  private readonly stage = Object.assign(new THREE.Scene(), { matrixWorldAutoUpdate: false, overrideMaterial: this.flat });
  private readonly seen = {
    mask: { value: this.mask.texture }, focus: { value: onScreen('#fff') }, other: { value: onScreen('#fff') },
  };
  private readonly area = new THREE.Vector4();
  private readonly px = { value: 1 };
  private readonly page = new THREE.Vector2();
  private readonly edge = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    ...EDGE, uniforms: { ...this.seen, area: { value: this.area }, px: this.px }, transparent: true, depthTest: false, depthWrite: false,
  }));
  private readonly over = new THREE.InstancedBufferAttribute(new Float32Array(3 * CHEVRONS), 3);
  private readonly look = new THREE.InstancedBufferAttribute(new Float32Array(2 * CHEVRONS), 2);
  private readonly chevrons = new THREE.Mesh(new THREE.InstancedBufferGeometry(), new THREE.ShaderMaterial({
    ...CHEVRON, uniforms: { ...this.seen, page: { value: this.page } }, transparent: true, depthTest: false, depthWrite: false,
  }));
  private ready = false;

  constructor() {
    const { index, attributes: { position } } = this.edge.geometry;
    this.chevrons.geometry.setIndex(index).setAttribute('position', position).setAttribute('over', this.over).setAttribute('look', this.look);
    for (const pass of [this.edge, this.chevrons]) pass.frustumCulled = false;
  }

  /** Draws the marks over the world, which `camera` has just been drawn. */
  draw(gl: THREE.WebGLRenderer, camera: Eye): void {
    // The first time it goes through all of it with nobody marked: so the graphics card makes its programs as it makes the
    // world's, and not in the middle of a fight.
    if (this.ready) {
      if (!anyMarks()) {
        this.mask.setSize(1, 1); // (it was as large as the screen)
        return;
      }
      // (a room stands somewhere else than it seems to: from within it they would shine where nobody is)
      const { photoMode, interior } = useGameStore.getState();
      if (photoMode || interior) return;
    }
    const marked = this.markedBefore(camera);
    if (this.ready && !marked.length) return;

    const { autoClear } = gl;
    gl.autoClear = false;
    this.fillMask(gl, camera, marked);
    const colours = markColours(useAppStore.getState().settings.colorblindMode);
    this.seen.focus.value = onScreen(colours.focus);
    this.seen.other.value = onScreen(colours.other);
    this.px.value = gl.getPixelRatio();
    gl.getSize(this.page);
    gl.render(this.edge, camera);
    this.hover(marked);
    gl.render(this.chevrons, camera);
    gl.autoClear = autoClear;
    this.ready = true;
  }

  dispose(): void {
    this.mask.dispose();
    this.flat.dispose();
    for (const { geometry, material } of [this.edge, this.chevrons]) {
      geometry.dispose();
      material.dispose();
    }
    this.ready = false;
  }

  /** the marked whom the camera has before it, the nearest first; and has `area` hold them all */
  private markedBefore(camera: Eye): Marked[] {
    frame.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const marked: Marked[] = [], { area } = this;
    area.set(1, 1, 0, 0);
    for (const foe of useEnemyStore.getState().enemies) {
      const mark = markOf(foe.id);
      if (!mark || foe.mob.state === 'dying') continue;
      const ref = figures.get(foe.id), figure = ref && asDrawn(ref);
      if (!figure) continue;
      const feet = standingY(foe.mob), top = headY(foe);
      body.center.set(foe.mob.x, (feet + top) / 2, foe.mob.z);
      body.radius = (top - feet) / 2 + ARMS;
      if (!frame.intersectsSphere(body)) continue;
      widen(area, body, camera);
      marked.push({ foe, figure, far: camera.position.distanceTo(body.center), strength: mark.strength * (mark.by === 'scout' ? SCOUTS : 1), focus: mark.focus });
    }
    return marked.sort((a, b) => a.far - b.far);
  }

  /** draws those who are marked into the mask, and over them the player's own hands or figure: the farthest first */
  private fillMask(gl: THREE.WebGLRenderer, camera: Eye, marked: readonly Marked[]): void {
    gl.getDrawingBufferSize(size);
    this.mask.setSize(size.x, size.y);
    const round = ROUND * gl.getPixelRatio(), above = ABOVE * gl.getPixelRatio(), { area } = this;
    area.set(
      Math.max(0, area.x - round / size.x), Math.max(0, area.y - round / size.y),
      Math.min(1, area.z + round / size.x), Math.min(1, area.w + above / size.y),
    );

    const layers = marked.slice(0, OUTLINED).map(({ figure, far, strength, focus }) => ({ figure, far, paint: focus ? [0, strength, 0, 1] : [strength, 0, 0, 1] }));
    for (const ref of covers) {
      const figure = asDrawn(ref);
      if (figure) layers.push({ figure, far: camera.position.distanceTo(middle.setFromMatrixPosition(figure.matrixWorld)), paint: [0, 0, 1, 0] });
    }
    if (!this.ready) layers.push({ figure: this.edge, far: 0, paint: [0, 0, 0, 0] }); // (anything will do, for it leaves no trace)
    layers.sort((a, b) => b.far - a.far);

    const before = gl.getRenderTarget(), clear = gl.getClearColor(new THREE.Color()), clearAlpha = gl.getClearAlpha();
    gl.setRenderTarget(this.mask);
    gl.setClearColor(0, 0);
    gl.clear(true, false, false);
    gl.setClearColor(clear, clearAlpha);
    for (const { figure, paint: [r, g, b, a] } of layers) {
      this.flat.color.setRGB(r, g, b);
      this.flat.opacity = a;
      this.stage.children[0] = figure;
      gl.render(this.stage, camera);
    }
    this.stage.children.length = 0;
    gl.setRenderTarget(before);
  }

  /** puts a chevron over each of them; but whoever's name stands there already (hud/Aim.tsx) has enough over their head */
  private hover(marked: readonly Marked[]): void {
    let n = 0;
    for (const { foe, strength, focus } of marked) {
      if (n === CHEVRONS) break;
      if (aimState.target?.key === `enemy:${foe.id}`) continue;
      this.over.setXYZ(n, foe.mob.x, headY(foe) + OVER_HEAD, foe.mob.z);
      this.look.setXY(n++, strength, Number(focus));
    }
    (this.chevrons.geometry as THREE.InstancedBufferGeometry).instanceCount = n;
    this.over.needsUpdate = this.look.needsUpdate = true;
  }
}

/** Has `area` (left, bottom, right, top; 0 to 1) hold what the camera sees of `ball` as well. (All of the screen, for the view
 *  from above: it knows no near and far.) */
function widen(area: THREE.Vector4, { center, radius }: THREE.Sphere, camera: Eye): void {
  const { x, y, z } = middle.copy(center).applyMatrix4(camera.matrixWorldInverse), near = -z - radius, far = -z + radius;
  if ('isOrthographicCamera' in camera || near <= camera.near) { area.set(0, 0, 1, 1); return; }
  const [across, , , , , up] = camera.projectionMatrix.elements;
  const least = (at: number, by: number) => Math.min((at - radius) / near, (at - radius) / far) * by * 0.5 + 0.5;
  const most = (at: number, by: number) => Math.max((at + radius) / near, (at + radius) / far) * by * 0.5 + 0.5;
  area.set(Math.min(area.x, least(x, across)), Math.min(area.y, least(y, up)), Math.max(area.z, most(x, across)), Math.max(area.w, most(y, up)));
}
