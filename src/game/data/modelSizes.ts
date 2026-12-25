// How large the original's models are. Nobody types that in: it is measured, from each file as the game has it, and kept in
// modelSizes.measured.json, for the files themselves are not in the repository. A model that is new to the catalogue or to
// what stands about is measured by `npx vitest run src/game/data/modelSizes.test.ts -u`, on a machine that has them.
import MEASURED from './modelSizes.measured.json';

/** the room a thing takes as it stands at a turn of 0: its width, height and depth (metres) */
export type Size = readonly [w: number, h: number, d: number];

/** where the models are that are built or stand about */
const PROPS = '/assets/props/';

/** One of them that has been measured, by its folder there and its name: "buildings/mc007". Of one of which only a part is
 *  meant, that is told as well: "buildings/oc6098-2#gate" (lib/movingParts.ts). */
export type ModelFile = keyof typeof MEASURED;

/** the address of a model */
export const urlOf = (file: ModelFile): string => PROPS + file.replace(/(?=#|$)/, '.glb');
/** ...and which model an address is of */
export const fileOf = (url: string): ModelFile => url.slice(PROPS.length).replace(/\.glb(?=#|$)/, '') as ModelFile;
/** the address of a small picture of it */
export const pictureOf = (file: ModelFile): string => `${PROPS}${file}.png`;

/** the width, height and depth of a model as it stands upright, in the units of its file */
export const measured = (file: ModelFile): Size => (MEASURED as unknown as Partial<Record<ModelFile, Size>>)[file] ?? [0, 0, 0];

/** `size` with `unit` metres to a unit of a file, to a tenth of a millimetre */
export function drawnTo(unit: number, [w, h, d]: Size): Size {
  const metres = (units: number) => Math.round(units * unit * 1e4) / 1e4;
  return [metres(w), metres(h), metres(d)];
}

/** a model, and how large it is with `unit` metres to a unit of its file (lib/scale.ts) */
export const drawnAt = (file: ModelFile, unit: number): { model: string; size: Size } => (
  { model: urlOf(file), size: drawnTo(unit, measured(file)) }
);
