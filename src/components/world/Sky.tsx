'use client';
// CLN-24 · the skybox and its star dome, moved out of Terrain.tsx. Unlike the rest of that file this is not
// home-only: GameWorld mounts it everywhere and picks the variant from the destination.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { SKIES, type SkyId } from '@/game/data/skies';
import { WORLD_HALF } from '@/game/data/world';
import { airAt, airHere } from '@/game/air';
import type { Air } from '@/game/data/airs';
import { skyLight, worldEnv, type RGB } from '@/game/env';
import { plainLevel } from '@/game/ground';
import { playerState } from '@/game/playerState';
import { useGameStore } from '@/game/store/gameStore';

/** The sky is behind everything, however far off that is: drawn at the very back, and never in the way. (It was as far off
 *  as its box is large, 260 m, and hid whatever lies beyond: the mountains round the other worlds ended there, cut off.) */
export function atTheBack(shader: { vertexShader: string }): void {
  shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n\tgl_Position.z = gl_Position.w;');
}
/** nor does it fade into the haze as the land does. (`toneMapped`: where the world is drawn straight to the screen, three
 *  leaves the haze's colour as it is, and so the sky's must be left as well for one to go into the other. Drawn through the
 *  passes of PostProcessing.tsx, both are mapped, with all the rest.) */
const BEHIND = { depthWrite: false, fog: false, toneMapped: false, onBeforeCompile: atTheBack } as const;

/** the colour of each sky just over its painted hills, in full daylight */
export const HORIZON: Record<SkyId, THREE.Color> = {
  grass: new THREE.Color(SKIES.grass.horizon), mountains: new THREE.Color(SKIES.mountains.horizon),
};

/** the colour of the haze, in the air where the player is and in the light there is: that of the sky just over its painted hills */
export function hazeIn(air: Readonly<Air>, light: Readonly<RGB>, into: THREE.Color): THREE.Color {
  const [r, g, b] = air.wash;
  return into.copy(HORIZON.grass).lerp(HORIZON.mountains, air.mountains).lerp(washing.setRGB(r, g, b), air.washed).multiply(washing.setRGB(...light));
}
const washing = new THREE.Color();

/** What the haze hides of the land that is painted on the sky, for it is farther off than any real land:
 *  - in rain and mist (`veil`, 0 to 1) all of it: up to its peaks (`veilPeaks`) there is nothing but the haze's own colour
 *    then, and that thins out above them;
 *  - over a real plain that goes on to the horizon (`plain`, 0 or 1), whatever lies below that (`horizon`, both as heights on
 *    the picture): one saw it from a hill, past where the plain is lost in the haze, bright green and with a hard edge. The
 *    painted hills come out of the haze as far over the horizon as one looks down to where the plain is lost in it (`deep`,
 *    metres for one ahead): from a mountain up to their shoulders, and from the ground no less than `LEAST`, or the plain's
 *    last metres were a pale line between its green and theirs.
 *  And the picture is steeped in the colour that the air has here (`wash`, by as much as `washed`; data/airs.ts). */
const LEAST = 0.03;
/** (one for all that is painted: the air is the same) */
const steeped = { wash: { value: new THREE.Color() }, washed: { value: 0 }, haze: { value: new THREE.Color() } };
export interface Foot { [name: string]: THREE.IUniform }
export const footOf = (): Foot => ({ veil: { value: 0 }, veilPeaks: { value: 0 }, plain: { value: 0 }, deep: { value: 0 }, horizon: { value: 0 }, ...steeped });
type Shader = { vertexShader: string; fragmentShader: string; uniforms: Record<string, THREE.IUniform> };
const STEEP = '\tdiffuseColor.rgb = mix(diffuseColor.rgb, wash * diffuse, washed);';
/** for the picture over one's head, which no haze reaches */
export function overhead(shader: Shader): void {
  atTheBack(shader);
  Object.assign(shader.uniforms, { wash: steeped.wash, washed: steeped.washed });
  shader.fragmentShader = `uniform vec3 wash;\nuniform float washed;\n${shader.fragmentShader}`.replace('#include <map_fragment>', `#include <map_fragment>\n${STEEP}`);
}
/** ...and for those on its four sides */
export const veiled = (foot: Foot) => function veil(shader: Shader): void {
  atTheBack(shader);
  Object.assign(shader.uniforms, foot);
  shader.fragmentShader = `uniform float veil, veilPeaks, plain, deep, horizon, washed;\nuniform vec3 haze, wash;\n${shader.fragmentShader}`
    .replace('#include <map_fragment>', `#include <map_fragment>
\tfloat aside = vMapUv.x * 2.0 - 1.0;
\tfloat up = (vMapUv.y - horizon) * 2.0 / sqrt(1.0 + aside * aside);
\tfloat hidden = max(veil * (1.0 - smoothstep(veilPeaks, veilPeaks + 0.3, vMapUv.y)), plain * (1.0 - smoothstep(0.0, deep, up)));
${STEEP}
\tdiffuseColor.rgb = mix(diffuseColor.rgb, haze, hidden);`);
};

