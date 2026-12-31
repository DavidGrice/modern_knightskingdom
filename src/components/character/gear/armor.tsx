'use client';
// Worn armor, on a figure's head and body bones: a helmet, and a chestplate by one of three drawings (data/armor.ts), of whatever
// metal each was made of.
import { useLayoutEffect } from 'react';
import { createPortal } from '@react-three/fiber';
import { Mesh, type Object3D } from 'three';
import { mouldOf, type Making } from '@/game/crafting/designs';
import { materialsOf } from '@/lib/meshesOf';
import type { RiggedMinifig } from '@/lib/minifigRig';
import { pictureOn } from '@/lib/modelPictures';
import { useMould } from './Moulded';

/** how a piece of it was made, as far as one can see that */
export type Fitted = Pick<Making, 'plan' | 'metal'>;

/** What somebody wears of it, each piece where it belongs on them. */
export function Armour({ rig, helmet, plate }: { rig: RiggedMinifig; helmet: Fitted | null; plate: Fitted | null }) {
  return (
    <>
      {helmet && createPortal(<Helmet rig={rig} metal={helmet.metal} />, rig.joints.head)}
      {plate && createPortal(<Chestplate rig={rig} made={plate} />, rig.joints.body)}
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
function Helmet({ rig: { joints: { head } }, metal }: { rig: RiggedMinifig; metal: Fitted['metal'] }) {
  const helmet = useMould({ mould: 'helmet', metal }), hood = useMould({ mould: 'hood' });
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
function Chestplate({ rig: { joints: { body } }, made: { plan, metal } }: { rig: RiggedMinifig; made: Fitted }) {
  const plate = useMould({ mould: mouldOf({ kind: 'chestplate', plan }), metal });
  useLayoutEffect(() => (plate ? inPlaceOf(body) : undefined), [plate, body]);
  return plate && <group><primitive object={plate} /></group>;
}
