// Those who fight beside the player away from the homestead: the guards who keep watch in a settlement (garrisons.ts), and the men
// of a great battle. They are kept as the guards at home are (defenders.ts), each in a world, and the player's foes there go for
// them as they go for those (enemyAi/targeting.ts). What they do in a frame is allyFight.ts's, and who is drawn Allies.tsx's.
import { defenderState, type DefenderState } from './defenders';
import type { NavAgent } from './nav/steering';
import type { DefenderLoadout, FigureLook, Villager } from './types';

/** who somebody like that is: what does not change while they fight */
export interface Fellow {
  id: string;
  name: string;
  /** (null: at home, or out in the open country) */
  world: string | null;
  look: FigureLook;
  loadout?: DefenderLoadout;
  tier?: Villager['loadoutTier'];
  gear?: Villager['gear'];
  health: number;
  /** what a blow of theirs does, and how long it is from one to the next (seconds) */
  strike: number;
  every: number;
  /** where they stand with nobody to fight */
  post: { x: number; z: number };
  /** they fight nobody, and keep behind the player */
  follows?: true;
  /** one of the player's own people */
  villager?: Villager;
}
export interface Ally extends DefenderState, Pick<NavAgent, 'id' | 'region' | 'nav'> { name: string; world: string | null }

export const allyState: Record<string, Ally> = {};

/** He is there from now on, at his post; whoever is there already is only told what has changed. */
export function enlist({ id, name, world, health, post }: Fellow): Ally {
  const was = allyState[id];
  if (was?.world === world) {
    was.postX = post.x;
    was.postZ = post.z;
    was.hp = Math.min(was.hp, health);
    was.maxHp = health;
    return was;
  }
  return (allyState[id] = {
    id, name, world, region: world, x: post.x, y: 0, z: post.z, postX: post.x, postY: 0, postZ: post.z,
    climb: null, elevated: false, hp: health, maxHp: health, state: 'ok', downedUntil: 0, attackCd: 0, hurtCd: 0,
  });
}
/** He is not there any more. */
export function dismiss(id: string): void { delete allyState[id]; }

/** where a guard of the player's is, and how he is: at home, or in the settlement where he keeps watch */
export const guardState = ({ id, garrison }: Pick<Villager, 'id' | 'garrison'>): DefenderState | null => (garrison ? allyState : defenderState)[id] ?? null;
