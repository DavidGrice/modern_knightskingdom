// What the legend of the large map says: what the signs are that are on the map now, and how long a line is so many meters there.
import type { MapMark, MapSign } from '@/lib/mapMarks';
import type { MarkName } from '@/lib/marks';

export interface Row { readonly as: MapSign | { readonly find: MarkName }; readonly name: string }

const SIGNS: Readonly<Record<MapSign, string>> = { you: 'You', ally: 'Your guards', folk: 'People', foe: 'Foes', goal: 'Your quest' };
const ORDER: readonly MapSign[] = ['you', 'goal', 'ally', 'folk', 'foe'];
const FINDS: Partial<Record<MarkName, string>> = { stone: 'Stone', iron: 'Iron', herb: 'Herbs', fish: 'Fish' };

/** (what is on a pin has its name beside it) */
export function legendOf(marks: readonly MapMark[]): Row[] {
  const signs = new Set<string>(['you']), finds = new Set<MarkName>();
  for (const { as } of marks) {
    if (typeof as === 'string') signs.add(as);
    else if (as && 'find' in as) finds.add(as.find);
  }
  return [
    ...ORDER.filter((sign) => signs.has(sign)).map((sign) => ({ as: sign, name: SIGNS[sign] })),
    ...Object.entries(FINDS).filter(([find]) => finds.has(find as MarkName)).map(([find, name]) => ({ as: { find: find as MarkName }, name })),
  ];
}

const LENGTHS = [5, 10, 20, 50, 100, 200, 500] as const;
/** how many metres a line stands for that is no longer than `most`, where a metre is `near` (both in the same measure) */
export const lineOf = (near: number, most: number): number => LENGTHS.findLast((metres) => metres * near <= most) ?? LENGTHS[0];
