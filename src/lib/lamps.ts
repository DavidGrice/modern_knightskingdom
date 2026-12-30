// The light of fires, torches, crystals and whatever else shines, on all that is near it.
//
// three has lamps of its own for this, but each of them is worked out for every dot of the picture however far off it is, and
// as one is lit or put out every material is made anew, which stops the game for a moment. A castle has dozens of torches. So
// all that shine are written into one small picture here, which every surface looks up: the ground round the camera is laid
// out in squares, and a square knows which lamps reach it. A dot of the picture works out only those, so that a torch costs
// something where its light falls, and nothing elsewhere.
//
// What is done with a lamp's light is three's own: it looks much as if three's PointLight stood there. Who shines, and how, is
// lib/shining.ts's to say, and the shadows come from lib/lampShadows.ts. Whoever wants something to shine uses `Shine`
// (components/world/Shine.tsx).
import * as THREE from 'three';
import { mendShader } from './mendShader';

/** The ground that is lit: so many squares each way, of so many metres, with the camera in the middle. */
const SQUARES = 64, SQUARE = 5;
/** how far from the camera there is light, at the least */
export const LIT_TO = SQUARES * SQUARE / 2 - SQUARE;
/** how many can shine at once (a square's list has six bits for the number of each), and how many of them on one square */
export const MOST_LAMPS = 63, MOST_IN_A_SQUARE = 16;

/** One that shines just now. */
export interface Lamp {
  x: number; y: number; z: number;
  /** metres to where its light ends */
  reach: number;
  /** its light, in candela of red, green and blue */
  light: THREE.Color;
  /** how much of all other light it takes away right where it is, 0 to 1: a dark blade does */
  dark: number;
  /** its row of the shadow map, and how much of its light is kept off where something is in the way, 0 to 1 */
  row: number;
  shade: number;
  /** where it stands and how bright it is when its flame is still, which says whose light a spot gets where there are too many:
   *  if that wavered as the flame does, they would take each other's place all the time */
  steady: { x: number; z: number; bright: number };
}

/* The picture. Its first rows are the lamps', one a column from the second on: where each is and its reach, its light and how
   much shade there is to it, its row of the shadow map and how dark it is. Each dot below is a square of the ground, with the
   numbers of the lamps that reach it, four to each of its colours, and 0 after the last. */
const LAMP_ROWS = 3;
const dots = new Float32Array(4 * SQUARES * (LAMP_ROWS + SQUARES));
/** where the squares begin (x and z), how many there are to a metre, and how many lamps shine */
const ground = new Float32Array(4);

/** Every material gets a copy of what its shaders are given, and the copy of a picture is another picture. These are the same
 *  for all of them. */
class SharedPicture extends THREE.DataTexture {
  override clone(): this { return this; }
}
class SharedDepth extends THREE.DepthTexture {
  override clone(): this { return this; }
}
const picture = new SharedPicture(dots, SQUARES, LAMP_ROWS + SQUARES, THREE.RGBAFormat, THREE.FloatType);

/** One look at the shadow map says how much of a dot's surroundings the lamp sees: the card compares four of the map's own dots
 *  at once. (One dot, until there are shadows: lib/lampShadows.ts.) */
export const shadowDepths = new SharedDepth(1, 1, THREE.UnsignedIntType);
shadowDepths.compareFunction = THREE.LessEqualCompare;
shadowDepths.magFilter = shadowDepths.minFilter = THREE.LinearFilter;
shadowDepths.needsUpdate = true;

/** The six ways a lamp looks as its shadows are drawn, each a square of its row of the map: which way that is, and what is
 *  to the right and up in it. */
export const LOOKS = ([
  [[1, 0, 0], [0, 0, 1], [0, 1, 0]], [[-1, 0, 0], [0, 0, -1], [0, 1, 0]],
  [[0, 1, 0], [1, 0, 0], [0, 0, 1]], [[0, -1, 0], [1, 0, 0], [0, 0, -1]],
  [[0, 0, 1], [-1, 0, 0], [0, 1, 0]], [[0, 0, -1], [1, 0, 0], [0, 1, 0]],
] as const).map((ways) => ways.map((way) => new THREE.Vector3(...way)) as [toward: THREE.Vector3, right: THREE.Vector3, up: THREE.Vector3]);

