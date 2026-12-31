// CLN-07 · the store's build-view tools slice: the tool in hand, freeform placement, the demolish and dig marquees,
// and captured blueprints and their stamping.
import type { Blueprint, BuildRect, BuildTool, ItemId, PlacedBuilding, WaterFeature } from '../../types';
import { KEEP_SIZE } from '../../data/keep';
import { BUILDABLE_BY_ID, buildingsInRect, isRichards } from '../../data/buildables';
import { buildingsIn } from '../../byWorld';
import {
  MAX_BLUEPRINT_PIECES, blueprintById, blueprintCost, blueprintPieces, piecesToCapture, stampOf, type StampPiece,
} from '../../blueprints';
import { audio } from '@/lib/audio';
import { counted } from '@/lib/words';
import { builtUnderRaid } from '../../barks';
import {
  FILL_REFUND, MAX_WATERWORKS, digCost, setWaterworks, shapeConflict, snapDigRect, terrainConflict, waterworksInRect,
} from '../../waterworks';
import { buildUndo, seq } from '../storeCounters';
import { missingText, salvageOf } from '../../repair';
import type { SliceCreator } from './types';

export interface BuildToolsSlice {
  blueprintSelection: string | null; // blueprint id chosen for multi-piece stamping

  /** Wave 9 · which build-mode tool the pointer is holding. 'build' is
   *  everything the build view could already do (place / move / right-click
   *  remove); 'demolish' swaps the left button for an area drag. Transient UI,
   *  never saved — the tool you were holding is not part of the homestead. */
  buildTool: BuildTool;
  /** Wave 9 · freeform placement: the ghost stops rounding to the piece's grid
   *  (and stops latching to wall ends), and R turns it in fine steps instead of
   *  quarter turns. Off by default and transient — the grid is still the way
   *  the game is meant to be built, this is for dressing a scene. */
  freeformBuild: boolean;
  /** Wave 9 · the area-demolish marquee once the drag has been released and is
   *  awaiting confirmation. Non-null = a rectangle is armed and hud/build is
   *  showing what it would cost. Transient. */
  demolishRect: BuildRect | null;
  /** Wave 12 · the DIG marquee, the exact same arm-then-confirm shape as
   *  `demolishRect` above and separate from it on purpose: both tools can have
   *  a patch parked on the rail, and one confirm button firing the other tool's
   *  rectangle is the worst possible way to find out they were sharing a field.
   *  Already snapped to the dig lattice when it lands here. Transient. */
  digRect: BuildRect | null;

  setBlueprintSelection: (id: string | null) => void;
  captureBlueprint: (name: string, x: number, z: number) => boolean;
  deleteBlueprint: (id: string) => void;
  placeBlueprintAt: (blueprintId: string, x: number, z: number, rot: 0 | 1 | 2 | 3) => boolean;
  /** each piece a blueprint would lay, stamped at (x, z) and turned `rot`: where, at what height, and whether it can */
  evalBlueprintPlacement: (
    blueprintId: string, x: number, z: number, rot: 0 | 1 | 2 | 3,
  ) => { pieces: (StampPiece & { y: number; valid: boolean })[]; valid: boolean; cost: Partial<Record<ItemId, number>> };

  /** Wave 9 · build-view tool/mode switches (all transient, never saved) */
  setBuildTool: (tool: BuildTool) => void;
  setFreeformBuild: (on: boolean) => void;
  /** arm (or clear, with null) the area-demolish marquee */
  setDemolishRect: (rect: BuildRect | null) => void;
  /** what the armed marquee currently covers: the pieces it would take and the
   *  materials they would hand back. Pure read — hud/build shows it before the
   *  player commits, which is the whole safety net for an action that can level
   *  a wall run in one click. */
  demolishPreview: () => { ids: string[]; refund: Partial<Record<ItemId, number>> };
  /** tear down everything the armed marquee covers, piece by piece through the
   *  ordinary removeBuilding path, then clear the marquee */
  demolishArea: () => void;

