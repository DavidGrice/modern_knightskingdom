'use client';
// Wildlife from the original animal models: grazing horses that wander the
// west meadow (or stand in the stable, once they are the homestead's), a falcon circling high overhead by day, and bats at night.
import { Suspense, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useProp } from './PropModel';
import RiggedProp from './RiggedProp';
import { worldEnv } from '@/game/env';
import { audio } from '@/lib/audio';
import { counted } from '@/lib/words';
import { playerState } from '../fps/PlayerController';
import { horseIsHere, riddenByAlly, registerHorse } from '@/game/riding';
import { leftAlone } from '@/game/herd';
import { falconPos, falconSpotLabel, FALCON_SPOT_RANGE } from '@/game/falcon';
import { useGameStore } from '@/game/store/gameStore';
import { GROUND_BY_ID, groundOpen } from '@/game/data/grounds';
import { placeAt, WORLD_DESTINATION_BY_ID } from '@/game/data/worlds';
import { groundYIn } from '@/game/ground';
import { LOTS } from '@/game/realm/plan';
import { modelName } from '@/lib/modelName';
import { useWorldFrame } from './useWorldFrame';

const C = '/assets/props/creatures';
const L = '/assets/props/lab';

const STEED = placeAt('template-02', 'steed');
/** the wild ones on the Amber Coast, of the same models as the herd at home (one array to each, made once: a horse is made anew when its
 *  home is another) */
const DUNE_HORSES: readonly { id: string; url: string; home: [number, number] }[] = ([[`${C}/l7339211.glb`, -28, -30], [`${L}/l7339212.glb`, -40, -34], [`${L}/l7339221.glb`, 34, -34]] as const).map(([url, x, z], i) => (
  { id: `dune${i}`, url, home: [LOTS['amber-coast'].x + x, LOTS['amber-coast'].z + z] }
));
const STEED_HOME: [number, number] = [STEED.x, STEED.z];

/** Wave 29 · per-realm ambience/wildlife audit. `<Horse>` below already
 *  checks `world === destination`, but the wild falcon and the 3 ambient
 *  bats had no such gate at all — the same falcon circled and the same bats
 *  flew at every destination in the game, homestead included, since neither
 *  read `destination`. True only where the destination's own `ambience`
 *  (worlds.ts, absent = 'meadow') says wildlife belongs. */
function isMeadow(destination: string | null | undefined): boolean {
  return (WORLD_DESTINATION_BY_ID[destination ?? '']?.ambience ?? 'meadow') === 'meadow';
}

function distVol(x: number, z: number, max = 34): number {
  const d = Math.hypot(playerState.x - x, playerState.z - z);
  return Math.max(0, 1 - d / max);
}

function Horse({ id, url, home, world }: { id: string; url: string; home: [number, number]; world?: string }) {
  const group = useRef<THREE.Group>(null);
  // how fast this horse is actually moving, fed to the rigged walk cycle —
  // 0 reads as grazing (head down, tail swishing) rather than frozen
  const [gaitSpeed, setGaitSpeed] = useState(0);
  // the lab verified a full four-leg rig on every horse, but only the OBJ
  // carries the per-part names it keys on (the GLB merges by material), so
  // the animated path loads from props/objrig — see lib/propRig
  const gaitRef = useRef(-1);
  const assetId = modelName(url);
  const mob = useMemo(() => registerHorse(id, url, home[0], home[1], world ?? null), [id, url, home, world]);
  // Phase 20: a horse can be stabled at a destination (Richard's jousting
  // steed at the Tourney Grounds) — it renders only while visiting there,
  // standing on the bake's real terrain. Its record is told which scene that
  // is, and the "Ride the horse" prompt asks it the same question this does
  // (riding.ts's horseIsHere): a horse is offered only in the scene it is
  // drawn in, the one it lives in.
  const destination = useGameStore((s) => s.destination);

  useWorldFrame((_, dt) => {
    const s = mob;
    const g = group.current;
    if (!g) return;
    // ridden by the player, or (K54) assigned out from the stable to a
    // defender — either way this instance stops wandering the meadow,
    // because the horse is now being drawn under whoever rides it
    if (s.mounted || riddenByAlly(s.id)) {
      g.visible = false;
      return;
    }
    g.visible = true;
    const speed = leftAlone(s, useGameStore.getState(), dt);
    if (gaitRef.current !== speed) {
      gaitRef.current = speed;
      setGaitSpeed(speed);
    }
    s.soundIn -= dt;
    if (s.soundIn <= 0) {
      s.soundIn = 14 + Math.random() * 22;
      const v = distVol(s.x, s.z);
      if (v > 0.05) audio.play(Math.random() < 0.4 ? 'whinny' : 'graze', v * 0.7);
    }
    g.position.set(s.x, groundYIn(world, s.x, s.z) + s.y, s.z);
    g.rotation.y = s.yaw;
  });

  if (!horseIsHere(mob, destination)) return null;
  return (
    <group ref={group}>
      <Suspense fallback={null}>
        <RiggedProp assetId={assetId} gaitSpeed={gaitSpeed} />
      </Suspense>
    </group>
  );
}

