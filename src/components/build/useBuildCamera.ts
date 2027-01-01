// CLN-27 · the build view's camera rig, out of BuildController.tsx: the raked orthographic camera, where it looks
// (`center`), how close (`zoom`, the wheel), which quarter it faces (`azQuarter`, eased into `azRef`), the middle-mouse
// drag-pan and the WASD pan, and the per-frame placing of the camera itself. `keys` is the keys held now
// (useHeldKeys.ts); `setAzQuarter` is how Q/E turn the view.
import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { WORLD_HALF } from '@/game/data/world';
import { buildCamState } from '@/game/buildCam';
import { useGameStore } from '@/game/store/gameStore';
import { playerState } from '@/game/playerState';
import { groundYIn } from '@/game/ground';
import { useWorldFrame } from '../world/useWorldFrame';

// Raked build view (2026-07-20): the camera used to sit straight overhead
// (`position(c.x, 90, c.z)`, `up = -Z`), which flattened every piece into a
// 2D plan — you could see the grid but not the SIDES of what you were
// placing, so height and facing were both guesswork. It's still orthographic
// (no perspective distortion across the grid, which is what makes a build
// view readable) but now tilted down at ELEV_DEG instead of straight down,
// looking from the +Z side, so pieces show a face and a flank.
const ELEV_DEG = 52;                       // 90 would be the old flat top-down
const CAM_DIST = 92;                       // along the view ray from the focus point
export const CAM_H = CAM_DIST * Math.sin((ELEV_DEG * Math.PI) / 180);
export const CAM_BACK = CAM_DIST * Math.cos((ELEV_DEG * Math.PI) / 180);
// how much of the vertical screen a metre of GROUND covers at this rake — a
// raked camera foreshortens the ground, so a middle-mouse drag that ignored it
// would haul the view further sideways than forward for the same wrist motion
const GROUND_FORESHORTEN = Math.sin((ELEV_DEG * Math.PI) / 180);

// Wave 9 · Q/E swing the view a QUARTER TURN, not a free angle. Everything the
// build grid is made of turns in quarter turns (PlacedBuilding.rot, sizeFor's
// width/depth swap, walls.ts's four cardinal attach points), so a view that
// could stop at 37° would be the only thing in the system that did not line up
// with the ground it is looking at. It eases between stops rather than
// snapping, which is what makes it read as the camera swinging round the site
// instead of the site teleporting.
const ROT_EASE = 9;                        // per second, toward the target quarter

/** G-14b · the spots the build view goes about, as a box: its region's middle (home, or a claimed plot) and, while a
 *  challenge of Richard's marks one, the site for its piece. That may be anywhere on its ground, however far from the claim,
 *  and the view opened by the claim, panned no farther than 100 m from it and took no mouse 200 m off, so a player who had
 *  claimed a far corner could not place the piece the challenge waits on. */
export interface BuildArea { minX: number; maxX: number; minZ: number; maxZ: number }
export function buildArea(region: { x: number; z: number }, site: { x: number; z: number } | null): BuildArea {
  const other = site ?? region;
  return {
    minX: Math.min(region.x, other.x), maxX: Math.max(region.x, other.x),
    minZ: Math.min(region.z, other.z), maxZ: Math.max(region.z, other.z),
  };
}
/** the spot of an area, or within `margin` of it, nearest to (x, z) */
export function within(area: BuildArea, margin: number, x: number, z: number): { x: number; z: number } {
  return {
    x: THREE.MathUtils.clamp(x, area.minX - margin, area.maxX + margin),
    z: THREE.MathUtils.clamp(z, area.minZ - margin, area.maxZ + margin),
  };
}

/** how near the view is after a press of a button: a step is a fourth nearer, or as much farther away */
const NEAREST = 60, FARTHEST = 5;
export const nearer = (zoom: number, way: 1 | -1): number => THREE.MathUtils.clamp(zoom * 1.25 ** way, FARTHEST, NEAREST);

