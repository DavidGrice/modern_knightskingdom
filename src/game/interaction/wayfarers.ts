// What the people of the open road offer, and what stands beside it (game/encounters/): one can talk to whoever has
// something to say, and take what lies there.
import { useRoad } from '@/game/encounters/folk';
import type { Folk } from '@/game/encounters/types';
import { groundYIn } from '@/game/ground';
import type { Target } from './types';

interface Offered { x: number; y: number; z: number; t: Target }

/** all that can be acted on there now, each at the height it is looked at */
export const wayfarers = (world: string | null): Offered[] => {
  const { folk, things } = useRoad.getState();
  const all: readonly Pick<Folk, 'id' | 'x' | 'z' | 'lift' | 'region' | 'offers'>[] = [...folk, ...things];
  return all.flatMap(({ id, x, z, lift = 0, region, offers }) => offers && region === world
    ? [{ x, y: groundYIn(world, x, z) + lift + 1.3, z, t: { id, kind: 'wayfarer', duration: 0, actionable: true, once: true, label: offers.label } as const }] : []);
};

/** ...and from the saddle: whom one is beside, `range` off at the most, and looks towards */
export function wayfarerFrom(world: string | null, at: { x: number; z: number }, look: { x: number; z: number }, range: number): Target | null {
  const ahead = Math.hypot(look.x, look.z) || 1;
  return wayfarers(world).find(({ x, z }) => {
    const far = Math.hypot(x - at.x, z - at.z);
    return far <= range && ((x - at.x) * look.x + (z - at.z) * look.z) / ahead >= far * 0.6;
  })?.t ?? null;
}

export function takeUp(id: string): void {
  const { folk, things } = useRoad.getState();
  [...folk, ...things].find((o) => o.id === id)?.offers?.take();
}