function Falcon() {
  const model = useProp(`${C}/l254600.glb`);
  const instance = useMemo(() => model.clone(true), [model]);
  const group = useRef<THREE.Group>(null);
  const t = useRef(Math.random() * 100);
  const soundIn = useRef(15);
  // Wave 13 · once tamed (game/interaction/'s 'call_falcon' interact, in range
  // of game/falcon.ts's own live position and offered only while untamed)
  // the bird stops circling the world origin and circles the PLAYER instead
  // — the only behavior change taming makes. See game/falcon.ts's header for
  // why the tamed flag itself is read straight from the store rather than
  // mirrored into a leaf module the way ridingState.active is.
  const tamed = useGameStore((s) => s.falconTamed);
  // Wave 29 · the WILD bird only — once tamed it's a real companion
  // (game/falcon.ts: it finds things to gather in every world), so a tamed
  // falcon keeps following the player everywhere, exactly like Tam the
  // squire or the player's own horse. Only the untamed, purely-ambient bird
  // gets confined to meadow destinations.
  const destination = useGameStore((s) => s.destination);
  const pingIn = useRef(30 + Math.random() * 20);
  const lastPinged = useRef<string | null>(null);

  useWorldFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    // day bird: fades out at night by dropping below the horizon... simpler:
    // hide. A tamed companion stays with you regardless of the hour — beyond
    // the flight path itself, the one other visible sign this is no longer
    // the ambient bird.
    // (And nobody hears the wild one who is down in a mine.)
    g.visible = tamed || (worldEnv.night < 0.6 && worldEnv.under <= 0.5 && isMeadow(destination));
    if (!g.visible) return;
    if (tamed) {
      // a tight, quick orbit a couple of metres over your head, distinct
      // from the wild bird's slow wide loop
      t.current += dt * 0.55;
      const r = 4.4;
      const x = playerState.x + Math.cos(t.current) * r;
      const z = playerState.z + Math.sin(t.current) * r;
      const y = playerState.y + 3.4 + Math.sin(t.current * 2.1) * 0.5;
      g.position.set(x, y, z);
      g.rotation.y = -t.current - Math.PI / 2;
      g.rotation.z = 0.22;
      falconPos.x = x; falconPos.y = y; falconPos.z = z;
    } else {
      t.current += dt * 0.14;
      const r = 34;
      const x = Math.cos(t.current) * r;
      const z = Math.sin(t.current) * r + 8;
      const y = 24 + Math.sin(t.current * 2.3) * 3;
      g.position.set(x, y, z);
      g.rotation.y = -t.current - Math.PI / 2;
      g.rotation.z = 0.25; // bank into the circle
      falconPos.x = x; falconPos.y = y; falconPos.z = z;
    }
    soundIn.current -= dt;
    if (soundIn.current <= 0) {
      soundIn.current = 18 + Math.random() * 25;
      audio.play('falcon', 0.3);
    }
    // Wave 13 · the one real benefit of taming: every 45-75s it calls out
    // over the nearest un-worked resource node within range that it hasn't
    // just pointed at, so that one need not look for it on the map
    // (game/atlas/marks.ts). A one-off imperative getState() read, not a
    // subscription — this runs every frame and st.nodes changes on every
    // respawn, which would otherwise re-render the whole component for
    // nothing (the same reason PlayerController's own frame loop reads the
    // store this way instead of via a hook).
    if (tamed) {
      pingIn.current -= dt;
      if (pingIn.current <= 0) {
        pingIn.current = 45 + Math.random() * 30;
        const st = useGameStore.getState();
        const world = st.destination ?? null;
        let best: (typeof st.nodes)[number] | null = null;
        let bestD = FALCON_SPOT_RANGE;
        for (const n of st.nodes) {
          if (n.respawnAt !== null) continue;
          if ((n.world ?? null) !== world) continue;
          if (n.id === lastPinged.current) continue;
          // don't point at a ground beyond the player's own deed — a find
          // they can look at but not touch reads as a tease, not a gift
          const gr = n.ground ? GROUND_BY_ID[n.ground] : null;
          if (gr && !groundOpen(gr, st.landTier)) continue;
          const d = Math.hypot(n.x - playerState.x, n.z - playerState.z);
          if (d < bestD) { bestD = d; best = n; }
        }
        if (best) {
          lastPinged.current = best.id;
          st.notify(`Your falcon sees ${falconSpotLabel(best)}, ${counted(Math.round(bestD), 'meter')} away.`, false, 'eye');
        }
      }
    }
  });

  return (
    <group ref={group}>
      <primitive object={instance} />
    </group>
  );
}