/** the shadow map: how many lamps have a row of it, and how many dots each of its squares has */
export const SHADOW_ROWS = 8, SHADOW_DOTS = 256;
/** from where on something throws a shadow (metres from the lamp): a flame's own pole and stones are nearer than that */
export const SHADOW_NEAR = 0.12;
/** A square shows a little more than its own sixth, so that what is looked up beside its edge is there. */
export const SHADOW_MARGIN = 1 + 6 / SHADOW_DOTS;

const float = (n: number): string => (Number.isInteger(n) ? n.toFixed(1) : String(n));
const listed = (which: 1 | 2): string => LOOKS.map((ways) => `vec3( ${ways[which].toArray().map(float).join(', ')} )`).join(', ');

mendShader('lights_pars_begin', 'uniform bool receiveShadow;', /* glsl */`uniform bool receiveShadow;
uniform highp sampler2D lampPicture;
uniform highp sampler2DShadow lampShadows;
uniform vec4 lampGround;

const vec3 lampRight[ 6 ] = vec3[ 6 ]( ${listed(1)} );
const vec3 lampUp[ 6 ] = vec3[ 6 ]( ${listed(2)} );

// how much of the light of the lamp in this row of the map comes to a spot that lies so \`far\` from it, looked up a little
// \`aside\` of that, or it would throw a shadow on itself
float lampSeen( const in float row, const in float reach, vec3 far, const in vec3 aside ) {

	far += aside;
	vec3 off = abs( far );
	float ahead = max( off.x, max( off.y, off.z ) );
	int way = ahead == off.x ? ( far.x > 0.0 ? 0 : 1 ) : ahead == off.y ? ( far.y > 0.0 ? 2 : 3 ) : ( far.z > 0.0 ? 4 : 5 );
	vec2 at = 0.5 + vec2( dot( far, lampRight[ way ] ), dot( far, lampUp[ way ] ) ) * ${float(0.5 / SHADOW_MARGIN)} / ahead;
	float depth = ( reach - reach * ${float(SHADOW_NEAR)} / ahead ) / ( reach - ${float(SHADOW_NEAR)} );
	// a flame is no point: the edge of its shadows is soft, and the softer the farther off they fall
	float soft = ${float(1 / SHADOW_DOTS)} * ( 0.9 + 1.4 * ahead / reach );
	const float inside = ${float(1 / SHADOW_DOTS)};
	float seen = 0.0;
	// (Only \`texture\` will do, though the map has no smaller copies to choose from. Asked with \`textureLod\`, Windows writes these
	// loops out in full, all the looks of all the lamps, and is ten seconds about each material.)
	for ( int i = 0; i < 4; i ++ ) {

		vec2 near = i == 0 ? vec2( 0.35, 0.9 ) : i == 1 ? vec2( - 0.9, 0.35 ) : i == 2 ? vec2( - 0.35, - 0.9 ) : vec2( 0.9, - 0.35 );
		vec2 spot = clamp( at + near * soft, inside, 1.0 - inside );
		seen += texture( lampShadows, vec3( ( vec2( float( way ), row ) + spot ) / vec2( 6.0, ${float(SHADOW_ROWS)} ), depth ) );

	}
	return seen * 0.25;

}`);

