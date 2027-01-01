// What the keys do in the view from above, and the same for whoever has buttons for it instead (game/buildActs.ts): they turn the
// piece in hand and size it, take back the last one, go round the view, and take up the tools. (What the camera pans by is held:
// useHeldKeys.ts.)
import { useEffect, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import * as THREE from 'three';
import { quarterTurnOf } from '@/lib/math';
import { buildActs, type BuildActs } from '@/game/buildActs';
import { isTyping } from '@/game/hotkeys';
import { useGameStore } from '@/game/store/gameStore';
import { nearer } from './useBuildCamera';

// Wave 9 · freeform's fine rotation step. 24 taps of R walks a full circle,
// which is enough to angle a bench toward a fire without becoming a job.
const FINE_YAW_STEP = Math.PI / 12;        // 15°
// Wave 51 (C6) · freeform's per-instance scale, [ / ] (an unclaimed key pair
// — grep across the whole codebase found neither bound anywhere). A pair
// rather than one key: unlike rotation, scale is not cyclic and genuinely
// needs both directions. Hold-shift-for-a-bigger-step directly mirrors R's
// own Shift-for-a-full-quarter-turn convention above.
const SCALE_STEP = 0.1;
const SCALE_SHIFT_STEP = 0.5;
// 0.5-2.0: collision never scales (see PlacedBuilding.scale's own comment),
// so a wider range would only widen the visible gap between what a piece
// looks like and what it actually blocks/occupies — the honesty this
// feature already accepts, not something worth stretching further. 2.0 and
// 0.5 are exact reciprocals, so scaling up then back down returns to
// exactly 1.0 with no rounding drift.
const SCALE_MIN = 0.5;
const SCALE_MAX = 2.0;

type Quarter = 0 | 1 | 2 | 3;

export function useBuildHotkeys({ rotRef, freeYawRef, setRot, setFreeYaw, setFreeScale, setAzQuarter, setZoom, undoLast, place }: {
  rotRef: MutableRefObject<Quarter>;
  freeYawRef: MutableRefObject<number>;
  setRot: Dispatch<SetStateAction<Quarter>>;
  setFreeYaw: Dispatch<SetStateAction<number>>;
  setFreeScale: Dispatch<SetStateAction<number>>;
  setAzQuarter: Dispatch<SetStateAction<number>>;
  setZoom: Dispatch<SetStateAction<number>>;
  undoLast: () => void;
  place: () => void;
}) {
  const acts: BuildActs = {
    // where nothing snaps to the grid it turns a little at a time. (Wrapped at a full turn, so that a piece spun right round is told
    // from no other.)
    // (a blueprint only ever goes by quarters)
    turn: (far) => {
      const { freeformBuild, blueprintSelection } = useGameStore.getState();
      if (freeformBuild) setFreeYaw((y) => (y + (far || blueprintSelection ? Math.PI / 2 : FINE_YAW_STEP)) % (Math.PI * 2));
      else setRot((r) => (((r + 1) % 4) as Quarter));
    },
    size: (way, far) => {
      if (!useGameStore.getState().freeformBuild) return;
      setFreeScale((s) => THREE.MathUtils.clamp(Math.round((s + way * (far ? SCALE_SHIFT_STEP : SCALE_STEP)) * 100) / 100, SCALE_MIN, SCALE_MAX));
    },
    undo: undoLast,
    place,
    look: (way) => setAzQuarter((q) => q + way),
    near: (way) => setZoom((z) => nearer(z, way)),
    snap: () => {
      const st = useGameStore.getState(), free = !st.freeformBuild;
      // (it stands as it stood, whichever way it is changed over)
      if (free) setFreeYaw((rotRef.current * Math.PI) / 2);
      else setRot(quarterTurnOf(freeYawRef.current));
      st.setFreeformBuild(free);
      st.notify(free
        ? 'Things no longer snap to the grid. You turn them a little at a time, and can make them larger or smaller.'
        : 'Things snap to the grid again.');
    },
  };
  const latest = useRef(acts);
  latest.current = acts;
  useEffect(() => {
    const own: BuildActs = {
      turn: (far) => latest.current.turn(far), size: (way, far) => latest.current.size(way, far), undo: () => latest.current.undo(), place: () => latest.current.place(),
      look: (way) => latest.current.look(way), near: (way) => latest.current.near(way), snap: () => latest.current.snap(),
    };
    buildActs.now = own;
    return () => { if (buildActs.now === own) buildActs.now = null; };
  }, []);

  // The keys. They are always these and cannot be changed: whoever builds does not walk, so none of the others (data/keybinds.ts)
  // does anything meanwhile. Each is done once a press, however long it is held, and none while one writes into a line of the list.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (isTyping(e) || e.repeat) return;
      const st = useGameStore.getState(), own = latest.current;
      if (st.paused) return;
      switch (e.code) {
        case 'KeyR': return own.turn(e.shiftKey);
        case 'BracketLeft': return own.size(-1, e.shiftKey);
        case 'BracketRight': return own.size(1, e.shiftKey);
        case 'KeyU': return own.undo();
        case 'KeyQ': return own.look(-1);
        case 'KeyE': return own.look(1);
        case 'KeyF': return own.snap();
        case 'KeyX': return st.setBuildTool(st.buildTool === 'demolish' ? 'build' : 'demolish');
        case 'KeyG': return st.setBuildTool(st.buildTool === 'dig' ? 'build' : 'dig');
      }
    };
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  }, []);
}