function Bat({ seed }: { seed: number }) {
  const model = useProp(`${C}/l3010300.glb`);
  const instance = useMemo(() => model.clone(true), [model]);
  const group = useRef<THREE.Group>(null);
  const t = useRef(seed * 17.3);
  const soundIn = useRef(8 + seed * 6);
  // Wave 29 · same meadow gate as the wild falcon above — bats are purely
  // ambient, no tamed/companion state to preserve.
  const destination = useGameStore((s) => s.destination);

  useWorldFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    g.visible = worldEnv.night > 0.62 && isMeadow(destination);
    if (!g.visible) return;
    t.current += dt * (0.9 + seed * 0.25);
    const cx = -12 + seed * 14;
    const cz = -18 + seed * 9;
    const r = 7 + seed * 4;
    g.position.set(
      cx + Math.cos(t.current) * r,
      5.5 + Math.sin(t.current * 3.1) * 1.6 + seed,
      cz + Math.sin(t.current) * r,
    );
    g.rotation.y = -t.current;
    soundIn.current -= dt;
    if (soundIn.current <= 0) {
      soundIn.current = 10 + Math.random() * 18;
      const v = distVol(g.position.x, g.position.z, 26);
      if (v > 0.05) audio.play('bat', v * 0.5);
    }
  });

  return (
    <group ref={group}>
      <primitive object={instance} />
    </group>
  );
}

export default function Wildlife() {
  return (
    <Suspense fallback={null}>
      {/* the west meadow herd. The rig lab charted six rideable horses
          (`traits.mount.mountFamily: 'horse'`, all `canSeat`) where the game
          only ever shipped two — the saddled/barded variants below were
          sitting unused in the extraction. Cedric's two red-masked chargers
          are deliberately NOT here: the lab tags them `faction: 'cedric'`,
          so they belong at his camp, not grazing outside your homestead. */}
      <Horse id="horse0" url={`${C}/l7339200.glb`} home={[-50, 8]} />
      <Horse id="horse1" url={`${C}/l7339211.glb`} home={[-42, 20]} />
      <Horse id="horse3" url={`${L}/l7339212.glb`} home={[-58, 18]} />
      <Horse id="horse4" url={`${L}/l7339221.glb`} home={[-46, -4]} />
      {/* Richard's jousting steed, beside his lists */}
      <Horse id="horse2" url={`${C}/l7339200.glb`} home={STEED_HOME} world="template-02" />
      {/* the wild ones on the dunes of the Amber Coast: whoever likes may ride one, but no stable keeps them */}
      {DUNE_HORSES.map(({ id, url, home }) => <Horse key={id} id={id} url={url} home={home} world="amber-coast" />)}
      <Falcon />
      <Bat seed={0} />
      <Bat seed={1} />
      <Bat seed={2} />
    </Suspense>
  );
}