mendShader('lights_fragment_begin', '#if defined( RE_IndirectDiffuse )', /* glsl */`float lampDark = 1.0;

#if defined( RE_Direct )

	if ( lampGround.w > 0.0 ) {

		vec3 lampSpot = cameraPosition + ( vec4( geometryPosition, 0.0 ) * viewMatrix ).xyz;
		vec2 lampSquare = floor( ( lampSpot.xz - lampGround.xy ) * lampGround.z );

		if ( lampSquare == clamp( lampSquare, 0.0, ${float(SQUARES - 1)} ) ) {

			vec3 lampNormal = inverseTransformDirection( geometryNormal, viewMatrix );
			uvec4 lampsHere = uvec4( texelFetch( lampPicture, ivec2( lampSquare ) + ivec2( 0, ${LAMP_ROWS} ), 0 ) );

			for ( int i = 0; i < ${MOST_IN_A_SQUARE}; i ++ ) {

				int lamp = int( lampsHere.x & 63u );
				if ( lamp == 0 ) break;
				lampsHere.x >>= 6u;
				if ( ( i & 3 ) == 3 ) lampsHere = lampsHere.yzwx;

				vec4 lampAt = texelFetch( lampPicture, ivec2( lamp, 0 ), 0 );
				vec3 lampWay = lampAt.xyz - lampSpot;
				float lampFar = length( lampWay );
				if ( lampFar >= lampAt.w ) continue;

				vec4 lampLight = texelFetch( lampPicture, ivec2( lamp, 1 ), 0 );
				vec4 lampMore = texelFetch( lampPicture, ivec2( lamp, 2 ), 0 );
				// (a fire is no point: right beside it, it is not brighter without end)
				directLight.color = lampLight.rgb * pow2( saturate( 1.0 - pow4( lampFar / lampAt.w ) ) ) / ( pow2( lampFar ) + 0.5 );
				// What is turned away from it, or so far off that it hardly tells, need not ask for shadows. A tree's leaves are
				// cards that stand in each other's way: those near a leaf throw none on it.
				#ifdef LIT_ALL_ROUND
					bool lampTells = true;
					vec3 lampAside = lampWay * min( 0.5, 0.8 / lampFar );
				#else
					bool lampTells = dot( lampWay, lampNormal ) > 0.0;
					vec3 lampAside = lampNormal * ( 0.02 + lampFar * ${float(3 / SHADOW_DOTS)} );
				#endif
				lampTells = lampTells && max( directLight.color.r, max( directLight.color.g, directLight.color.b ) ) > 0.01;
				if ( ! lampTells && lampMore.y == 0.0 ) continue;

				float lampLeft = 1.0;
				if ( lampLight.a > 0.0 && receiveShadow ) lampLeft = mix( 1.0, lampSeen( lampMore.x, lampAt.w, - lampWay, lampAside ), lampLight.a );
				// (as much darker as a lamp would make it lighter there)
				if ( lampMore.y > 0.0 ) lampDark *= 1.0 - lampMore.y * pow2( saturate( 1.0 - lampFar / lampAt.w ) ) * lampLeft;

				directLight.color *= lampLeft;
				#ifdef LIT_ALL_ROUND
					directLight.color *= 0.6;
					directLight.direction = geometryNormal;
				#else
					directLight.direction = ( viewMatrix * vec4( lampWay / max( lampFar, 0.001 ), 0.0 ) ).xyz;
				#endif
				directLight.visible = true;
				RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );

			}

		}

	}

	reflectedLight.directDiffuse *= lampDark;
	reflectedLight.directSpecular *= lampDark;

#endif

#if defined( RE_IndirectDiffuse )`);

mendShader('lights_fragment_end', '#if defined( RE_IndirectDiffuse )', /* glsl */`#if defined( RE_IndirectDiffuse )

	irradiance *= lampDark;

#endif

#if defined( RE_IndirectSpecular )

	radiance *= lampDark;

#endif

#if defined( RE_IndirectDiffuse )`);

/** all of three's materials that light falls on (its standard one goes by the name of `physical`) */
for (const { uniforms } of [THREE.ShaderLib.lambert, THREE.ShaderLib.phong, THREE.ShaderLib.toon, THREE.ShaderLib.standard, THREE.ShaderLib.physical]) {
  Object.assign(uniforms, { lampPicture: { value: picture }, lampShadows: { value: shadowDepths }, lampGround: { value: ground } });
}

/** how many of the lamps a square has so far, which, and how much each of them does for it, from the most to the least */
const taken = new Uint8Array(SQUARES * SQUARES), who = new Uint8Array(SQUARES * SQUARES * MOST_IN_A_SQUARE), does = new Float32Array(who.length);

