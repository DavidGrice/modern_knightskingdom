'use client';
// What the player has at hand: the weapons they own, each under its key, and beside them the tools they carry. What is in their
// hands is lit, and named above it, with what there is to know about it just now.
import { useEffect, useRef, useState } from 'react';
import { Slot } from '@/components/ui/kit';
import { useControlNames } from '@/components/ui/useControlNames';
import { bowDrawn, combatState, activeRanged, nextWeapon, onBattlement, ownsWeapon, readyWeapon, weaponInHand } from '@/game/combat';
import { inHand } from '@/game/crafting/pieces';
import { nameOf } from '@/game/crafting/words';
import { crewState } from '@/game/crew';
import { ITEMS } from '@/game/data/items';
import { WEAPON_SLOTS, WEAPON_WAYS, type WeaponSlot } from '@/game/data/weapons';
import { controlLabel, resolveInputDevice } from '@/game/inputMode';
import { playerHolds, type PlayerHolds } from '@/game/inHand';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import type { ItemId } from '@/game/types';
import { percent } from '@/lib/math';
import { useReading } from './useReading';

/** what each of the two that shoot needs to do so */
const SHOOTS: Partial<Record<WeaponSlot, ItemId>> = { crossbow: 'bolt', longbow: 'arrow' };
/** the tools, as the satchel calls them and as the hand does */
const TOOLS = [['axe', 'axe'], ['pickaxe', 'pickaxe'], ['fishing_rod', 'rod']] as const;
/** so long it is told what a weapon does, after it has been taken in hand (milliseconds) */
const TOLD = 4000;

/** the name of what is in their hands */
function called({ has, design }: PlayerHolds): string {
  if (has === 'fists') return 'Bare fists';
  if (has === 'lance') return 'Tourney Lance';
  return design ? nameOf(design) : ITEMS[has === 'rod' ? 'fishing_rod' : has].name;
}

/** what they are doing with it */
function doing(): string {
  const drawn = bowDrawn();
  if (drawn > 0) return `Drawing, ${percent(drawn)}`;
  if (combatState.blocking) return 'Blocking';
  return activeRanged() && onBattlement() ? 'From the battlement: your shots strike harder' : '';
}

/** ...and, for a while after it has been taken in hand, what it does that the others do not */
function useWays(): string {
  const slot = useReading(weaponInHand), before = useRef(slot);
  const [told, setTold] = useState<WeaponSlot | null>(null);
  useEffect(() => {
    if (before.current === slot) return;
    before.current = slot;
    setTold(slot);
    const enough = setTimeout(() => setTold(null), TOLD);
    return () => clearTimeout(enough);
  }, [slot]);
  return told ? WEAPON_WAYS[told] : '';
}

function InHand({ holds }: { holds: PlayerHolds }) {
  const now = useReading(doing), ways = useWays(), named = useControlNames();
  return <p className="ui-over">{called(holds)}{(now || ways) && <><br /><small>{named(now || ways)}</small></>}</p>;
}

/** `touch`: a finger takes the weapons, not a key. `short`: only they are there, and nothing is said about them. */
export default function Gear({ touch, short }: { touch: boolean; short: boolean }) {
  const stock = useGameStore((s) => s.inventory), pieces = useGameStore((s) => s.pieces), active = useGameStore((s) => s.activeInputDevice);
  const settings = useAppStore((s) => s.settings), device = resolveInputDevice(settings.inputMode, active);
  // (whoever stands at an engine has both hands on it)
  const holds = useReading(() => (crewState.engineId ? null : playerHolds())), next = useReading(nextWeapon);
  // on a pad one button goes through them all: it hangs under the one it takes next
  const cap = (slot: WeaponSlot) => {
    if (touch) return undefined;
    if (device !== 'gamepad') return controlLabel(slot, device, settings);
    return slot === next ? controlLabel('swapWeapon', device, settings) : undefined;
  };
  return (
    <>
      {holds && !short && <InHand holds={holds} />}
      <div className="ui-belt" role="group" aria-label="Weapons and tools">
        {WEAPON_SLOTS.filter((slot) => ownsWeapon(slot, stock)).map((slot) => {
          const fists = slot === 'sword' && !!holds && holds.has === 'fists', needs = SHOOTS[slot], own = inHand(pieces, slot);
          return (
            <Slot
              atOnce
              key={slot} mark={fists ? 'hand' : ITEMS[slot].mark ?? 'sword'} name={fists ? 'Bare fists' : own ? nameOf(own) : ITEMS[slot].name}
              many={needs && (stock[needs] ?? 0)} cap={cap(slot)} on={fists || holds?.has === slot} onPress={touch ? () => readyWeapon(slot) : undefined}
            />
          );
        })}
        {!short && TOOLS.filter(([item]) => (stock[item] ?? 0) > 0).map(([item, hand]) => (
          <Slot key={item} small mark={ITEMS[item].mark ?? 'hammer'} name={ITEMS[item].name} on={holds?.has === hand} />
        ))}
      </div>
    </>
  );
}
