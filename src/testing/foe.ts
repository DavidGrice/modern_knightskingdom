// A foe who goes about his business in a test, frame by frame (enemyAi/step.ts), and what he comes up against.
import * as THREE from 'three';
import type { EnemyData } from '@/game/combat';
import type { EnemyFrame } from '@/game/enemyAi/frame';
import { newRouteFrame } from '@/game/enemyAi/movement';
import { stepEnemy } from '@/game/enemyAi/step';
import { rebuildNav } from '@/game/navgrid';
import { useGameStore } from '@/game/store/gameStore';
import type { PlacedBuilding } from '@/game/types';

/** how long a frame is (seconds) */
export const DT = 1 / 32;

/** a bandit at (x, z), who is no raider unless he is said to be, and goes for the player when he sees them */
export const foe = (x: number, z: number, o: Partial<EnemyData> = {}, m: Partial<EnemyData['mob']> = {}) => goes({
  id: 3, kind: 'bandit', hp: 8, maxHp: 8, scale: 1, raid: false, world: null, inventory: {}, ...o,
  mob: { x, z, yaw: 0, state: 'chase', attackCd: 1, wanderT: 9, homeX: x, homeZ: z, dieT: 0, ...m },
} as EnemyData);
/** ...and one who is there already */
export function goes(data: EnemyData) {
  const clips: string[] = [];
  let isGone = false;
  const f: EnemyFrame = {
    data, group: { current: new THREE.Group() }, rigRef: { current: null }, scatter: { current: null },
    path: { current: { pts: [], i: 0, t: 0, tx: 0, tz: 0 } }, clip: '',
    setClip: (clip) => { f.clip = clip; clips.push(clip); }, cue: { n: 0, held: false }, setCue: () => {},
    pace: { current: { x: 0, z: 0, v: 0 } }, setRidePace: () => {}, remove: () => { isGone = true; },
    enemyAtHome: (data.world ?? null) === null, speed: 2.7,
  };
  const step = () => {
    newRouteFrame();
    stepEnemy(f, DT);
    return f.group.current!.position.y;
  };
  return {
    data, mob: data.mob, clips,
    /** what the pieces of his AI are given (enemyAi/) */
    frame: f,
    /** the height he is drawn at in each of so many frames */
    frames: (n: number) => Array.from({ length: n }, step),
    /** after how many seconds, of at most so many, it has come to that (or he is gone); Infinity if it has not */
    until(seconds: number, hasCome: () => boolean): number {
      for (let n = 1; n * DT <= seconds; n++) {
        step();
        if (isGone || hasCome()) return n * DT;
        if (n % 32 === 0) rebuildNav();
      }
      return Infinity;
    },
  };
}

/** a finished piece of the player's */
export const piece = (id: string, type: string, x: number, z: number, over: Partial<PlacedBuilding> = {}): PlacedBuilding => (
  { id, type, x, z, rot: 0, built: 1, ...over }
);
/** A square of pieces 4 m long about (x, z), `h` metres from there to each side, with a gate in its south side if `gate` says so. */
export function ring(type: string, x: number, z: number, h: number, { gate = false, world = null as string | null } = {}): PlacedBuilding[] {
  return Array.from({ length: h / 2 }, (_, i) => i * 4 + 2 - h).flatMap((a) => [
    piece(`n${a}`, type, x + a, z - h, { world }), piece(`w${a}`, type, x - h, z + a, { rot: 1, world }), piece(`e${a}`, type, x + h, z + a, { rot: 1, world }),
    gate && (a === 0 || a === -2) ? piece('gate', 'gate', x + a, z + h, { world }) : piece(`s${a}`, type, x + a, z + h, { world }),
  ]);
}
/** These pieces are all there are. */
export function stood(buildings: PlacedBuilding[], gateOpen: Record<string, boolean> = {}): void {
  useGameStore.setState({ buildings, gateOpen, buildingHp: {} });
  rebuildNav();
}
