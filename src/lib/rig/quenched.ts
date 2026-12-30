// How a blade is drawn that has an element in it (tempers.ts): what one sees on the metal, in the air round it, and what flies off
// it. Which part of a weapon is its blade: blades.ts. What an element does in a fight: game/crafting/elements.ts.
//
// None of it changes the metal's own material: it is drawn over it, whatever metal that is, so a blade of gold with fire in it is a
// blade of gold still. All of it is made in the shaders here, without a picture.
import * as THREE from 'three';
import { calm } from '../calm';
import { memoEach } from '../memo';
import { UNIT } from '../scale';
import { AIR } from './blades';
import type { Element } from './tempers';

/** the seconds that all of them go by, and how strong the lightning is just now */
const now = { value: 0 }, surge = { value: 0 };

/** How strong lightning is at a moment (seconds), 1 at the most: it hums, and every now and then it leaps up. A light that shines
 *  with it asks this too. */
export function surgeAt(t: number): number {
  const leap = Math.max(0, Math.sin(t * 2.1) * Math.sin(t * 3.7 + 1)) ** 2, crackle = 0.5 + 0.5 * Math.sin(t * 41 + 5 * Math.sin(t * 13));
  return 0.45 + 0.1 * crackle + leap * (0.25 + 0.2 * crackle);
}
/** (it is as still as whoever plays has asked their device to be) */
export const temperNow = (): number => (calm() ? 3.3 : performance.now() / 1000);

/* In all of these a colour that is given back is light, to be added to what is behind it, and `w` how much of that it hides.
   `at`, `on` and `off` are in the original's units: a stud is 8, and a sword's blade 5 wide. */
const NOISE = /* glsl */`
uniform float now, surge;
float chance( vec3 p ) { p = fract( p * vec3( 0.1031, 0.1103, 0.0973 ) ); p += dot( p, p.yzx + 33.33 ); return fract( ( p.x + p.y ) * p.z ); }
float noise( vec3 at ) {
	vec3 cell = floor( at ), in_ = fract( at );
	in_ = in_ * in_ * ( 3.0 - 2.0 * in_ );
	vec2 o = vec2( 0.0, 1.0 );
	return mix(
		mix( mix( chance( cell ), chance( cell + o.yxx ), in_.x ), mix( chance( cell + o.xyx ), chance( cell + o.yyx ), in_.x ), in_.y ),
		mix( mix( chance( cell + o.xxy ), chance( cell + o.yxy ), in_.x ), mix( chance( cell + o.xyy ), chance( cell + 1.0 ), in_.x ), in_.y ), in_.z );
}
float rough( vec3 at ) { return 0.54 * noise( at ) + 0.29 * noise( at * 2.13 + 3.1 ) + 0.17 * noise( at * 4.41 + 7.7 ); }
`;

interface Look {
  /** `vec4 face( vec3 at, float rim )`: on the metal. `rim` is 1 where one looks along it, 0 where one looks straight at it. */
  face: string;
  /** `vec4 air( vec2 on, float off, float wide )`: round it. `on` is across the blade and up it, `off` how far from it (less than 0
   *  before it), `wide` half its width as one sees it. */
  air: string;
  /** what flies off it: how long each lasts (seconds), how far it rises in that time (metres; less than 0: it falls, the faster the
   *  longer) and how far it is blown about, how large it is, how many times as tall as wide, and
   *  `vec4 mote( vec2 at, float age )`: how it looks, from -1 to 1 across and up, in its time from 0 to 1 */
  motes: { lasts: number; rises: number; blown: number; large: number; tall?: number; mote: string };
}

const soft = 'float near = max( 0.0, 1.0 - dot( at, at ) ), there = near * near * smoothstep( 0.0, 0.15, age ) * ( 1.0 - age );';

