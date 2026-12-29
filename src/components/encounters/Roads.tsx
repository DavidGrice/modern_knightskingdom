'use client';
// The people of the open road, and what stands beside it: whoever is in the list of game/encounters/folk.ts, drawn. It also
// steps all of it (game/encounters/director.ts), once a frame.
import { Suspense, useLayoutEffect, useRef, useState } from 'react';
import type { Group } from 'three';
import { runClip, walkClip } from '@/game/combat/fightClips';
import { MADE } from '@/game/data/dressing';
import { stepRoads } from '@/game/encounters/director';
import { inTalk, useRoad } from '@/game/encounters/folk';
import type { Folk, Thing } from '@/game/encounters/types';
import { figureTurn } from '@/game/facing';
import { groundYIn } from '@/game/ground';
import { clamp } from '@/lib/math';
import type { RiggedMinifig } from '@/lib/minifigRig';
import { HANDS_UP, ON_A_SEAT, UNDER_THE_SEAT } from '@/lib/rig/stances';
import { Armed } from '../character/gear/held';
import RiggedFigure from '../character/RiggedFigure';
import Dressing from '../world/Dressing';
import { Campfire } from '../world/Handmade';
import RiggedProp from '../world/RiggedProp';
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
  if (gesture) return { clip: gesture.clip, cue: gesture.n, loop: false, timeScale: 1 };
  if (pace > RUN_FROM) return { clip: runClip(arms), cue: 0, loop: true, timeScale: clamp(pace / RUNS, 0.7, 1.4) };
  if (pace > 0) return { clip: walkClip(arms), cue: 0, loop: true, timeScale: clamp(pace / WALKS, 0.7, 1.5) };
  // (whoever is talked to leaves off what they were at)
  return { clip: (doing.do === 'stand' && inTalk.with !== id && doing.clip) || AT_REST, cue: 0, loop: true, timeScale: 1 };
};
const STANCES = { handsUp: HANDS_UP, seated: ON_A_SEAT };

function Somebody({ of: f }: { of: Folk }) {
  const group = useRef<Group>(null), [rig, setRig] = useState<RiggedMinifig | null>(null);
  const gait = useRef({ pace: 0, still: 0 });
  const [play, setPlay] = useState(() => playOf(f, 0)), [held, setHeld] = useState(f.held), [arms, setArms] = useState(f.arms), seen = useRef(play);
  const place = () => {
    const sunk = f.held === 'seated' ? UNDER_THE_SEAT - MADE.bench[1] : 0;
    group.current?.position.set(f.x, groundYIn(f.region, f.x, f.z) - sunk, f.z);
    group.current?.rotation.set(0, figureTurn(f.yaw), 0);
  };
  useLayoutEffect(place);
  useWorldFrame((_, dt) => {
    place();
    const g = gait.current;
    if (f.going > 0) { g.pace = f.going; g.still = 0; }
    else if ((g.still += dt) > STILL_GOING) g.pace = 0;
    const now = playOf(f, g.pace), was = seen.current;
    if (now.clip !== was.clip || now.cue !== was.cue || now.timeScale !== was.timeScale) setPlay(seen.current = now);
    if (f.held !== held) setHeld(f.held);
    if (f.arms !== arms) setArms(f.arms);
  });
  return (
    <group ref={group}>
      <RiggedFigure config={f.look} stance={held ? STANCES[held] : null} onReady={setRig} {...play} />
      {rig && arms && <Armed rig={rig} arms={arms} crest="lion" />}
    </group>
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
  useWorldFrame((_, dt) => stepRoads(dt));
  return (
    <>
      {folk.map((f) => <Suspense key={f.id} fallback={null}><Somebody of={f} /></Suspense>)}
      {things.map((t) => <Suspense key={t.id} fallback={null}><Something of={t} /></Suspense>)}
    </>
  );
}
