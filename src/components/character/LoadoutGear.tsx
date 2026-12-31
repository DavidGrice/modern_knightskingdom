'use client';
// What one of the player's own people is armed with and wears: a defender, Tam, a villager, and each of them in the equip
// panel's preview.
import { createPortal } from '@react-three/fiber';
import { loadoutArms } from '@/game/combat/fightClips';
import { standard, type Kind } from '@/game/crafting/designs';
import { heldBy, isWeaponPiece } from '@/game/crafting/pieces';
import { chestplateTierOf, PLAN_BY_TIER } from '@/game/data/armor';
import type { MeleeTier } from '@/game/data/melee';
import { useGameStore, type GameState } from '@/game/store/gameStore';
import type { DefenderLoadout, Villager } from '@/game/types';
import type { RiggedMinifig } from '@/lib/minifigRig';
import { Armour } from './gear/armor';
import { WornCarrier } from './gear/carried';
import { Armed } from './gear/held';

export default function LoadoutGear({ rig, who, loadout, tier, gear, crossbow = true, carrier = true, torch }: {
  /** nothing is hung until the figure's rig is ready */
  rig: RiggedMinifig | null;
  /** whose it is: a villager's id, or Tam's. What they have is then shown as it was made; else as the forge always makes it */
  who?: string;
  /** what he fights with; undefined = bare-handed. Whoever passes it decides what an unset loadout means: a defender's
   *  stays undefined, Tam's falls back to sword and shield (Companion.tsx). */
  loadout?: DefenderLoadout;
  /** the forge's tier of the sword or halberd; undefined = base */
  tier?: MeleeTier;
  gear?: Villager['gear'];
  /** false for Tam, who fights hand to hand: his loadout has no 'bow' by type, and a save that says so anyway leaves him
   *  bare-handed */
  crossbow?: boolean;
  /** false for Tam: a carrier is part of the gear he shares with the villagers, but he hauls nothing */
  carrier?: boolean;
  /** whether he has a torch in his left hand when it is dark, if nothing else is in it */
  torch?: boolean;
}) {
  // (each piece stays the same one until something about it changes)
  const pieceOf = (kind: Kind) => (s: GameState) => (who === undefined ? null : heldBy(s.pieces, who, kind));
  const shield = useGameStore(pieceOf('shield')), helmet = useGameStore(pieceOf('helmet')), plate = useGameStore(pieceOf('chestplate'));
  const weapon = useGameStore(pieceOf(loadout === 'halberd' ? 'halberd' : loadout === 'bow' ? 'crossbow' : 'sword'));
  if (!rig) return null;
  const worn = chestplateTierOf(gear);
  return (
    <>
      <Armed rig={rig} arms={loadoutArms(loadout, crossbow)} tier={tier} design={weapon && isWeaponPiece(weapon) ? weapon : null} shieldMetal={shield?.metal} torch={torch} />
      <Armour rig={rig} helmet={gear?.helmet ? helmet ?? standard('helmet', 'base') : null} plate={worn && (plate ?? standard('chestplate', PLAN_BY_TIER[worn]))} />
      {carrier && gear?.carrier && createPortal(<WornCarrier tier={gear.carrier} />, rig.joints.hips)}
    </>
  );
}