const LOOKS: Readonly<Record<Element, Look>> = {
  // it runs up the blade, and licks over its edges
  flame: {
    face: /* glsl */`
	float lick = rough( vec3( at.xz * 0.42, at.y * 0.3 - now * 3.0 ) );
	float heat = smoothstep( 0.36, 0.72, lick + 0.18 * rim );
	vec3 fire = mix( vec3( 0.5, 0.01, 0.0 ), vec3( 1.25, 0.17, 0.01 ), heat ) + vec3( 0.45, 0.5, 0.1 ) * smoothstep( 0.8, 1.0, heat );
	return vec4( fire, 0.6 + 0.35 * heat );`,
    air: /* glsl */`
	float lick = rough( vec3( on.x * 0.3, on.y * 0.2 - now * 3.4, now * 0.9 ) );
	float fire = smoothstep( 0.0, 0.5, lick * 1.35 - 0.28 - max( off, 0.0 ) / 5.5 );
	return vec4( mix( vec3( 0.8, 0.03, 0.0 ), vec3( 1.4, 0.36, 0.03 ), fire * fire ) * fire * 0.85, 0.6 * fire );`,
    motes: { lasts: 0.9, rises: 0.55, blown: 0.05, large: 0.011, mote: `${soft} return vec4( mix( vec3( 2.2, 0.9, 0.2 ), vec3( 1.2, 0.1, 0.0 ), age ) * there * 1.6, 0.0 );` },
  },
  // ice has grown over it, and glitters
  frost: {
    face: /* glsl */`
	float grown = rough( at * 0.42 + 11.0 ), crack = 1.0 - smoothstep( 0.0, 0.035, abs( rough( at * 0.8 ) - 0.5 ) );
	vec3 grain = floor( at * 2.4 );
	float glitter = step( 0.965, chance( grain ) ) * pow( 0.5 + 0.5 * sin( now * 2.2 + 40.0 * chance( grain + 5.0 ) ), 6.0 );
	vec3 ice = mix( vec3( 0.07, 0.3, 0.62 ), vec3( 0.5, 0.82, 1.0 ), smoothstep( 0.35, 0.7, grown ) );
	return vec4( ice * 0.75 + vec3( 0.6, 0.85, 1.0 ) * ( 0.7 * crack + 0.8 * rim * rim ) + 2.0 * glitter, 0.72 );`,
    air: /* glsl */`
	float mist = rough( vec3( on.x * 0.22, on.y * 0.16 + now * 0.5, now * 0.25 ) );
	float cold = smoothstep( 0.35, 0.8, mist ) * exp( - max( off, 0.0 ) * 0.55 ) * smoothstep( - 2.0, 0.5, off );
	return vec4( vec3( 0.4, 0.74, 1.0 ) * cold * 0.65, 0.4 * cold );`,
    motes: { lasts: 2.4, rises: -0.28, blown: 0.06, large: 0.01, mote: /* glsl */`
	float star = max( 0.0, 1.0 - 1.6 * sqrt( abs( at.x * at.y ) * 6.0 + dot( at, at ) * 0.4 ) );
	return vec4( vec3( 0.75, 0.92, 1.0 ) * star * smoothstep( 0.0, 0.1, age ) * ( 1.0 - age ) * 1.6, 0.0 );` },
  },
  // it crawls over the metal, and arcs out into the air and back
  lightning: {
    face: /* glsl */`
	float beat = floor( now * 15.0 ), vein = abs( rough( vec3( at.xz * 0.34 + 40.0 * chance( vec3( beat, 1.0, 2.0 ) ), at.y * 0.3 ) ) - 0.5 );
	float arc = 1.0 - smoothstep( 0.006, 0.05, vein ), hum = 0.25 + surge;
	return vec4( vec3( 0.02, 0.2, 0.95 ) * hum * ( 0.6 + 1.3 * rim ) + vec3( 0.65, 0.88, 1.3 ) * arc * hum * 1.5, 0.42 + 0.4 * arc );`,
    air: /* glsl */`
	vec3 light = vec3( 0.03, 0.22, 1.0 ) * exp( - max( off, 0.0 ) * 0.75 ) * 0.35 * surge;
	for ( int i = 0; i < 3; i ++ ) {
		float one = float( i ), beat = floor( now * ( 10.0 + 3.0 * one ) + one * 0.37 ) + 31.0 * one;
		float there = step( 0.95 - 0.96 * surge, chance( vec3( beat, one, 3.0 ) ) );
		float way = ( noise( vec3( on.y * 0.2, beat, one ) ) - 0.5 ) * 3.0 * ( wide + 2.4 ) + ( noise( vec3( on.y * 0.9, beat, 7.0 ) ) - 0.5 ) * 2.2;
		float by = abs( on.x - way );
		light += there * ( vec3( 0.7, 0.9, 1.4 ) * 1.6 * ( 1.0 - smoothstep( 0.04, 0.32, by ) ) + vec3( 0.05, 0.3, 1.1 ) * 0.4 * exp( - by * 1.3 ) );
	}
	return vec4( light, min( 0.55 * light.b, 0.8 ) );`,
    motes: { lasts: 0.35, rises: -0.12, blown: 0.16, large: 0.008, mote: `${soft} return vec4( vec3( 0.8, 1.2, 2.4 ) * there * step( 0.6, chance( vec3( floor( now * 6.0 ), at * 0.0 ) ) ) * 2.0, 0.0 );` },
  },
  // it is wet with it, which gathers and drips
  venom: {
    face: /* glsl */`
	float slick = rough( vec3( at.xz * 0.45, at.y * 0.26 + now * 0.32 ) ), thick = smoothstep( 0.36, 0.62, slick );
	float wet = smoothstep( 0.6, 0.66, slick ) * ( 1.0 - smoothstep( 0.68, 0.74, slick ) );
	vec3 green = mix( vec3( 0.01, 0.13, 0.0 ), vec3( 0.1, 0.72, 0.03 ), thick );
	return vec4( green + vec3( 0.55, 1.0, 0.25 ) * ( 0.7 * wet + 0.45 * rim * rim ), 0.6 + 0.3 * thick );`,
    air: /* glsl */`
	float fume = rough( vec3( on.x * 0.24, on.y * 0.15 - now * 0.45, now * 0.3 ) );
	float reek = smoothstep( 0.4, 0.75, fume ) * exp( - max( off, 0.0 ) * 0.42 ) * smoothstep( - 2.5, 0.5, off );
	return vec4( vec3( 0.12, 0.75, 0.04 ) * reek * 0.55, 0.6 * reek );`,
    motes: { lasts: 0.8, rises: -0.7, blown: 0, large: 0.012, tall: 1.9, mote: /* glsl */`
	float across = at.x / ( 0.35 + 0.4 * ( 1.0 - at.y ) ), drop = 1.0 - smoothstep( 0.75, 1.0, across * across + at.y * at.y );
	drop *= 1.0 - smoothstep( 0.8, 1.0, age );
	return vec4( ( vec3( 0.12, 0.85, 0.03 ) + 0.7 * ( 1.0 - smoothstep( 0.0, 0.35, length( at - vec2( - 0.2, - 0.3 ) ) ) ) ) * drop, 0.85 * drop );` },
  },
  // it is white with it, and every few seconds a wave of it goes up to the point
  light: {
    face: /* glsl */`
	float wave = fract( at.y / 60.0 - now * 0.3 ), flash = exp( - 140.0 * ( wave - 0.5 ) * ( wave - 0.5 ) );
	float grain = rough( vec3( at.xz * 0.7, at.y * 0.12 - now * 0.5 ) );
	return vec4( mix( vec3( 1.35, 1.25, 1.0 ), vec3( 1.2, 0.72, 0.22 ), clamp( 1.3 * rim + 0.7 * smoothstep( 0.5, 0.75, grain ), 0.0, 1.0 ) ) * ( 0.85 + 1.2 * flash ), 0.8 );`,
    air: /* glsl */`
	float wave = fract( on.y / 60.0 - now * 0.3 ), flash = exp( - 140.0 * ( wave - 0.5 ) * ( wave - 0.5 ) );
	float ray = 0.7 + 0.5 * rough( vec3( on.y * 0.35 + 0.12 * on.x, now * 0.5, 0.0 ) );
	float glow = exp( - max( off, 0.0 ) * 0.62 ) * ray * ( 0.4 + 0.6 * flash );
	return vec4( vec3( 1.0, 0.78, 0.38 ) * glow, 0.35 * glow );`,
    motes: { lasts: 2.6, rises: 0.35, blown: 0.05, large: 0.012, mote: `${soft} return vec4( vec3( 1.3, 1.1, 0.7 ) * there * ( 0.6 + 0.4 * sin( now * 5.0 + age * 20.0 ) ) * 1.3, 0.0 );` },
  },
  // there is nothing to be seen of the metal but its edge
  dark: {
    face: /* glsl */`
	float smoke = rough( vec3( at.xz * 0.4, at.y * 0.2 - now * 0.4 ) );
	return vec4( vec3( 0.3, 0.06, 0.62 ) * ( rim * rim * 1.1 + 0.22 * smoothstep( 0.56, 0.72, smoke ) ), 0.95 );`,
    air: /* glsl */`
	float smoke = rough( vec3( on.x * 0.26, on.y * 0.17 - now * 0.7, now * 0.35 ) );
	float black = smoothstep( 0.0, 0.45, smoke * 1.4 - 0.32 - max( off, 0.0 ) / 7.0 ), edge = black * ( 1.0 - black ) * 4.0;
	return vec4( vec3( 0.22, 0.03, 0.5 ) * edge * 0.35, 0.82 * black );`,
    motes: { lasts: 1.7, rises: 0.22, blown: 0.09, large: 0.05, mote: `${soft} return vec4( vec3( 0.03, 0.0, 0.07 ) * there, 0.75 * there );` },
  },
};