/** About how much a lamp does for a square whose middle lies so far from it, which it still reaches a corner of. (A darkness
 *  goes before any light. And no two are ever quite the same, or two torches of one row would take turns.) */
const doesFor = ({ reach, dark, steady: { x, z, bright } }: Lamp, far: number): number => (
  (dark ? 1e6 : bright) * (1 - (far / (reach + SQUARE)) ** 2) / (far * far + SQUARE) * (1 + 0.001 * Math.sin(13 * x + 78 * z))
);

/** Has `lamps` shine on whatever is drawn from now on. `eye` is where the camera is. Where more than `mostInASquare` reach a
 *  square of the ground, it gets those that do the most for it, which is the same from wherever one looks: walking about, one
 *  sees none of them come or go. */
export function layLamps(lamps: readonly Lamp[], eye: Readonly<THREE.Vector3Like>, mostInASquare = MOST_IN_A_SQUARE): void {
  const west = (Math.floor(eye.x / SQUARE) - SQUARES / 2) * SQUARE, north = (Math.floor(eye.z / SQUARE) - SQUARES / 2) * SQUARE;
  const many = Math.min(lamps.length, MOST_LAMPS);
  dots.fill(0);
  taken.fill(0);
  for (let i = 0; i < many; i++) {
    const { x, y, z, reach, light: { r, g, b }, dark, row, shade, steady } = lamps[i], column = 4 * (i + 1);
    dots.set([x, y, z, reach], column);
    dots.set([r, g, b, shade], column + 4 * SQUARES);
    dots.set([row, dark, 0, 0], column + 8 * SQUARES);
    const along = (from: number) => [Math.max(0, Math.floor((from - reach) / SQUARE)), Math.min(SQUARES - 1, Math.floor((from + reach) / SQUARE))];
    const east = steady.x - west, south = steady.z - north, [x0, x1] = along(east), [z0, z1] = along(south);
    for (let v = z0; v <= z1; v++) {
      for (let u = x0; u <= x1; u++) {
        const dx = east - Math.min(Math.max(east, u * SQUARE), (u + 1) * SQUARE), dz = south - Math.min(Math.max(south, v * SQUARE), (v + 1) * SQUARE);
        if (dx * dx + dz * dz >= reach * reach) continue;
        const much = doesFor(lamps[i], Math.hypot(east - (u + 0.5) * SQUARE, south - (v + 0.5) * SQUARE)), square = v * SQUARES + u, first = square * MOST_IN_A_SQUARE;
        let place = first + taken[square];
        if (taken[square] < mostInASquare) taken[square]++;
        else if (does[--place] >= much) continue;
        for (; place > first && does[place - 1] < much; place--) { does[place] = does[place - 1]; who[place] = who[place - 1]; }
        does[place] = much;
        who[place] = i + 1;
      }
    }
  }
  for (let square = 0; square < taken.length; square++) {
    for (let k = 0; k < taken[square]; k++) dots[4 * (square + LAMP_ROWS * SQUARES) + (k >> 2)] += who[square * MOST_IN_A_SQUARE + k] * 64 ** (k & 3);
  }
  ground.set([west, north, 1 / SQUARE, many]);
  if (many) picture.needsUpdate = true;
}

/** ...and none, on what is drawn elsewhere: a portrait, a piece before it is set down. */
export function putOutLamps(): void {
  ground[3] = 0;
}

/** Which lamps light the ground at a spot, by where they are in the list that was laid. */
export function lampsAt(x: number, z: number): number[] {
  const [west, north, , many] = ground, u = Math.floor((x - west) / SQUARE), v = Math.floor((z - north) / SQUARE);
  if (!many || u < 0 || v < 0 || u >= SQUARES || v >= SQUARES) return [];
  const square = 4 * (v * SQUARES + u + LAMP_ROWS * SQUARES), found: number[] = [];
  for (let i = 0; i < MOST_IN_A_SQUARE; i++) {
    const lamp = (dots[square + (i >> 2)] >> (6 * (i & 3))) & 63;
    if (!lamp) break;
    found.push(lamp - 1);
  }
  return found;
}
