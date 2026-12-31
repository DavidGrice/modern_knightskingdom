// What the list of the build view has to offer, and why some of it cannot be had yet.
import { givenBy } from '@/game/data/campaign';
import { BUILDABLES, buildableHere, KEEP_HOME_ONLY, keepAway } from '@/game/data/buildables';
import type { Buildable } from '@/game/types';
import type { MarkName } from '@/lib/marks';
import { SET_PLANS, setOwning } from '@/lib/setBuild';

export type Kind = Buildable['category'];
export const KINDS: readonly { id: Kind; name: string; mark: MarkName }[] = [
  { id: 'essentials', name: 'Essentials', mark: 'flame' }, { id: 'prefab', name: 'Whole houses', mark: 'keep' },
  { id: 'defense', name: 'Defense', mark: 'shield' }, { id: 'siege', name: 'Siege', mark: 'skull' },
  { id: 'walls', name: 'Walls', mark: 'gate' }, { id: 'bricks', name: 'Bricks', mark: 'stone' },
  { id: 'decor', name: 'Windows, decor', mark: 'flower' }, { id: 'castle', name: 'Towers, roofs', mark: 'flag' },
];
export const markOf = ({ category, mark }: Buildable): MarkName => mark ?? KINDS.find(({ id }) => id === category)!.mark;

/** Why a piece cannot be had yet, or null if it can. One that belongs to a real set is there once that set has been built in the
 *  workshop, one that a challenge of Richard's gives once it has, and the castle's foundation at home alone. */
export function pieceLock(b: Buildable, unlocks: readonly string[], builtSets: readonly string[], destination: string | null = null): string | null {
  if (keepAway(b.id, destination)) return KEEP_HOME_ONLY;
  if (b.requiresUnlock && !unlocks.includes(b.requiresUnlock)) return givenBy(b.requiresUnlock) ?? 'You get it further on in the story.';
  // (the list of the original's models calls a piece of a set by its number, too: catalog.ts)
  const owner = setOwning(b.id.replace(/^gen_/, ''));
  return owner && !builtSets.includes(owner) ? `Build ${SET_PLANS[owner]?.name ?? 'its set'} in the workshop first.` : null;
}

/** All the pieces of a kind that are to be had where one is, or whatever has `asked` in its name, of any kind. (A challenge ground has
 *  pieces of its own, and they are offered there alone.) */
export function offered(kind: Kind, asked: string, destination: string | null): Buildable[] {
  const word = asked.trim().toLowerCase();
  return BUILDABLES.filter((b) => buildableHere(b, destination) && !b.retired && (word ? b.name.toLowerCase().includes(word) : b.category === kind));
}
