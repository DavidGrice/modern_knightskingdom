'use client';
// The living chessboard in the Queen's Gardens (game/chess/board.ts): whoever stands on it or has been taken from it, and an arrow
// or a bolt while one is in the air. Everything is told from the middle of the board.
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { CLIPS, clipsOf, type Actor } from '@/game/chess/acting';
import { BOARD_AT, living, type Board } from '@/game/chess/board';
import { DRESSES } from '@/game/chess/people';
import { sideOf } from '@/game/chess/squares';
import { TOWERS } from '@/game/chess/tower';
import { openBoard } from '@/game/chess/yours';
import { figureTurn } from '@/game/facing';
import { GRAPHICS_PROFILES } from '@/game/graphicsProfiles';
import { playerState } from '@/game/playerState';
import { useAppStore } from '@/game/store/appStore';
import { shellOf } from '@/lib/fold';
import { SADDLE_Y, TAIL } from '@/lib/horses';
import { materialsOf, meshesOf } from '@/lib/meshesOf';
import { preloadClip, type RiggedMinifig } from '@/lib/minifigRig';
import { ON_A_SEAT, SEATED, type Stance } from '@/lib/rig/stances';
import { Armed } from '../character/gear/held';
import RiggedFigure from '../character/RiggedFigure';
import { Shaft, UP } from '../combat/Bolts';
import { Laid } from '../world/Piece';
import RiggedProp from '../world/RiggedProp';
import { useWorldFrame } from '../world/useWorldFrame';

/** whoever sleeps lets the head hang */
const NODS: Stance = { head: [0, -38, 0] };
/** a horse rears over its hind legs, so far behind its rider (metres) */
const HIND = TAIL * 0.6;
/** from farther off than this nobody can tell who they are (metres); on the Performance quality it is where all figures end */
const SEEN = 130;

const farFrom = ({ x, z }: Actor): number => Math.hypot(BOARD_AT.x + x - playerState.x, BOARD_AT.z + z - playerState.z);
const isShown = (a: Actor): boolean => farFrom(a) < (GRAPHICS_PROFILES[useAppStore.getState().settings.graphicsQuality].characterLodDistance ?? SEEN);

/** Farther off than this whoever only stands or sits there is one shape in their colors (metres). All of them are some 450 meshes, and
 *  each of those is told to the graphics card by itself, and again for its shadow: at the gate of the gardens, from where one can
 *  hardly make them out, that was a third of every frame. */
const ONE = 45;
/** how often it is asked whether they look otherwise by now (seconds) */
const LOOK_EVERY = 1;
const PLAIN = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide });
/** Shows `one` in the place of `own`, of which it is made as soon as that has been the same for a while: clothes and arms come one by one. */
function useOneShape(a: Actor) {
  const own = useRef<THREE.Group>(null), one = useRef<THREE.Mesh>(null);
  const [state] = useState(() => ({ wait: LOOK_EVERY * Math.random(), seen: '', drawn: '', shape: null as THREE.BufferGeometry | null }));
  useEffect(() => () => { state.shape?.dispose(); }, [state]);
  useWorldFrame((_, dt) => {
    if (!own.current || !one.current) return;
    const isStill = farFrom(a) > ONE && isShown(a) && !a.going && a.play.clip === CLIPS.rests;
    if (isStill && (state.wait -= dt) <= 0) {
      state.wait = LOOK_EVERY;
      const meshes = meshesOf(own.current);
      // (their pictures come one by one as well)
      const now = `${meshes.map((mesh) => `${mesh.id}:${(materialsOf(mesh) as THREE.MeshStandardMaterial[]).filter(({ map }) => map?.image).length}`).join()} ${a.asleep}`;
      if (now !== state.drawn && now === state.seen && meshes.length) {
        state.shape?.dispose();
        one.current.geometry = state.shape = shellOf(own.current, true);
        state.drawn = now;
      } else if (now !== state.drawn) state.drawn = '';
      state.seen = now;
    }
    one.current.visible = isStill && !!state.drawn;
    own.current.visible = !one.current.visible;
  });
  return [own, one] as const;
}

