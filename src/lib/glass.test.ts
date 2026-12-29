import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { castAndCatchShadows } from './shadows';
import { GlassMaterial, glassOf, isGlass } from './glass';
import { fold } from './fold';
import { painted } from './paint';
import { PolishedMaterial } from './polish';

/** what is left of three's own shader for this kind of material, once it is glass's */
function compiled(material: GlassMaterial) {
  const shader = { uniforms: {} as Record<string, THREE.IUniform>, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
  material.onBeforeCompile(shader);
  return shader;
}
const plain = (more: THREE.MeshStandardMaterialParameters & { name?: string } = {}) => new THREE.MeshStandardMaterial({ name: 'glit102_s50t0', color: '#f00000', roughness: 0.45, ...more });
/** What the shader makes of light that a pane sends out, `rgb`, where it draws light: how much of it is added, and how much of
 *  what is behind the pane comes through. Its own lines, worked out here. (Their few words mean the same in both languages.) */
function thinned(share: number, ...[r, g, b]: number[]): { own: number; through: number } {
  const { fragmentShader } = compiled(glassOf(plain()));
  const [, lines, own, through] = /\tfloat share = gl_FragColor\.a;\n\tif \( linearToOutputTexel\( vec4\( 0\.5 \) \)\.r > 0\.6 \) \{\n\t\tgl_FragColor\.rgb \*= share;\n\t\} else \{\n((?:\t\tfloat .*\n)+)\t\tgl_FragColor = vec4\( gl_FragColor\.rgb \* (.+), 1\.0 - (.+) \);\n\t\}\n/.exec(fragmentShader)!;
  return new Function('share', 'gl_FragColor', 'pow', 'min', 'max', `${lines.replaceAll('float ', 'const ')} return { own: ${own}, through: ${through} };`)(share, { r, g, b }, Math.pow, Math.min, Math.max);
}
const ruby = () => glassOf(plain(), { tint: 'a0a0a0', cut: true });

describe('GlassMaterial', () => {
  it('lets most of what is behind it through, whatever is drawn after it, and shows one side of it at a time', () => {
    const pane = glassOf(plain({ side: THREE.FrontSide }));
    expect(pane).toMatchObject({ name: 'glit102_s50t0', roughness: 0.45, transparent: true, opacity: 0.38, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
    expect(pane.color.getHexString()).toBe('f00000');
    const { fragmentShader, uniforms } = compiled(pane), [start, thrownAway, coloured] = ['void main() {', 'if ( gl_FrontFacing ) discard;', '#include <map_fragment>'].map((line) => fragmentShader.indexOf(line));
    expect([start > -1, thrownAway > start, coloured > thrownAway]).toEqual([true, true, true]);
    expect(uniforms).toEqual({});
  });

  it('hides three eighths of what is behind it on a screen, where the game draws light first as well', () => {
    // a shaded and a white pane, a ruby, and the window that says how thin it is by itself; as numbers of a screen
    for (const [share, ...pane] of [[0.38, 0.4, 0.4, 0.4], [0.38, 1, 1, 1], [0.38, 0.9, 0.05, 0.05], [0.749, 0.7, 0.6, 0.6]]) {
      const light = pane.map((number) => number ** 1.5), { own, through } = thinned(share, ...light), least = Math.min(...pane);
      const seen = (behind: number) => (Math.min(...light) * own + through * behind ** 1.5) ** (1 / 1.5);
      expect([seen(0), seen(0.5)]).toEqual([expect.closeTo(share * least, 6), expect.closeTo(share * least + (1 - share) * 0.5, 6)]);
    }
    // black glass only takes light away, and a pane in glaring light lets all through, and no more
    expect(thinned(0.38, 0, 0, 0).through).toBeCloseTo(0.62 ** 1.5, 6);
    expect(thinned(0.38, 9, 9, 9).through).toBe(1);
  });

  it('is gone in the haze where all else is, and is thinned only once', () => {
    const { fragmentShader } = compiled(glassOf(plain()));
    // (so much haze as it hides of what is behind it, which is all haze as well: together that is the haze)
    const order = ['#include <colorspace_fragment>', '} else {\n\t\tfloat least', 'mix( gl_FragColor.rgb, fogColor * gl_FragColor.a, fogFactor )', '#include <dithering_fragment>'].map((line) => fragmentShader.indexOf(line));
    expect(order).not.toContain(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    for (const chunk of ['fog_fragment', 'premultiplied_alpha_fragment']) expect(fragmentShader).not.toContain(`#include <${chunk}>`);
  });

  it('is as thin as its file says if that says so, and keeps what is printed on it', () => {
    const map = new THREE.Texture(), window = glassOf(plain({ map, transparent: true, opacity: 0.749, vertexColors: true }));
    expect(window).toMatchObject({ map, opacity: 0.749, vertexColors: true });
  });

  it('mirrors on top of its colour what the metals mirror, if it is a jewel', () => {
    const jewel = ruby(), { fragmentShader, uniforms } = compiled(jewel), metal = { uniforms: {} as Record<string, THREE.IUniform>, fragmentShader: '' };
    new PolishedMaterial().onBeforeCompile(metal);
    expect(uniforms.surroundings).toBe(metal.uniforms.surroundings);
    expect((uniforms.sparkle.value as THREE.Color).getHexString()).toBe('a0a0a0');
    const order = [
      'uniform vec3 sparkle;', 'uniform sampler2D surroundings;', 'if ( gl_FrontFacing ) discard;', '#include <normal_fragment_maps>', 'streak = texture2D( surroundings', 'pow( sparkle', '#include <lights_physical_fragment>',
    ].map((line) => fragmentShader.indexOf(line));
    expect(order).not.toContain(-1);
    expect(order.slice(2)).toEqual(order.slice(2).sort((a, b) => a - b));
    expect(jewel.flatShading).toBe(true);
    expect(glassOf(plain(), { tint: 'a0a0a0', cut: false }).flatShading).toBe(false);
  });

  it('is one program for panes and one for jewels, and a copy of either is the same', () => {
    const jewel = ruby(), copy = jewel.clone();
    expect(isGlass(copy)).toBe(true);
    expect([copy.isJewel, copy.flatShading, copy.opacity, copy.sparkle.getHexString()]).toEqual([true, true, 0.38, 'a0a0a0']);
    expect(copy.customProgramCacheKey()).toBe(jewel.customProgramCacheKey());
    expect(glassOf(plain()).customProgramCacheKey()).not.toBe(jewel.customProgramCacheKey());
  });
});

describe('a thing made partly of glass', () => {
  const pane = () => glassOf(plain({ color: '#d0d0d0' })), box = new THREE.BoxGeometry();
  const window = () => new THREE.Group().add(new THREE.Mesh(box, plain({ color: '#ffff00' })), new THREE.Mesh(box, pane()));
  const worn = (thing: THREE.Object3D) => thing.children.map((mesh) => (mesh as THREE.Mesh).material as THREE.MeshStandardMaterial);

  it('is painted but for its panes, and a jewel as a whole', () => {
    expect(worn(painted(window(), new THREE.Color('#0000ff'))).map(({ color }) => color.getHexString())).toEqual(['0000ff', 'd0d0d0']);
    const [sapphire] = worn(painted(new THREE.Group().add(new THREE.Mesh(box, ruby())), new THREE.Color('#0000ff')));
    expect([sapphire.color.getHexString(), (sapphire as GlassMaterial).isJewel]).toEqual(['0000ff', true]);
  });

  it('keeps its panes in a mesh of their own when all that is solid becomes one', () => {
    const folded = fold(window().add(...window().children)), kinds = worn(folded).map(isGlass);
    expect(kinds.filter((is) => !is)).toHaveLength(1);
    expect(kinds.filter((is) => is)).toHaveLength(2);
  });

  it('casts a shadow with what is solid, thick or a jewel, and none with a thin pane, whatever its colour', () => {
    const casts = (material: THREE.Material) => {
      const mesh = new THREE.Mesh(box, material);
      castAndCatchShadows(mesh);
      return [mesh.castShadow, mesh.receiveShadow];
    };
    expect([plain(), glassOf(plain({ transparent: true, opacity: 0.749 })), ruby(), pane(), glassOf(plain())].map(casts)).toEqual([[true, true], [true, true], [true, true], [false, true], [false, true]]);
  });
});
