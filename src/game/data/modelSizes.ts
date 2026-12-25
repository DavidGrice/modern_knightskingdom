// How large the original's models are. Nobody types that in: it is measured, from each file as the game has it, and kept in
// modelSizes.measured.json, for the files themselves are not in the repository. A model that is new to the catalogue or to
// what stands about is measured by `npx vitest run src/game/data/modelSizes.test.ts -u`, on a machine that has them.
import type { Size } from '@/game/types';
import MEASURED from './modelSizes.measured.json';

/** where the models are that are built or stand about */
export const PROPS = '/assets/props';

/** one of them that has been measured, by its folder there and its name: "buildings/mc007" */
export type ModelFile = keyof typeof MEASURED;

/** the width, height and depth of a model as it stands upright, in the units of its file */
export const measured = (file: ModelFile): Size => (MEASURED as unknown as Partial<Record<ModelFile, Size>>)[file] ?? [0, 0, 0];

/** a model, and how large it is with `unit` metres to a unit of its file (lib/scale.ts), to a tenth of a millimetre */
export function drawnAt(file: ModelFile, unit: number): { model: string; size: Size } {
  const [w, h, d] = measured(file).map((v) => Math.round(v * unit * 1e4) / 1e4);
  return { model: `${PROPS}/${file}.glb`, size: [w, h, d] };
}
