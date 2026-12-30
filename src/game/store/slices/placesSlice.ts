// The store's places slice: what the player has done in the places that the game has laid itself (SaveGame.places). They have
// found the middle of the Queen's maze (gardens/today.ts), the gardener has thanked them for it (encounters/keepers/gardens.ts),
// and they have dug a jewel out of the Jewel Deeps (deeps/loose.ts).
import { audio } from '@/lib/audio';
import { aName, listed } from '@/lib/words';
import { jewelItem, type Stone } from '../../crafting/jewels';
import { amountOf, ITEMS } from '../../data/items';
import { isLoose, looseIn } from '../../deeps/loose';
import { worldEnv } from '../../env';
import type { ItemId } from '../../types';
import type { SliceCreator } from './types';

/** what the Queen gives for finding the middle of a maze */
export const THANKS: Partial<Record<ItemId, number>> = { gold: 40, flowers: 3 };
/** what one learns of mining by digging out a jewel */
const LEARNED = 30;

export interface PlacesSlice {
  /** they stand in the middle of the maze of that day */
  findKing: (day: number) => void;
  /** the gardener gives them what the Queen has promised. Whether there was anything to thank them for */
  takeThanks: () => boolean;
  /** the loose jewel of a chamber of the Deeps is out of the rock */
  digJewel: (stone: Stone) => void;
}

export const createPlacesSlice: SliceCreator<PlacesSlice> = (set, get) => ({
  findKing: (day) => {
    const { places, recordEvent, notify } = get();
    if (places.maze === day) return;
    set({ places: { ...places, maze: day }, dirty: true });
    if (places.maze < 0) recordEvent('kingFound');
    notify('You found King Leo in the middle of the maze! The hedges sink to let you out.', true, 'crown');
  },

  takeThanks: () => {
    const { places, addItems, notify } = get();
    if (places.maze <= places.thanked) return false;
    set({ places: { ...places, thanked: places.maze }, dirty: true });
    addItems(THANKS, 'grant');
    audio.play('treasure', 0.7);
    notify(`The gardener gives you ${listed((Object.entries(THANKS) as [ItemId, number][]).map(([id, many]) => amountOf(id, many)))}.`, true, 'coin');
    return true;
  },

  digJewel: (stone) => {
    const { places, addItems, addXp, useTool, notify } = get();
    if (!isLoose(stone, places, worldEnv.dayCount)) return;
    const item = jewelItem(looseIn(stone, places).jewel);
    set({ places: { ...places, dug: { ...places.dug, [stone]: worldEnv.dayCount } }, dirty: true });
    addItems({ [item]: 1 }, 'gather');
    addXp('mining', LEARNED);
    useTool('pickaxe');
    audio.play('brick_collide', 0.8);
    audio.play('treasure', 0.6);
    notify(`You dug out ${aName(ITEMS[item].name)}!`, false, 'jewel');
  },
});
