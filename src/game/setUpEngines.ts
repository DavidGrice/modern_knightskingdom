// The siege engines that a crew of foes has set up (combat/enemyStore.ts's spawn): each stands where it is, whatever becomes of
// the man who works it, for as long as anybody of his party is left and a while after. Drawn by Enemies.tsx, and solid to
// everybody (solids.ts). (Cedric's two that work by themselves are not among them: CedricSiege.tsx.)
//
// A leaf: the foes' store and the solids both read it.
import { create } from 'zustand';
import type { FoesEngine } from './foesEngines';

export interface SetUp {
  /** the foe who works it */
  readonly id: number;
  readonly engine: FoesEngine;
  readonly world: string | null;
  /** when it is taken away, by the game's clock; none as long as there is anybody left to work it */
  readonly until?: number;
}

export const useSetUp = create<{ engines: readonly SetUp[] }>(() => ({ engines: [] }));

export const setUp = (one: SetUp): void => useSetUp.setState(({ engines }) => ({ engines: [...engines, one] }));
/** only these are left */
export function keepSetUp(isLeft: (one: SetUp) => boolean): void {
  const { engines } = useSetUp.getState(), left = engines.filter(isLeft);
  if (left.length < engines.length) useSetUp.setState({ engines: left });
}

/** so long one stands there after the last of its party (ms), and until the player is so far from it (metres): it does not go
 *  before their eyes */
const STAYS = 60_000, OUT_OF_THE_WAY = 40;
/** Once a second: whether each is still wanted, `isManned` being whether anybody of its party is left in its world. */
export function clearSetUp(isManned: (world: string | null) => boolean, player: { x: number; z: number; world: string | null }, now: number): void {
  const { engines } = useSetUp.getState();
  if (!engines.length) return;
  const left = engines.flatMap((one): SetUp[] => {
    if (isManned(one.world)) return [one.until === undefined ? one : { ...one, until: undefined }];
    if (one.until === undefined) return [{ ...one, until: now + STAYS }];
    const isSeen = one.world === player.world && Math.hypot(one.engine.x - player.x, one.engine.z - player.z) < OUT_OF_THE_WAY;
    return now < one.until || isSeen ? [one] : [];
  });
  if (left.length !== engines.length || left.some((one, i) => one !== engines[i])) useSetUp.setState({ engines: left });
}
