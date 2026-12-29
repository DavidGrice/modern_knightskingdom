// The store's part of the great hall: laying plates on the shield one wears, wearing another shield, laying another floor,
// making either. The rules are game/mosaic/; which talents are awake for it, and what else it gives, follows by itself in the
// store's door (mosaic/awake.ts).
import { audio } from '@/lib/audio';
import { capital } from '@/lib/words';
import type { FloorId } from '../../mosaic/floors';
import { giftsOf, type Gifts } from '../../mosaic/gifts';
import { lay, layAnew, layForMe, takeBack } from '../../mosaic/laying';
import { isShield, standingOf, theThing, type Goods, type Thing } from '../../mosaic/makings';
import { FRESH_MOSAIC, has, levelsOf, type Levels, type Mosaic, type Spot } from '../../mosaic/mosaic';
import type { PlateId } from '../../mosaic/plates';
import type { ShieldId } from '../../mosaic/shields';
import type { ItemId } from '../../types';
import type { SliceCreator } from './types';

export interface MosaicSlice {
  /** what the shield one wears, its patterns and the floor give: worked out from the mosaic, never set by anyone, not saved */
  gifts: Gifts;

  /** lays a plate on the shield one wears, or moves it there; what lies in the way goes back into the hand */
  layPlate: (id: PlateId, spot: Spot) => void;
  takePlates: (ids: readonly PlateId[]) => void;
  /** lays by itself whatever waits in the hand, as far as there is room */
  layHand: () => void;
  /** lays the whole shield anew by itself, never worse than it lies and with every talent still awake; `seed` picks one of many ways to go about it */
  layShieldAnew: (seed: number) => void;
  /** undoes: plates, shield and floor lie again as they did. What has been made or won since stays */
  layAsBefore: (was: Mosaic) => void;

  wearShield: (id: ShieldId) => void;
  layFloor: (id: FloorId) => void;
  /** makes a shield or a floor of goods, and takes it into use */
  makeThing: (thing: Thing) => void;
}

/** a thing in use: worn, or laid in the hall */
const inUse = (m: Mosaic, thing: Thing): Mosaic => (isShield(thing) ? { ...m, shield: thing } : { ...m, floor: thing });

export const createMosaicSlice: SliceCreator<MosaicSlice> = (set, get) => {
  /** what a rule makes of the mosaic, if it changes anything */
  const change = (rule: (m: Mosaic, levels: Levels) => Mosaic) => {
    const { mosaic, xp } = get(), next = rule(mosaic, levelsOf(xp));
    if (next !== mosaic) set({ mosaic: next, dirty: true });
  };
  const use = (thing: Thing) => change((m) => (has(m, thing) && m.shield !== thing && m.floor !== thing ? inUse(m, thing) : m));

  return {
    gifts: giftsOf(FRESH_MOSAIC, levelsOf({})),

    layPlate: (id, spot) => change((m, levels) => lay(m, levels, id, spot)),
    takePlates: (ids) => change((m) => takeBack(m, ids)),
    layHand: () => change(layForMe),
    layShieldAnew: (seed) => change((m, levels) => layAnew(m, levels, seed)),
    layAsBefore: ({ laid, shield, floor }) => change((m) => ({ ...m, laid, shield, floor })),

    wearShield: use,
    layFloor: use,
    makeThing: (thing) => {
      const { mosaic, xp, inventory, addItems, notify } = get(), standing = standingOf(mosaic, levelsOf(xp), inventory, thing);
      if (standing.is !== 'ready') return;
      addItems(Object.fromEntries(Object.entries(standing.cost).map(([id, many]) => [id as ItemId, -many])) as Goods);
      set({ mosaic: inUse({ ...mosaic, made: [...mosaic.made, thing] }, thing), dirty: true });
      audio.play('treasure', 0.7);
      notify(`${capital(theThing(thing))} is made.`, true, isShield(thing) ? 'shield' : 'star');
    },
  };
};
