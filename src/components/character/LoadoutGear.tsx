'use client';
// What one of the player's own people is armed with and wears: a defender, Tam, a villager, and each of them in the equip
// panel's preview.
import { createPortal } from '@react-three/fiber';
import { loadoutArms } from '@/game/combat/fightClips';
import { chestplateTierOf } from '@/game/data/armor';
import type { MeleeTier } from '@/game/data/melee';
import type { DefenderLoadout, Villager } from '@/game/types';
import type { RiggedMinifig } from '@/lib/minifigRig';
import { Chestplate, Helmet } from './gear/armor';
import { WornCarrier } from './gear/carried';
import { Armed } from './gear/held';

export default function LoadoutGear({ rig, loadout, tier, gear, crossbow = true, carrier = true }: {
  /** nothing is hung until the figure's rig is ready */
  rig: RiggedMinifig | null;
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
}) {
  if (!rig) return null;
  const plate = chestplateTierOf(gear);
  return (
    <>
      <Armed rig={rig} arms={loadoutArms(loadout, crossbow)} tier={tier} />
      {gear?.helmet && createPortal(<Helmet rig={rig} />, rig.joints.head)}
      {plate && createPortal(<Chestplate tier={plate} />, rig.joints.body)}
      {carrier && gear?.carrier && createPortal(<WornCarrier tier={gear.carrier} />, rig.joints.hips)}
    </>
  );
}
