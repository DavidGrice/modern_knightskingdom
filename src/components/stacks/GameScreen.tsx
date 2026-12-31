'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import { persistSave } from '@/lib/save';
import { audio } from '@/lib/audio';
import { dropKeys, pressKey, releaseKey } from '@/game/hotkeys';
import { statsAccum } from '@/game/statsAccum';
import { preloadCommonAssets } from '@/game/preload';
import { HAZE } from '@/game/env';
import { GRAPHICS_PROFILES, VIEW_DISTANCE } from '@/game/graphicsProfiles';
import { crashIfArmed } from '@/game/crashTest';
import { FAILED_FRAMES_TO_STOP, WATCH_BEGIN_PRIORITY, WATCH_END_PRIORITY, makeFrameWatch } from '@/game/frameWatch';
import { releaseGameLock } from '@/game/pointerLock';
import { errorLog } from '@/lib/errorLog';
import { saveAndLeave, startAutosave } from '@/game/autosave';
import { startSessionFlush, stopSessionFlush } from '@/game/sessionFlush';
import ErrorBoundary from '../ui/ErrorBoundary';
import GameWorld from '../world/GameWorld';
import HUD from '../hud/HUD';
import TouchControls from '../hud/TouchControls';
import GamepadMenuController from '../fps/GamepadMenuController';
import Panels from '../hud/Panels';
import BuildView from '../hud/build/BuildView';
import AIDebugOverlay from '@/ai/debug/AIDebugOverlay';
import PerfOverlay from '@/components/hud/PerfOverlay';
import Pause, { WorldFailed } from './pause/Pause';
// side-effect import: registers window.__kkdata and, in development, logs any quest/cast data violation
import '@/game/data/validate';

// F-06 · a frame that throws never reaches the scene's error boundary (game/frameWatch.ts says why): this watches the
// world's own frames from inside its Canvas and calls `onStop` once FAILED_FRAMES_TO_STOP in a row have failed
function FrameWatch({ onStop }: { onStop: () => void }) {
  const [watch] = useState(makeFrameWatch);
  useFrame(() => {
    if (watch.begin() >= FAILED_FRAMES_TO_STOP) onStop();
  }, WATCH_BEGIN_PRIORITY);
  useFrame(() => watch.end(), WATCH_END_PRIORITY);
  return null;
}

// F-06 · ...and this throws where the scene's boundary sees it: beside the Canvas, not in it, since a throw in the
// Canvas's own tree reaches the window as well as the boundary, and the log would hold it twice
function WorldStopped(): null {
  const last = errorLog[errorLog.length - 1];
  throw new Error(`the world stopped: ${FAILED_FRAMES_TO_STOP} frames in a row threw${last ? ` (${last.message})` : ''}`);
}

// F-06 · the frame crash test (game/crashTest.ts)
function FrameCrashTest() {
  useFrame(() => crashIfArmed('frame'));
  return null;
}