/** how high over the horizon the painted hills of a sky reach (the sine of the angle; the eye is at the horizon's height, and half the box
 *  away from the middle of a side) */
const hillsOf = ({ horizonV, peaksV }: (typeof SKIES)[SkyId]): number => Math.sin(Math.atan((peaksV - horizonV) / 0.5));
const LOW = hillsOf(SKIES.grass), HIGHER = hillsOf(SKIES.mountains), TOP = 0.98;

/** Star dome, fading in at night (hidden by rain clouds, and by Cedric's storm), none of its stars before the sky's painted hills: they lie
 *  in it from the lowest up, and where the high mountains come up the lowest are left out. */
function Stars() {
  const points = useRef<THREE.Points>(null);
  const mat = useRef<THREE.PointsMaterial>(null);
  const { camera } = useThree();
  const positions = useMemo(() => {
    const n = Math.round(456 * (TOP - LOW)), heights = Array.from({ length: n }, () => LOW + Math.random() * (TOP - LOW)).sort((a, b) => a - b);
    const arr = new Float32Array(n * 3);
    const r = WORLD_HALF * 1.2;
    heights.forEach((up, i) => {
      const az = Math.random() * Math.PI * 2, el = Math.asin(up);
      arr[i * 3] = Math.cos(az) * Math.cos(el) * r;
      arr[i * 3 + 1] = Math.sin(el) * r;
      arr[i * 3 + 2] = Math.sin(az) * Math.cos(el) * r;
    });
    return arr;
  }, []);
  useFrame(() => {
    const { mountains, storm } = airHere(useGameStore.getState().destination);
    if (mat.current) mat.current.opacity = Math.max(0, worldEnv.night - 0.35) * 1.4 * (1 - worldEnv.rain) * (1 - storm);
    const dome = points.current;
    if (!dome) return;
    dome.position.copy(camera.position);
    const lowest = (LOW + (HIGHER - LOW) * mountains) * WORLD_HALF * 1.2 - 1e-3;
    let first = 0;
    while (first < positions.length / 3 && positions[first * 3 + 1] < lowest) first++;
    dome.geometry.setDrawRange(first, positions.length / 3 - first);
  });
  return (
    // (before whatever else is see-through: the smoke of a fire is this side of them)
    <points ref={points} frustumCulled={false} renderOrder={-1}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial ref={mat} color="#eef2ff" size={0.55} transparent opacity={0} sizeAttenuation={false} {...BEHIND} />
    </points>
  );
}

const SIZE = WORLD_HALF * 2.6;
/** One of the original game's two painted skies, round the player. That with the mountains lies over the other (`over`), as thickly as its
 *  share of the air is (data/airs.ts). */
