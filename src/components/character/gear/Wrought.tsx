'use client';
// A weapon as it was made (game/crafting/designs.ts): in the shape of its drawing, of its metal and with its grip.
import { mouldOf, type Design } from '@/game/crafting/designs';
import Bow from './Bow';
import Moulded, { type MeshProps } from './Moulded';

export default function Wrought({ design, loaded = true, drawn, mesh }: {
  design: Design;
  /** whether a crossbow has a bolt on it, a bow an arrow */
  loaded?: boolean;
  /** how far a bow is drawn, 0 to 1; asked every frame */
  drawn?: () => number;
  mesh?: MeshProps;
}) {
  const { kind, metal, grip } = design;
  if (kind === 'longbow') return <Bow {...{ metal, grip, loaded, drawn, mesh }} />;
  return (
    <>
      <Moulded mould={mouldOf(design)} metal={metal} grip={grip} mesh={mesh} />
      {kind === 'crossbow' && loaded && <Moulded mould="bolt" metal={metal} grip={grip} mesh={mesh} />}
    </>
  );
}