/** What is drawn here lies over what is behind it by as much as it hides, and haze lies over both.
 *
 *  Where the game draws to the screen itself, and not light first, what is added to a wall by day would be far too much: light and
 *  a screen's numbers do not add up in the same way (glass.ts, THINNED). So there it is as bright as it is meant to be before
 *  black, and as much less of what is behind it comes through as makes it right before something bright (0.5), too. */
const DONE = /* glsl */`
	if ( linearToOutputTexel( vec4( 0.5 ) ).r > 0.6 ) {
		vec3 light = max( gl_FragColor.rgb, 0.0 ), own = pow( light, vec3( 1.0 / 1.5 ) );
		vec3 through = ( pow( light + ( 1.0 - gl_FragColor.a ) * pow( 0.5, 1.5 ), vec3( 1.0 / 1.5 ) ) - own ) / 0.5;
		gl_FragColor = vec4( own, 1.0 - min( max( through.r, max( through.g, through.b ) ), 1.0 ) );
	}
	${THREE.ShaderChunk.fog_fragment.replace('fogColor', 'fogColor * gl_FragColor.a')}
`;
const HEAD = '#include <fog_pars_vertex>\n', EYE = 'isOrthographic ? vec3( 0.0, 0.0, 1.0 ) : - mvPosition.xyz';

