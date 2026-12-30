// The store's part of the great hall: laying plates on the shield one wears, wearing another shield, laying another floor,
// pouring stones into the pictures, and making any of the three. The rules are game/mosaic/; which talents are awake for
// it, and what else it gives, follows by itself in the store's door (mosaic/awake.ts).
import { audio } from '@/lib/audio';
import { capital } from '@/lib/words';
import type { FloorId } from '../../mosaic/floors';
import { giftsOf, type Gifts } from '../../mosaic/gifts';
import { lay, layAnew, layForMe, takeBack } from '../../mosaic/laying';
import { isPicture, isShield, standingOf, theThing, type Goods, type Thing } from '../../mosaic/makings';
import { FRESH_MOSAIC, has, levelsOf, type Levels, type Mosaic, type Spot } from '../../mosaic/mosaic';
import type { PictureId } from '../../mosaic/pictures';
import type { PlateId } from '../../mosaic/plates';
import type { ShieldId } from '../../mosaic/shields';
import { pour } from '../../mosaic/stones';
import type { ItemId, SkillId } from '../../types';
import { sharedActions } from './shared';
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
  /** undoes: plates, shield, floor and stones lie again as they did. What has been made or won since stays */
  layAsBefore: (was: Mosaic) => void;

  /** pours the loose stones of a skill into its part of a picture, as far as they reach, from a place of it outwards */
  pourStones: (id: PictureId, skill: SkillId, from?: number) => void;

  wearShield: (id: ShieldId) => void;
  layFloor: (id: FloorId) => void;
  /** makes a shield, a floor or a picture of goods, and takes it into use */
  makeThing: (thing: Thing) => void;
}

/** a thing in use: worn, or laid in the hall (all the pictures hang there side by side) */
const inUse = (m: Mosaic, thing: Thing): Mosaic => (isPicture(thing) ? m : isShield(thing) ? { ...m, shield: thing } : { ...m, floor: thing });

export const createMosaicSlice: SliceCreator<MosaicSlice> = (set, get) => {
  const { tellErrandDone } = sharedActions(set, get);
  /** what a rule makes of the mosaic, if it changes anything */
  const change = (rule: (m: Mosaic, levels: Levels) => Mosaic) => {
    const { mosaic, xp, sideQuest } = get(), next = rule(mosaic, levelsOf(xp));
    if (next === mosaic) return;
    set({ mosaic: next, dirty: true });
    tellErrandDone(sideQuest);
  };
  const use = (thing: ShieldId | FloorId) => change((m) => (has(m, thing) && m.shield !== thing && m.floor !== thing ? inUse(m, thing) : m));

  return {
    gifts: giftsOf(FRESH_MOSAIC, levelsOf({})),

    layPlate: (id, spot) => change((m, levels) => lay(m, levels, id, spot)),
    takePlates: (ids) => change((m) => takeBack(m, ids)),
    layHand: () => change(layForMe),
    layShieldAnew: (seed) => change((m, levels) => layAnew(m, levels, seed)),
    layAsBefore: ({ laid, shield, floor, poured }) => change((m) => ({ ...m, laid, shield, floor, poured })),

    pourStones: (id, skill, from) => change((m, levels) => (has(m, id) ? pour(m, levels, id, skill, from) : m)),

    wearShield: use,
    layFloor: use,
    makeThing: (thing) => {
      const { mosaic, xp, sideQuest, inventory, completedSideQuests, addItems, notify } = get();
      const standing = standingOf(mosaic, levelsOf(xp), inventory, completedSideQuests, thing);
      if (standing.is !== 'ready') return;
      addItems(Object.fromEntries(Object.entries(standing.cost).map(([id, many]) => [id as ItemId, -many])) as Goods);
      set({ mosaic: inUse({ ...mosaic, made: [...mosaic.made, thing] }, thing), dirty: true });
      audio.play('treasure', 0.7);
      notify(`${capital(theThing(thing))} ${isPicture(thing) ? 'hangs in your hall now, and waits for your stones' : 'is made'}.`, true, isShield(thing) ? 'shield' : 'star');
      tellErrandDone(sideQuest);
    },
  };
};
