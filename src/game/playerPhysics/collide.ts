// CLN-26 · where the player's step may take them this frame: the frame's collision block, moved from
// PlayerController.tsx as it was — inside a building its own room's walls (and the keep's furniture); at a
// destination the edge of its valley, (G-15b) its placed pieces and what the world draws there — a band's stronghold —
// and whatever stands in its landscape; at home placed pieces (stepped onto or walked under when they can be), the
// village's huts and the signpost, the keep's walls (wave 69), trees and rocks, the pond and water, the world's edge. It
// takes the step (nx, nz) from where the player's feet are, and hands it back.
//
// G-15b · a destination's placed pieces stopped nobody: its branch held the player to where one can walk and pushed
// him out of the Sealed Crypt's walls, and no more, so he walked through Richard's jail at Challenge Ground V, the wall
// of Challenge II, the engines of IV and whatever he had built on a claimed plot (ROADMAP.md, "a placed piece at a
// destination stops nobody"). Now the home's own two passes (outOfPlaced, outOfDrawn) run there too, over that world's
// pieces — a ghost outline, a raised gate or an open door, the keep's plate and the cart he pushes or has hitched let him
// by as at home. Each puts him out of a piece by its nearer side, so a player standing inside one when it came (an old
// save, a piece set down round him) steps out of it; the build view, which moves no player, places and moves pieces
// there as before.
import * as THREE from 'three';
import { useGameStore } from '@/game/store/gameStore';
import { CLAIM_RADIUS, sizeFor, collisionBoxesFor } from '@/game/data/buildables';
import {
  FISHING_DOCK, KEEP_CHEST_POS, KEEP_INTERIOR, PLAYER_RADIUS,
  POND, WORLD_HALF,
} from '@/game/data/world';
import { WORLD_DESTINATION_BY_ID } from '@/game/data/worlds';
import { INTERIORS, pocketFor } from '@/game/data/interiors';
import { dungeonState } from '@/game/dungeon';
import { isBuilt, isDoorLike, isHomeBuilding, type PlacedBuilding } from '@/game/types';
import { pushOutOfWater } from '@/game/waterworks';
import { destinationGroundY, getMountedRegion, keepOffVisitedGround, visitedValley } from '@/game/ground';
import { STEP, type Valley } from '@/game/valley';
import { drawnSolids, fixedSolids, pushOutOfBox } from '@/game/fixedSolids';
import { cartState } from '@/game/carts';
import { STEP_UP, WALKWAY_STEP } from './floor';

interface Feet { x: number; y: number; z: number }

