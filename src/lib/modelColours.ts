// What the original does with the colours of a model that our files of it do not say.
//
// It prints a picture on a part in the colour that the part has there: a chest's pale grey dims the mail that is printed on
// it. The converter that made our files left that colour out, and wrote down white. And some parts have no colour of their
// own: polished metal mirrors what is round about, in gold or in silver (lib/polish.ts), and that it left out altogether.
// Which parts and which colours, tools/model-parts.py found in the original's own models: it says what the table holds.
import * as THREE from 'three';
import { coloursOf, takeOut, type Run } from './corners';
import { materialsOf } from './meshesOf';
import { PolishedMaterial } from './polish';

interface Colours {
  under?: Readonly<Record<string, readonly Run[]>>;
  metal?: Readonly<Record<string, { readonly parts?: readonly number[]; readonly runs?: readonly Run[] }>>;
}

const coloursOfModel = async (name: string): Promise<Colours> => (
  ((await import('./modelColours.generated.json')).default as unknown as Record<string, Colours>)[name] ?? {}
);

/** Gives the model `name`, as it comes out of its .obj file, its colours: `parts`, whose names begin with their numbers. */
export async function colourObj(name: string, parts: readonly THREE.Mesh[]): Promise<void> {
  const { under = {}, metal = {} } = await coloursOfModel(name), numbered = new Map(parts.map((part) => [parseInt(part.name, 10), part]));
  for (const [hex, runs] of Object.entries(under)) {
    const { r, g, b } = new THREE.Color(`#${hex}`);
    for (const [number, first, count] of runs) {
      const part = numbered.get(number)!, colours = coloursOf(part.geometry);
      for (let i = 3 * first; i < 3 * (first + count); i++) colours.setXYZ(i, r, g, b);
      for (const material of materialsOf(part) as THREE.MeshStandardMaterial[]) if (material.map) material.vertexColors = true;
    }
  }
  for (const [hex, { parts: numbers = [] }] of Object.entries(metal)) {
    const polished = new PolishedMaterial(`#${hex}`);
    for (const number of numbers) numbered.get(number)!.material = polished;
  }
}

/** The same as it comes out of its .glb file: `meshes`, one to a material. All that is of one polished metal there is taken
 *  out of these, and becomes one more mesh beside them. */
export async function colourGlb(name: string, meshes: readonly THREE.Mesh[]): Promise<void> {
  for (const [hex, { runs = [] }] of Object.entries((await coloursOfModel(name)).metal ?? {})) {
    const one = meshes[runs[0][0]], polished = one.clone(false);
    polished.geometry = takeOut(meshes, runs, ['position', 'normal']);
    polished.material = new PolishedMaterial(`#${hex}`);
    one.parent!.add(polished);
  }
}
