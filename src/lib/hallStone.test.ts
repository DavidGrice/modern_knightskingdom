import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { HallStone, landing, type About } from './hallStone';

const ABOUT: About = { x: 10, z: 13, high: 8, windows: [{ wall: 2, at: 0, foot: 3, head: 7, half: 1 }, { wall: 0, at: 7, foot: 2, head: 6, half: 1 }, { wall: 1, at: -7, foot: 2, head: 6, half: 1 }] };

/** what is left of three's own shader for this kind of material, once it is a stone's */
function compiled(material: HallStone) {
  const { vertexShader, fragmentShader } = THREE.ShaderLib.standard, shader = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader, fragmentShader };
  material.onBeforeCompile(shader as THREE.WebGLProgramParametersWithUniforms);
  return shader;
}
const inOrder = (code: string, lines: readonly string[]) => {
  const at = lines.map((line) => code.indexOf(line));
  expect(at).not.toContain(-1);
  expect(at).toEqual([...at].sort((a, b) => a - b));
};

describe('HallStone', () => {
  it('changes all it means to in the shader of three, and leaves in it what the lamps are in', () => {
    const { vertexShader, fragmentShader } = compiled(new HallStone(ABOUT, [0, -2]));
    inOrder(vertexShader, ['uniform float since;', 'float chanceOf(', 'void main() {', '#include <begin_vertex>', 'vec3 lies = instanceMatrix[ 3 ].xyz;', '#include <project_vertex>']);
    inOrder(fragmentShader, [
      'uniform vec3 panes[ 3 ];', 'vec3 fromWindows(', 'void main() {', '#include <color_fragment>', 'diffuseColor.rgb *= 0.88', '#include <roughnessmap_fragment>', 'roughnessFactor *=',
      '#include <normal_fragment_maps>', 'normal = normalize(', '#include <lights_fragment_begin>', '#include <lights_fragment_end>', 'fromWindows( vInHall, back )', 'vec3 outgoingLight =',
    ]);
  });

  it('shows the outside of the original\'s tile, whose triangles are wound the other way round, and mirrors on flat sides', () => {
    for (const bare of [true, false]) expect(new HallStone(ABOUT, [0, 0], bare)).toMatchObject({ side: THREE.DoubleSide, flatShading: true });
  });

  it('looks for each window in the wall that it is in', () => {
    const { fragmentShader } = compiled(new HallStone(ABOUT, [0, 0]));
    expect(fragmentShader).toContain('if ( way.x < 0.0 ) light += panes[ 1 ] * seen( met.zy, vec4( 7.0000, 2.0000, 6.0000, 1.0000 ), soft );');
    expect(fragmentShader).toContain('if ( way.x > 0.0 ) light += panes[ 2 ] * seen( met.zy, vec4( -7.0000, 2.0000, 6.0000, 1.0000 ), soft );');
    expect(fragmentShader).toContain('light += panes[ 0 ] * seen( met.xy, vec4( 0.0000, 3.0000, 7.0000, 1.0000 ), soft );');
  });

  it('mirrors nothing where no stone lies yet', () => {
    const { fragmentShader } = compiled(new HallStone(ABOUT, [0, 0], true));
    expect(fragmentShader).not.toContain('fromWindows( vInHall, back )');
    expect(fragmentShader).toContain('#include <lights_fragment_end>');
  });

  it('mirrors no window where it hangs on a wall, and asks for none', () => {
    const wall = new HallStone(null, [0, 0]), { fragmentShader, uniforms } = compiled(wall);
    expect(fragmentShader).not.toContain('panes');
    expect(fragmentShader).toContain('void main() {');
    expect(Object.keys(uniforms)).toEqual(['since']);
    expect(wall.customProgramCacheKey()).not.toBe(new HallStone(ABOUT, [0, 0]).customProgramCacheKey());
  });

  it('shines up as it lands, and says to the shader what it does', () => {
    const { vertexShader, fragmentShader } = compiled(new HallStone(null, [0, 0]));
    inOrder(vertexShader, ['varying float vFresh;', 'void main() {', 'vFresh = step( 1.0, way )']);
    inOrder(fragmentShader, ['varying float vFresh;', 'void main() {', '#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vFresh', '#include <lights_fragment_begin>']);
    const [first, last] = landing(0, 5);
    expect(first).toBeGreaterThan(0.2);
    expect(last).toBeGreaterThan(first);
    expect(last).toBeLessThan(3);
    expect(landing(4, 5)[0]).toBeGreaterThan(first);
  });

  it('is a program of its own for every hall, and for a bare bed, but the same for the stones that lie and those that come', () => {
    const [lying, coming, bare, other] = [new HallStone(ABOUT, [0, 0]), new HallStone(ABOUT, [0, 0]), new HallStone(ABOUT, [0, 0], true), new HallStone({ ...ABOUT, high: 9 }, [0, 0])];
    expect(coming.customProgramCacheKey()).toBe(lying.customProgramCacheKey());
    expect(new Set([lying, bare, other].map((it) => it.customProgramCacheKey())).size).toBe(3);
    // ...each with a clock and with light of its own
    expect(compiled(lying).uniforms.since).toBe(lying.since);
    expect(compiled(coming).uniforms.since).not.toBe(lying.since);
    expect(compiled(coming).uniforms.panes.value).toHaveLength(3);
  });
});
