'use client';
// The placed pieces of the world the player is in: each as it stands, or as the building site that it still is.
//
// A castle is hundreds of pieces, and most of them are one of a few kinds of wall. So those that only stand there are drawn a
// kind at a time, all of it at once (InstancedPiece), and only what does something by itself is drawn by itself: a site, a
// gate, an engine, a cart, a fire.
import { memo, Suspense, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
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
import { groupBy } from '@/lib/groupBy';
import { same } from '@/lib/same';
import Campfire from './Campfire';
import Chapel from './Chapel';
import ConstructionSite from './ConstructionSite';
import Engine from './Engine';
import { InstancedPiece } from './InstancedProps';
import { usePlacesAbout } from '../realm/useAbout';
import JailModel from './JailModel';
import LitWindows, { glowOf, somebodyIn } from './LitWindows';
import { Jail, Opening, Quintain } from './MovingPieces';
import Piece from './Piece';
import { WeaponRail } from './Rail';
import RavenTower from './RavenTower';
import Torch from './Torch';
import { useWorldFrame } from './useWorldFrame';
import Lantern from './Lantern';
import Paddock from './Paddock';
import River, { Moat } from './River';
import RiverLight from './RiverLight';
import TownFountain from './TownFountain';
import TradeShip from './TradeShip';
import Watermill from './Watermill';
import SwanPond from './SwanPond';
import Waterfall from './Waterfall';
import Windmill from './Windmill';
import { FarmPlot, MarketStall, Smithy } from './Workplaces';

/** Where a piece is told from: a destination may be drawn in a frame of its own, which is moved to its `origin`
 *  (DestinationScope.tsx), and what is in there is told from that. */
interface From { origin: { readonly x: number; readonly z: number } }
interface Placed extends From { b: PlacedBuilding }
const NOWHERE_ELSE = { x: 0, z: 0 };

/** the pieces that are more than the models they are made of */
const OWN: Readonly<Record<string, (b: PlacedBuilding) => ReactNode>> = {
  campfire: () => <Campfire />,
  forge: () => <Smithy />,
  chapel: (b) => <Chapel {...b} />,
  raven_tower: () => <RavenTower />,
  windmill: ({ id }) => <Windmill id={id} />,
  swan_pond: ({ id }) => <SwanPond id={id} />,
  paddock: () => <Paddock />,
  town_fountain: () => <TownFountain />,
  lantern: () => <Lantern />,
  river: () => <River />,
  river_end: () => <River end />,
  moat: () => <Moat />,
  watermill: () => <Watermill />,
  waterfall: () => <Waterfall />,
  trade_ship: () => <TradeShip />,
  lighthouse: () => <RiverLight />,
  torch: () => <Torch />,
  market_stall: () => <MarketStall />,
  weapons_rack: () => <WeaponRail />,
  farmplot: ({ id }) => <FarmPlot id={id} />,
  quintain: ({ id }) => <Quintain id={id} />,
  c5_jail: ({ world = null }) => <JailModel world={world} />,
  c6_jail: (b) => <JailModel world={b.world ?? null} piece={b} />,
  'oc6094-2': (b) => <Jail {...b} />,
  oc6094b5: (b) => <Jail {...b} />,
};

/** whether the player can take it along */
const isCart = (type: string): boolean => !!(BUILDABLE_BY_ID[type].pushable || BUILDABLE_BY_ID[type].hitches);

/** whether it is a model that stands there, and nothing more */
const onlyStands = (b: PlacedBuilding): boolean => (
  isBuilt(b) && !OWN[b.type] && !isDoorLike(b.type) && !isCart(b.type) && !engineOf(b.type)
);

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

/** One that does something by itself, or is a site yet. */
const PlacedPiece = memo(function PlacedPiece({ b, origin }: Placed) {
  const Kind = isCart(b.type) ? Cart : Fixed;
  return (
    <group userData={{ pieces: [b.id] }}>
      <Suspense fallback={null}><Kind b={b} origin={origin} /></Suspense>
    </group>
  );
});

/** Those of one kind that only stand there. (Whatever happens to one piece, there is another list of all of them: the other
 *  kinds are drawn as they were.) */
const Alike = memo(function Alike({ type, of, origin }: From & { type: string; of: readonly PlacedBuilding[] }) {
  const nodes = useMemo(() => of.map((b) => {
    const { x, y, z, turn, scale } = standsAt(b);
    return { x: x - origin.x, y, z: z - origin.z, yaw: turn, scale };
  }), [of, origin]);
  return (
    <group name={type} userData={{ pieces: of.map(({ id }) => id) }}>
      <Suspense fallback={null}><InstancedPiece type={type} nodes={nodes} hit frustumCulled /></Suspense>
    </group>
  );
}, same);

/** which piece the mouse is on: the nearest of all that lie behind one another there */
function pieceUnder({ intersections, eventObject }: ThreeEvent<MouseEvent>): string {
  const { object, instanceId } = intersections.find((hit) => hit.eventObject === eventObject)!, row: number = instanceId ?? object.userData.row ?? 0;
  let of = object;
  while (!of.userData.pieces) of = of.parent!;
  return of.userData.pieces[row];
}

/** the piece that a button of the mouse went down over */
let pressed: string | undefined;
function press(e: ThreeEvent<PointerEvent>): void { pressed = pieceUnder(e); }

/** Which piece is clicked on. It is none if the button went down over another: the mouse may have slipped, or the view has moved
 *  under it, and what is taken down is gone. */
function clickedOn(e: ThreeEvent<MouseEvent>): string | undefined {
  const id = pieceUnder(e);
  return id === pressed ? id : undefined;
}

/** L72 · A click on a piece while building asks what is to be done with it (moving it is one of the answers), unless the
 *  button is wanted for something else: to set down what is in hand, or to draw the wrecking tool's patch. */
function askAbout(e: ThreeEvent<MouseEvent>): void {
  const { buildSelection, movingBuilding, buildTool, openBuildingMenu } = useGameStore.getState(), id = clickedOn(e);
  if (!id || buildSelection || movingBuilding || buildTool === 'demolish') return;
  e.stopPropagation();
  openBuildingMenu(id);
}
/** ...and one with the right button takes it down */
function takeDown(e: ThreeEvent<MouseEvent>): void {
  const id = clickedOn(e);
  if (!id) return;
  e.stopPropagation();
  e.nativeEvent.preventDefault();
  useGameStore.getState().removeBuilding(id);
}

/** the light in the windows of a house that somebody is in */
function Lit({ b, origin }: Placed) {
  const { x, y, z, turn, scale } = standsAt(b);
  return <group position={[x - origin.x, y, z - origin.z]} rotation-y={turn} scale={scale}><LitWindows type={b.type} isIn={() => somebodyIn(b.id)} /></group>;
}

/** Every piece of one world, but for the keep's own: that is there only for the player to act on, and what there is to see
 *  of the keep is SiteAssembly.tsx's. (To ask what the mouse is on costs time, with every press of a button: they listen to
 *  it only while the player builds.) */
function PiecesOf({ world, origin }: { world: string | null } & From) {
  const buildings = useGameStore((s) => s.buildings), building = useGameStore((s) => s.buildMode);
  const [kinds, others, windows] = useMemo(() => {
    const pieces = buildingsIn(buildings, world).filter(({ type }) => type !== 'keep' && BUILDABLE_BY_ID[type]);
    return [groupBy(pieces.filter(onlyStands), (b) => b.type), pieces.filter((b) => !onlyStands(b)), pieces.filter((b) => isBuilt(b) && glowOf(b.type))] as const;
  }, [buildings, world]);
  return (
    <>
      <group {...(building && { onPointerDown: press, onClick: askAbout, onContextMenu: takeDown })}>
        {[...kinds].map(([type, of]) => <Alike key={type} type={type} of={of} origin={origin} />)}
        {others.map((b) => <PlacedPiece key={b.id} b={b} origin={origin} />)}
      </group>
      {windows.map((b) => <Lit key={b.id} b={b} origin={origin} />)}
    </>
  );
}

/** the pieces of the place the player is in, and of those they can see from there, but for what is drawn in a frame of its own */
export default function Buildings() {
  return usePlacesAbout().filter((world) => !SCOPED_DESTINATIONS.has(world ?? '')).map((world) => <PiecesOf key={world} world={world} origin={NOWHERE_ELSE} />);
}

/** ...and those of one that is (Stage 1, 2026-08-20): mounted in that frame */
export const DestinationBuildings = ({ dest }: { dest: WorldDestination }) => <PiecesOf world={dest.id} origin={dest.origin} />;
