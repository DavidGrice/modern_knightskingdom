'use client';
// Small home props marking where Alric and Beda actually live, so the
// starter-village corner (data/npcs.ts) reads as lived-in rather than two
// minifigs standing in an empty field. Where they stand is data
// (data/world.ts's VILLAGE_HUTS), which the merchant's way reads too.
import LitWindows from './LitWindows';
import Piece from './Piece';
import { HUT_PIECE, VILLAGE_HUTS } from '@/game/data/world';

export default function StarterVillage() {
  return (
    <>
      {VILLAGE_HUTS.map((h, i) => (
        <group key={i} position={[h.x, 0, h.z]} rotation-y={h.yaw}>
          <Piece type={HUT_PIECE} />
          <LitWindows type={HUT_PIECE} />
        </group>
      ))}
    </>
  );
}
