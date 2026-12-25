'use client';
// CLN-27 · what the build view draws over the ground, out of BuildController.tsx: the pieces that a press of the button would
// set down, as they would stand there; the wrecking tool's patch, and what it would take; and the spade's. What is drawn is
// worked out by BuildController and handed in: nothing is decided here.
import { useMemo } from 'react';
import { labAssetId, sizeFor, standsAt, type Placing } from '@/game/data/buildables';
import { frontOf, halvesOf } from '@/game/data/fronts';
import { labIsCorner } from '@/game/data/labCapabilities';
import { WATER_BANK } from '@/game/waterworks';
import type { GameState } from '@/game/store/gameStore';
import type { BuildRect, PlacedBuilding } from '@/game/types';
import { PASS, TONES } from '@/lib/seeThrough';
import Ghosts, { Footprints, type Ghost } from './Ghosts';

/** a piece where it would be set down, and whether it may stand there */
export interface Proposed extends Placing { ok: boolean }

/** the piece in hand */
export interface InHand extends Proposed {
  /** whether it goes wherever the cursor is, and not by the grid */
  free: boolean;
  /** where the wall is that it joins there, if there is one */
  joins: { x: number; z: number } | null;
}

export interface BuildGhostProps {
  /** all that a press of the button would set down: the piece in hand, the run that is drawn of it, or a blueprint's pieces */
  laying: readonly Proposed[];
  /** how far the button has been held for that, 0 to 1 */
  rising: number;
  /** the piece in hand, if it is that alone */
  held: InHand | null;
  /** how high the ground is that all of this is drawn over */
  ground: number;
  marquee: BuildRect | null;
  marqueeHits: readonly PlacedBuilding[];
  waterRect: BuildRect | null;
  waterEval: ReturnType<GameState['digPreview']>;
}

export default function BuildGhost({ laying, rising, held, ground, marquee, marqueeHits, waterRect, waterEval }: BuildGhostProps) {
  const ghosts = useMemo(() => laying.map((piece): Ghost => ({ ...piece, tone: piece.ok ? 'free' : 'refused' })), [laying]);
  // what the wrecking tool would take is told by the pieces themselves: a patch on the ground says nothing about the wall whose
  // far end happens to poke into it
  const going = useMemo(() => marqueeHits.map((piece): Ghost => ({ ...piece, tone: 'going' })), [marqueeHits]);
  return (
    <>
      <Footprints of={ghosts} />
      <Ghosts of={ghosts} rising={rising} />
      {held && <Marks {...held} />}
      {marquee && <Patch rect={marquee} y={ground + 0.05} color={TONES.refused} opacity={0.22} />}
      <Ghosts of={going} />
      {waterRect && <DigPatch rect={waterRect} {...waterEval} />}
    </>
  );
}

/** What is told about the piece in hand besides: which way it looks, that it goes by no grid, and what it joins. It is to be
 *  seen through whatever stands before it. */
function Marks({ ok, free, joins, ...at }: InHand) {
  const { type, x, y = 0, z, rot } = at, over = { transparent: true, opacity: 0.95, depthTest: false }, pass = PASS.marks;
  const stands = standsAt(at), wide = Math.max(...sizeFor(type, rot)) / 2;
  return (
    <>
      {/* where a wall has its outside, and where an engine shoots (data/fronts.ts). A corner turns a run either way, so there
          is no such way of its to point out */}
      {!labIsCorner(labAssetId(type)) && (
        <group position={[stands.x, y + 0.12, stands.z]} rotation-y={stands.turn + frontOf(type)}>
          <mesh position-z={halvesOf(type).along * stands.scale + 1.1} rotation-x={Math.PI / 2} renderOrder={pass}>
            <coneGeometry args={[0.55, 1.5, 4]} />
            <meshBasicMaterial color={ok ? '#eaffc9' : '#ffc9c9'} {...over} />
          </mesh>
        </group>
      )}
      {/* a piece off the grid looks just as one on it does from above */}
      {free && (
        <mesh position={[x, y + 0.1, z]} rotation-x={-Math.PI / 2} renderOrder={pass}>
          <ringGeometry args={[wide + 0.25, wide + 0.45, 24]} />
          <meshBasicMaterial color="#7fd4ff" {...over} />
        </mesh>
      )}
      {/* a gold seam where the two meet: that they do is something to see, and not to find out afterwards */}
      {joins && (
        <mesh position={[(joins.x + x) / 2, y + 0.14, (joins.z + z) / 2]} rotation-x={-Math.PI / 2} renderOrder={pass}>
          <planeGeometry args={[0.7, 0.7]} />
          <meshBasicMaterial color={TONES.planned} {...over} />
        </mesh>
      )}
    </>
  );
}

function Patch({ rect: { minX, maxX, minZ, maxZ }, y, color, opacity }: { rect: BuildRect; y: number; color: string; opacity: number }) {
  return (
    <mesh position={[(minX + maxX) / 2, y, (minZ + maxZ) / 2]} rotation-x={-Math.PI / 2}>
      <planeGeometry args={[maxX - minX, maxZ - minZ]} />
      <meshBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} />
    </mesh>
  );
}

/** Wave 12 · the bank that the spade would throw up, and the water in it: the shape that will be there. Both are red the
 *  moment it is refused (the rail says why), and sandy where it is filled in: that is ground coming back. */
function DigPatch({ rect, mode, problem }: { rect: BuildRect } & Pick<BuildGhostProps['waterEval'], 'mode' | 'problem'>) {
  const bank = {
    minX: rect.minX - WATER_BANK, maxX: rect.maxX + WATER_BANK, minZ: rect.minZ - WATER_BANK, maxZ: rect.maxZ + WATER_BANK,
  };
  return (
    <>
      <Patch rect={bank} y={0.05} color={problem ? TONES.refused : '#c9b878'} opacity={0.42} />
      <Patch rect={rect} y={0.09} color={problem ? '#8a2a20' : mode === 'fill' ? '#a08a50' : '#3fa8d8'} opacity={0.6} />
    </>
  );
}