function Painted({ variant, over = false }: { variant: SkyId; over?: boolean }) {
  const meshRef = useRef<THREE.Mesh>(null);
  const { camera } = useThree();
  const { horizonV, peaksV } = SKIES[variant];
  const textures = useMemo(() => {
    const loader = new THREE.TextureLoader();
    const load = (n: string) => {
      const t = loader.load(`/assets/sky/${variant}/${n}.png`);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    // box faces order: +x -x +y -y +z -z
    return {
      px: load('right'), nx: load('left'), py: load('top'),
      pz: load('front'), nz: load('back'),
    };
  }, [variant]);
  // CLN-24 · loaded by hand, so released by hand: the faces reach the materials as `map` props, which
  // react-three-fiber never disposes. Every flip between a grass and a mountain destination used to leave the previous
  // five on the GPU until the garbage collector happened to find them.
  useEffect(() => () => { for (const t of Object.values(textures)) t.dispose(); }, [textures]);
  const [foot, side, top] = useMemo(() => {
    const own = footOf();
    return [own, { ...BEHIND, transparent: over, onBeforeCompile: veiled(own) }, { ...BEHIND, transparent: over, onBeforeCompile: overhead }];
  }, [over]);

  useFrame(({ scene }) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const { mountains } = airHere(useGameStore.getState().destination), share = over ? mountains : 1;
    // (nobody sees the one under the other, once that is there wholly)
    mesh.visible = over ? share > 0 : mountains < 1;
    if (!mesh.visible) return;
    // re-center on the camera's x/z each frame so the sky reads as infinitely
    // far away wherever the player wanders — including out at a template
    // world, far outside the home map this box was originally sized for
    mesh.position.x = camera.position.x;
    mesh.position.z = camera.position.z;
    // K60 · and on the camera's HEIGHT, offset so the painted horizon lands
    // on the viewer's eye. The box used to sit at a fixed y = size/2 - 40,
    // which put that line ~80m above the player: the bake's mountains reared
    // up over the whole sky instead of standing off at the world's edge.
    mesh.position.y = camera.position.y + SIZE * (0.5 - horizonV);
    const light = skyLight();
    for (const m of mesh.material as THREE.MeshBasicMaterial[]) { m.color.setRGB(...light); m.opacity = share; }
    foot.veil.value = 1 - (1 - worldEnv.rain) * (1 - worldEnv.mist);
    foot.veilPeaks.value = peaksV;
    const plain = plainLevel(), far = (scene.fog as THREE.Fog | null)?.far ?? Infinity;
    foot.plain.value = plain === null ? 0 : 1;
    foot.deep.value = Math.max(LEAST, (camera.position.y - (plain ?? 0)) / far);
    foot.horizon.value = horizonV;
  });

  return (
    // (drawn when all that is solid has been: most of it is behind that, and costs nothing then. And the one over the other before the stars)
    <mesh ref={meshRef} position={[0, SIZE * (0.5 - horizonV), 0]} renderOrder={over ? -2 : 1}>
      <boxGeometry args={[SIZE, SIZE, SIZE]} />
      <meshBasicMaterial attach="material-0" map={textures.px} side={THREE.BackSide} {...side} />
      <meshBasicMaterial attach="material-1" map={textures.nx} side={THREE.BackSide} {...side} />
      <meshBasicMaterial attach="material-2" map={textures.py} side={THREE.BackSide} {...top} />
      <meshBasicMaterial attach="material-3" color="#3d6b2f" side={THREE.BackSide} {...BEHIND} transparent={over} />
      <meshBasicMaterial attach="material-4" map={textures.pz} side={THREE.BackSide} {...side} />
      <meshBasicMaterial attach="material-5" map={textures.nz} side={THREE.BackSide} {...side} />
    </mesh>
  );
}

/** the mountains' pictures are fetched when the player is so near a place that has them (metres), a good while before they are to be seen */
const FETCHED = 700;
/** The sky over the player: the original game's painted ones, in the light of the hour and the air of the place. */
export function GameSky() {
  const [hasMountains, fetchThem] = useState(false);
  useFrame(() => {
    const { destination } = useGameStore.getState(), air = airHere(destination), light = skyLight();
    steeped.wash.value.setRGB(air.wash[0], air.wash[1], air.wash[2]);
    steeped.washed.value = air.washed;
    hazeIn(air, light, steeped.haze.value);
    if (!hasMountains && airAt(destination, playerState.x, playerState.z, FETCHED).mountains > 0) fetchThem(true);
  });
  return (
    <>
      <Painted variant="grass" />
      {hasMountains && <Painted variant="mountains" over />}
      <Stars />
    </>
  );
}
