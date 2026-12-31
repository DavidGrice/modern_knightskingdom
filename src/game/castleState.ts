// The siege of the Rival Castle: what of it others have to know without knowing the siege (castleSiege.ts), whether the castle's
// gate stands open above all (castleGates.ts); and where the banner of the last battle is. A leaf, as siegeCamp.ts is.
import { CEDRIC_WORLD } from './data/world';
import type { Siege } from './siegeCamp';
import { onSessionReset } from './store/sessionHooks';
import { registerMajorEvent } from './majorEvents';

/** the quest that asks for it (data/quests.ts) */
export const CASTLE_QUEST = 'bulls_castle';
/** what the bridge and the gate behind it can take */
export const DOOR = 240;

/** `camp`: the gate holds. `court`: it is down, and those within come out. `keeper`: only the one who keeps the castle is left. */
export interface CastleSiege extends Pick<Siege, 'camp' | 'banner' | 'tent'> { stage: 'camp' | 'court' | 'keeper'; /** the id of that one */ keeper?: number }
export const castleSiege: {
  on: CastleSiege | null;
  /** what the gate can still take, and the day on which it was struck last: it is repaired overnight */
  door: { left: number; day: number };
} = { on: null, door: { left: DOOR, day: 0 } };

export const castleSiegeAt = (world: string | null): CastleSiege | null => (world === CEDRIC_WORLD ? castleSiege.on : null);
/** whether its gate is down just now, whoever holds it */
export const isGateDown = (): boolean => !!castleSiege.on && castleSiege.on.stage !== 'camp';

/** where the banner of the last battle stands just now (lastBattle.ts), for game/scenery.ts to set it up */
export const battleBanner: { at: { x: number; y: number; z: number } | null } = { at: null };

registerMajorEvent('castleSiege', () => !!castleSiege.on);
onSessionReset(() => { castleSiege.on = null; castleSiege.door = { left: DOOR, day: 0 }; });
