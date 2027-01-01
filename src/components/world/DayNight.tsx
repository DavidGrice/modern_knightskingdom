'use client';
// Day and night: advances the world's clock, and gives the place the player is in the light of the hour (game/env.ts), its
// shadows and its haze. It is the only light there is anywhere besides that of fires: the same at home as in the worlds he
// travels to.
import { useLayoutEffect, useRef } from 'react';
import * as THREE from 'three';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import { airHere } from '@/game/air';
import type { Air } from '@/game/data/airs';
import { daylight, HAZE, hazeReach, nightFactor, ROOFED, seasonOf, skyLight, worldEnv, type Light, type RGB } from '@/game/env';
import { rollDay } from '@/game/dayRollover';
import { audio } from '@/lib/audio';
import { playerState } from '@/game/playerState';
import { GRAPHICS_PROFILES } from '@/game/graphicsProfiles';
import { hasSkyOver, SKIES } from '@/game/data/skies';
import { WORLD_DESTINATION_BY_ID } from '@/game/data/worlds';
import { gameClock } from '@/game/clock';
import { hazeIn } from './Sky';
import { useWorldFrame } from './useWorldFrame';

/** of the light that falls on the ground, what comes back from it */
const THROWN_BACK = new THREE.Color(0.85, 0.9, 0.74);
/** what there is to see where nothing is under the ground */
const DARK = new THREE.Color(0.004, 0.005, 0.008);

/** How far off the lamp in the sky hangs, for the shadows' sake: farther than anything that throws one is high. */
const LAMP_OFF = 180;
/** How far from the middle of what has shadows the player may go before it follows him, as a share of its half width. (At
 *  every step, the shadows' edges would tremble.) */
const LEEWAY = 1 / 8;
/** How far off a face it is looked up whether it lies in the shade (lib/shadows.ts), in dots of the shadow map: the edge of a
 *  shadow is drawn out of the dots up to two away. */
const OFF_THE_FACE = 2.5;

/** the light of the hour as it is in the air of a place (data/airs.ts) */
const inTheAir = ({ lamp, from, air }: Light, here: Readonly<Air>): Light => ({ lamp: lamp.map((v, i) => v * here.lamp[i]) as RGB, from, air: air.map((v, i) => v * here.air[i]) as RGB });
type Three = readonly [number, number, number];

