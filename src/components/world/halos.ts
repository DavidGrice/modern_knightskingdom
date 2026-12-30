// The glow of the air round whatever shines: soft, and turned to whoever looks. It is there in the dark, more of it in the
// mist, and next to none on a clear day.
import * as THREE from 'three';
import type { Shining } from '@/lib/shining';

/** how many are drawn at the most: the nearest */
const MOST = 96;

const VERTEX = /* glsl */`
attribute vec4 at;
attribute vec3 glow;
varying vec2 vOff;
varying vec3 vGlow;
void main() {
	vOff = position.xy;
	vGlow = glow;
	vec4 middle = viewMatrix * vec4( at.xyz, 1.0 );
	// It is drawn nearer than it is, and as much smaller, or the wall that a torch hangs on would cut it in half: but not by so
	// much that it would come through a wall that the torch stands behind.
	float far = length( middle.xyz ), nearer = max( 0.15, 1.0 - min( 0.35 * at.w, 0.65 ) / far );
	middle.xyz *= nearer;
	middle.xy += position.xy * at.w * nearer;
	gl_Position = projectionMatrix * middle;
}`;
const FRAGMENT = /* glsl */`
varying vec2 vOff;
varying vec3 vGlow;
#include <common>
void main() {
	float off = length( vOff );
	if ( off >= 1.0 ) discard;
	float much = pow2( 1.0 - off ) * ( 0.35 + 0.65 * pow2( 1.0 - off ) );
	vec3 lit = vGlow * much;
	// (A slow slope of so little light would show the steps of the screen, so half a step is added here and taken away there.
	// Those are the smaller the darker it is: about as the root of the light.)
	gl_FragColor = vec4( max( lit + ( rand( gl_FragCoord.xy ) - 0.5 ) / 127.0 * sqrt( lit ), 0.0 ), 1.0 );
	#include <colorspace_fragment>
}`;

export class Halos {
  private readonly at = new THREE.InstancedBufferAttribute(new Float32Array(4 * MOST), 4).setUsage(THREE.DynamicDrawUsage);
  private readonly glow = new THREE.InstancedBufferAttribute(new Float32Array(3 * MOST), 3).setUsage(THREE.DynamicDrawUsage);
  private readonly shape = new THREE.InstancedBufferGeometry();
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;

  constructor() {
    const { shape } = this, flat = new THREE.PlaneGeometry(2, 2);
    shape.setIndex(flat.index).setAttribute('position', flat.attributes.position).setAttribute('at', this.at).setAttribute('glow', this.glow);
    shape.instanceCount = 0;
    this.mesh = new THREE.Mesh(shape, new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    }));
    this.mesh.name = 'halos';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.raycast = () => {};
  }

  /** `dark`: how dark it is, and `mist` how thick that is, 0 to 1 */
  lay(shining: Shining, haze: THREE.Fog | null, dark: number, mist: number): void {
    const { at, glow, shape } = this, tint = new THREE.Color();
    let many = 0;
    for (const lit of shining.lit) {
      const { shiner: { light: { colour, bright, halo = 0 } }, x, y, z, far, up, now } = lit;
      const much = Math.min(1.5, Math.sqrt(bright * now / 14)) * up * (0.03 + 0.17 * dark + 0.25 * mist) * (haze ? 1 - THREE.MathUtils.smoothstep(far, haze.near, haze.far) : 1);
      if (!halo || much < 0.004) continue;
      at.setXYZW(many, x, y, z, halo * (1 + 0.8 * mist));
      tint.set(colour).multiplyScalar(much).toArray(glow.array, 3 * many);
      if (++many === MOST) break;
    }
    shape.instanceCount = many;
    this.mesh.visible = many > 0;
    at.needsUpdate = glow.needsUpdate = true;
  }

  dispose(): void {
    this.shape.dispose();
    this.mesh.material.dispose();
  }
}
