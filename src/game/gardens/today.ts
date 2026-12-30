// Which maze stands in the Queen's Gardens, and whether its hedges have sunk. It is the maze of the day on which the player
// came: as long as they are there it stays, for no hedge is to grow up round somebody at midnight. Whoever has come to the
// King in the middle has found it, and the hedges on the straight way out sink into the ground before their eyes. They stay
// down as long as that maze stands, also for whoever goes home and comes back on the same day.
import { audio } from '@/lib/audio';
import { clamp01 } from '@/lib/math';
import { gameClock } from '../clock';
import { WORLD_DESTINATION_BY_ID } from '../data/worlds';
import { onSessionReset } from '../store/sessionHooks';
import type { PlacesMemory } from '../types';
import { hasFoundMiddle } from './maze';
import { MAZE, METRES } from './plan';

const HERE = 'queens-gardens';
/** how long they take to sink (ms of play) */
export const SINKING = 3600;

/** the day whose maze stands there while the player is in the Gardens, and the moment from which on its hedges are down */
let stay: number | null = null, down = 0;

const leave = (): void => { stay = null; down = 0; };
onSessionReset(leave);

export const mazeDay = (today: number): number => stay ?? today;

/** how far the hedges have sunk that let one out: 0 they stand, 1 they are down */
export const sunk = ({ maze }: PlacesMemory, today: number): number => (
  maze === mazeDay(today) ? clamp01(1 - (down - gameClock.now()) / SINKING) : 0
);

interface Seen { destination: string | null; dayCount: number; places: PlacesMemory; findKing: (day: number) => void }

/** Looks after the maze, twice a second (worldTick.ts's sweep): the player is at (x, z). */
export function tendMaze({ destination, dayCount, places, findKing }: Seen, x: number, z: number): void {
  if (destination !== HERE) { leave(); return; }
  stay ??= dayCount;
  const { origin } = WORLD_DESTINATION_BY_ID[HERE], middle = { x: origin.x + MAZE.x * METRES.stud, z: origin.z + MAZE.z * METRES.stud };
  if (places.maze === stay || !hasFoundMiddle(x - middle.x, z - middle.z)) return;
  down = gameClock.now() + SINKING;
  audio.playAt('drawbridge', middle.x, middle.z + 8);
  findKing(stay);
}