  // ---- Wave 12 · digging ---------------------------------------------
  /** arm (or clear, with null) the dig marquee. Snaps the rectangle to the dig
   *  lattice on the way in, so nothing downstream has to remember to. */
  setDigRect: (rect: BuildRect | null) => void;
  /**
   * What the armed dig marquee would actually do, without doing it. One call
   * answers BOTH of the tool's jobs, because which one it is doing is a fact
   * about the ground rather than a mode the player picks: a patch that covers
   * water FILLS it in, a patch of dry ground is a CUT. (A separate fill tool
   * would need its own button, its own key and its own marquee to say the one
   * thing the rectangle already says.)
   *
   * `problem` is the refusal sentence, or null when the patch is good — the
   * rail shows it live so a 40m drag never ends in a bare "you can't do that".
   *
   * Takes an OPTIONAL rectangle, defaulting to the armed `digRect`, so the
   * ghost still being dragged is judged by exactly the code that will judge it
   * on release. The alternative — a cheap "looks fine" test for the drag and
   * the real one for the confirm — is precisely how a marquee ends up green
   * right up to the moment it refuses.
   */
  digPreview: (rect?: BuildRect | null) => {
    mode: 'dig' | 'fill';
    /** gold it costs to cut (mode 'dig') */
    cost: number;
    /** gold handed back for filling in (mode 'fill') */
    refund: number;
    /** the waterways a fill would remove */
    fills: WaterFeature[];
    area: number;
    problem: string | null;
  };
  /** cut the armed patch (or fill in the water it covers), then clear it */
  digArea: () => void;
}

