'use client';
// Aerial build mode: top-down orthographic camera, grid-snapped ghost placement
// with per-piece snap pitch (2m structures, 0.35m stud bricks), vertical
// stacking, a move tool (click a piece with nothing selected), and undo (U).
//
// Wave 9 added four things to the same view, all of them input-only — none of
// them touches what a placement IS, only how many you make in one gesture and
// from what angle you look at them:
//   · Shift+drag along a wall lays the whole run (row-fill, see rowCellsFrom)
//   · the wrecking tool drags a marquee and arms it for confirmation
//   · middle-mouse drags the view, Q/E swing it a quarter turn
//   · F drops the grid entirely (freeform), for dressing a scene
//
// CLN-27 · the camera rig is useBuildCamera.ts, the keyboard useBuildHotkeys.ts, and what is drawn over the ground
// BuildGhost.tsx; this file keeps the piece in hand, the gestures, hold-to-place and the verdicts they all read.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useThree } from '@react-three/fiber';
import { OrthographicCamera } from '@react-three/drei';
import * as THREE from 'three';
import { quarterTurnOf } from '@/lib/math';
import { useGameStore } from '@/game/store/gameStore';
import { campaignMark, placingCost } from '@/game/campaign';
import { blueprintById, blueprintPitch } from '@/game/blueprints';
import { BUILDABLE_BY_ID, BUILD_REGION, buildingsInRect, sizeFor } from '@/game/data/buildables';
import { snapsAsWall, wallSnap } from '@/game/walls';
import { snapDigRect } from '@/game/waterworks';
import { WORLD_HALF } from '@/game/data/world';
import type { ItemId } from '@/game/types';
import { CAM_BACK, CAM_H, buildArea, fingers, useBuildCamera } from './useBuildCamera';
import { buildActs } from '@/game/buildActs';
import { useBuildHotkeys } from './useBuildHotkeys';
import { useHeldKeys } from '../fps/input/useHeldKeys';
import BuildGhost, { type InHand, type Proposed } from './BuildGhost';
import { useWorldFrame } from '../world/useWorldFrame';

const REGION_CX = (BUILD_REGION.minX + BUILD_REGION.maxX) / 2;
const REGION_CZ = (BUILD_REGION.minZ + BUILD_REGION.maxZ) / 2;
// hold-to-place (2026-07-20): a fresh piece/blueprint now needs a deliberate
// hold, mirroring the mining/chopping feel instead of an instant single
// click "popping" a building into being. Relocating an ALREADY-BUILT piece
// (the move tool) has no such "pop" moment and stays a quick click.
const PLACE_HOLD_SECONDS = 0.4;
// Wave 9 · the most pieces one row-fill drag will ever try to lay. A flick of
// the wrist across an orthographic view is a very long way in world metres,
// and "I meant six, it laid four hundred" is not a mistake undo should have to
// clean up.
const MAX_ROW = 24;
// how far a demolish drag has to travel before it counts as a marquee rather
// than a stray click — a zero-area rectangle would arm a confirmation for
// nothing and read as the tool being broken
const MIN_MARQUEE = 0.6;

interface Spot { x: number; z: number }
const same = (a: Spot | null, b: Spot | null) => !!a && !!b && a.x === b.x && a.z === b.z;