// collisions: buildings (AABB, unless we can step onto or walk under
// them), the village's huts and the signpost (turned boxes), trees &
// rocks (circles), pond, world bounds — or, inside a generalised
// interior (data/interiors.ts), that room's own walls (and,
// specifically inside the Keep, its bespoke furniture) instead
export function collide(st: ReturnType<typeof useGameStore.getState>, riding: boolean, feet: Feet, nx: number, nz: number): { nx: number; nz: number } {
  const feetY = feet.y;
  if (st.interior) {
    const insideBuilding = st.buildings.find((b) => b.id === st.interior);
    const def = insideBuilding ? INTERIORS[insideBuilding.type] : null;
    if (def && insideBuilding) {
      const pocket = pocketFor(insideBuilding.type, insideBuilding.id);
      const ix = def.halfX - 0.6;
      const iz = def.halfZ - 0.6;
      nx = THREE.MathUtils.clamp(nx, pocket.x - ix, pocket.x + ix);
      nz = THREE.MathUtils.clamp(nz, pocket.z - iz, pocket.z + iz);
      // the Keep's own bespoke obstacles: the throne (back wall) and the
      // treasure chest (corner) — both fixed at KEEP_INTERIOR's own
      // world position, since that pocket never moves
      if (insideBuilding.type === 'keep') {
        for (const [ox, oz, r] of [
          [KEEP_INTERIOR.x, KEEP_INTERIOR.z + KEEP_INTERIOR.halfZ - 1.2, 1.1],
          [KEEP_CHEST_POS.x, KEEP_CHEST_POS.z, 0.7],
        ] as const) {
          const dx = nx - ox;
          const dz = nz - oz;
          const d2 = dx * dx + dz * dz;
          if (d2 < r * r && d2 > 1e-6) {
            const d = Math.sqrt(d2);
            nx = ox + (dx / d) * r;
            nz = oz + (dz / d) * r;
          }
        }
      }
    }
  } else if (st.destination) {
    // The edge of where he can walk: the valley's, whose border a hill too steep to climb and a castle's wall are part of
    // (game/valley.ts), or where nothing has one (a challenge ground, the Crypt, the arena) the circle about its origin.
    //
    // Not before the place's ground is laid. `destination` is another the moment he travels, its bake loads for some
    // frames after, and until then nothing says where its valley is. He stands where the travel put him until then
    // (relocate, at the top of PlayerController.tsx's frame).
    const dest = WORLD_DESTINATION_BY_ID[st.destination], valley = visitedValley(st.destination);
    if (dest && getMountedRegion() === st.destination) {
      if (valley) {
        let { x, z } = valley.keepIn(nx, nz);
        // his own claimed plot is his to walk on too, wherever he claimed it: he could not reach what he built there else
        const claim = st.claimedWorlds[st.destination];
        if (claim) {
          const onX = THREE.MathUtils.clamp(nx, claim.x - CLAIM_RADIUS, claim.x + CLAIM_RADIUS);
          const onZ = THREE.MathUtils.clamp(nz, claim.z - CLAIM_RADIUS, claim.z + CLAIM_RADIUS);
          if (Math.hypot(onX - nx, onZ - nz) < Math.hypot(x - nx, z - nz)) { x = onX; z = onZ; }
        }
        nx = x;
        nz = z;
      } else {
        const dx = nx - dest.origin.x;
        const dz = nz - dest.origin.z;
        const d = Math.hypot(dx, dz);
        if (d > dest.radius) {
          nx = dest.origin.x + (dx / d) * dest.radius;
          nz = dest.origin.z + (dz / d) * dest.radius;
        }
      }
    }
    // the Sealed Crypt (Phase 17) is the one destination with real walls
    // to actually bump into — a generated maze should feel like one
    if (st.destination === 'dungeon' && dungeonState.layout) {
      const layout = dungeonState.layout;
      for (const w of layout.walls) {
        // Wave 13 · a layout can roll a second wall mesh (wallStyle) —
        // both real WALL_STYLES entries share the same 8m-wide/2.x-deep
        // footprint family, so this stays correct for either.
        const [sx, sz] = sizeFor(layout.wallStyle, w.rot);
        const hx = sx / 2 + PLAYER_RADIUS;
        const hz = sz / 2 + PLAYER_RADIUS;
        const dx2 = nx - w.x;
        const dz2 = nz - w.z;
        if (Math.abs(dx2) < hx && Math.abs(dz2) < hz) {
          const px = hx - Math.abs(dx2);
          const pz = hz - Math.abs(dz2);
          if (px < pz) nx = w.x + Math.sign(dx2 || 1) * hx;
          else nz = w.z + Math.sign(dz2 || 1) * hz;
        }
      }
    }
    // G-15b · the pieces placed in this world, and what the world draws in it (a band's stronghold), as at home
    ({ nx, nz } = outOfPlaced(st, [st.buildings], st.destination, riding, feetY, nx, nz));
    ({ nx, nz } = outOfDrawn(st.destination, feetY, nx, nz));
    if (valley) ({ nx, nz } = outOfLand(valley, feet, nx, nz));
  } else {
    // the player's buildings, and the walls the world puts up itself (the
    // merchant's camp — game/fixedSolids.ts): the same boxes, the same push
    ({ nx, nz } = outOfPlaced(st, [st.buildings, fixedSolids(null)], null, riding, feetY, nx, nz));
    // the village's huts and the signpost, and the keep's pieces standing
    ({ nx, nz } = outOfDrawn(null, feetY, nx, nz));
    for (const n of st.nodes) {
      // herbs are a 0.35m ground prop (ResourceNodes.tsx's HerbGroup) —
      // walkable like fishing spots, not a physical obstacle. Reported
      // 2026-07-28 as an invisible wall around every herb patch: this
      // loop gave them the SAME 1.1-radius block as a boulder (the
      // `: 1.1` fallback below was meant for rocks, not "everything
      // that isn't a tree").
      if (n.respawnAt !== null || n.kind === 'fishing' || n.kind === 'herb') continue;
      const r = (n.kind === 'tree' ? 0.55 : 1.1) * n.scale + PLAYER_RADIUS;
      const dx = nx - n.x;
      const dz = nz - n.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < r * r && d2 > 1e-6) {
        const d = Math.sqrt(d2);
        nx = n.x + (dx / d) * r;
        nz = n.z + (dz / d) * r;
      }
    }
    {
      // the fishing dock is allowed to run out over the water — skip the
      // pond push-back for anyone standing in its narrow corridor
      const ddx = FISHING_DOCK.endX - FISHING_DOCK.startX;
      const ddz = FISHING_DOCK.endZ - FISHING_DOCK.startZ;
      const dockLen2 = ddx * ddx + ddz * ddz;
      const t = THREE.MathUtils.clamp(
        ((nx - FISHING_DOCK.startX) * ddx + (nz - FISHING_DOCK.startZ) * ddz) / dockLen2,
        0, 1,
      );
      const nearestX = FISHING_DOCK.startX + ddx * t;
      const nearestZ = FISHING_DOCK.startZ + ddz * t;
      const onDock = Math.hypot(nx - nearestX, nz - nearestZ) < FISHING_DOCK.halfWidth;
      if (!onDock) {
        const dx = nx - POND.x;
        const dz = nz - POND.z;
        const r = POND.radius - 0.4;
        const d2 = dx * dx + dz * dz;
        if (d2 < r * r && d2 > 1e-6) {
          const d = Math.sqrt(d2);
          nx = POND.x + (dx / d) * r;
          nz = POND.z + (dz / d) * r;
        }
      }
    }
    {
      // Wave 12 · and out of any waterway you have had cut. Direct
      // rectangle math in the movement resolver, deliberately alongside
      // the pond's circle above rather than routed through navBlocked():
      // the player is not a nav-grid walker, and the pond has always
      // stopped them here, so the water they dug themselves must stop them
      // in exactly the same place and in exactly the same way.
      const out = pushOutOfWater(nx, nz, PLAYER_RADIUS);
      nx = out.x;
      nz = out.z;
    }
    {
      // the keep's great hall is a permanent sealed fixture — bump into
      // it from outside like any other solid structure (no walk-in door)
      const hx = KEEP_INTERIOR.halfX + 0.4 + PLAYER_RADIUS;
      const hz = KEEP_INTERIOR.halfZ + 0.4 + PLAYER_RADIUS;
      const dx = nx - KEEP_INTERIOR.x;
      const dz = nz - KEEP_INTERIOR.z;
      if (Math.abs(dx) < hx && Math.abs(dz) < hz) {
        const px = hx - Math.abs(dx);
        const pz = hz - Math.abs(dz);
        if (px < pz) nx = KEEP_INTERIOR.x + Math.sign(dx || 1) * hx;
        else nz = KEEP_INTERIOR.z + Math.sign(dz || 1) * hz;
      }
    }
    nx = THREE.MathUtils.clamp(nx, -WORLD_HALF + 2, WORLD_HALF - 2);
    nz = THREE.MathUtils.clamp(nz, -WORLD_HALF + 2, WORLD_HALF - 2);
  }
  return { nx, nz };
}

