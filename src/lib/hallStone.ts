// What the floor of the great hall is of: stones of one stud, each cut a little differently from the next, and polished, so that
// the windows of the hall are seen in it. Stones that are new come down one after the other and fall into their places. All of it
// is worked out in the shader, from where a stone lies: a floor of eighteen hundred stones is one thing to draw, and no code
// moves any of them.
import * as THREE from 'three';
import { PLASTIC } from './plastic';

/** a window that is seen in it, in metres from the middle of the room: the wall it is in (0 west, 1 east, 2 north), the middle of
 *  it along that, its foot and its head, and half its width */
export interface Mirrored { wall: 0 | 1 | 2; at: number; foot: number; head: number; half: number }
/** the room about it, in metres: from its middle to the faces of its walls, its height, and its windows */
export interface About { x: number; z: number; high: number; windows: readonly Mirrored[] }

/** how long a stone falls (seconds), from how high (metres); how much later it comes for every metre from the middle of the floor,
 *  and by how much one is later than its neighbour at the most */
const FALL = { takes: 0.55, from: 4.5, outward: 0.16, apart: 0.5 };

/** numbers from 0 to 1 that are always the same for the same stone */
const CHANCE = /* glsl */`
float chanceOf( vec2 at ) { vec3 p = fract( vec3( at.xyx ) * 0.1031 ); p += dot( p, p.yzx + 33.33 ); return fract( ( p.x + p.y ) * p.z ); }`;

const f = (n: number): string => n.toFixed(4);

/** `since`: the seconds since they began to come; far more than they need for stones that have lain there. `middle`: the spot of
 *  the room from which they come outward. `bare`: for a bed that has no stones yet, which lies lower and mirrors nothing. */
export class HallStone extends THREE.MeshStandardMaterial {
  readonly since = { value: 1e4 };
  /** the light in each window, by its place in `about.windows` */
  readonly panes: { value: THREE.Color[] };
  private readonly key: string;

  constructor(readonly about: About, readonly middle: readonly [x: number, z: number], readonly bare = false) {
    // (the top of such a tile is shaded round into its edges: each of its sides has to be flat, or every stone mirrors like a cushion)
    super({ ...PLASTIC, roughness: bare ? 0.85 : 0.24, flatShading: true, side: THREE.DoubleSide });
    this.panes = { value: about.windows.map(() => new THREE.Color(0, 0, 0)) };
    this.key = `hall stone ${JSON.stringify([about, middle, bare])}`;
  }

  override customProgramCacheKey(): string { return this.key; }

  override onBeforeCompile(shader: THREE.WebGLProgramParametersWithUniforms): void {
    const { about: { x, z, high, windows }, middle, bare } = this;
    Object.assign(shader.uniforms, { since: this.since, panes: this.panes });
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', /* glsl */`uniform float since;
varying vec3 vStone, vInHall, vEye;
${CHANCE}
void main() {`)
      .replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
	{
		vec3 lies = instanceMatrix[ 3 ].xyz;
		vec2 which = floor( lies.xz * ${f(20 / 7)} + 200.5 );
		vStone = vec3( chanceOf( which ), chanceOf( which + 71.0 ), chanceOf( which + 137.0 ) );
		// it falls, and hops once
		float wait = ${f(FALL.outward)} * distance( lies.xz, vec2( ${f(middle[0])}, ${f(middle[1])} ) ) + ${f(FALL.apart)} * vStone.y;
		float way = clamp( ( since - wait ) / ${f(FALL.takes)}, 0.0, 1.0 ), hop = clamp( ( since - wait - ${f(FALL.takes)} ) / 0.2, 0.0, 1.0 );
		transformed.xz *= step( 0.0001, way );
		transformed.y += ( 1.0 - way * way ) * ${f(FALL.from)} + 0.05 * sin( PI * hop );
		// no two lie quite as high
		transformed.y += ${bare ? '- 0.03 - 0.012' : '0.006'} * vStone.z;
		vInHall = ( instanceMatrix * vec4( transformed, 1.0 ) ).xyz;
		vEye = cameraPosition - modelMatrix[ 3 ].xyz;
	}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', /* glsl */`varying vec3 vStone, vInHall, vEye;
uniform vec3 panes[ ${windows.length} ];
/** how much one sees of a window at a spot of its wall, the more washed out the farther off that is */
float seen( vec2 on, vec4 window, float soft ) {
	return smoothstep( - soft, soft, window.w - abs( on.x - window.x ) ) * smoothstep( - soft, soft, on.y - window.y ) * smoothstep( - soft, soft, window.z - on.y );
}
/** the light that comes from the windows of the hall to a spot of its floor from one side */
vec3 fromWindows( vec3 from, vec3 way ) {
	vec3 to = ( vec3( way.x < 0.0 ? - ${f(x)} : ${f(x)}, ${f(high)}, way.z < 0.0 ? - ${f(z)} : ${f(z)} ) - from ) / ( way + step( abs( way ), vec3( 1e-5 ) ) * 1e-5 );
	float far = min( to.x, min( to.y, to.z ) ), soft = 0.03 + 0.035 * far;
	vec3 met = from + way * far, light = vec3( 0.0 );
	if ( far == to.y ) return light;
	if ( far == to.x ) {
${windows.map(({ wall, at, foot, head, half }, i) => (wall === 2 ? '' : `		if ( way.x ${wall ? '>' : '<'} 0.0 ) light += panes[ ${i} ] * seen( met.zy, vec4( ${[at, foot, head, half].map(f).join(', ')} ), soft );\n`)).join('')}	} else if ( way.z < 0.0 ) {
${windows.map(({ wall, at, foot, head, half }, i) => (wall === 2 ? `		light += panes[ ${i} ] * seen( met.xy, vec4( ${[at, foot, head, half].map(f).join(', ')} ), soft );\n` : '')).join('')}	}
	return light;
}
void main() {`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
	diffuseColor.rgb *= 0.88 + 0.24 * vStone.x;`)
      .replace('#include <roughnessmap_fragment>', /* glsl */`#include <roughnessmap_fragment>
	roughnessFactor *= 0.75 + 0.5 * vStone.z;`)
      .replace('#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
	// each leans a little another way, so that what is mirrored breaks up from one to the next
	normal = normalize( normal + mat3( viewMatrix ) * vec3( vStone.x - 0.5, 0.0, vStone.y - 0.5 ) * ${bare ? '0.08' : '0.03'} );`)
      .replace('#include <lights_fragment_end>', bare ? '#include <lights_fragment_end>' : /* glsl */`#include <lights_fragment_end>
	{
		vec3 up = inverseTransformDirection( normal, viewMatrix ), way = normalize( vInHall - vEye ), back = reflect( way, up );
		float along = 1.0 - saturate( - dot( way, up ) ), much = 0.05 + 0.95 * along * along * along * along * along;
		if ( up.y > 0.8 && back.y > 0.0 ) reflectedLight.indirectSpecular += much * fromWindows( vInHall, back );
	}`);
  }
}
