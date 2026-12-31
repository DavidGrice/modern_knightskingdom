'use client';
// What figures have in their hands. Each thing goes through the ring of a hand's fingers (a rig's `grips`), as the original's
// figures hold theirs, so it is in the hand whatever the arm does. The player's own two hands in first person hold the same
// things in the same way (fps/Viewmodel.tsx).
import { useEffect } from 'react';
import { createPortal } from '@react-three/fiber';
import { standard, type Design } from '@/game/crafting/designs';
import { LIGHTS } from '@/game/data/lights';
import type { MeleeTier } from '@/game/data/melee';
import type { InHand } from '@/game/inHand';
import type { Metal } from '@/game/crafting/materials';
import type { RiggedMinifig } from '@/lib/minifigRig';
import { BURDENS } from '@/lib/rig/stances';
import Shine from '@/components/world/Shine';
import { ByTorchlight } from './Firebrand';
import Moulded, { type MeshProps } from './Moulded';
import { Hammer, Pickaxe, Rod } from './tools';
import Wrought from './Wrought';

/** whose shield: the King's lion or Cedric's bull */
export type Crest = 'lion' | 'bull';

interface Holding {
  has: InHand;
  /** a weapon as somebody had it made */
  design?: Design | null;
  /** ...and without that, by which drawing a sword or a halberd is as the forge always makes it */
  tier?: MeleeTier;
  /** what the rim and the back of the shield are of, if not as the original's */
  shieldMetal?: Metal;
  /** whether a crossbow has a bolt on it, a bow an arrow */
  loaded?: boolean;
  /** how far a bow is drawn, 0 to 1; asked every frame */
  drawn?: () => number;
  mesh?: MeshProps;
}

/** what the right hand has of it: all but a bow */
export function InRightHand({ has, tier = 'base', design, loaded = true, mesh }: Holding) {
  switch (has) {
    case 'sword': case 'halberd': return <Wrought design={design ?? standard(has, tier)} mesh={mesh} />;
    case 'spear': case 'crossbow': return <Wrought design={design ?? standard(has, 'base')} loaded={loaded} mesh={mesh} />;
    case 'greatsword': case 'axe': case 'lance': return <Moulded mould={has} mesh={mesh} />;
    case 'pickaxe': return <Pickaxe mesh={mesh} />;
    case 'hammer': return <Hammer mesh={mesh} />;
    case 'rod': return <Rod mesh={mesh} />;
    case 'spell': return <SpellGlow />;
    default: return null;
  }
}

/** what the left hand has: a bow, or else a shield */
export function InLeftHand({ has, design, shield, shieldMetal, loaded, drawn, mesh }: Omit<Holding, 'tier'> & { shield: Crest | null }) {
  if (has === 'longbow') return <Wrought design={design ?? standard(has, 'base')} loaded={loaded} drawn={drawn} mesh={mesh} />;
  return shield && <Moulded mould={shield === 'lion' ? 'lionshield' : 'bullshield'} metal={shieldMetal} mesh={mesh} />;
}

/** A caster's weapon: a small light in the casting hand. */
function SpellGlow() {
  return (
    <>
      <Shine light={LIGHTS.spellInHand} />
      <mesh>
        <sphereGeometry args={[0.07, 10, 10]} />
        <meshStandardMaterial color="#a855f7" emissive="#a855f7" emissiveIntensity={2.2} />
      </mesh>
    </>
  );
}

/** A figure's weapon and shield in its hands, and its left arm out before it for what that one carries. */
export function Armed({ rig, arms: { weapon, shield }, crest = 'lion', torch = false, ...holding }: Omit<Holding, 'has' | 'mesh'> & {
  rig: RiggedMinifig;
  arms: { weapon: InHand; shield: boolean };
  crest?: Crest;
  /** whether they carry a torch when it is dark, if their left hand is free */
  torch?: boolean;
}) {
  const burden = weapon === 'longbow' ? BURDENS.bow : shield ? BURDENS[crest] : null;
  useEffect(() => {
    if (!burden) return; // (a torch may have the arm)
    rig.animator.carry(burden);
    return () => rig.animator.carry(null);
  }, [rig, burden]);
  return (
    <>
      {createPortal(<InRightHand has={weapon} {...holding} />, rig.grips.right)}
      {createPortal(<InLeftHand has={weapon} shield={shield ? crest : null} {...holding} />, rig.grips.left)}
      {torch && !burden && <ByTorchlight rig={rig} />}
    </>
  );
}