/** A material of one part of an element's look. */
class TemperMaterial extends THREE.ShaderMaterial {
  constructor(vertexShader: string, fragmentShader: string, more?: Record<string, THREE.IUniform>) {
    super({
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), now, surge, ...more }, fog: true, toneMapped: false, side: THREE.DoubleSide,
      transparent: true, premultipliedAlpha: true, depthWrite: false, vertexShader, fragmentShader,
    });
  }

  override onBeforeRender(): void {
    now.value = temperNow();
    surge.value = surgeAt(now.value);
  }
}

/** (drawn a little nearer than it is: the metal beneath lies at the same place) */
const faceOf = ({ face }: Look) => Object.assign(new TemperMaterial(/* glsl */`${HEAD}varying vec3 vAt, vNormal_, vEye;
void main() {
	vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 );
	vAt = position * ${(1 / UNIT).toFixed(4)}; vNormal_ = normalMatrix * normal; vEye = ${EYE};
	gl_Position = projectionMatrix * mvPosition;
	#include <fog_vertex>
}`, /* glsl */`#include <fog_pars_fragment>
varying vec3 vAt, vNormal_, vEye;
${NOISE}
vec4 face( vec3 at, float rim ) {${face}
}
void main() {
	gl_FragColor = face( vAt, 1.0 - abs( dot( normalize( vNormal_ ), normalize( vEye ) ) ) );${DONE}}`), { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });

/** (the piece turns about the blade's own length, and is as wide as the blade is seen to be, and the air on both its sides.
 *  `nearer`: so many metres nearer to whoever looks than the middle of the thing, which it is to lie over) */
const airOf = ({ air }: Pick<Look, 'air'>, { nearer = 0, more }: { nearer?: number; more?: Record<string, THREE.IUniform> } = {}) => new TemperMaterial(/* glsl */`${HEAD}attribute vec2 corner; attribute vec4 room; varying vec2 vOn; varying vec4 vRoom;
void main() {
	vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 );
	vec3 up = normalize( mat3( modelViewMatrix ) * vec3( 0.0, 1.0, 0.0 ) ), eye = normalize( ${EYE} ), across = cross( up, eye );
	float seen = length( across );
	across = seen > 0.01 ? across / seen : vec3( 1.0, 0.0, 0.0 );
	float flat_ = abs( dot( across, normalize( mat3( modelViewMatrix ) * vec3( 0.0, 0.0, 1.0 ) ) ) );
	float wide = mix( room.w, room.z, flat_ ), out_ = corner.x * ( wide + ${AIR.toFixed(1)} );
	vOn = vec2( out_, position.y * ${(1 / UNIT).toFixed(4)} ); vRoom = vec4( room.xy, wide, smoothstep( 0.06, 0.22, seen ) );
	mvPosition.xyz += across * out_ * length( mat3( modelViewMatrix ) * vec3( 1.0, 0.0, 0.0 ) ) * ${UNIT.toFixed(5)} + eye * ${nearer.toFixed(2)};
	gl_Position = projectionMatrix * mvPosition;
	#include <fog_vertex>
}`, /* glsl */`#include <fog_pars_fragment>
varying vec2 vOn; varying vec4 vRoom;
${NOISE}
vec4 air( vec2 on, float off, float wide ) {${air}
}
void main() {
	float half_ = ( vRoom.y - vRoom.x ) * 0.5;
	vec2 out_ = abs( vec2( vOn.x, vOn.y - vRoom.x - half_ ) ) - vec2( 0.0, half_ - vRoom.z );
	float off = length( vec2( out_.x, max( out_.y, 0.0 ) ) ) - vRoom.z;
	// (it is gone before the piece ends, and where one looks along the blade)
	gl_FragColor = air( vOn, off, vRoom.z ) * vRoom.w * ( 1.0 - smoothstep( ${(AIR * 0.45).toFixed(2)}, ${AIR.toFixed(1)}, off ) );${DONE}}`, more);

