'use client';
// The placed pieces of the world the player is in: each as it stands, or as the building site that it still is.
import { memo, Suspense, useLayoutEffect, useRef, type ReactNode } from 'react';
import type { ThreeEvent } from '@react-three/fiber';
import type * as THREE from 'three';
import { buildingsIn } from '@/game/byWorld';
import { cartLivePos } from '@/game/carts';
import { BUILDABLE_BY_ID, standsAt } from '@/game/data/buildables';
import { engineOf } from '@/game/data/engines';
import { SCOPED_DESTINATIONS, type WorldDestination } from '@/game/data/worlds';
import { engineAtWork } from '@/game/engines';
import { useGameStore } from '@/game/store/gameStore';
import { isBuilt, isDoorLike, type PlacedBuilding } from '@/game/types';
import ConstructionSite from './ConstructionSite';
import Engine from './Engine';
import { Bed, Campfire, FarmPlot, Forge, MarketStall } from './Handmade';
import JailModel from './JailModel';
import { Opening, Quintain } from './MovingPieces';
import Piece from './Piece';
import { WeaponRail } from './Rail';
import Torch from './Torch';
import { useWorldFrame } from './useWorldFrame';

/** Where a piece is told from: a destination may be drawn in a frame of its own, which is moved to its `origin`
 *  (DestinationScope.tsx), and what is in there is told from that. */
interface Placed { b: PlacedBuilding; origin: { readonly x: number; readonly z: number } }
const NOWHERE_ELSE = { x: 0, z: 0 };

/** the pieces that are more than the models they are made of, or of which there are none */
const OWN: Readonly<Record<string, (b: PlacedBuilding) => ReactNode>> = {
  campfire: () => <Campfire />,
  forge: () => <Forge />,
  torch: () => <Torch />,
  bed: () => <Bed />,
  market_stall: () => <MarketStall />,
  weapons_rack: ({ type }) => <WeaponRail width={BUILDABLE_BY_ID[type].size[0]} />,
  farmplot: ({ id }) => <FarmPlot id={id} />,
  quintain: ({ id }) => <Quintain id={id} />,
  c5_jail: ({ world = null }) => <JailModel world={world} />,
  c6_jail: (b) => <JailModel world={b.world ?? null} piece={b} />,
};

/** what of it there is to see, finished or not, within the group that stands where it does */
function looksOf(b: PlacedBuilding): ReactNode {
  if (!isBuilt(b)) return <ConstructionSite type={b.type} progress={b.built ?? 0} ground={b.y ?? 0} scale={b.scale} />;
  if (isDoorLike(b.type)) return <Opening {...b} />;
  return OWN[b.type]?.(b) ?? <Piece type={b.type} />;
}

/** One that stays where it is. (Where its stone is it stops you too: standsAt has the shift that lines the two up, L65.) */
function Fixed({ b, origin }: Placed) {
  const { x, y, z, turn, scale } = standsAt(b), at: [number, number, number] = [x - origin.x, y, z - origin.z];
  if (isBuilt(b) && engineOf(b.type)) return <Engine type={b.type} work={() => engineAtWork(b.id)} position={at} yaw={turn} scale={scale} />;
  return <group position={at} rotation-y={turn} scale={scale}>{looksOf(b)}</group>;
}

/** A cart is where it was left, or while the player has it along with them, where it is by now (game/carts.ts). */
function Cart({ b, origin }: Placed) {
  const cart = useRef<THREE.Group>(null);
  const put = () => {
    const { x, y, z, turn } = cartLivePos[b.id] ?? standsAt(b);
    cart.current?.position.set(x - origin.x, y, z - origin.z);
    cart.current?.rotation.set(0, turn, 0);
  };
  useLayoutEffect(put);
  useWorldFrame(put);
  return <group ref={cart} scale={b.scale ?? 1}>{looksOf(b)}</group>;
}

/** L72 · A click on a piece while building asks what is to be done with it (moving it is one of the answers), unless the
 *  button is wanted for something else: to set down what is in hand, or to draw the wrecking tool's patch. */
function askAbout(e: ThreeEvent<MouseEvent>, id: string): void {
  const { buildMode, buildSelection, movingBuilding, buildTool, openBuildingMenu } = useGameStore.getState();
  if (!buildMode || buildSelection || movingBuilding || buildTool === 'demolish') return;
  e.stopPropagation();
  openBuildingMenu(id);
}
/** ...and one with the right button takes it down */
function takeDown(e: ThreeEvent<MouseEvent>, id: string): void {
  const { buildMode, removeBuilding } = useGameStore.getState();
  if (!buildMode) return;
  e.stopPropagation();
  e.nativeEvent.preventDefault();
  removeBuilding(id);
}

/** (Whatever happens to one piece, there is another list of all of them: the others are drawn as they were.) */
const PlacedPiece = memo(function PlacedPiece({ b, origin }: Placed) {
  const { pushable, hitches } = BUILDABLE_BY_ID[b.type], Kind = pushable || hitches ? Cart : Fixed;
  return (
    <group onClick={(e) => askAbout(e, b.id)} onContextMenu={(e) => takeDown(e, b.id)}>
      <Suspense fallback={null}><Kind b={b} origin={origin} /></Suspense>
    </group>
  );
});

/** Every piece of one world, but for the keep's own: that is there only for the player to act on, and what there is to see
 *  of the keep is SiteAssembly.tsx's. */
function PiecesOf({ world, origin }: { world: string | null; origin: Placed['origin'] }) {
  const buildings = useGameStore((s) => s.buildings);
  return buildingsIn(buildings, world)
    .filter(({ type }) => type !== 'keep' && BUILDABLE_BY_ID[type])
    .map((b) => <PlacedPiece key={b.id} b={b} origin={origin} />);
}

/** the pieces of the world the player is in, unless that is drawn in a frame of its own */
export default function Buildings() {
  const destination = useGameStore((s) => s.destination);
  return !SCOPED_DESTINATIONS.has(destination ?? '') && <PiecesOf world={destination ?? null} origin={NOWHERE_ELSE} />;
}

/** ...and those of one that is (Stage 1, 2026-08-20): mounted in that frame */
export const DestinationBuildings = ({ dest }: { dest: WorldDestination }) => <PiecesOf world={dest.id} origin={dest.origin} />;