export const createBuildToolsSlice: SliceCreator<BuildToolsSlice> = (set, get) => {
  return {
    blueprintSelection: null,

    buildTool: 'build',
    freeformBuild: false,
    demolishRect: null,
    digRect: null,

    setBlueprintSelection: (blueprintSelection) => set({
      blueprintSelection,
      ...(blueprintSelection ? { buildTool: 'build' as BuildTool, demolishRect: null, digRect: null } : {}),
    }),

    captureBlueprint: (name, x, z) => {
      const st = get();
      const nearby = piecesToCapture(buildingsIn(st.buildings, st.destination), x, z);
      if (nearby.length === 0) {
        st.notify('There is nothing close enough to save as a blueprint.');
        return false;
      }
      if (nearby.length > MAX_BLUEPRINT_PIECES) {
        st.notify(`There are ${nearby.length} pieces here, and a blueprint holds ${MAX_BLUEPRINT_PIECES} at most. Move the view to where there are fewer.`);
        return false;
      }
      const bp: Blueprint = {
        id: `bp${seq.blueprint++}`, name: name.trim() || 'Unnamed Blueprint', pieces: blueprintPieces(nearby, st.buildingHp),
      };
      set({ customBlueprints: [...st.customBlueprints, bp], dirty: true });
      st.notify(`The blueprint "${bp.name}" is saved, with ${counted(bp.pieces.length, 'piece')}.`, true, 'scroll');
      return true;
    },

    deleteBlueprint: (id) => {
      const st = get();
      set({
        customBlueprints: st.customBlueprints.filter((b) => b.id !== id),
        blueprintSelection: st.blueprintSelection === id ? null : st.blueprintSelection,
        dirty: true,
      });
    },

    evalBlueprintPlacement: (blueprintId, x, z, rot) => {
      const st = get();
      const bp = blueprintById(st.customBlueprints, blueprintId);
      if (!bp) return { pieces: [], valid: false, cost: {} };
      const pieces: (StampPiece & { y: number; valid: boolean })[] = [];
      for (const p of stampOf(bp, x, z, rot)) {
        const { requiresUnlock } = BUILDABLE_BY_ID[p.type];
        // asked in the order they are laid, each with those before it to rest on
        const { y, valid } = st.evalPlacement(p.type, p.x, p.z, p.rot, undefined, pieces);
        pieces.push({ ...p, y, valid: valid && (!requiresUnlock || st.unlocks.includes(requiresUnlock)) });
      }
      return { pieces, valid: pieces.length > 0 && pieces.every((p) => p.valid), cost: blueprintCost(bp) };
    },

    placeBlueprintAt: (blueprintId, x, z, rot) => {
      const st = get();
      const ev = st.evalBlueprintPlacement(blueprintId, x, z, rot);
      if (!ev.valid) return false;
      if (!st.canAfford(ev.cost)) {
        st.notify(`You need ${missingText(ev.cost, st.inventory)} for this blueprint.`);
        audio.play('brick_collide', 0.5);
        return false;
      }
      const inv = { ...st.inventory };
      for (const [id, n] of Object.entries(ev.cost)) {
        inv[id as ItemId] = (inv[id as ItemId] ?? 0) - (n as number);
      }
      // build-then-construct: blueprint pieces are construction sites too —
      // XP/quest credit lands per-piece as each finishes (constructBuilding)
      const placed = ev.pieces.map(({ valid: _valid, ...p }): PlacedBuilding => (
        { id: `b${seq.build++}`, ...p, built: 0, world: st.destination ?? null }));
      // one stamp, one undo, as a row's drag is
      buildUndo.placeHistory = [...buildUndo.placeHistory.slice(-24), placed.map((p) => p.id)];
      set({ inventory: inv, buildings: [...st.buildings, ...placed], dirty: true });
      audio.play('brick_link', 0.7);
      if (!st.destination) builtUnderRaid(); // G-09 · Cedric's taunt, if he leads a raid on
      st.notify(`${counted(ev.pieces.length, 'building site')} ${ev.pieces.length > 1 ? 'are' : 'is'} marked. Now build!`, true, 'hammer');
      return true;
    },

    // ---- Wave 9 · build-view tools ------------------------------------
    setBuildTool: (buildTool) => set({
      buildTool,
      demolishRect: null,
      digRect: null,
      // the wrecking tool owns the left button, so a piece still selected
      // underneath it would only be a lie about what a click does — and Wave
      // 12's spade owns it exactly the same way
      ...(buildTool !== 'build' ? { buildSelection: null, blueprintSelection: null } : {}),
    }),
    setFreeformBuild: (freeformBuild) => set({ freeformBuild }),
    setDemolishRect: (demolishRect) => set({ demolishRect }),

    demolishPreview: () => {
      const st = get();
      const r = st.demolishRect;
      const refund: Partial<Record<ItemId, number>> = {};
      if (!r) return { ids: [], refund };
      const hit = buildingsInRect(st.buildings, st.destination ?? null, r).filter((b) => !isRichards(b.type));
      for (const b of hit) {
        // the same salvage removeBuilding actually pays back (repair.ts's
        // salvageOf: half of what the piece is worth now), so the number shown
        // before the click is the number that arrives after it
        for (const [itemId, n] of Object.entries(salvageOf(b, st.buildingHp[b.id]))) {
          refund[itemId as ItemId] = (refund[itemId as ItemId] ?? 0) + (n as number);
        }
      }
      return { ids: hit.map((b) => b.id), refund };
    },

    demolishArea: () => {
      const st = get();
      const { ids, refund } = st.demolishPreview();
      if (ids.length === 0) {
        set({ demolishRect: null });
        st.notify('There is nothing to pull down there.');
        return;
      }
      // one piece at a time through the ordinary teardown, so the half-material
      // refund is whatever removeBuilding already does — an area tool that
      // reimplemented removal would drift out of step with it the first time
      // removal grew a rule. `quiet` only suppresses the per-piece toast and
      // crash: twenty of each at once is noise, not feedback.
      for (const id of ids) get().removeBuilding(id, false, true);
      set({ demolishRect: null });
      audio.play('brick_collide', 0.7);
      st.notify(`You pulled down ${counted(ids.length, 'piece')}.${Object.keys(refund).length ? ' You got some of the materials back.' : ''}`, true, 'hammer');
    },

    // ---- Wave 12 · digging --------------------------------------------
    setDigRect: (rect) => set({ digRect: rect ? snapDigRect(rect) : null }),

    digPreview: (rect) => {
      const st = get();
      const r = rect === undefined ? st.digRect : rect;
      const none = { mode: 'dig' as const, cost: 0, refund: 0, fills: [] as WaterFeature[], area: 0, problem: null };
      if (!r) return none;
      const area = (r.maxX - r.minX) * (r.maxZ - r.minZ);
      // home only, and checked before anything else so the refusal is the real
      // reason rather than whatever the homestead's own geography says about a
      // rectangle two thousand metres away. Away from home the ground is a
      // template bake's real sloped geometry, and a flat basin cut into it
      // would hang in the air at one end — see WaterFeature's own note.
      const away = st.destination ? 'Your diggers work only at your homestead.' : null;
      const fills = waterworksInRect(r);
      // FILL, whenever the patch touches water at all. The alternative reading
      // — "dig the dry part of it too" — would have one gesture both cut and
      // fill, and there is no honest way to price or explain that.
      if (fills.length > 0) {
        const refund = Math.round(fills.reduce((n, w) => n + w.paid, 0) * FILL_REFUND);
        return { mode: 'fill' as const, cost: 0, refund, fills, area, problem: away };
      }
      const cost = digCost(r);
      // shape first: "keep dragging, it is not a waterway yet" has to win over
      // "there is a tree in the way", or the very first pixel of every drag
      // reports the wrong problem
      let problem = shapeConflict(r) ?? away;
      if (!problem) problem = terrainConflict(r, st.landTier);
      if (!problem && st.waterworks.length >= MAX_WATERWORKS) {
        problem = `You have ${MAX_WATERWORKS} waterways already. Fill one in first.`;
      }
      if (!problem && buildingsInRect(st.buildings, null, r).length > 0) {
        problem = 'Something you built stands there. Pull it down first.';
      }
      if (!problem && st.keep
        && Math.abs(st.keep.x - (r.minX + r.maxX) / 2) < KEEP_SIZE / 2 + (r.maxX - r.minX) / 2
        && Math.abs(st.keep.z - (r.minZ + r.maxZ) / 2) < KEEP_SIZE / 2 + (r.maxZ - r.minZ) / 2) {
        // checked separately because `buildingsInRect` deliberately skips the
        // keep (it is picked up whole, never area-demolished) — and a moat is
        // exactly the thing a player will try to draw round their castle, so
        // "over the foundation" is the likeliest mistake there is here
        problem = 'Your castle stands there. Dig the moat around it.';
      }
      if (!problem) {
        // Resource nodes hold their spot for the life of the world — a felled
        // one is not gone, it is `respawnAt`, and it comes back exactly where
        // it stood. So this ignores respawn state on purpose: cutting over a
        // stump would put a tree back in the middle of the water a minute
        // later, standing on it, harvestable. Refusing costs the player one
        // more swing of the axe and a walk to somewhere else.
        //
        // This is also, at today's numbers, the ONLY thing standing between a
        // cut and the fenced sections: every GROUND and both CULTIVATED_PLOTS
        // lie beyond the widest legal reach (Barony's 32 + DIG_OUTSKIRT = 48;
        // the nearest, the orchard, starts at z=56), so their own rectangles
        // need no check here — but their nodes would be caught by this one if
        // the bound ever moved out to them.
        const node = st.nodes.find((n) => (n.world ?? null) === null
          && n.x > r.minX - 0.8 && n.x < r.maxX + 0.8 && n.z > r.minZ - 0.8 && n.z < r.maxZ + 0.8);
        if (node) problem = 'There are trees or rocks there. Dig somewhere else.';
      }
      if (!problem && (st.inventory.gold ?? 0) < cost) {
        problem = `You need ${cost} gold to dig there, and you have ${st.inventory.gold ?? 0}.`;
      }
      return { mode: 'dig' as const, cost, refund: 0, fills, area, problem };
    },

    digArea: () => {
      const st = get();
      const r = st.digRect;
      if (!r) return;
      const pre = st.digPreview();
      if (pre.problem) {
        st.notify(pre.problem);
        audio.play('brick_collide', 0.5);
        return;
      }
      if (pre.mode === 'fill') {
        const gone = new Set(pre.fills.map((w) => w.id));
        const list = st.waterworks.filter((w) => !gone.has(w.id));
        setWaterworks(list);
        set({ waterworks: list, digRect: null, dirty: true });
        if (pre.refund > 0) st.addItems({ gold: pre.refund });
        st.notify(
          `You filled in ${counted(pre.fills.length, 'waterway')}.${pre.refund > 0 ? ` You got ${pre.refund} gold back.` : ''}`,
          true,
          'hammer',
        );
        return;
      }
      const w: WaterFeature = {
        id: `w${seq.water++}`,
        x: (r.minX + r.maxX) / 2,
        z: (r.minZ + r.maxZ) / 2,
        halfX: (r.maxX - r.minX) / 2,
        halfZ: (r.maxZ - r.minZ) / 2,
        paid: pre.cost,
      };
      const list = [...st.waterworks, w];
      setWaterworks(list);
      set({ waterworks: list, digRect: null, dirty: true });
      st.addItems({ gold: -pre.cost });
      // no nav call here on purpose: NavGrid.rebuild() is polled at 1Hz from
      // game/directors/navMaintenance.ts and watches `waterworks.rev`, so the
      // water is in the grid within the second without this action reaching
      // into the pathfinder.
      audio.play('treasure', 0.55);
      st.notify(`You dug a waterway of ${Math.round(pre.area)} square meters for ${pre.cost} gold.`, true, 'hammer');
    },
  };
};