/** (they go up and down in the world, however the blade is held) */
const motesOf = ({ motes: { lasts, rises, blown, large, tall = 1, mote } }: Pick<Look, 'motes'>) => new TemperMaterial(/* glsl */`${HEAD}attribute vec2 corner; attribute float luck; varying vec2 vAt; varying float vAge;
uniform float now;
float lot( float of ) { return fract( sin( of * 91.3458 ) * 47453.5453 ); }
void main() {
	float t = now / ${lasts.toFixed(2)} * ( 0.8 + 0.4 * luck ) + luck * 7.0, round_ = floor( t ), age = fract( t );
	vec3 from = position; // (from the next mote's place at the next time, and so on)
	vec4 there = modelMatrix * vec4( from, 1.0 );
	float turn = 6.2832 * lot( luck + round_ * 0.137 ) + age * 2.0;
	there.y += ${rises.toFixed(3)} * ${rises < 0 ? 'age * age' : 'age'} * ( 0.6 + 0.8 * lot( luck * 3.0 + round_ ) );
	there.xz += ${blown.toFixed(3)} * age * vec2( cos( turn ), sin( turn ) );
	vec4 mvPosition = viewMatrix * there;
	float is = step( 0.35, lot( luck * 5.0 + round_ * 0.71 ) );
	mvPosition.xy += corner * vec2( 1.0, ${tall.toFixed(2)} ) * ${large.toFixed(4)} * is * ( 0.7 + 0.6 * luck );
	vAt = corner; vAge = age;
	gl_Position = projectionMatrix * mvPosition;
	#include <fog_vertex>
}`, /* glsl */`#include <fog_pars_fragment>
varying vec2 vAt; varying float vAge;
${NOISE}
vec4 mote( vec2 at, float age ) {${mote}
}
void main() {
	gl_FragColor = mote( vAt, vAge );${DONE}}`);

/** What a blade with `element` in it is drawn with: one of each for all there are. */
export const temperOf = memoEach((element: Element) => {
  const look = LOOKS[element];
  return { face: faceOf(look), air: airOf(look), motes: motesOf(look) };
});

/** Lightning at its strongest, for as long as it takes to leap from one to another. */
export const LEAPING = airOf(LOOKS.lightning, { more: { surge: { value: 1 } } });

/** Venom at work in somebody: he stands in its reek, and it bubbles up from him. */
const SICK: Look = {
  ...LOOKS.venom,
  air: /* glsl */`
	float fume = rough( vec3( on.x * 0.17, on.y * 0.12 - now * 0.6, now * 0.35 ) );
	float reek = smoothstep( 0.34, 0.7, fume ) * exp( - max( off, 0.0 ) * 0.4 ) * mix( 0.45, 1.0, smoothstep( - 5.0, 0.0, off ) );
	return vec4( vec3( 0.13, 0.7, 0.03 ) * reek * 0.6, 0.62 * reek );`,
  motes: { lasts: 1.3, rises: 0.75, blown: 0.12, large: 0.042, mote: /* glsl */`
	float from = length( at ), skin = smoothstep( 0.5, 0.85, from ) * ( 1.0 - smoothstep( 0.88, 1.0, from ) ), glint = 1.0 - smoothstep( 0.05, 0.3, length( at - vec2( - 0.35, 0.4 ) ) );
	float there = smoothstep( 0.0, 0.1, age ) * ( 1.0 - smoothstep( 0.85, 0.95, age ) ) * step( from, 1.0 );
	return vec4( ( vec3( 0.2, 0.95, 0.06 ) * ( 0.28 + skin ) + glint ) * there, there * ( 0.35 + 0.5 * skin ) );` },
};
export const SICKENING = { air: airOf(SICK, { nearer: 0.45 }), motes: motesOf(SICK) };
