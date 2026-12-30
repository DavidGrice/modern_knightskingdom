'use client';
// Worn armor, on a figure's head and body bones: a helmet, and a chestplate in three tiers (data/armor.ts).
import { useLayoutEffect } from 'react';
import { createPortal } from '@react-three/fiber';
import { Mesh, type Object3D } from 'three';
import type { ChestplateTier } from '@/game/types';
import { materialsOf } from '@/lib/meshesOf';
import type { RiggedMinifig } from '@/lib/minifigRig';
import { pictureOn } from '@/lib/modelPictures';
import type { Made } from '@/lib/rig/moulds';
import { useMould } from './Moulded';

/** What somebody wears of it, each piece where it belongs on them. */
export function Armour({ rig, helmet, plate }: { rig: RiggedMinifig; helmet: boolean; plate: ChestplateTier | null }) {
  return (
    <>
      {helmet && createPortal(<Helmet rig={rig} />, rig.joints.head)}
      {plate && createPortal(<Chestplate rig={rig} tier={plate} />, rig.joints.body)}
    </>
  );
}

/** what a figure itself has on a bone: meshes, and what it wears hangs beside them in a group */
const ownOf = (bone: Object3D): Mesh[] => bone.children.filter((part): part is Mesh => part instanceof Mesh);

/** Something is worn in place of that. What this gives back takes it off again. */
function inPlaceOf(bone: Object3D): () => void {
  const own = ownOf(bone);
  for (const part of own) part.visible = false;
  return () => { for (const part of own) part.visible = true; };
}

/** The helmet of the original's knights, its visor up, over the hood of mail that they have under it: worn in place of
 *  whatever the figure has on its head, and out of it looks the figure's own face. */
function Helmet({ rig: { joints: { head } } }: { rig: RiggedMinifig }) {
  const helmet = useMould({ mould: 'helmet' }), hood = useMould({ mould: 'hood' });
  useLayoutEffect(() => {
    if (!helmet || !hood) return;
    const face = ownOf(head).flatMap(materialsOf).find(pictureOn);
    if (face) hood.material = materialsOf(hood).map((material) => (pictureOn(material) ? face : material));
    return inPlaceOf(head);
  }, [helmet, hood, head]);
  return helmet && hood && (
    <group>
      <primitive object={helmet} />
      <primitive object={hood} />
    </group>
  );
}

/** The original's knights have their armor printed on their chests, so whoever wears a plate has a chest like that in place of
 *  their own, and what is not printed on it is of metal. */
const PLATES: Record<ChestplateTier, Made> = {
  iron: { mould: 'knightly', metal: 'steel' }, forged: { mould: 'gilded', metal: 'blued' }, crested: { mould: 'royal', metal: 'gold' },
};

function Chestplate({ rig: { joints: { body } }, tier }: { rig: RiggedMinifig; tier: ChestplateTier }) {
  const plate = useMould(PLATES[tier]);
  useLayoutEffect(() => (plate ? inPlaceOf(body) : undefined), [plate, body]);
  return plate && <group><primitive object={plate} /></group>;
}
