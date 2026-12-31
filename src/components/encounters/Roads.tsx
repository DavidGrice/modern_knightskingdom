'use client';
// The people of the open road, and what stands beside it: whoever is in the list of game/encounters/folk.ts, drawn. It also
// steps all of it (game/encounters/director.ts), once a frame. Whom the player leads bound is among them (game/prisoners/led.ts).
import { Suspense, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from '@react-three/fiber';
import { TorusGeometry, type Group, type Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { runClip, walkClip } from '@/game/combat/fightClips';
import { MADE } from '@/game/data/dressing';
import { stepRoads } from '@/game/encounters/director';
import { stepFeast } from '@/game/feast/feast';
import { stepFeastDay } from '@/game/tilt/feastDay';
import { inTalk, isAbove, useRoad } from '@/game/encounters/folk';
import type { Folk, Thing } from '@/game/encounters/types';
import { figureTurn } from '@/game/facing';
import { groundYIn } from '@/game/ground';
import { playerState } from '@/game/playerState';
import { stepPrisoners } from '@/game/prisoners/step';
import { useGameStore } from '@/game/store/gameStore';
import { feetAt, footing } from '@/game/walking';
import { SADDLE_Y } from '@/lib/horses';
import { clamp } from '@/lib/math';
import type { RiggedMinifig } from '@/lib/minifigRig';
import { BOUND, HANDS_UP, ON_A_SEAT, UNDER_THE_SEAT } from '@/lib/rig/stances';
import { Supper } from '../character/gear/carried';
import { ByTorchlight } from '../character/gear/Firebrand';
import { Armed } from '../character/gear/held';
import RiggedFigure from '../character/RiggedFigure';
import Campfire from '../world/Campfire';
import Dressing from '../world/Dressing';
import RiggedProp from '../world/RiggedProp';
import Rope, { ROPE } from '../world/Rope';
import { useWorldFrame } from '../world/useWorldFrame';

const AT_REST = 'anim_r_restpose', EMPTY_HANDED = { weapon: 'fists', shield: false } as const;
/** the pace the walk and the run are made for (metres a second), and from where on one runs */
const WALKS = 1.3, RUNS = 3.2, RUN_FROM = 2.4;
/** who is held up for a moment does not stop to stand (seconds) */
const STILL_GOING = 0.2;
/** the two horses and the chest between them */
const TEAM = 'oc6095b3';

/** what somebody is seen doing: a gesture once, their way, or what they stand there with */
const playOf = ({ id, gesture, arms = EMPTY_HANDED, doing }: Folk, pace: number) => {
  if (gesture) return { clip: gesture.clip, cue: gesture.n, loop: false, timeScale: gesture.timeScale ?? 1, from: gesture.from };
  if (pace > RUN_FROM) return { clip: runClip(arms), cue: 0, loop: true, timeScale: clamp(pace / RUNS, 0.7, 1.4) };
  if (pace > 0) return { clip: walkClip(arms), cue: 0, loop: true, timeScale: clamp(pace / WALKS, 0.7, 1.5) };
  // (whoever is talked to leaves off what they were at)
  return { clip: (doing.do === 'stand' && inTalk.with !== id && doing.clip) || AT_REST, cue: 0, loop: true, timeScale: 1 };
};
const STANCES = { handsUp: HANDS_UP, bound: BOUND, seated: ON_A_SEAT };

/** round both wrists of one whose hands are bound (as BOUND holds them, from the middle of the body): three turns of rope */
const TURNS = mergeGeometries([-1, 0, 1].map((i) => new TorusGeometry(1, 0.075, 6, 20).scale(0.24, 0.085, 0.24).rotateZ(i * 0.09).translate(0, 0.205, 0.33 + i * 0.032)));
/** The rope by which the player leads somebody: from there to his own belt, at his left side. */
const LEAD = 2.7, SNAPS = 9, KNOT: [number, number, number] = [0, 0.15, 0.36], OVER_THE_ROAD = 0.05, BELT = { left: 0.33, up: 0.72 };
function Bonds({ of: f, rig }: { of: Folk; rig: RiggedMinifig }) {
  const { joints: { body } } = rig;
  const ends = (from: Vector3, to: Vector3) => {
    const { x, y, z, yaw, riding } = playerState, { destination, interior } = useGameStore.getState();
    body.localToWorld(from.set(...KNOT));
    to.set(x - Math.cos(yaw) * BELT.left, y + BELT.up + (riding ? SADDLE_Y : 0), z + Math.sin(yaw) * BELT.left);
    // (whoever is far behind trails it no longer)
    return f.doing.do === 'follow' && f.region === (destination ?? null) && !interior && !isAbove(f.region) && from.distanceTo(to) < SNAPS;
  };
  return (
    <>
      {createPortal(<mesh geometry={TURNS} material={ROPE} castShadow />, body)}
      <Rope long={LEAD} ends={ends} floor={(x, z) => feetAt(f.region, x, z) + OVER_THE_ROAD} />
    </>
  );
}

function Somebody({ of: f }: { of: Folk }) {
  const group = useRef<Group>(null), [rig, setRig] = useState<RiggedMinifig | null>(null);
  const gait = useRef({ pace: 0, still: 0 });
  const [play, setPlay] = useState(() => playOf(f, 0)), [held, setHeld] = useState(f.held), [arms, setArms] = useState(f.arms), [cup, setCup] = useState(!!f.cup), seen = useRef(play), [goes, setGoes] = useState(false);
  const holds = f.tool ? { weapon: f.tool, shield: false } : arms;
  // whoever has come by the road in the dark has a light, if they have a hand free for it (somebody who only stands at their work
  // has none)
  const torch = goes && !held && !cup && !f.tool;
  const place = (dt = 1) => {
    // (what they sit on is nothing to stand on)
    const y = f.held === 'seated' ? groundYIn(f.region, f.x, f.z) + (f.seat ?? MADE.bench[1]) - UNDER_THE_SEAT : f.y ?? footing(f.region, f, dt);
    group.current?.position.set(f.x, y, f.z);
    group.current?.rotation.set(0, figureTurn(f.yaw), 0);
  };
  useLayoutEffect(() => place());
  useWorldFrame((_, dt) => {
    place(dt);
    const g = gait.current;
    if (f.going > 0) { g.pace = f.going; g.still = 0; }
    else if ((g.still += dt) > STILL_GOING) g.pace = 0;
    const now = playOf(f, g.pace), was = seen.current;
    if (now.clip !== was.clip || now.cue !== was.cue || now.timeScale !== was.timeScale) setPlay(seen.current = now);
    if (f.held !== held) setHeld(f.held);
    if (f.arms !== arms) setArms(f.arms);
    if (!!f.cup !== cup) setCup(!!f.cup);
    if (!goes && f.going > 0) setGoes(true);
  });
  return (
    <>
      <group ref={group}>
        <RiggedFigure config={f.look} stance={held ? STANCES[held] : null} onReady={setRig} {...play} />
        {rig && holds && <Armed rig={rig} arms={holds} crest={f.crest ?? 'lion'} torch={torch} />}
        {rig && !holds && torch && <ByTorchlight rig={rig} />}
        {rig && cup && <Supper rig={rig} />}
      </group>
      {rig && held === 'bound' && <Bonds of={f} rig={rig} />}
    </>
  );
}

function Something({ of: t }: { of: Thing }) {
  const group = useRef<Group>(null), [pace, setPace] = useState(0);
  const place = () => {
    group.current?.position.set(t.x, groundYIn(t.region, t.x, t.z), t.z);
    group.current?.rotation.set(0, t.yaw, 0);
  };
  useLayoutEffect(place);
  useWorldFrame(() => {
    place();
    if (t.team && t.team.of.going !== pace) setPace(t.team.of.going);
  });
  return (
    <group ref={group}>
      <Dressing of={t.of} />
      {t.fire && <Campfire lit />}
      {t.team && <RiggedProp assetId={TEAM} gaitSpeed={pace} />}
    </group>
  );
}

export default function Roads() {
  const folk = useRoad((s) => s.folk), things = useRoad((s) => s.things);
  useWorldFrame((_, dt) => { stepRoads(dt); stepFeast(dt); stepFeastDay(dt); stepPrisoners(); });
  return (
    <>
      {folk.map((f) => <Suspense key={f.id} fallback={null}><Somebody of={f} /></Suspense>)}
      {things.map((t) => <Suspense key={t.id} fallback={null}><Something of={t} /></Suspense>)}
    </>
  );
}
