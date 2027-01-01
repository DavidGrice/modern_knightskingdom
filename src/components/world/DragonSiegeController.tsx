'use client';
// CLN-18 · one dragon siege, whichever dragon it is. DragonSiege.tsx (the
// green dragon of the omen) and BlackDragonSiege.tsx (Cedric's own beast,
// Wave 36) were two copies of this state machine that differed only in the
// numbers, the lines and the handles game/dragonSiegeConfig.ts now lists;
// each of those files mounts this with its own config.
//
// The siege: deep-night rolls can bring the beast DOWN — it circles the
// homestead making low passes and breathes fire on wooden structures (stone
// shrugs the flames off — the top-tier reason to build in stone). The
// player's counterplay is real: crossbow/longbow bolts that pass near the
// beast wound it, and enough stings rout it early ("Sting the Sky" deed). A
// Castle Wall prefab caught in the fire degrades through its labeled
// damage-state molds (mc006 → mc009 breached → mc010 ruined — see
// damageBuilding). Survive either way for "Flame and Stone".
import { Suspense, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { useGameStore } from '@/game/store/gameStore';
import { playersShots, useBoltStore } from '@/game/combat';
import { nightNow } from '@/game/dayRollover';
import { worldEnv } from '@/game/env';
import { figureTurn, yawTo } from '@/game/facing';
import { audio } from '@/lib/audio';
import { bossTierScale, BOSS_VICTORY_REWARD, rollBossLegendaryDrop } from '@/game/bossEncounter';
import { ITEMS } from '@/game/data/items';
import { LIGHTS } from '@/game/data/lights';
import { livesIn } from '@/game/data/villagers';
import { onKnockOut } from '@/game/knockOutHooks';
import { majorEventOn } from '@/game/majorEvents';
import type { DragonSiegeConfig } from '@/game/dragonSiegeConfig';
import { FLIES, type Breath } from '@/game/dragonBreath';
import { breathe, burns, FLARE_SECONDS, MAX_BURNING, newDragonfire, takeAim, type Blaze } from '@/game/dragonfire';
import DragonBreath from './DragonBreath';
import { loadDragonRig, type DragonRig } from './DragonOmen';
import { fireOf, useFire } from './LabFlame';
import Shine from './Shine';
import { clamp, wrapAngle } from '@/lib/math';
import { pick } from '@/lib/rng';
import { aName } from '@/lib/words';
import { exposeDebug } from '@/lib/debugHooks';
import { useWorldFrame } from './useWorldFrame';

const SIEGE_SECONDS = 55;

/** dragonfire on a building: a tall flame, and lower ones all round it */
const BLAZE = fireOf([
  { at: [0, 0, 0.1], tall: 2.6 }, { at: [-0.7, 0, 0.55], tall: 1.7 }, { at: [0.75, 0, 0.5], tall: 1.9 },
  { at: [-0.6, 0, -0.6], tall: 2 }, { at: [0.65, 0, -0.65], tall: 1.6 },
]);
/** how far to either side the dragon turns its head to where it breathes, and how fast (radians, and those a second) */
const TURNS_ITS_HEAD = 1.1, TURNS = 3;
/** how far a blaze flares up from its breath (0 to 1): up and down again, after which it burns on until the next */
const flaring = ({ fireT }: Blaze) => Math.sin(Math.PI * fireT / FLARE_SECONDS);

/** The player is knocked out while a dragon is over their home: they wake at dawn, and it has had its fill long before. */
const whenYouFall = new Set<() => void>();
onKnockOut(() => whenYouFall.forEach((fall) => fall()));

function SiegeFlight({ cfg, hitsToRout, onDone }: { cfg: DragonSiegeConfig; hitsToRout: number; onDone: (routed: boolean) => void }) {
  const [rig, setRig] = useState<DragonRig | null>(null);
  useEffect(() => {
    let live = true;
    loadDragonRig(cfg.rig).then((r) => { if (live) setRig(r); });
    return () => { live = false; };
  }, [cfg.rig]);
  const group = useRef<THREE.Group>(null), flames = useFire();
  // up to MAX_BURNING buildings are on fire at once, each with a blaze and its light
  const blazes = useRef<(THREE.Mesh | null)[]>([null, null, null]);
  const fire = useRef(newDragonfire());
  const t = useRef(0);
  const breathCd = useRef(cfg.firstBreath), breath = useRef<Breath | null>(null), aimed = useRef(false);
  const hits = useRef(0);
  const done = useRef(false);

  const finish = (routed: boolean) => {
    if (done.current) return;
    done.current = true;
    onDone(routed);
  };

  useWorldFrame((_, dt) => {
    const g = group.current;
    if (!g || !rig || done.current) return;
    const st = useGameStore.getState();
    t.current += dt;
    if (t.current >= SIEGE_SECONDS) { finish(false); return; }
    const away = !!st.destination; // (as a raid does, it goes on without the player, who neither hears nor shoots it from there)

    // low menacing circles over the homestead, dipping between passes
    const a = t.current * cfg.orbitRate;
    g.position.set(Math.cos(a) * cfg.circleR, cfg.altitude + Math.sin(t.current * cfg.bobRate) * 6, Math.sin(a) * cfg.circleR);
    // G26 · publish where it is, so ground defenders can engage it
    cfg.air.hostile = true;
    cfg.air.x = g.position.x;
    cfg.air.y = g.position.y;
    cfg.air.z = g.position.z;
    // face along the tangent (velocity direction)
    const vx = -Math.sin(a);
    const vz = Math.cos(a);
    g.rotation.y = figureTurn(Math.atan2(-vx, -vz));
    g.rotation.z = cfg.bank; // banked into the turn
    const beat = Math.sin(t.current * cfg.wingRate);
    rig.wingL.rotation.z = beat * 0.55;
    rig.wingR.rotation.z = -beat * 0.55;
    rig.tail.rotation.x = Math.sin(t.current * cfg.wingRate - 0.9) * 0.16;
    // it looks about, and as it breathes to where its fire goes (the rig hangs upside down in its group, so its head turns the
    // other way about)
    const at = breath.current?.over[0], looks = at ? clamp(-wrapAngle(figureTurn(yawTo(g.position, at)) - g.rotation.y), -TURNS_ITS_HEAD, TURNS_ITS_HEAD) : Math.sin(t.current * cfg.headRate) * 0.35;
    rig.head.rotation.y += clamp(looks - rig.head.rotation.y, -TURNS * dt, TURNS * dt);

    // dragonfire (game/dragonfire.ts): what is alight takes another hit, and may
    // leap to a neighbour; with nothing alight the breath finds a fresh target
    breathCd.current -= dt;
    // (its fire is on its way before that)
    if (breathCd.current <= FLIES && !breath.current && !aimed.current) {
      aimed.current = true;
      breath.current = { t: 0, over: takeAim(fire.current) };
      if (!away) audio.playAt('flame', g.position.x, g.position.z, 1);
    }
    if (breathCd.current <= 0) {
      breathCd.current = cfg.breathEvery;
      aimed.current = false;
      breathe(fire.current, cfg);
    }
    // what is alight burns for as long as it stands, and flares with every breath
    for (let i = 0; i < MAX_BURNING; i++) {
      const entry = fire.current.burning[i];
      const blaze = blazes.current[i];
      if (entry) entry.fireT = Math.max(0, entry.fireT - dt);
      if (!blaze) continue;
      blaze.visible = !!entry && burns(entry, st.buildings);
      if (!blaze.visible) continue;
      blaze.position.set(entry.x, entry.y, entry.z);
      const up = flaring(entry), wide = 1.25 + 0.45 * up; // (much wider, and it would burn in the air beside the roof)
      blaze.scale.set(wide, 1.25 + 1.15 * up, wide);
    }

    // anything on the ground that can reach it lands a hit through here —
    // the player's bolts below, and a defender's arrows (G26)
    cfg.air.hit = (source: string) => {
      hits.current += 1;
      if (!away) audio.play('thud', 0.9);
      if (hits.current >= hitsToRout) { finish(true); return; }
      st.notify(cfg.lines.struck(source, hits.current, hitsToRout), true, 'crossbow');
    };

    // counterplay: any bolt/arrow of the player's passing near the beast stings it
    if (!away) for (const b of playersShots()) {
      const d = Math.hypot(b.pos.x - g.position.x, b.pos.y - g.position.y, b.pos.z - g.position.z);
      if (d < 4.5) {
        useBoltStore.getState().remove(b.id);
        hits.current += 1;
        audio.play('thud', 0.9);
        if (hits.current >= hitsToRout) {
          finish(true);
          return;
        }
        st.notify(cfg.lines.boltStruck(hits.current, hitsToRout), true, 'crossbow');
      }
    }
  });

  if (!rig) return null;
  return (
    <>
      <group ref={group} position={[cfg.circleR, cfg.altitude, 0]}>
        <primitive object={rig.root} />
      </group>
      <DragonBreath breath={breath} mouth={rig.mouth} />
      {[0, 1, 2].map((i) => (
        <mesh key={i} ref={(el) => { blazes.current[i] = el; }} geometry={BLAZE} material={flames} visible={false}>
          <Shine light={LIGHTS.blaze} position={[0, 1, 0]} share={() => (blazes.current[i]?.visible ? 0.35 + 0.65 * flaring(fire.current.burning[i]) : 0)} />
        </mesh>
      ))}
    </>
  );
}

export default function DragonSiegeController({ config: cfg }: { config: DragonSiegeConfig }) {
  const destination = useGameStore((s) => s.destination);
  const [active, setActive] = useState(false);
  const lastNightChecked = useRef<number | null>(null);
  // captured once per roll, not re-read live — a fight in progress must not
  // get harder out from under the player if their tier ticks over mid-siege
  // (mirrors EnemyData.scale's own "fixed at spawn" rule, combat.ts)
  const hitsToRoutRef = useRef(cfg.hitsToRoutBase);
  const endRef = useRef<(routed: boolean) => void>(() => {});

  const end = (routed: boolean) => {
    if (!cfg.air.busy) return; // (it has ended already)
    cfg.air.busy = false;
    cfg.air.hostile = false;
    cfg.air.hit = null;
    setActive(false);
    const st = useGameStore.getState();
    cfg.record(st, routed);
    // Wave 38 (A1): a rout pays — the green dragon's was achievements-only
    // before (see BOSS_VICTORY_REWARD's own doc comment).
    if (routed) {
      st.addItems(BOSS_VICTORY_REWARD[cfg.boss].items, 'grant');
      st.addXp('combat', BOSS_VICTORY_REWARD[cfg.boss].xp);
    }
    // Wave 50 (C2): a small, independent chance at a real legendary weapon on
    // top of the flat reward above — see bossEncounter.ts's own
    // BOSS_LEGENDARY_DROP for the odds: the green dragon carries the
    // stingiest of the three fights (lowest unlockTier, the most repeatable),
    // the black dragon better ones (it sits at the curve's ceiling and is
    // rarer to even reach).
    const drop = routed ? rollBossLegendaryDrop(cfg.boss) : null;
    if (drop) st.addItems({ [drop]: 1 }, 'grant');
    st.notify(routed ? cfg.lines.routed : cfg.lines.sated, true, 'flame');
    if (drop) st.notify(`The dragon left ${aName(ITEMS[drop].name)} behind. It is yours now!`, true);
    if (routed) st.winDrawing(cfg.boss);
    if (!st.destination) audio.play('horn', 0.8);
  };
  endRef.current = end;
  useEffect(() => {
    const fall = () => endRef.current(false);
    whenYouFall.add(fall);
    return () => { whenYouFall.delete(fall); };
  }, []);

  const beginRef = useRef<() => void>(() => {});
  beginRef.current = () => {
    const st = useGameStore.getState();
    // Wave 38 (A1): rolled once, here, fixed for the fight — the shared
    // bossTierScale curve (game/bossEncounter.ts).
    hitsToRoutRef.current = Math.round(cfg.hitsToRoutBase * bossTierScale(cfg.boss));
    cfg.air.busy = true;
    st.notify(cfg.lines.descends, true, 'flame');
    audio.play('horn', 0.95); // (the original has no voice for a dragon, and its war cry is Cedric's own)
    // Wave 57 (F5): a one-shot, dragon-specific flavor line. The
    // extraction has no dragon-specific fear/look-up pose (none among its
    // 92 clips; anim_c_surprisestartle is the nearest, OPEN-013), so
    // reusing flee_to_safety verbatim (see ai/actions/flee.ts) gives zero
    // dragon flavor on its own — a named villager's own line, fired once
    // in this same one-time roll branch (as the horn just above), is the
    // achievable distinguishing touch without new movement. (Somebody who
    // is there to see it: nobody of a settlement.)
    const folk = st.villagers.filter((v) => livesIn(v) === null);
    if (folk.length) st.notify(cfg.lines.scream(pick(folk).name), true, 'warn');
    setActive(true);
  };

  // test hook, same convention as the rest of window.__kk*
  useEffect(() => {
    exposeDebug(cfg.debugKey, {
      get active() { return active; },
      begin: () => { if (!active) beginRef.current(); },
      end: (routed: boolean) => endRef.current(routed),
    });
  }, [active, cfg.debugKey]);

  // G-04 · the world comes down in the middle of a siege, when one leaves the game or it has failed: end() never runs, and
  // a dragon left busy would hold off every major event (game/majorEvents.ts), raids included, for the rest of the
  // session — left hostile, every villager would flee from it. Its flight is gone with the runner; so is the siege.
  useEffect(() => () => { cfg.air.busy = false; cfg.air.hostile = false; cfg.air.hit = null; }, [cfg.air]);

  useWorldFrame(() => {
    if (destination || active) return;
    const st = useGameStore.getState();
    // deep at night, to a homestead worth burning — one roll per night, never
    // two dragons at once (Wave 36, A8), nor on top of any other major event
    // (G-04's arbiter, game/majorEvents.ts: Cedric's siege, a raid or its warning)
    if (worldEnv.night > 0.8 && nightNow() !== lastNightChecked.current && !majorEventOn()) {
      if (!cfg.allowed(st)) return;
      lastNightChecked.current = nightNow();
      if (Math.random() < cfg.rollChance) {
        beginRef.current();
      }
    }
  });

  if (!active) return null;
  return (
    <group visible={!destination}>
      <Suspense fallback={null}>
        <SiegeFlight cfg={cfg} hitsToRout={hitsToRoutRef.current} onDone={end} />
      </Suspense>
    </group>
  );
}