export default function BuildController() {
  const gl = useThree((s) => s.gl);

  const destination = useGameStore((s) => s.destination);
  const buildings = useGameStore((s) => s.buildings);
  const inventory = useGameStore((s) => s.inventory);
  const claimedWorlds = useGameStore((s) => s.claimedWorlds);
  const claim = destination ? claimedWorlds[destination] : null;
  // a claimed template plot builds around wherever it was planted; home
  // always builds around the keep site — computed once per mount (this
  // component only exists while buildMode is on, so a fresh claim/home
  // center is picked up correctly every time build mode is re-entered)
  const regionCX = claim ? claim.x : REGION_CX;
  const regionCZ = claim ? claim.z : REGION_CZ;
  // G-14b · and the site a challenge marks for a piece, wherever it is from the claim (useBuildCamera.ts's buildArea)
  const campaign = useGameStore((s) => s.campaign);
  const mark = campaignMark(destination, campaign, buildings);
  const area = buildArea({ x: regionCX, z: regionCZ }, mark?.trigger === 'build' ? mark : null);
  /** how high its ground is: a claim's pieces stand at the claim's level */
  const ground = claim?.groundY ?? 0;

  const keys = useHeldKeys();
  const [ghost, setGhost] = useState<Spot | null>(null);
  // where something has just been set down, until the cursor is taken to another spot or the next piece is turned. That one
  // cannot stand in the same place, and its ghost, all in red over a site that has only just begun, would look as if something
  // had gone wrong: it is not shown there for so long
  const [laid, setLaid] = useState<Spot | null>(null);
  // the ghost moved: within its own cell it stays the same object, so a mouse moving about in one draws nothing anew
  const moveGhost = (at: Spot | null) => {
    setGhost((g) => (same(g, at) ? g : at));
    setLaid((was) => (same(was, at) ? was : null));
  };
  const [rot, setRot] = useState<0 | 1 | 2 | 3>(0);
  // freeform's true facing in radians (see PlacedBuilding.yaw) — kept in step
  // with `rot` whenever the mode is switched, so turning freeform on and off
  // never silently spins the piece you were holding
  const [freeYaw, setFreeYaw] = useState(0);
  // Wave 51 (C6) · freeform's true per-instance scale (see PlacedBuilding.scale)
  // — kept in step the same way freeYaw is: it carries across a piece switch,
  // and a pickup adopts whatever the picked-up piece already had (below).
  const [freeScale, setFreeScale] = useState(1);
  const mouseDown = useRef(false);
  const holdCellKey = useRef<string | null>(null);
  const holdTime = useRef(0);
  const [placeFrac, setPlaceFrac] = useState(0);

  // Wave 9 · drag gestures. The raw (un-snapped) world point the left button
  // went down on drives both row-fill's direction and the demolish marquee;
  // refs rather than state because the window-level pointerup that cancels a
  // drag released off the ground plane must see the CURRENT value, not the one
  // captured when the listener was attached.
  const dragRaw = useRef<{ x: number; z: number } | null>(null);
  const rowAnchor = useRef<{ x: number; z: number } | null>(null);
  const [rowCells, setRowCells] = useState<{ x: number; z: number }[]>([]);
  const [dragRect, setDragRect] = useState<{ minX: number; maxX: number; minZ: number; maxZ: number } | null>(null);

  const selection = useGameStore((s) => s.buildSelection);
  const blueprintSelection = useGameStore((s) => s.blueprintSelection);
  const customBlueprints = useGameStore((s) => s.customBlueprints);
  const blueprint = blueprintById(customBlueprints, blueprintSelection);
  const moving = useGameStore((s) => s.movingBuilding);
  const buildTool = useGameStore((s) => s.buildTool);
  const freeform = useGameStore((s) => s.freeformBuild);
  const demolishRect = useGameStore((s) => s.demolishRect);
  const setDemolishRect = useGameStore((s) => s.setDemolishRect);
  const digRect = useGameStore((s) => s.digRect);
  const setDigRect = useGameStore((s) => s.setDigRect);
  const digPreview = useGameStore((s) => s.digPreview);
  // Wave 12 · both marquee tools drag the same way, so everything below asks
  // "is a rectangle tool in hand" rather than naming one of them twice
  const marqueeTool = buildTool === 'demolish' || buildTool === 'dig';
  const evalPlacement = useGameStore((s) => s.evalPlacement);
  const evalBlueprintPlacement = useGameStore((s) => s.evalBlueprintPlacement);
  const canAfford = useGameStore((s) => s.canAfford);
  const placeBuilding = useGameStore((s) => s.placeBuilding);
  const placeRow = useGameStore((s) => s.placeRow);
  const placeBlueprintAt = useGameStore((s) => s.placeBlueprintAt);
  const finishMove = useGameStore((s) => s.finishMove);
  const undoLast = useGameStore((s) => s.undoLast);

  // the "active" piece = selection or the one being moved
  const activeType = moving ? moving.type : selection;
  const def = activeType ? BUILDABLE_BY_ID[activeType] : null;

  // Wave 9 · in freeform the FACING is the authority and the quarter turn is
  // derived from it (rounded to the nearest), because `rot` is still what every
  // footprint/overlap/collision test in the game reads — see PlacedBuilding.yaw
  // for why the two are separate fields rather than one loosened one.
  const freeRot = quarterTurnOf(freeYaw);
  const useRot = freeform ? freeRot : rot;
  // (a castle's foundation is turned by quarters alone, and is as large as it is)
  const loose = freeform && activeType !== 'keep';
  const useYaw = loose ? freeYaw : (useRot * Math.PI) / 2;
  // Wave 51 (C6) · same on/off-freeform gate as useYaw above — a scale only
  // ever reaches placeBuilding/finishMove while freeform is actually on, so
  // every grid-snapped placement stays exactly 1x regardless of whatever
  // freeScale happens to be holding from a previous freeform session.
  const useScale = loose ? freeScale : 1;

  // row-fill only offers itself for the pieces a run is actually made of —
  // the same set walls.ts already magnets together, and for the same reason
  // (a 0.35m brick laid sixty at a time is a wall you painted). Freeform is
  // excluded by definition: a stepped run IS the lattice.
  const rowCapable = !!activeType && !blueprintSelection && !moving && !freeform && snapsAsWall(activeType);

  // the keydown handler below is attached once for the life of the view; these
  // mirror the two rotation values it has to read at the moment a key lands
  const rotRef = useRef(rot);
  rotRef.current = rot;
  const freeYawRef = useRef(freeYaw);
  freeYawRef.current = freeYaw;

  // the camera rig and the keyboard (CLN-27: useBuildCamera.ts, useBuildHotkeys.ts) — the camera first, so that its
  // frame loop still runs before hold-to-place below, as the two halves of one loop did
  const { camRef, center, zoom, setZoom, setAzQuarter } = useBuildCamera({ gl, area, destination, keys });
  useBuildHotkeys({ rotRef, freeYawRef, setRot, setFreeYaw, setFreeScale, setAzQuarter, setZoom, undoLast, place: () => place() });

  // adopt the rotation of a picked-up piece — including a freeform one's true
  // facing, so a piece you angled by hand comes back at exactly that angle the
  // moment freeform is switched on again. Setting it down in GRID mode squares
  // it up, which is the honest reading of the mode you are holding it in.
  useEffect(() => {
    if (moving) {
      setRot(moving.rot);
      setFreeYaw(moving.yaw ?? (moving.rot * Math.PI) / 2);
      setFreeScale(moving.scale ?? 1);
    }
  }, [moving]);

  // release the hold from anywhere (even if the cursor left the pointer-
  // catcher mesh over a UI element) — a stuck "mouse still down" ref would
  // otherwise silently keep accumulating hold progress forever. Wave 9's drags
  // ride along: one released over the build rail is abandoned, not committed,
  // because the ground point under the cursor at that moment is meaningless.
  useEffect(() => {
    const up = (e: PointerEvent) => {
      if (e.button !== 0) return;
      mouseDown.current = false;
      // (what a finger has laid stays, until it is put down by a button)
      if (e.pointerType === 'touch') { dragRaw.current = null; rowAnchor.current = null; setDragRect(null); return; }
      dragRaw.current = null;
      rowAnchor.current = null;
      setRowCells([]);
      setDragRect(null);
    };
    window.addEventListener('pointerup', up);
    return () => window.removeEventListener('pointerup', up);
  }, []);

  // switching pieces/blueprints or leaving the move tool cancels any
  // in-progress hold outright, rather than letting it carry over onto a
  // newly-selected piece at the old cell
  useEffect(() => {
    holdCellKey.current = null;
    holdTime.current = 0;
    setPlaceFrac(0);
  }, [selection, blueprintSelection, moving]);
  useEffect(() => { setRowCells([]); }, [selection, blueprintSelection, moving, buildTool, useRot]);
  useEffect(() => { setLaid(null); }, [selection, blueprintSelection, moving, useYaw, useScale]);

  useWorldFrame((_, dt) => {
    // hold-to-place: hold LMB over a valid spot to commit a fresh piece or
    // blueprint (the move tool stays an instant click — see onClick below).
    // Moving the cursor to a DIFFERENT snapped cell mid-hold restarts the
    // hold on the new cell instead of carrying progress over, the same
    // "target changed -> reset" rule the FPS hold-to-act system already uses.
    // A row-fill or marquee drag owns the button outright while it lasts —
    // that is exactly the gesture this anti-misclick guard would otherwise
    // fight, since a row IS "the cursor moved to a different cell".
    if (!moving && ghost && !rowAnchor.current && buildTool === 'build') {
      const cellOk = blueprintSelection ? blueprintValid : valid;
      const cellKey = `${ghost.x},${ghost.z}`;
      if (mouseDown.current && cellOk) {
        if (holdCellKey.current !== cellKey) {
          holdCellKey.current = cellKey;
          holdTime.current = 0;
        }
        holdTime.current += dt;
        const frac = Math.min(1, holdTime.current / PLACE_HOLD_SECONDS);
        setPlaceFrac(frac);
        if (frac >= 1) {
          const stands = blueprintSelection ? placeBlueprintAt(blueprintSelection, ghost.x, ghost.z, useRot)
            : !!activeType && placeBuilding(activeType, ghost.x, ghost.z, useRot, useYaw, useScale);
          if (stands) setLaid(ghost);
          holdCellKey.current = null;
          holdTime.current = 0;
          setPlaceFrac(0);
        }
      } else if (holdCellKey.current !== null) {
        holdCellKey.current = null;
        holdTime.current = 0;
        setPlaceFrac(0);
      }
    }
  });

  function snapPoint(point: THREE.Vector3): { x: number; z: number } | null {
    if (blueprint) {
      // a blueprint's middle snaps to the lattice of its own pieces, which keep their offsets from it
      const pitch = blueprintPitch(blueprint.pieces);
      return { x: Math.round(point.x / pitch) * pitch, z: Math.round(point.z / pitch) * pitch };
    }
    if (!activeType || !def) return null;
    // Wave 9 · freeform: the cursor IS the answer. No rounding, and no wall
    // magnet either — a piece that latched to a neighbour's open end would be
    // back on the lattice, which is the one thing this mode exists to leave.
    // Everything else about the placement is unchanged: evalPlacement still
    // rules on region bounds, stacking, overlap and node clearance below, and
    // the piece still costs exactly what it costs.
    if (freeform) return { x: point.x, z: point.z };
    // Wave 8 · wall-connect. A wall-family piece near a standing one latches
    // to its open END rather than to the bare 2m lattice: the family runs 8m
    // straights against 4m corners against a 2m door, and no single grid pitch
    // lines all of those up flush. Everything else — and a wall out in open
    // ground — keeps the original per-piece grid snap untouched.
    const link = wallSnap(activeType, useRot, point.x, point.z, buildings, destination ?? null);
    if (link) return { x: link.x, z: link.z };
    const [sx, sz] = sizeFor(activeType, useRot);
    const snap = def.snap;
    return {
      x: Math.round((point.x - sx / 2) / snap) * snap + sx / 2,
      z: Math.round((point.z - sz / 2) / snap) * snap + sz / 2,
    };
  }

  // Wave 17 #1 · ghost used to stay null (and with it the ENTIRE preview,
  // all of it gated on `ghost` together at the render below) from the moment a piece was selected/move-armed until
  // the mouse happened to cross the canvas and the ground-plane's
  // onPointerMove wrote a value in. Seed it synchronously off the build
  // camera's own current focus point the instant activeType goes truthy, so
  // the preview is already there before the player has moved the mouse at
  // all; the real onPointerMove still takes over the moment they do. (A
  // blueprint's preview is seeded the same way.)
  useEffect(() => {
    if (!(activeType || blueprint) || ghost) return;
    setGhost(snapPoint(new THREE.Vector3(center.current.x, 0, center.current.z)));
  }, [activeType, blueprint]);

  /**
   * Wave 9 · row-fill. From the anchor cell (already wall-snapped exactly as a
   * single placement would have been), the drag picks the cardinal direction it
   * best matches and steps along it by the piece's OWN footprint — which is
   * what makes the run come out flush, and what makes consecutive segments
   * `touching()` each other, so the fort ring check in game/fort.ts reads a
   * dragged run and a hand-laid one identically.
   *
   * Deliberately world-space, from two ground-plane raycast hits: that makes it
   * automatically correct at any camera azimuth, with no need to ask which way
   * the view happens to be facing.
   */
  function rowCellsFrom(anchor: { x: number; z: number }, raw: { x: number; z: number }) {
    if (!activeType) return [anchor];
    const [sx, sz] = sizeFor(activeType, useRot);
    const dx = raw.x - anchor.x;
    const dz = raw.z - anchor.z;
    const alongX = Math.abs(dx) >= Math.abs(dz);
    const step = Math.max(0.35, alongX ? sx : sz);
    const dist = alongX ? dx : dz;
    const n = Math.min(MAX_ROW, Math.max(0, Math.round(Math.abs(dist) / step)));
    const sign = dist < 0 ? -1 : 1;
    const cells = [{ x: anchor.x, z: anchor.z }];
    for (let i = 1; i <= n; i++) {
      cells.push(alongX
        ? { x: anchor.x + sign * step * i, z: anchor.z }
        : { x: anchor.x, z: anchor.z + sign * step * i });
    }
    return cells;
  }

  const placement =
    activeType && ghost ? evalPlacement(activeType, ghost.x, ghost.z, useRot, moving?.id) : null;
  const affordable = moving ? true : def && ghost ? canAfford(placingCost(useGameStore.getState(), def.id, ghost.x, ghost.z)) : false;
  const valid = !!placement?.valid && affordable;

  // Wave 9 · how far down the previewed run the materials actually reach. The
  // ghost greys out past that point rather than letting the drag promise
  // twelve walls and the commit deliver five.
  const rowAfford = useMemo(() => {
    if (!def) return 0;
    const entries = Object.entries(def.cost);
    if (entries.length === 0) return MAX_ROW;
    return entries.reduce(
      (n, [id, need]) => Math.min(n, Math.floor((inventory[id as ItemId] ?? 0) / (need as number))),
      MAX_ROW,
    );
  }, [def, inventory]);
  // each previewed cell's own verdict, in run order — the same three questions
  // placeRow will ask when it commits (paid for, standable, not on top of the
  // segment before it)
  const rowPreview = useMemo((): Proposed[] => {
    if (!activeType || rowCells.length === 0) return [];
    const [sx, sz] = sizeFor(activeType, useRot);
    const taken: { x: number; z: number }[] = [];
    let stopped = false;
    return rowCells.map((c, i) => {
      const ev = evalPlacement(activeType, c.x, c.z, useRot);
      const clash = taken.some((t) => Math.abs(t.x - c.x) < sx - 0.02 && Math.abs(t.z - c.z) < sz - 0.02);
      const ok = !stopped && i < rowAfford && ev.valid && !clash;
      if (!ok) stopped = true; else taken.push(c);
      return { type: activeType, x: c.x, y: ev.y, z: c.z, rot: useRot, ok };
    });
  }, [activeType, rowCells, useRot, rowAfford, evalPlacement, buildings]);

  // Wave 9 · what the marquee currently covers, live while dragging and again
  // once armed. Same shared footprint test the store's demolishPreview uses, so
  // the outline and the confirmation can never disagree about what is inside.
  // The two tools never both have a rectangle (setBuildTool clears both on any
  // switch), so which one the live `dragRect` belongs to is decided by which
  // tool is in hand, and each armed rect is simply drawn by its own tool.
  const marquee = buildTool === 'dig' ? demolishRect : (dragRect ?? demolishRect);
  const marqueeHits = useMemo(
    () => (marquee ? buildingsInRect(buildings, destination ?? null, marquee) : []),
    [marquee, buildings, destination],
  );

  // Wave 12 · the dig patch, and the SAME verdict the rail and the confirm
  // button will give it — a drag that cannot be cut has to say so while the
  // button is still down, not after.
  const waterRect = buildTool === 'dig' ? (dragRect ?? digRect) : digRect;
  const waterEval = useMemo(
    () => digPreview(waterRect),
    [waterRect, digPreview, buildings],
  );

  // Wave 8 · is the ghost currently LATCHED to a neighbouring wall? Re-asking
  // wallSnap about the already-snapped point rather than threading a second
  // piece of state out of snapPoint: the answer is by construction the same
  // point when it latched, and null when it did not.
  const wallLink = activeType && ghost && !freeform
    ? wallSnap(activeType, useRot, ghost.x, ghost.z, buildings, destination ?? null)
    : null;
  const joins = wallLink && Math.abs(wallLink.x - ghost!.x) < 0.01 && Math.abs(wallLink.z - ghost!.z) < 0.01
    ? buildings.find((b) => b.id === wallLink.toId) ?? null
    : null;

  // asked again only when the answer can have changed: a stamp asks about each of up to 60 pieces, and holding to place
  // draws this sixty times a second
  const landTier = useGameStore((s) => s.landTier);
  const unlocks = useGameStore((s) => s.unlocks);
  const blueprintEval = useMemo(
    () => (blueprint && ghost ? evalBlueprintPlacement(blueprint.id, ghost.x, ghost.z, useRot) : null),
    [blueprint, ghost, useRot, buildings, landTier, unlocks, evalBlueprintPlacement],
  );
  const blueprintAffordable = blueprintEval ? canAfford(blueprintEval.cost) : false;
  const blueprintValid = !!blueprintEval?.valid && blueprintAffordable;

  /** all that is shown is put down, for a finger that has laid it there */
  function place() {
    if (!ghost) return;
    if (moving) { if (valid) finishMove(ghost.x, ghost.z, useRot, useYaw, useScale); return; }
    const stands = blueprintSelection ? placeBlueprintAt(blueprintSelection, ghost.x, ghost.z, useRot)
      : rowCells.length > 1 ? !!activeType && placeRow(activeType, rowCells, useRot) > 0
        : !!activeType && placeBuilding(activeType, ghost.x, ghost.z, useRot, useYaw, useScale);
    if (stands) setLaid(ghost);
    setRowCells([]);
  }
  const stand = rowPreview.length > 1 ? rowPreview.filter(({ ok }) => ok).length : (blueprint ? blueprintValid : valid) ? 1 : 0;
  useEffect(() => { buildActs.ready = { many: stand, can: stand > 0 }; }, [stand]);

  /** nothing is shown where something has just been set down, for as long as nothing else may stand there */
  const rests = same(ghost, laid) && !(blueprint ? blueprintValid : valid);
  // the piece in hand, where it would stand now. (The run's own pieces have the one it begins with among them.)
  const y = placement?.y ?? 0;
  const held = useMemo((): InHand | null => (
    activeType && ghost && !rests && !rowPreview.length
      ? { type: activeType, x: ghost.x, y, z: ghost.z, rot: useRot, yaw: useYaw, scale: useScale, ok: valid, free: freeform, joins }
      : null
  ), [activeType, ghost, rests, rowPreview, y, useRot, useYaw, useScale, valid, freeform, joins]);
  // (the list stays the same while nothing in it changes: every piece in it is written to the graphics card anew if not)
  const laying = useMemo((): Proposed[] => [
    ...(held ? [held] : rowPreview),
    ...(rests ? [] : blueprintEval?.pieces ?? []).map((piece) => ({ ...piece, ok: piece.valid && blueprintAffordable })),
  ], [held, rowPreview, rests, blueprintEval, blueprintAffordable]);

  return (
    <group>
      <OrthographicCamera
        ref={camRef}
        makeDefault
        zoom={zoom}
        near={1}
        far={400}
        position={[center.current.x, CAM_H, center.current.z + CAM_BACK]}
      />
      {/* pointer catcher — recentered on the active region (home keep site,
          or wherever a claimed template plot was planted) so clicks still
          land correctly when that's far from the world origin. G-12b · and,
          at a destination, at the claim's level, where its pieces stand: at
          sea level the raked camera's ray passed the bake's ground (26 m up
          at the Siege Camp) and met the plane some 26 m beyond the point
          under the mouse, so the ghost landed there */}
      <mesh
        position={[(area.minX + area.maxX) / 2, ground + 0.001, (area.minZ + area.maxZ) / 2]}
        rotation-x={-Math.PI / 2}
        visible={false}
        onPointerMove={(e) => {
          const raw = { x: e.point.x, z: e.point.z };
          if (fingers.many) { // (a second one has come down: they move the view, and lay nothing)
            rowAnchor.current = null;
            dragRaw.current = null;
            setRowCells([]);
            setDragRect(null);
            return;
          }
          if (rowAnchor.current) {
            // the ghost stays parked on the anchor while a run is being drawn;
            // the drag is now steering the LENGTH, not the position
            setRowCells(rowCellsFrom(rowAnchor.current, raw));
            return;
          }
          if (dragRaw.current && marqueeTool) {
            const s = dragRaw.current;
            const swept = {
              minX: Math.min(s.x, raw.x), maxX: Math.max(s.x, raw.x),
              minZ: Math.min(s.z, raw.z), maxZ: Math.max(s.z, raw.z),
            };
            // the spade's patch shows GRID-SNAPPED while you drag, because that
            // is the rectangle it will actually cut — a preview that grew by a
            // metre at the moment you let go would be the one thing you cannot
            // check before committing. The wrecking tool stays raw: it selects
            // pieces, it does not lay ground.
            setDragRect(buildTool === 'dig' ? snapDigRect(swept) : swept);
            return;
          }
          moveGhost(snapPoint(e.point));
        }}
        onPointerDown={(e) => {
          e.stopPropagation();
          if (e.button !== 0) return;
          const raw = { x: e.point.x, z: e.point.z };
          // the wrecking tool owns the left button outright: drag out a patch,
          // release to arm it, confirm on the rail (see hud/build). Nothing is
          // torn down by the drag itself — one gesture can cover an entire
          // wall run, and this is the game's only action that can.
          if (marqueeTool) {
            dragRaw.current = raw;
            setDragRect(null);
            setDemolishRect(null);
            setDigRect(null);
            return;
          }
          // A finger is over nothing before it comes down, and hides what is under it: it lays the piece there, or a row of them, and
          // a button puts them down (`place`).
          if (e.pointerType === 'touch') {
            const spot = fingers.many ? null : snapPoint(e.point);
            if (!spot) return;
            moveGhost(spot);
            setRowCells([]);
            if (rowCapable) rowAnchor.current = spot;
            return;
          }
          // relocating an already-built piece has no "pop into being" moment
          // to soften, so the move tool stays an instant click, not a hold
          if (moving) {
            if (ghost && valid) finishMove(ghost.x, ghost.z, useRot, useYaw, useScale);
            return;
          }
          // nothing selected: this press is a pickup-tool click on an
          // existing building (Buildings.tsx's own onClick handles it) — no
          // hold to start
          if (!activeType && !blueprintSelection) return;
          // Wave 9 · shift starts a run instead of a single piece. Gated behind
          // a modifier on purpose: an unmodified drag has to keep meaning
          // "I moved off the cell, don't place" (the hold-to-place misclick
          // guard), and those two readings of the same motion are opposites.
          if (e.shiftKey && rowCapable && ghost) {
            dragRaw.current = raw;
            rowAnchor.current = { x: ghost.x, z: ghost.z };
            setRowCells([{ x: ghost.x, z: ghost.z }]);
            return;
          }
          mouseDown.current = true;
        }}
        onPointerUp={(e) => {
          if (e.button !== 0) return;
          mouseDown.current = false;
          if (e.pointerType === 'touch' && !marqueeTool) { rowAnchor.current = null; return; }
          if (rowAnchor.current) {
            const cells = rowCells;
            rowAnchor.current = null;
            dragRaw.current = null;
            setRowCells([]);
            // a run of one is just a placement, and placeRow reports it as a
            // run — send the single-piece path instead so the feedback matches
            // what the hand actually did
            const stands = activeType && cells.length > 1 ? placeRow(activeType, cells, useRot) > 0
              : !!activeType && cells.length === 1 && placeBuilding(activeType, cells[0].x, cells[0].z, useRot, useYaw);
            if (stands) setLaid(cells[0]);
            return;
          }
          if (dragRaw.current && marqueeTool) {
            const r = dragRect;
            dragRaw.current = null;
            setDragRect(null);
            // a click with no travel is not a marquee — leaving it unarmed
            // keeps a stray click from parking a confirmation on the rail.
            // EITHER axis is enough: sweeping a thin line down a wall run is
            // the most natural way to ask for exactly that wall run.
            if (r && (r.maxX - r.minX >= MIN_MARQUEE || r.maxZ - r.minZ >= MIN_MARQUEE)) {
              if (buildTool === 'dig') setDigRect(r);
              else setDemolishRect(r);
            }
          }
        }}
        onPointerLeave={() => { mouseDown.current = false; }}
      >
        <planeGeometry args={[WORLD_HALF * 2 + area.maxX - area.minX, WORLD_HALF * 2 + area.maxZ - area.minZ]} />
      </mesh>
      <BuildGhost
        laying={laying} rising={placeFrac} held={held} ground={ground} marquee={marquee} marqueeHits={marqueeHits}
        waterRect={waterRect} waterEval={waterEval}
      />
    </group>
  );
}
