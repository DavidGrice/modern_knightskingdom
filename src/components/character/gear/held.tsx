'use client';
// What figures have in their hands. Each thing goes through the ring of a hand's fingers (a rig's `grips`), as the original's
// figures hold theirs, so it is in the hand whatever the arm does. The player's own two hands in first person hold the same
// things in the same way (fps/Viewmodel.tsx).
import { useEffect } from 'react';
import { createPortal } from '@react-three/fiber';
import type { MeleeTier } from '@/game/data/melee';
import type { InHand } from '@/game/inHand';
import type { RiggedMinifig } from '@/lib/minifigRig';
import type { Steel } from '@/lib/rig/moulds';
import { BURDENS } from '@/lib/rig/stances';
import Bow from './Bow';
import Moulded, { type MeshProps } from './Moulded';
import { Hammer, Pickaxe, Rod } from './tools';

/** whose shield: the King's lion or Cedric's bull */
export type Crest = 'lion' | 'bull';

/** what the forge makes of a sword's or a halberd's steel, rung by rung: in the end the silver of the King's sword, and the
 *  gold of his crown */
const STEEL: Record<MeleeTier, Steel | undefined> = { base: undefined, forged: 'blued', crested: 'silver', legendary: 'gold' };
/** (the last two swords are great swords, which in the original only the King and Cedric have) */
const swordOf = (tier: MeleeTier) => tier === 'crested' || tier === 'legendary' ? 'greatsword' : 'sword';

interface Holding {
  has: InHand;
  tier?: MeleeTier;
  /** whether a crossbow has a bolt on it, a bow an arrow */
  loaded?: boolean;
  /** how far a bow is drawn, 0 to 1; asked every frame */
  drawn?: () => number;
  mesh?: MeshProps;
}

/** what the right hand has of it: all but a bow */
export function InRightHand({ has, tier = 'base', loaded = true, mesh }: Holding) {
  switch (has) {
    case 'sword': return <Moulded mould={swordOf(tier)} steel={STEEL[tier]} mesh={mesh} />;
    case 'halberd': return <Moulded mould="halberd" steel={STEEL[tier]} mesh={mesh} />;
    case 'greatsword': case 'axe': case 'spear': case 'lance': return <Moulded mould={has} mesh={mesh} />;
    case 'crossbow': return (
      <>
        <Moulded mould="crossbow" mesh={mesh} />
        {loaded && <Moulded mould="bolt" mesh={mesh} />}
      </>
    );
    case 'pickaxe': return <Pickaxe mesh={mesh} />;
    case 'hammer': return <Hammer mesh={mesh} />;
    case 'rod': return <Rod mesh={mesh} />;
    case 'spell': return <SpellGlow />;
    default: return null;
  }
}

/** what the left hand has: a bow, or else a shield */
export function InLeftHand({ has, shield, loaded, drawn, mesh }: Omit<Holding, 'tier'> & { shield: Crest | null }) {
  if (has === 'longbow') return <Bow loaded={loaded} drawn={drawn} mesh={mesh} />;
  return shield && <Moulded mould={shield === 'lion' ? 'lionshield' : 'bullshield'} mesh={mesh} />;
}

/** A caster's weapon: a small light in the casting hand. */
function SpellGlow() {
  return (
    <>
      <pointLight color="#a855f7" intensity={1.2} distance={2.5} decay={2} />
      <mesh>
        <sphereGeometry args={[0.07, 10, 10]} />
        <meshStandardMaterial color="#a855f7" emissive="#a855f7" emissiveIntensity={2.2} />
      </mesh>
    </>
  );
}

/** A figure's weapon and shield in its hands, and its left arm out before it for what that one carries. */
export function Armed({ rig, arms: { weapon, shield }, crest = 'lion', ...holding }: Omit<Holding, 'has' | 'mesh'> & {
  rig: RiggedMinifig;
  arms: { weapon: InHand; shield: boolean };
  crest?: Crest;
}) {
  const burden = weapon === 'longbow' ? BURDENS.bow : shield ? BURDENS[crest] : null;
  useEffect(() => {
    rig.animator.carry(burden);
    return () => rig.animator.carry(null);
  }, [rig, burden]);
  return (
    <>
      {createPortal(<InRightHand has={weapon} {...holding} />, rig.grips.right)}
      {createPortal(<InLeftHand has={weapon} shield={shield ? crest : null} {...holding} />, rig.grips.left)}
    </>
  );
}