function Chessman({ of: a }: { of: Actor }) {
  const group = useRef<THREE.Group>(null), leans = useRef<THREE.Group>(null), [rig, setRig] = useState<RiggedMinifig | null>(null);
  const [{ play, dress, going, asleep }, setSeen] = useState({ play: a.play, dress: a.dress, going: a.going, asleep: a.asleep });
  const [own, one] = useOneShape(a);
  const place = () => {
    if (!group.current || !leans.current) return;
    group.current.visible = isShown(a);
    group.current.position.set(a.x, a.floor + a.up, a.z);
    group.current.rotation.y = figureTurn(a.yaw);
    leans.current.rotation.set(-a.back, 0, a.aside);
  };
  useLayoutEffect(place);
  useWorldFrame(() => {
    place();
    if (a.play !== play || a.dress !== dress || a.going !== going || a.asleep !== asleep) setSeen({ play: a.play, dress: a.dress, going: a.going, asleep: a.asleep });
  });
  const { look, arms, horse, tower } = dress, isWhite = sideOf(a.who) === 'white';
  const stance = useMemo((): Stance | null => (
    horse || asleep ? { ...(horse ? SEATED : tower ? null : ON_A_SEAT), ...(asleep && NODS) } : null
  ), [horse, tower, asleep]);
  return (
    <group ref={group} name={a.who}>
      <group ref={leans} position-z={horse ? -HIND : 0}>
        <mesh ref={one} name="one shape" position-z={horse ? HIND : 0} material={PLAIN} visible={false} castShadow receiveShadow dispose={null} />
        <group ref={own} position-z={horse ? HIND : 0}>
          {horse && <RiggedProp assetId={horse} gaitSpeed={going} />}
          {tower && <Laid build={TOWERS[isWhite ? 'white' : 'black']} />}
          <group position-y={horse ? SADDLE_Y : 0}>
            <RiggedFigure config={look} stance={stance} onReady={setRig} {...play} />
            {rig && <Armed rig={rig} arms={arms} crest={isWhite ? 'lion' : 'bull'} />}
          </group>
        </group>
      </group>
    </group>
  );
}

const way = new THREE.Vector3();
/** The arrow or the bolt that is in the air. There is hardly ever another. */
function InTheAir({ of: { shots } }: { of: Board }) {
  const group = useRef<THREE.Group>(null), [kind, setKind] = useState<'arrow' | 'bolt'>('arrow');
  useWorldFrame(() => {
    const g = group.current, shot = shots.at(-1);
    if (!g) return;
    g.visible = shot?.kind === kind;
    if (!shot) return;
    if (shot.kind !== kind) setKind(shot.kind);
    const { from, to, gone } = shot;
    g.position.set(from.x, from.y, from.z).lerp(way.set(to.x, to.y, to.z), gone);
    g.quaternion.setFromUnitVectors(UP, way.sub(g.position).normalize());
  });
  return <group ref={group} visible={false}><Shaft kind={kind} /></group>;
}

export default function Chessmen({ position }: { position: [number, number, number] }) {
  const [board, setBoard] = useState<Board | null>(null);
  useEffect(() => {
    const opened = living.board = openBoard();
    setBoard(opened);
    // (fetched before it is wanted: a fall is over before it would be here)
    for (const clip of new Set(Object.values(DRESSES).flatMap((side) => Object.values(side)).flatMap(clipsOf))) preloadClip(clip);
    return () => { opened.close(); living.board = null; };
  }, []);
  useWorldFrame((_, dt) => board?.step(dt));
  return board && (
    <group position={position} name="the living chessboard">
      {board.actors.map((a) => <Suspense key={a.who} fallback={null}><Chessman of={a} /></Suspense>)}
      <InTheAir of={board} />
    </group>
  );
}
