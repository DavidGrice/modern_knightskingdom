'use client';
// Pieces of the catalogue on which something moves as they stand there: what opens and shuts (types/world.ts's isDoorLike),
// and the quintain, which goes round when somebody strikes it. (The siege engines have a file of their own, Engine.tsx.)
//
// Each is there at first as it was left, and moves only from then on: a gate does not open once more whenever its world is
// drawn again.
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { BUILDABLE_BY_ID, labAssetId } from '@/game/data/buildables';
import { quintainSpins } from '@/game/quintain';
import { useGameStore } from '@/game/store/gameStore';
import type { PlacedBuilding } from '@/game/types';
import { groupOf, groupOfKind, movingPartsOf } from '@/lib/movingParts';
import { usePiece } from './Piece';
import { useWorldFrame } from './useWorldFrame';

/** Has something go where `goal` says, up to it by `up` a second and down by `down`: `put` puts it where it is by now. */
function useGoes(goal: () => number, put: (at: number) => void, up: number, down = up): void {
  const at = useRef(NaN);
  const go = (dt: number) => {
    const to = goal(), from = Number.isNaN(at.current) ? to : at.current;
    const next = to > from ? Math.min(to, from + up * dt) : Math.max(to, from - down * dt);
    if (next === at.current) return;
    at.current = next;
    put(next);
  };
  useLayoutEffect(() => go(0), []);
  useWorldFrame((_, dt) => go(dt));
}

/** a portcullis is hauled up (metres a second), and let down at a run */
const HAULED = 2, LET_DOWN = 5;

interface Opens { type: string; open: boolean }

/** How far the portcullis of a castle's gate goes up into the wall over it, in units of its file: as high as it has to for
 *  somebody on horseback. A good part of it is to be seen over the battlement then, as it is on the original's. */
const RAISED = 19 * 3.2;

/** a castle's gate, by itself or between its two towers */
export function Gate({ type, open }: Opens) {
  const piece = usePiece(type), { unit } = BUILDABLE_BY_ID[type].made!;
  const [instance, portcullis, shut] = useMemo(() => {
    const copy = piece.clone(true), bars = groupOfKind(copy, 'portcullis');
    return [copy, bars, bars.position.y] as const;
  }, [piece]);
  // (its file is upside down: what goes up there goes down)
  useGoes(() => (open ? RAISED : 0), (up) => { portcullis.position.y = shut - up; }, HAULED / unit, LET_DOWN / unit);
  return <primitive object={instance} name={type} />;
}

/** how far a door or a window stands open, which is a little more than square to its wall, and how fast it goes there
 *  (radians, and a second) */
const OPENED = THREE.MathUtils.degToRad(100), SWUNG = 4;

/** a door, or a window: its leaf turns on its hinges, away from its frame */
function Leaf({ type, open }: Opens) {
  const piece = usePiece(type);
  const [instance, leaf, hinges] = useMemo(() => {
    const copy = piece.clone(true), [part] = movingPartsOf(labAssetId(type))!.moves;
    return [copy, groupOf(copy, part)!, new THREE.Vector3().fromArray(part.axle!)] as const;
  }, [piece, type]);
  useGoes(() => (open ? OPENED : 0), (turn) => { leaf.quaternion.setFromAxisAngle(hinges, turn); }, SWUNG);
  return <primitive object={instance} name={type} />;
}

const OPENING = { gate: Gate, door: Leaf, window: Leaf };

/** a placed gate, door or window: all are open until somebody shuts them */
export function Opening({ id, type }: PlacedBuilding) {
  const open = useGameStore((s) => s.gateOpen[id] ?? true), Kind = OPENING[type as keyof typeof OPENING];
  return <Kind type={type} open={open} />;
}

/** The post stays where it is, and the beam on it goes round: by so much for every blow that it has had (game/quintain.ts). */
export function Quintain({ id }: { id: string }) {
  const piece = usePiece('quintain');
  const [instance, beam] = useMemo(() => {
    const copy = piece.clone(true);
    return [copy, groupOfKind(copy, 'beam')] as const;
  }, [piece]);
  useGoes(() => quintainSpins[id] ?? 0, (turn) => { beam.rotation.y = -turn; }, 9);
  return <primitive object={instance} name="quintain" />;
}