/** What stands in a world's landscape — its castles and engines, a fence, a rock — pushes the player's step off it: all
 *  that is more than a step higher than where they stand, which the valley's own border follows only as closely as its
 *  points lie. Their floor there is the landscape's top at that very spot, whatever it is: a step onto a wall was a flight
 *  to the top of it.
 *
 *  Not at the challenge grounds, whose landscapes are drawn four times as large: a kerb there is as high as a house, and
 *  Richard's third challenge is played on top of a slab 25 m up that one gets onto by walking at it (data/campaign.ts). */
function outOfLand(valley: Valley, feet: Feet, nx: number, nz: number): { nx: number; nz: number } {
  // the ground there, and not only their feet, which come up to it a little later: from far below it on the way in
  const stands = Math.max(feet.y, destinationGroundY(feet.x, feet.z));
  const { x, z } = keepOffVisitedGround(nx, nz, PLAYER_RADIUS, stands + STEP) ?? feet;
  const lands = destinationGroundY(x, z);
  if (lands < stands - STEP) {
    // Over an edge, and only where there is room for them at its foot: here and there the valley's border runs along just
    // past one, and between the two they would be caught, too far down to climb back.
    const foot = keepOffVisitedGround(x, z, PLAYER_RADIUS, lands + STEP);
    if (!foot || !valley.holds(foot.x, foot.z)) return { nx: feet.x, nz: feet.z };
  }
  return { nx: x, nz: z };
}