/** `covered`: another screen lies over the game, which it was opened out of: the options, one's deeds, the help. */
export default function GameScreen({ covered = false }: { covered?: boolean }) {
  const guest = useAppStore((s) => s.guest);
  const resetTo = useAppStore((s) => s.resetTo);
  const setHasSave = useAppStore((s) => s.setHasSave);
  const shadows = useAppStore((s) => s.settings.shadows);
  const fov = useAppStore((s) => s.settings.fov);
  const graphicsQuality = useAppStore((s) => s.settings.graphicsQuality);
  const profile = GRAPHICS_PROFILES[graphicsQuality];
  const aaMode = useAppStore((s) => s.settings.aaMode);
  const paused = useGameStore((s) => s.paused);
  const buildMode = useGameStore((s) => s.buildMode);
  const character = useGameStore((s) => s.character);
  const autosave = useRef<{ stop: () => void } | null>(null);
  const [saveProblem, setSaveProblem] = useState<string | null>(null);
  const [worldStopped, setWorldStopped] = useState(false);

  // under another screen the game rests, and goes on after as it was left: paused, or (from the help's own key) in play
  useLayoutEffect(() => {
    if (!covered) return;
    const { paused: was, setPaused } = useGameStore.getState();
    setPaused(true);
    return () => setPaused(was);
  }, [covered]);

  // the keyboard (game/hotkeys.ts), which is the other screen's while there is one
  useEffect(() => {
    if (covered) return;
    window.addEventListener('keydown', pressKey);
    window.addEventListener('keyup', releaseKey);
    window.addEventListener('blur', dropKeys);
    return () => {
      window.removeEventListener('keydown', pressKey);
      window.removeEventListener('keyup', releaseKey);
      window.removeEventListener('blur', dropKeys);
      dropKeys();
    };
  }, [covered]);

  // the world's sounds stand still when it does: paused, as under another screen (none has sounds of its own), or its tab
  // out of sight; whoever was speaking goes on after
  useEffect(() => {
    const hold = () => audio.hold(paused || document.hidden);
    hold();
    document.addEventListener('visibilitychange', hold);
    return () => {
      document.removeEventListener('visibilitychange', hold);
      audio.hold(true);
    };
  }, [paused]);

  // ambience + autosave
  useEffect(() => {
    let here = true;
    audio.preload().then(() => { if (here) audio.startAmbience(); });
    preloadCommonAssets(profile.preloadEnemyDonors);
    const deedTimer = setInterval(() => {
      const st = useGameStore.getState();
      if (!st.paused && st.character) st.checkDeeds();
      if (!st.paused && st.character) st.checkChallenges();
      if (!st.paused && st.character && !document.hidden) statsAccum.playtimeSec += 4; // (out of sight nobody plays: the world stands still)
      if (statsAccum.distanceMeters > 0 || statsAccum.playtimeSec > 0) {
        st.flushStats({ distanceMeters: statsAccum.distanceMeters, playtimeSec: statsAccum.playtimeSec });
        statsAccum.distanceMeters = 0;
        statsAccum.playtimeSec = 0;
      }
    }, 4000);
    // F-08a · every 20 s while there is anything to save; a failure shows on the HUD's chip and is tried again
    // sooner, backing off (game/autosave.ts)
    autosave.current = startAutosave(async () => {
      const st = useGameStore.getState();
      if (!st.dirty || !st.character) return null;
      const mark = st.saveMark();
      const r = await persistSave(st.toSave(), useAppStore.getState().guest);
      if (r.ok) {
        st.markSaved(mark);
        setHasSave(true);
      }
      return r;
    }, setSaveProblem);
    // F-08b · the tab-close flush and the recovery writer, for as long as the game is on the stack (game/sessionFlush.ts)
    startSessionFlush();
    return () => {
      here = false;
      audio.stopAmbience();
      audio.stopAllLoops();
      clearInterval(deedTimer);
      autosave.current?.stop();
    };
  }, [setHasSave]);

  function quit() {
    audio.stopVoice();
    useGameStore.getState().setPaused(false);
    resetTo('menu');
  }

  function saveAndQuit(): Promise<string | null> {
    const st = useGameStore.getState();
    if (!st.character) {
      quit();
      return Promise.resolve(null);
    }
    return saveAndLeave(() => persistSave(st.toSave(), guest), () => {
      setHasSave(true);
      quit();
    });
  }

  // F-06 · the world failed: free the pointer for the card's button, and autosave (or flush) no more over the last good
  // save
  function worldFailed() {
    releaseGameLock();
    autosave.current?.stop();
    stopSessionFlush();
  }

  if (!character) return null;

  return (
    // (covered, it is out of sight and out of reach, of a screen reader too, and keeps its size: nothing in it is laid anew)
    <div style={{ position: 'absolute', inset: 0, visibility: covered ? 'hidden' : undefined }} inert={covered} onContextMenu={(e) => e.preventDefault()}>
      <ErrorBoundary name="scene" fallback={<WorldFailed />} onError={worldFailed}>
        <Canvas
          // paused, the world draws no frames, so nothing in it can go on: whatever forgets to ask is stopped too, and
          // the machine rests. ('demand': a frame is still drawn when something needs one, as a resized window does.)
          frameloop={paused ? 'demand' : 'always'}
          shadows={shadows}
          dpr={profile.dpr}
          // Requested 2026-07-31: once any PostProcessing AA mode is active,
          // hardware MSAA on the (now offscreen, non-multisampled-target)
          // default framebuffer is inert overhead regardless — this just
          // avoids paying for it. `antialias` is a context-creation attribute
          // (can't change on an already-created WebGL context), so this only
          // takes effect on the next full Canvas mount, same category of
          // limitation as the quality tier's own antialias/powerPreference.
          // (clipping: a piece that goes up is cut off where its work has got to, ConstructionSite.tsx and Ghosts.tsx)
          gl={{
            antialias: profile.gl.antialias && aaMode === 'off', powerPreference: profile.gl.powerPreference, localClippingEnabled: true,
          }}
          // (to where the haze has closed, at the longest view distance there is: nobody sees anything end there)
          camera={{ fov, near: 0.1, far: HAZE.clear.far * VIEW_DISTANCE.max, position: [0, 1.6, 26] }}
          style={{ position: 'absolute', inset: 0 }}
        >
          <GameWorld />
          <FrameCrashTest />
          <FrameWatch onStop={() => setWorldStopped(true)} />
        </Canvas>
        {worldStopped && <WorldStopped />}
      </ErrorBoundary>
      <HUD saveProblem={saveProblem} />
      <TouchControls />
      {!covered && <GamepadMenuController />}
      {buildMode && <BuildView />}
      <Panels />
      {/* outside the HUD's layers on purpose: those let the pointer through, and the
          overlay's agent tabs have to be clickable when the pointer is free */}
      <AIDebugOverlay />
      <PerfOverlay />
      {/* (made anew when one comes back to it, so that it has the keyboard) */}
      {paused && !covered && <Pause onLeave={saveAndQuit} onLeaveUnsaved={quit} />}
    </div>
  );
}
