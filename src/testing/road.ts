// A player out on the open road at home, for the tests of whom they meet there (game/encounters/).
import { combatState, useEnemyStore } from '@/game/combat';
import { resolveEnemyKill } from '@/game/combat/kill';
import { DECK } from '@/game/encounters/deck';
import { roadWays } from '@/game/data/road';
import { stepRoads } from '@/game/encounters/director';
import { useRoad } from '@/game/encounters/folk';
import { Scene } from '@/game/encounters/scene';
import type { Berth } from '@/game/encounters/types';
import { alongWay } from '@/game/encounters/ways';
import { worldEnv } from '@/game/env';
import { yawTo } from '@/game/facing';
import { playerState } from '@/game/playerState';
import { rebuildNav } from '@/game/navgrid';
import type { GameState } from '@/game/store/gameStore';
import type { ItemId } from '@/game/types';
import { mulberry32 } from '@/lib/rng';
import { begin, game } from './session';

/** a spot on the road well away from the homestead, with road on either side of it */
export const onTheRoad = (): Berth => {
  const way = [...roadWays()].sort((a, b) => b.length - a.length)[0];
  for (let s = 0; ; s += 3) {
    const at = alongWay(way, s);
    if (!at) throw new Error('no road out there');
    if (Math.hypot(at.x, at.z) > 70 && Math.max(Math.abs(at.x), Math.abs(at.z)) < 112) return at;
  }
};

/** the player goes to stand at (x, z), and looks at `to` */
export function goTo({ x, z }: { x: number; z: number }, to: { x: number; z: number } = { x: x + 1, z }): void {
  Object.assign(playerState, { x, y: 0, z, yaw: yawTo({ x, z }, to), speed: 0, riding: false });
}

/** A new game, some days in, with so much in the satchel and the player `far` metres from a berth on the road. */
export function onTheWay(inventory: Partial<Record<ItemId, number>> = {}, changes: Partial<GameState> = {}, far = 30): Berth {
  begin(changes);
  game().addItems(inventory, 'grant');
  Object.assign(worldEnv, { dayCount: 5, time: 0.4, night: 0, rain: 0 });
  Object.assign(combatState, { hp: combatState.maxHp });
  useEnemyStore.getState().clear();
  useRoad.setState({ folk: [], things: [], talk: null });
  rebuildNav();
  const at = onTheRoad();
  goTo({ x: at.x - at.along.x * far, z: at.z - at.along.z * far }, at);
  return at;
}

/** a meeting of the deck, set up at a berth: a camp by night, as it would be */
export function meet(id: string, at: Berth, seed = 1): Scene {
  if (id === 'campfire') worldEnv.night = 0.9;
  return new Scene(DECK.find((m) => m.id === id)!, at, mulberry32(seed));
}

/** the scene goes on for so many seconds: everybody walks, and it is looked at four times a second */
export function goesOn(scene: Scene, seconds: number, walk: (dt: number) => void): boolean {
  let on = true;
  for (let t = 0; t < seconds && on; t += 0.25) {
    for (let i = 0; i < 5; i++) walk(0.05);
    on = scene.step();
  }
  return on;
}

export const talk = () => useRoad.getState().talk;
/** gives the answer that begins with these words */
export function answer(words: string): void {
  const choice = talk()?.choices.find((c) => c.words.startsWith(words));
  if (!choice) throw new Error(`"${words}" is no answer to "${talk()?.words}": ${talk()?.choices.map((c) => c.words).join(' | ')}`);
  choice.act();
}

/** every foe that is up falls to the player's own blade */
export function fellThemAll(): void {
  for (const e of [...useEnemyStore.getState().enemies]) resolveEnemyKill(e, { by: 'melee' });
}

/** the road itself, so many seconds of it */
export function roadGoesOn(seconds: number, dt = 0.05): void {
  for (let t = 0; t < seconds; t += dt) stepRoads(dt);
}