/** The pieces in `lists` placed in `region` (null: home) push the player's step out of them — G-15b: the home's own pass,
 *  run at a destination too. */
function outOfPlaced(
  st: ReturnType<typeof useGameStore.getState>, lists: PlacedBuilding[][], region: string | null,
  riding: boolean, feetY: number, nx: number, nz: number,
): { nx: number; nz: number } {
  for (const list of lists) for (const b of list) {
    if (!isBuilt(b)) continue; // walk freely through a ghost outline
    if ((isHomeBuilding(b) ? null : b.world ?? null) !== region) continue; // another world's piece
    // raised gate / opened door — passable (Wave 8: one predicate, see
    // isDoorLike; the nav grid and the raiders read the same rule)
    if (isDoorLike(b.type) && (st.gateOpen[b.id] ?? true)) continue;
    // the Keep's own PlacedBuilding entry exists purely for interact-
    // detection (foundKeep, gameStore.ts) — its real footprint is a
    // flat courtyard plate (SiteAssembly.tsx) with no collision of its
    // own. Wave 69 (G-02): the pieces raised on it stop the player as
    // what the world draws does (fixedSolids.ts's keepSolids, outOfDrawn)
    if (b.type === 'keep') continue;
    // the cart being pushed or hitched goes with the player (game/carts.ts, cartLivePos): its stored place is where it
    // stood when it was taken up, and stopping the player there pinned him against a cart that had moved on
    if (b.id === cartState.pushingId || b.id === cartState.hitchedId) continue;
    const base = b.y ?? 0;
    // real wall collision: pieces in WALL_CORE split into a narrow
    // "core" box (where a walking player's own body actually is) plus
    // a full-footprint box for whatever's above it — the mc-series
    // prefabs' projecting galleries/corbelled ledges no longer stop
    // the player at the widest point anywhere on the piece. Everything
    // else gets exactly one box spanning its full height, unchanged.
    for (const box of collisionBoxesFor(b.type, b.rot)) {
      // a box may sit off the building's own centre (a breached wall's
      // core is two pillars flanking the gap) — test against ITS centre
      const cx = b.x + (box.ox ?? 0);
      const cz = b.z + (box.oz ?? 0);
      const bdx = nx - cx;
      const bdz = nz - cz;
      const hx = box.hx + PLAYER_RADIUS;
      const hz = box.hz + PLAYER_RADIUS;
      if (Math.abs(bdx) >= hx || Math.abs(bdz) >= hz) continue;
      const boxBase = base + box.yBase;
      const boxTop = base + box.yTop;
      const canStepOnto = !riding && boxTop <= feetY + STEP_UP;
      const passesOverhead = boxBase >= feetY + 1.8;
      if (canStepOnto || passesOverhead) continue;
      const px = hx - Math.abs(bdx);
      const pz = hz - Math.abs(bdz);
      if (px < pz) nx = cx + Math.sign(bdx || 1) * hx;
      else nz = cz + Math.sign(bdz || 1) * hz;
      // G-15b · and on to the piece's next box, against the step as this one left it: it stopped at the first, so a
      // step grazing a low box's end was put out of it sideways by a hair and the box that stops him (a Castle Wall's
      // thinner middle one) was never tested — he walked through the wall on a slant, at a destination's large
      // coordinates even straight on (float error kept the graze alive), at home as there
    }
  }
  return { nx, nz };
}

/** What the world draws in `region` (game/fixedSolids.ts's drawnSolids: at home the village's huts and the signpost and
 *  the keep's pieces standing; G-15b · at a destination a band's stronghold's) pushes the player's step out of it: turned
 *  boxes from the ground up, the same push in each one's own frame, unless the player is above it — or, on a keep
 *  piece's wall walk, close enough under its top to step up onto it as floor.ts's floorHeightAt does (the ring's walks
 *  are not one level: a turret's stands 0.6 m above the run it meets) */
function outOfDrawn(region: string | null, feetY: number, nx: number, nz: number): { nx: number; nz: number } {
  for (const s of drawnSolids(region)) {
    if (feetY + (s.walk ? WALKWAY_STEP : 0) >= s.top) continue;
    const out = pushOutOfBox(s, nx, nz, PLAYER_RADIUS);
    if (!out) continue;
    nx = out.x;
    nz = out.z;
  }
  return { nx, nz };
}