/** the fingers on the ground: two of them move the view, so nothing is laid by either as long as both have not been lifted */
export const fingers = { many: false };
/** so far two fingers have to turn about each other for the view to go a quarter round (radians) */
const TWIST = 0.6;
/** whether a finger on the ground lays something or draws there; with nothing in hand it moves the view */
const isWanted = () => { const { buildSelection, blueprintSelection, movingBuilding, buildTool } = useGameStore.getState(); return !!(buildSelection || blueprintSelection || movingBuilding) || buildTool !== 'build'; };

export function useBuildCamera({ gl, area, destination, keys }: {
  gl: THREE.WebGLRenderer;
  area: BuildArea;
  destination: string | null;
  keys: MutableRefObject<Record<string, boolean>>;
}) {
  const camRef = useRef<THREE.OrthographicCamera>(null);

  // open the build view WHERE THE PLAYER IS STANDING (2026-07-20) rather than
  // always snapping to the region centre — entering build mode used to yank
  // the view across the homestead every time, which read as the character
  // being teleported. Clamped into the buildable region so standing well
  // outside it still opens somewhere useful.
  const opens = within(area, 26, playerState.x, playerState.z);
  const center = useRef(new THREE.Vector3(opens.x, 0, opens.z));
  /** how high the ground is that it looks at */
  const level = useRef(groundYIn(destination, opens.x, opens.z));
  const [zoom, setZoom] = useState(11);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;

  // Wave 9 · the camera's own quarter turn around the focus point. The integer
  // is the authority (it can run past ±4 freely, no wrap needed); `azRef` is
  // the eased angle the camera is actually at this frame.
  const [azQuarter, setAzQuarter] = useState(0);
  const azRef = useRef(0);
  const azQuarterRef = useRef(0);
  azQuarterRef.current = azQuarter;

  // wheel zoom
  useEffect(() => {
    const el = gl.domElement;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      setZoom((z) => THREE.MathUtils.clamp(z * Math.exp(-e.deltaY * 0.0012), FARTHEST, NEAREST));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [gl]);

  // Wave 9 · middle-mouse drag-pan. Attached to the canvas rather than the
  // ground-plane mesh so the grab survives the cursor crossing a building (or
  // leaving the canvas entirely, via pointer capture) mid-drag — the whole
  // point of a drag-pan is that it does not care what is under it.
  //
  // The delta is converted through the camera's CURRENT basis, not world X/Z:
  // once Q/E has swung the view a quarter turn, "drag right" still has to mean
  // right on screen. Orthographic + R3F's pixel-sized frustum makes the scale
  // exact — one world metre is `zoom` pixels — and the vertical axis is
  // additionally un-foreshortened so the ground stays glued to the cursor.
  useEffect(() => {
    const el = gl.domElement;
    let panning = false;
    let lastX = 0;
    let lastY = 0;
    const down = new Map<number, { x: number; y: number }>();
    let twist = 0;
    const touchAction = el.style?.touchAction;
    if (el.style) el.style.touchAction = 'none'; // (or the browser takes a finger's way over the ground for one of its own)
    const between = () => { const [a, b] = [...down.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, far: Math.hypot(b.x - a.x, b.y - a.y), turned: Math.atan2(b.y - a.y, b.x - a.x) }; };
    /** the ground goes with the finger, or the mouse, that has hold of it */
    const pan = (dx: number, dy: number) => {
      const az = azRef.current;
      const perPx = 1 / zoomRef.current;
      // screen-right and screen-up, expressed on the ground plane
      const rx = Math.cos(az); const rz = -Math.sin(az);
      const fx = -Math.sin(az); const fz = -Math.cos(az);
      const c = center.current;
      c.x -= rx * dx * perPx + fx * (-dy) * perPx / GROUND_FORESHORTEN;
      c.z -= rz * dx * perPx + fz * (-dy) * perPx / GROUND_FORESHORTEN;
    };
    const byFinger = (e: PointerEvent) => {
      const was = down.get(e.pointerId)!;
      if (down.size === 1) {
        if (!fingers.many && !isWanted()) pan(e.clientX - was.x, e.clientY - was.y);
        down.set(e.pointerId, { x: e.clientX, y: e.clientY });
      } else if (down.size === 2) {
        const before = between();
        down.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const now = between(), turned = now.turned - before.turned;
        pan(now.x - before.x, now.y - before.y);
        if (before.far > 0) setZoom((z) => THREE.MathUtils.clamp((z * now.far) / before.far, FARTHEST, NEAREST));
        twist += Math.atan2(Math.sin(turned), Math.cos(turned));
        if (Math.abs(twist) > TWIST) { const way = Math.sign(twist); setAzQuarter((q) => q + way); twist = 0; }
      }
    };
    const lift = (e: PointerEvent) => { down.delete(e.pointerId); if (!down.size) fingers.many = false; };
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        down.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (down.size > 1) { fingers.many = true; twist = 0; }
        return;
      }
      if (e.button !== 1) return;
      e.preventDefault();           // middle click is a browser autoscroll otherwise
      panning = true;
      lastX = e.clientX;
      lastY = e.clientY;
      el.setPointerCapture?.(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (down.has(e.pointerId)) { byFinger(e); return; }
      if (!panning) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      pan(dx, dy);
    };
    const onUp = (e: PointerEvent) => {
      if (down.has(e.pointerId)) { lift(e); return; }
      if (e.button !== 1 || !panning) return;
      panning = false;
      el.releasePointerCapture?.(e.pointerId);
    };
    const onAux = (e: MouseEvent) => { if (e.button === 1) e.preventDefault(); };
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', lift);
    el.addEventListener('auxclick', onAux);
    return () => {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', lift);
      fingers.many = false;
      if (el.style) el.style.touchAction = touchAction;
      el.removeEventListener('auxclick', onAux);
    };
  }, [gl]);

  useWorldFrame((_, dt) => {
    // ease toward the quarter turn Q/E asked for (see ROT_EASE)
    const azTarget = (azQuarterRef.current * Math.PI) / 2;
    azRef.current += (azTarget - azRef.current) * Math.min(1, dt * ROT_EASE);
    const az = azRef.current;
    const pan = 24 * dt * (14 / zoom);
    const c = center.current;
    // WASD pans in SCREEN space, not world space: after a quarter turn of the
    // view, W still has to mean "further up the screen" or the keys and the
    // picture disagree about which way is forward.
    const fx = -Math.sin(az); const fz = -Math.cos(az);
    const rx = Math.cos(az); const rz = -Math.sin(az);
    // (in the list the arrows go from one thing to the next)
    const arrow = (code: string) => keys.current[code] && !document.activeElement?.closest('.build-list');
    if (keys.current['KeyW'] || arrow('ArrowUp')) { c.x += fx * pan; c.z += fz * pan; }
    if (keys.current['KeyS'] || arrow('ArrowDown')) { c.x -= fx * pan; c.z -= fz * pan; }
    if (keys.current['KeyA'] || arrow('ArrowLeft')) { c.x -= rx * pan; c.z -= rz * pan; }
    if (keys.current['KeyD'] || arrow('ArrowRight')) { c.x += rx * pan; c.z += rz * pan; }
    // pan is clamped around the active region (home, or a claimed template
    // plot far from world origin) rather than a fixed world-origin box, or
    // panning away from home would immediately snap back toward (0,0)
    Object.assign(c, within(area, WORLD_HALF * 0.5, c.x, c.z));
    buildCamState.x = c.x;
    buildCamState.z = c.z;
    buildCamState.azimuth = az;
    const cam = camRef.current;
    if (cam) {
      // raked, not top-down: pulled back along the view azimuth and lifted, so
      // the grid AND each piece's front/side faces are both visible (see
      // ELEV_DEG above). `up` is world-up now — the old (0,0,-1) only made
      // sense for a camera staring straight down the Y axis.
      // It looks at the ground that is in the middle of the view, and goes up
      // and down with that: so it looks down as steeply over a hill as beside
      // it, and rises to one that has a sharp edge instead of jumping up.
      level.current += (groundYIn(destination, c.x, c.z) - level.current) * Math.min(1, dt * ROT_EASE);
      cam.position.set(c.x + Math.sin(az) * CAM_BACK, level.current + CAM_H, c.z + Math.cos(az) * CAM_BACK);
      cam.up.set(0, 1, 0);
      cam.lookAt(c.x, level.current, c.z);
    }
  });

  return { camRef, center, zoom, setZoom, setAzQuarter };
}
