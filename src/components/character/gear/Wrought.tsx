'use client';
// A weapon as it was made (game/crafting/designs.ts): in the shape of its drawing, of its metal, with its grip, its jewels and what
// it was quenched in.
import { mouldOf, type Design } from '@/game/crafting/designs';
import Bow from './Bow';
import Jewels from './Jewels';
import Moulded, { type MeshProps } from './Moulded';
import Quenched from './Quenched';

export default function Wrought({ design, loaded = true, drawn, mesh }: {
  design: Design;
  /** whether a crossbow has a bolt on it, a bow an arrow */
  loaded?: boolean;
  /** how far a bow is drawn, 0 to 1; asked every frame */
  drawn?: () => number;
  mesh?: MeshProps;
}) {
  const { kind, metal, grip, jewels, element } = design, mould = mouldOf(design);
  return (
    <>
      {kind === 'longbow' ? <Bow {...{ metal, grip, loaded, drawn, mesh }} /> : <Moulded {...{ mould, metal, grip, mesh }} />}
      <Jewels {...{ mould, jewels, mesh }} />
      {element && <Quenched key={mould} {...{ mould, element, mesh }} />}
      {kind === 'crossbow' && loaded && <Moulded mould="bolt" metal={metal} grip={grip} mesh={mesh} />}
    </>
  );
}
