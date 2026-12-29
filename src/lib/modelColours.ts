// What the original does with the colours of a model that our files of it do not say, or have wrong.
//
// It prints a picture on a part in the colour that the part has there: a chest's pale grey dims the mail that is printed on
// it. The converter that made our files left that colour out, and wrote down white. Some parts have no colour of their own:
// polished metal mirrors what is round about, in gold or in silver (lib/polish.ts), and that it left out altogether. Of glass
// and jewels it kept the colour, but not that one sees through them (lib/glass.ts). A few colours it looked up in the wrong
// place. And a few facets were forgotten by the original itself, and stand out from the hills and the horses they are on.
// Which parts and which colours, tools/model-parts.py found in the original's own models: it says what the table holds.
import * as THREE from 'three';
import { coloursOf, takeOut, type Run } from './corners';
import { glassOf, type Jewel } from './glass';
import { materialsOf } from './meshesOf';
import { PolishedMaterial } from './polish';

interface Colours {
  own?: Readonly<Record<number, readonly [material: string, hex: string]>>;
  under?: Readonly<Record<string, { readonly parts?: readonly Run[]; readonly runs?: readonly Run[] }>>;
  metal?: Readonly<Record<string, { readonly parts?: readonly number[]; readonly runs?: readonly Run[] }>>;
  glass?: Readonly<Record<number, string>>;
  gems?: readonly (Jewel & { readonly parts?: readonly number[]; readonly meshes?: readonly number[] })[];
  bare?: readonly {
    readonly mesh?: number; readonly runs?: readonly Run[]; readonly like: number; readonly uv?: readonly number[];
    readonly names?: readonly [own: string, others: string]; readonly parts?: readonly number[];
  }[];
}

const coloursOfModel = async (name: string): Promise<Colours> => (
  ((await import('./modelColours.generated.json')).default as unknown as Record<string, Colours>)[name] ?? {}
);

/** Puts the colours right that the files of the model `name` have wrong. `wearing`: which of its materials are those of the
 *  mesh of this number in its .glb file, that have this name in its .obj file. (This comes before the tops of the bricks, which
 *  take their colour from the sides; but after the colours of a .glb file are turned into the screen's, or it is done twice.) */
export async function ownColours(name: string, wearing: (mesh: number, material: string) => readonly THREE.Material[]): Promise<void> {
  for (const [mesh, [material, hex]] of Object.entries((await coloursOfModel(name)).own ?? {})) {
    for (const one of wearing(Number(mesh), material)) (one as THREE.MeshStandardMaterial).color.set(`#${hex}`);
  }
}

/** Gives the model `name`, as it comes out of its .obj file, its colours: `parts`, whose names begin with their numbers. */
export async function colourObj(name: string, parts: readonly THREE.Mesh[]): Promise<void> {
  const { under = {}, metal = {}, glass = {}, gems = [], bare = [] } = await coloursOfModel(name);
  const numbered = new Map(parts.map((part) => [parseInt(part.name, 10), part]));
  for (const [hex, { parts: runs = [] }] of Object.entries(under)) {
    for (const run of runs) tint(numbered.get(run[0])!, run, hex);
  }
  // (a material that several parts wear draws those black that have no colours on their corners)
  for (const part of parts) if (materialsOf(part).some(({ vertexColors }) => vertexColors)) coloursOf(part.geometry);
  for (const [hex, { parts: numbers = [] }] of Object.entries(metal)) {
    const polished = new PolishedMaterial(`#${hex}`);
    for (const number of numbers) numbered.get(number)!.material = polished;
  }
  const named = new Map(parts.flatMap(materialsOf).map((material) => [material.name, material as THREE.MeshStandardMaterial]));
  for (const { names, parts: numbers } of bare) {
    if (!names) continue;
    const [own, others] = names.map((material) => named.get(material)!);
    if (!numbers) own.color.copy(others.color);
    for (const number of numbers ?? []) {
      const part = numbered.get(number)!, wears = materialsOf(part).map((material) => (material === own ? others : material));
      part.material = Array.isArray(part.material) ? wears : wears[0];
    }
  }

  const seeThrough = new Set(Object.values(glass)), panes = new Map<Jewel | undefined, Map<THREE.Material, THREE.Material>>();
  for (const [number, part] of seeThrough.size ? numbered : []) {
    const jewel = gems.find((gem) => gem.parts?.includes(number)), its = panes.get(jewel) ?? new Map<THREE.Material, THREE.Material>();
    panes.set(jewel, its);
    const wears = materialsOf(part).map((material) => {
      if (!seeThrough.has(material.name)) return material;
      if (!its.has(material)) its.set(material, glassOf(material as THREE.MeshStandardMaterial, jewel));
      return its.get(material)!;
    });
    part.material = Array.isArray(part.material) ? wears : wears[0];
  }
}

/** The same as it comes out of its .glb file: `meshes`, one to a material. All that is of one polished metal there is taken
 *  out of these, and becomes one more mesh beside them; and so is what is bare and shares its mesh with what is not. */
export async function colourGlb(name: string, meshes: readonly THREE.Mesh[]): Promise<void> {
  const { under = {}, metal = {}, glass = {}, gems = [], bare = [] } = await coloursOfModel(name);
  for (const [hex, { runs = [] }] of Object.entries(under)) for (const run of runs) tint(meshes[run[0]], run, hex);
  for (const [number, material] of Object.entries(glass)) {
    const mesh = meshes[Number(number)], jewel = gems.find((gem) => gem.meshes?.includes(Number(number)));
    mesh.material = Object.assign(glassOf(mesh.material as THREE.MeshStandardMaterial, jewel), { name: material });
  }
  for (const { mesh, runs, like, uv } of bare) {
    const { material } = meshes[like];
    if (runs) setApart(meshes, runs, material);
    if (mesh === undefined) continue;
    meshes[mesh].material = material;
    // (the table counts from the lower edge of the picture up, as the .obj files do)
    if (uv) meshes[mesh].geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv.map((at, i) => (i % 2 ? 1 - at : at)), 2));
  }
  for (const [hex, { runs = [] }] of Object.entries(metal)) setApart(meshes, runs, new PolishedMaterial(`#${hex}`));
}

/** Takes some of their triangles out of `meshes`, to wear another material, one of no picture: one more mesh beside them. */
function setApart(meshes: readonly THREE.Mesh[], runs: readonly Run[], material: THREE.Material | THREE.Material[]): void {
  const one = meshes[runs[0][0]], apart = one.clone(false);
  apart.geometry = takeOut(meshes, runs, ['position', 'normal']);
  apart.material = material;
  one.parent!.add(apart);
}

/** Tints the picture that some of the triangles of `mesh` wear. */
function tint(mesh: THREE.Mesh, [, first, count]: Run, hex: string): void {
  const { r, g, b } = new THREE.Color(`#${hex}`), colours = coloursOf(mesh.geometry);
  for (let i = 3 * first; i < 3 * (first + count); i++) colours.setXYZ(i, r, g, b);
  for (const material of materialsOf(mesh) as THREE.MeshStandardMaterial[]) if (material.map) material.vertexColors = true;
}