export default function DayNight() {
  const shadows = useAppStore((s) => s.settings.shadows);
  const profile = GRAPHICS_PROFILES[useAppStore((s) => s.settings.graphicsQuality)];
  // Requested 2026-07-31: a real "view distance" setting — a multiplier over the haze's reach (env.ts)
  const viewDistance = useAppStore((s) => s.settings.viewDistance);
  const underGround = useGameStore((s) => !hasSkyOver(s.destination));
  const dot = 2 * profile.shadowFrustumHalf / profile.shadowMapSize; // metres that a dot of the shadow map is wide
  const haze = useRef<THREE.Fog>(null);
  const lamp = useRef<THREE.DirectionalLight>(null);
  const lit = useRef<THREE.Group>(null); // the middle of what the lamp throws shadows on
  const air = useRef<THREE.HemisphereLight>(null);
  const syncTimer = useRef(0);

  // the lamp's own .target must be a real Object3D in the scene graph for its matrixWorld to update automatically
  useLayoutEffect(() => { if (lamp.current && lit.current) lamp.current.target = lit.current; }, []);

  // Requested 2026-07-31 (quality-tier pass): shadow map RESOLUTION and the
  // shadow camera's FRUSTUM don't take effect just by changing them reactively
  // like `shadow-bias` does below — two real three.js gotchas, not obvious:
  // (1) `light.shadow.mapSize` is only read once, when the shadow map's own
  // render target is lazily allocated on first shadow render; changing it
  // afterward does nothing until that allocation is thrown away and redone
  // (`shadow.map.dispose()` + `shadow.map = null`, forcing reallocation at the
  // new size next frame). (2) the shadow camera is a real OrthographicCamera —
  // changing `left/right/top/bottom` needs an explicit
  // `updateProjectionMatrix()` call, which R3F does not do automatically for
  // nested `shadow-camera-*` JSX props. Both handled together here, keyed on
  // the two profile fields that actually change: a tier switch would
  // otherwise silently do nothing until a full page reload.
  useLayoutEffect(() => {
    const light = lamp.current;
    if (!light) return;
    light.shadow.mapSize.set(profile.shadowMapSize, profile.shadowMapSize);
    light.shadow.camera.left = -profile.shadowFrustumHalf;
    light.shadow.camera.right = profile.shadowFrustumHalf;
    light.shadow.camera.top = profile.shadowFrustumHalf;
    light.shadow.camera.bottom = -profile.shadowFrustumHalf;
    light.shadow.camera.far = 2.5 * LAMP_OFF;
    light.shadow.camera.updateProjectionMatrix();
    if (light.shadow.map) {
      light.shadow.map.dispose();
      light.shadow.map = null;
    }
  }, [profile.shadowMapSize, profile.shadowFrustumHalf]);

  useWorldFrame((_, dt) => {
    const st = useGameStore.getState();
    worldEnv.dayLength = Math.max(120, (useAppStore.getState().settings.dayLengthMin || 12) * 60);
    if (worldEnv.running) {
      const next = (worldEnv.time + dt / worldEnv.dayLength) % 1;
      if (next < worldEnv.time) rollDay(); // wrapped past midnight (G-04: the day counted, and said, in one place)
      worldEnv.time = next;
    }
    const season = seasonOf(worldEnv.dayCount);
    worldEnv.night = nightFactor(worldEnv.time, season === 3 ? 0.12 : 0);
    worldEnv.flash = Math.max(0, worldEnv.flash - dt * 3.2);

    const hasSky = hasSkyOver(st.destination), here = airHere(st.destination);
    const under = !hasSky ? 1 : worldEnv.under;
    const dim = (open: Three, dark: Three): Three => [open[0] + (dark[0] - open[0]) * under, open[1] + (dark[1] - open[1]) * under, open[2] + (dark[2] - open[2]) * under];
    const open = st.interior && !st.destination ? ROOFED.room : inTheAir(daylight(), here);
    if (lamp.current && lit.current) {
      const middle = lit.current.position, { x, y, z } = playerState;
      if (Math.max(Math.abs(x - middle.x), Math.abs(z - middle.z)) > profile.shadowFrustumHalf * LEEWAY) middle.set(x, y, z);
      lamp.current.position.set(...dim(open.from, ROOFED.crypt.from)).setLength(LAMP_OFF).add(middle);
      lamp.current.color.setRGB(...dim(open.lamp, ROOFED.crypt.lamp));
    }
    if (air.current) {
      const nightVision = worldEnv.nightVisionUntil > gameClock.now() ? 1 : 0;
      air.current.color.setRGB(...dim(open.air, ROOFED.crypt.air)).addScalar(nightVision);
      air.current.groundColor.copy(air.current.color).multiply(THROWN_BACK);
    }
    if (haze.current) {
      // the land fades into the colour of its sky at the horizon, in whatever light there is
      if (hasSky) hazeIn(here, skyLight(), haze.current.color).lerp(DARK, under);
      else haze.current.color.copy(DARK);
      const { near, far } = hazeReach(here.reach);
      haze.current.near = THREE.MathUtils.lerp(near, HAZE.crypt.near, under) * viewDistance;
      haze.current.far = THREE.MathUtils.lerp(far, HAZE.crypt.far, under) * viewDistance;
    }

    audio.nightMode = worldEnv.night > 0.6;
    // Wave 29 · per-destination ambience (see audio.ts's own `ambienceBiome`
    // doc) — this useFrame block already reads `st.destination` fresh every
    // frame, so this is a one-line addition, not new wiring.
    // (no bird is heard under the ground)
    audio.ambienceBiome = worldEnv.under > 0.5 ? 'silent' : WORLD_DESTINATION_BY_ID[st.destination ?? '']?.ambience ?? 'meadow';

    // low-frequency sync of the clock + season into the store (HUD + saves)
    syncTimer.current -= dt;
    if (syncTimer.current <= 0) {
      syncTimer.current = 2;
      if (Math.abs(st.timeOfDay - worldEnv.time) > 0.002) st.setTimeOfDay(worldEnv.time);
      if (st.dayCount !== worldEnv.dayCount) st.setDayCount(worldEnv.dayCount);
      if (st.season !== season) st.setSeason(season);
    }
  });

  return (
    <>
      <fog ref={haze} attach="fog" args={[SKIES.grass.horizon, HAZE.clear.near, HAZE.clear.far]} />
      {underGround && <primitive attach="background" object={DARK} />}
      <hemisphereLight ref={air} intensity={1} />
      <directionalLight ref={lamp} intensity={1} castShadow={shadows} shadow-bias={-0.0001} shadow-normalBias={OFF_THE_FACE * dot} />
      <group ref={lit} />
    </>
  );
}
