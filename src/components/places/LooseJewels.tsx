'use client';
// The jewels that have come loose in the Jewel Deeps (game/deeps/loose.ts), each on the rubble it broke out of, and the glint
// by which one finds it: a star of four points, which flashes up every few seconds in the jewel's own colour, and what is round it
// with it.
import { Suspense, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { OF_STONE, STONES } from '@/game/crafting/jewels';
import { drawnAt } from '@/game/data/modelSizes';
import { GLINTS } from '@/game/data/lights';
import { looseToday, rubbleAt } from '@/game/deeps/loose';
import { PLATE } from '@/game/deeps/plan';
import { useGameStore } from '@/game/store/gameStore';
import { DIMMED_BY_HAZE } from '@/lib/flames';
import { UNIT } from '@/lib/scale';
import Brickwork from '../world/Brickwork';
import { InstancedProp, type InstancedNode } from '../world/InstancedProps';
import Shine from '../world/Shine';
import { useWorldFrame } from '../world/useWorldFrame';
import { CRYSTAL } from './Crystals';

const GEM = drawnAt('castle_accessories/00_l3015300', UNIT);
/** so many times as large as those that have been cut and sorted, and how it lies: on its side, a little sunk into the rubble */
const LARGE = 1.8, TIPPED = 1.9;
/** a model is tipped about its foot: so far to a side of that its middle comes to be, which is to lie over the rubble (metres) */
const ASIDE = Math.sin(TIPPED) * GEM.size[1] * LARGE / 2;

/** how large a glint is from tip to tip (metres), seconds from one flash to the next, and how much later each jewel has its own */
const TIP_TO_TIP = 1.5, EVERY = 2.8, LATER = 0.77;
/** Light and nothing else: it turns to whoever looks, and is drawn a little nearer to them than the jewel, which would hide it. */
const GLINT = new THREE.ShaderMaterial({
  uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { t: { value: 0 } }]), fog: true, toneMapped: false,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: /* glsl */`attribute vec2 corner; attribute vec3 tint; attribute float late; uniform float t; varying vec2 at; varying vec3 shine;
#include <fog_pars_vertex>
void main() {
	float flash = pow( max( 0.0, sin( ( t + late ) * ${(2 * Math.PI / EVERY).toFixed(4)} ) ), 8.0 );
	at = corner; shine = mix( tint, vec3( 1.0 ), 0.45 ) * ( 0.22 + 0.9 * flash );
	vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 );
	mvPosition.xy += corner * ${(TIP_TO_TIP / 2).toFixed(2)} * ( 0.55 + 0.45 * flash );
	mvPosition.xyz -= normalize( mvPosition.xyz ) * 0.4;
	gl_Position = projectionMatrix * mvPosition;
	#include <fog_vertex>
}`,
  fragmentShader: /* glsl */`varying vec2 at; varying vec3 shine;
#include <fog_pars_fragment>
void main() {
	vec2 a = sqrt( abs( at ) );
	float star = clamp( 1.0 - a.x - a.y, 0.0, 1.0 ), halo = max( 0.0, 1.0 - dot( at, at ) );
	gl_FragColor = vec4( shine * ( star * star * 5.0 + 0.16 * halo * halo * halo ), 1.0 );
	#include <colorspace_fragment>
	${DIMMED_BY_HAZE}
}`,
});
/** how much of it there is just now for the jewel that has its flash as the `nth` of them: as the shader has it */
const flash = (nth: number): number => 0.25 + 0.75 * Math.max(0, Math.sin((GLINT.uniforms.t.value + nth * LATER) * 2 * Math.PI / EVERY)) ** 8;
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]] as const;

type Loose = ReturnType<typeof looseToday>;

function Glints({ of }: { of: Loose }) {
  const stars = useMemo(() => {
    const each = (size: number, tell: (one: Loose[number], corner: readonly [number, number], i: number) => readonly number[]) => (
      new THREE.Float32BufferAttribute(of.flatMap((one, i) => CORNERS.flatMap((corner) => tell(one, corner, i))), size)
    );
    return new THREE.BufferGeometry()
      .setAttribute('position', each(3, ({ x, y, z }) => [x, y + GEM.size[1] * LARGE * 0.6, z]))
      .setAttribute('corner', each(2, (_, corner) => corner))
      .setAttribute('tint', each(3, ({ stone }) => new THREE.Color(OF_STONE[stone].colour).toArray()))
      .setAttribute('late', each(1, (_, __, i) => [i * LATER]));
  }, [of]);
  useEffect(() => () => stars.dispose(), [stars]);
  useWorldFrame((_, dt) => { GLINT.uniforms.t.value += dt; });
  return <mesh geometry={stars} material={GLINT} frustumCulled={false} />; // (it reaches out farther than its corners say)
}

export default function LooseJewels() {
  const places = useGameStore((s) => s.places), today = useGameStore((s) => s.dayCount), loose = looseToday(places, today);
  const gems = useMemo(() => loose.map(({ stone, x, y, z }): InstancedNode => {
    const yaw = STONES.indexOf(stone) * 1.7;
    return { x: x + Math.cos(yaw) * ASIDE, y: y + PLATE + GEM.size[1] * LARGE * 0.45, z: z - Math.sin(yaw) * ASIDE, yaw, tip: TIPPED, scale: LARGE, color: OF_STONE[stone].colour };
  }), [loose]);
  const rubble = useMemo(() => loose.flatMap(rubbleAt), [loose]);
  return (
    <>
      <Brickwork of={rubble} />
      <Suspense fallback={null}><InstancedProp url={GEM.model} look={CRYSTAL} nodes={gems} /></Suspense>
      <Glints of={loose} />
      {loose.map(({ stone, x, y, z }, i) => <Shine key={stone} light={GLINTS[stone]} position={[x, y + 0.8, z]} share={() => flash(i)} />)}
    </>
  );
}
