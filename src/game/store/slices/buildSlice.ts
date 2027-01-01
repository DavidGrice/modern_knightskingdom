// CLN-07 · the store's build slice: placing, raising, moving, undoing and removing buildings; gates, damage and
// ruins, carts, explosive charges, and a building's own menu.
import type { BuildTool, ItemId, PlacedBuilding } from '../../types';
import { inWorld, isBuilt, isHomeBuilding, opensAs, standsOpen } from '../../types';
import { buildingsIn } from '../../byWorld';
// The ground's heights come from a leaf that imports nothing which leads back to the store: this slice is loaded while
// gameStore.ts still is, so whatever it (or any other slice) imports must never import the store (game/ground.ts's head
// has what happened when this did).
import { homeGroundY, visitedGroundAt } from '@/game/ground';
import { swingTimes } from '../../data/derivedStats';
import { capOf, labDamagedForm } from '../../data/labCapabilities';
import {
  activeBuildRegion, BUILDABLE_BY_ID, KEEP_HOME_ONLY, MAX_STACK_HEIGHT, buildableForLabAsset, buildableHere, crossing, footprintsMeet, heightOf, isRichards,
  keepAway, labAssetId, maxHpFor, placedAt, sizeFor,
} from '../../data/buildables';
import { wallSnap } from '../../walls';
import { buildingBase, formAt, missingText, pieceWorth, repairCost, salvageOf } from '../../repair';
import { leftStanding, withoutBuildings } from '../../buildingRecords';
import { heightsLost, putBack } from '../../stacks';
import { audio } from '@/lib/audio';
import { aName, capital, spokenName, theName } from '@/lib/words';
import { builtUnderRaid } from '../../barks';
import { cartLivePos } from '../../carts';
import { waterworksInRect } from '../../waterworks';
import { buildChallengeState, BUILD_CHALLENGE_ID, BUILD_CHALLENGE_TARGET } from '../../buildChallenge';
import { campaignBuildSite, campaignComesBy, campaignPushedTo, COMES_BY_THERE, placingCost, PUSHED_THERE } from '../../campaign';
import { buildUndo, seq } from '../storeCounters';
import { keepTurn } from '../../data/keep';
import { KEEP_SITE_ID, siteById, sitesIn, siteTakes, siteWrite } from '../../sites/sites';
import { hearBricks, sharedActions } from './shared';
import type { GameState } from '../gameStore';
import type { SliceCreator } from './types';

/** what a piece takes up: all evalPlacement asks of one that is standing, or being laid */
type Footing = Pick<PlacedBuilding, 'type' | 'x' | 'z' | 'y' | 'rot'>;

const topOf = (b: Footing) => (b.y ?? 0) + heightOf(b.type);

/** a piece's name; a placed one can outlive its catalog entry (a save from before a buildable was renamed or removed) */
/** a building's name within a sentence: "the Castle Wall (Plain)", "Richard's Jail" */
const nameOf = (type: string) => theName(BUILDABLE_BY_ID[type]?.name ?? 'building');

/** what is said of the pieces that came down as others went from under them, if any did */
const cameDownText = (were: PlacedBuilding[], are: PlacedBuilding[]) => (Object.keys(heightsLost(were, are)).length ? ' What stood on top has come down.' : '');

/** G-13 · a piece stood free (standPieces): where, at the ground there, turned — and G-16b, a siege's copy, also how it
 *  faces (its aim), given and the siege's */
export type StandPiece = { type: string; x: number; z: number; y: number; rot: 0 | 1 | 2 | 3 } & Partial<Pick<PlacedBuilding, 'yaw' | 'gift' | 'siegeOf'>>;

export interface BuildSlice {
  buildMode: boolean;
  buildSelection: string | null; // buildable id chosen in the aerial build bar
  movingBuilding: PlacedBuilding | null; // picked-up structure being repositioned

  /** L72 · which placed building the action menu is open on */
  menuBuilding: string | null;

  setBuildMode: (v: boolean) => void;
  setBuildSelection: (id: string | null) => void;
  /** `forced`: a ram bursts it, and says so itself */
  toggleGate: (buildingId: string, forced?: boolean) => void;
  /** Wave 57 (F5): trailing `leaveRuin` — a piece brought to 0 HP is left a ruin to rebuild, not deleted for half its
   *  materials. Wave 68 (G-05): every blow struck by a raid passes it — a dragon's breath (game/dragonfire.ts), the
   *  raiders' ram (siege.ts's ramCheck), a siege crew's engine and Cedric's
   *  (game/foesEngines.ts); the player's own cannonballs, charges and ram omit it and keep the delete and half refund. */
  damageBuilding: (id: string, amount: number, cause?: string, leaveRuin?: boolean) => void;
  /** Wave 68 (G-05) · make a damaged, standing building whole: its own type back and its HP full, for repair.ts's
   *  repairCost of its HP lost */
  repairBuilding: (id: string) => void;
  settleCart: (id: string) => void;

  placeBuilding: (type: string, x: number, z: number, rot: 0 | 1 | 2 | 3, yaw?: number, scale?: number) => boolean;
  /** Wave 9 · lay a whole run of one wall-family piece in a single action.
   *  `cells` are the already-stepped centres BuildController's row drag drew,
   *  in order from the anchor outward; each is re-offered to walls.ts's
   *  `wallSnap` as it goes so a run genuinely latches onto whatever is standing
   *  (including the segment laid a moment earlier), and the run STOPS at the
   *  first cell that will not take — out of materials, off the region, blocked.
   *  Returns how many actually went down. One undo entry for the lot. */
  placeRow: (type: string, cells: { x: number; z: number }[], rot: 0 | 1 | 2 | 3) => number;
  /** G-13 · pieces a challenge stands at its ground (CampaignScript.engines, as game/campaign.ts's campaignEnginesToStand
   *  gives them: world metres, `y` the ground there): finished, free, in that world — no placement, no undo, no credit */
  standPieces: (world: string, pieces: readonly StandPiece[]) => void;
  /** one swing's worth of work on a building site (or a ruin raised again) — the hammer's, or (`crew`) the builders' */
  constructBuilding: (id: string, amount: number, crew?: boolean) => void;
  /** L72 · open the action menu for a placed building */
  openBuildingMenu: (id: string) => void;
  /** L72 · mount an explosive charge on a wall piece */
  mountCharge: (buildingId: string, chargeType: string) => void;
  /** `quiet` (Wave 9) folds the per-piece toast + crash sound into the caller's
   *  own single report — for area demolition, where twenty of each at once is
   *  noise rather than feedback. */
  removeBuilding: (id: string, consumed?: boolean, quiet?: boolean) => void;
  /** Whether a piece can be laid at (x, z), and the height it would stand at there, valid or not: on the ground, or on
   *  the tallest finished piece under it. `ignoreId`: the piece itself, being moved. `laid`: the rest of a blueprint
   *  being stamped with it, which it may rest on though none of them stands yet; they were fitted to each other when
   *  they were captured, so they are not asked whether they are in its way. */
  evalPlacement: (
    type: string, x: number, z: number, rot: 0 | 1 | 2 | 3, ignoreId?: string, laid?: readonly Footing[],
  ) => { y: number; valid: boolean };
  pickupBuilding: (id: string) => void;
  cancelMove: () => void;
  finishMove: (x: number, z: number, rot: 0 | 1 | 2 | 3, yaw?: number, scale?: number) => boolean;
  undoLast: () => void;
  /** G-07 · what a raid the player fell out of wrecked (directors/raidSettle.ts), each named by a building's id or
   *  `keep:<socket>`: those in `ruin` left ruins, as a raid's blows leave them; those in `raze` gone outright, with no
   *  refund — a keep piece down to its bare socket. Quiet: the raid's report names them. */
  wreckPieces: (ruin: string[], raze: string[]) => void;
}

/** Says why a piece cannot be laid where Richard's challenge has something else in mind: nobody could see that from the spot. */
function tellWhyNot(st: GameState, type: string, x: number, z: number, rot: PlacedBuilding['rot']): void {
  const [wide, deep] = sizeFor(type, rot);
  if (campaignPushedTo(st.destination, st.campaign, type, x, z)) st.notify(PUSHED_THERE);
  else if (campaignComesBy(st.destination, st.campaign, x, z, wide / 2, deep / 2)) st.notify(COMES_BY_THERE);
}

export const createBuildSlice: SliceCreator<BuildSlice> = (set, get) => {
  const { bumpQuestCounters, payRebuild } = sharedActions(set, get);

  return {
    buildMode: false,
    buildSelection: null,

    movingBuilding: null,

    menuBuilding: null,

    setBuildMode: (buildMode) => {
      if (!buildMode) get().cancelMove();
      // Wave 9 · leaving the build view puts the tools down: an armed demolish
      // marquee must never survive to fire on the next visit, and coming back
      // in holding the wrecking tool by surprise is the same class of mistake.
      // Freeform is a mode you chose, so it rides along with the tool reset for
      // the same reason — the grid is the default the view opens in.
      set({ buildMode, panel: 'none', buildSelection: null, buildTool: 'build', demolishRect: null, digRect: null, freeformBuild: false });
    },
    setBuildSelection: (buildSelection) => set({
      buildSelection,
      // picking a piece is unambiguously "I want to build" — it puts the
      // wrecking tool down rather than leaving a selected piece that the left
      // button would not actually place
      ...(buildSelection ? { buildTool: 'build' as BuildTool, demolishRect: null, digRect: null } : {}),
    }),

    toggleGate: (buildingId, forced = false) => {
      const st = get();
      const b = st.buildings.find((x) => x.id === buildingId), wasOpen = b ? standsOpen(b, st.gateOpen) : st.gateOpen[buildingId] ?? true;
      set({ gateOpen: { ...st.gateOpen, [buildingId]: !wasOpen }, dirty: true });
      // doors and windows share this record and this action (see isDoorLike): what differs is only what it sounds and reads
      // like. A door creaks, and a portcullis grinds
      const as = b && opensAs(b.type), isDoor = as === 'door', isWindow = as === 'window';
      if (isDoor || isWindow) audio.play('door_open', 0.75);
      else audio.play(wasOpen ? 'portcullis' : 'drawbridge', 0.8);
      if (forced) return;
      st.notify(
        isWindow
          ? (wasOpen ? 'You close the window.' : 'You open the window.')
          : isDoor
          ? (wasOpen ? 'You close the door.' : 'You open the door.')
          : (wasOpen ? 'You close the gate.' : 'You open the gate.'),
      );
    },

    damageBuilding: (id, amount, cause, leaveRuin) => {
      const st = get();
      const b = st.buildings.find((x) => x.id === id);
      if (!b || isRichards(b.type)) return;
      // Wave 68 (G-05) · priced by the piece placed, not the damaged form it shows: a breached wall used to take its
      // HP from mc009's own (cheaper) cost mid-siege, and go down for the ruined mold's refund. The first blow writes
      // the base down, before the damage phases overwrite `type`.
      const base = buildingBase(b, st.buildingHp[id]);
      const stamped = b.baseType === undefined ? st.buildings.map((x) => (x.id === id ? { ...x, baseType: base } : x)) : st.buildings;
      const max = maxHpFor(base);
      const hp = (st.buildingHp[id] ?? max) - amount;
      if (hp > 0) {
        // labeled destruction phases, now read from the rig lab's own
        // `destructionPhase`/`destructionPhaseCount` instead of a hardcoded
        // mc006→mc009→mc010 ladder (2026-07-20). Every straight wall degrades
        // through its real damage-state molds now — the old hardcode only
        // covered mc006, so mc007 (the main Castle Wall) and mc008 could be
        // sieged forever without ever showing a scratch. Scars persist.
        const damagedLabId = labDamagedForm(labAssetId(b.type), hp / max);
        const phase = (damagedLabId && buildableForLabAsset(damagedLabId)) || b.type;
        if (phase !== b.type) {
          const ruined = !!capOf(labAssetId(phase))?.traits.wall?.isRuined;
          set({
            buildings: stamped.map((x) => (x.id === id ? { ...x, type: phase } : x)),
            buildingHp: { ...st.buildingHp, [id]: hp },
            dirty: true,
          });
          st.notify(ruined ? 'The castle wall is almost down!' : 'The castle wall is broken open!', true, 'flame');
        } else {
          set({ buildings: stamped, buildingHp: { ...st.buildingHp, [id]: hp }, dirty: true });
        }
        hearBricks(b, 0.6, st.interior);
        return;
      }
      const def = BUILDABLE_BY_ID[base];
      // Wave 57 (F5): a dragon-fire kill (leaveRuin=true) leaves a RUIN
      // behind instead of deleting the entry — reuses the exact existing
      // "under construction" state (types.ts's own `built` doc comment:
      // "0..1 construction progress. Absent = 1 (fully built)") rather than
      // a new entity, confirmed safe live: placeBuilding already sets
      // `built: 0` on every FRESH placement too (see its own call sites),
      // so a ruin is byte-identical to an ordinary just-placed construction
      // site in every field except the new `ruin` flag — nav grid, map,
      // wall-connection queries and the builder auto-build pass already
      // handle a `built:0` entry correctly today because that state already
      // exists. Also confirmed live that dragon fire can never hit a piece
      // already mid-type-swap (every `wall_straight` mold in
      // capabilities.json costs pure stone, so flammable() is always false
      // for them), so `b.type` here is always the pristine, stable type —
      // never a ruined wall mold. (Wave 68 · no longer true: the raiders' ram
      // and the siege engines leave ruins too, so the ruin shows its 0-HP form
      // — a castle wall's ruined mold — and keeps its base to rebuild.)
      //
      // No materials refund on this path (unlike the hand-demolish half
      // refund below). G-07 (OD-22) · and a ruin is no longer raised again
      // for nothing, as wave 57 made it (a lost piece cost nothing but the
      // time, cheaper than mending one, which costs its share of the bill):
      // constructBuilding charges its whole bill as the work on it starts
      // (repair.ts's rebuildCost), and pulling the ruin down or undoing it
      // gives nothing back (pieceWorth), so letting a piece fall is never
      // cheaper than repairing it.
      if (leaveRuin) {
        const hpRest = { ...st.buildingHp };
        delete hpRest[id];
        set({
          buildings: stamped.map((x) => (x.id === id ? { ...x, type: formAt(base, 0), built: 0, ruin: true } : x)),
          buildingHp: hpRest,
          dirty: true,
        });
        if (isHomeBuilding(b)) st.recordEvent('fell', spokenName(def?.name ?? 'building'));
        hearBricks(b, 0.8, st.interior);
        st.notify(`${capital(nameOf(base))} ${cause ?? 'was knocked down'} and is a ruin now. You can rebuild it.`, true, 'warn');
        return;
      }
      // destroyed: rubble refund, same half-materials-back rate as demolishing by hand
      const inv = { ...st.inventory };
      let back = 0;
      for (const [itemId, n] of Object.entries(b.gift ? {} : def?.cost ?? {})) {
        const refund = Math.floor((n as number) / 2);
        if (refund > 0) inv[itemId as ItemId] = (inv[itemId as ItemId] ?? 0) + refund;
        back += refund;
      }
      set({ ...withoutBuildings(st, [id]), inventory: inv, dirty: true });
      hearBricks(b, 0.8, st.interior);
      // (G-14b: told only where something did come back — not for a piece he was given, nor a challenge's own)
      st.notify(`${capital(nameOf(base))} ${cause ?? 'was knocked down'} and is gone.${back > 0 ? ' You got half its materials back.' : ''}`, true, 'warn');
    },

    repairBuilding: (id) => {
      const st = get();
      const b = st.buildings.find((x) => x.id === id);
      const hp = st.buildingHp[id];
      // a ruin is rebuilt (constructBuilding), not repaired; a piece with no HP on record is whole
      if (!b || !isBuilt(b) || hp === undefined) return;
      const base = buildingBase(b, hp);
      const def = BUILDABLE_BY_ID[base];
      if (!def) return;
      const max = maxHpFor(base);
      const cost = repairCost(def.cost, max - hp, max);
      if (!st.canAfford(cost)) {
        st.notify(`You need ${missingText(cost, st.inventory)} to repair ${nameOf(base)}.`);
        audio.play('brick_collide', 0.5);
        return;
      }
      const inv = { ...st.inventory };
      for (const [itemId, n] of Object.entries(cost)) inv[itemId as ItemId] = (inv[itemId as ItemId] ?? 0) - (n as number);
      const hpRest = { ...st.buildingHp };
      delete hpRest[id];
      set({
        buildings: st.buildings.map((x) => (x.id === id ? { ...x, type: base } : x)),
        buildingHp: hpRest,
        inventory: inv,
        dirty: true,
      });
      audio.play('brick_connect', 0.85);
      st.notify(`${capital(nameOf(base))} is repaired!`, true, 'hammer');
    },

    settleCart: (id) => {
      const live = cartLivePos[id];
      delete cartLivePos[id];
      if (!live) return;
      set((st) => ({ buildings: st.buildings.map((b) => (b.id === id ? { ...b, ...placedAt(b.type, live) } : b)), dirty: true }));
    },

    evalPlacement: (type, x, z, rot, ignoreId, laid = []) => {
      const st = get();
      const def = BUILDABLE_BY_ID[type];
      if (!def) return { y: 0, valid: false };
      const [sx, sz] = sizeFor(type, rot);
      const hx = sx / 2;
      const hz = sz / 2;
      const h = def.size[1];
      const region = activeBuildRegion(st.destination ? st.claimedWorlds[st.destination] : null, st.landTier);
      // G-12b · the piece Richard's challenge waits on, on the site it marks, stands wherever the ground was claimed
      // (a claim made there before, for a Trial, can lie anywhere on it)
      const site = campaignBuildSite(st.destination, st.campaign, type, st.buildings);
      const onSite = !!site && Math.hypot(x - site.x, z - site.z) <= site.r;
      // the ground here: a claimed plot's is the one level sampled when it was claimed (a deliberate simplification), the
      // homestead's its own terrain's. G-14b · and on a marked site the ground there: the claim may lie on another level of
      // the bake, and a piece stood at its height hung in the air over the site
      const baseY = onSite ? visitedGroundAt(site.x, site.z) ?? region.groundY : st.destination ? region.groundY : homeGroundY(x, z);

      // what stands about: in this world, for the next one's castle may lie across the same spot
      const about = buildingsIn(st.buildings, st.destination);
      const overlapsXZ = (b: Footing) => footprintsMeet(b, sizeFor(b.type, b.rot), { x, z }, [sx, sz]) && !crossing({ type, rot }, b);
      // stacking: rest on the tallest overlapped piece (stackable pieces only)
      let y = baseY;
      if (def.stackable) {
        const bears = (b: Footing) => BUILDABLE_BY_ID[b.type]?.stackable && overlapsXZ(b);
        for (const b of about) {
          // can't stack on a construction-site ghost
          if (b.id !== ignoreId && isBuilt(b) && bears(b)) y = Math.max(y, topOf(b));
        }
        for (const b of laid) if (bears(b)) y = Math.max(y, topOf(b));
      }

      const invalid = { y, valid: false };
      // G-12b · a challenge ground's own piece stands on that ground alone (so no placement, row or blueprint lays one
      // anywhere else). G-15b · nor the castle's foundation anywhere but home (keepAway)
      if (!buildableHere(def, st.destination) || keepAway(type, st.destination)) return invalid;
      // (nor is what is to be pushed to a mark set down on it from above)
      if (campaignPushedTo(st.destination, st.campaign, type, x, z)) return invalid;
      // (nor anything in the way of who comes by in a challenge)
      if (!onSite && campaignComesBy(st.destination, st.campaign, x, z, hx, hz)) return invalid;
      if (!onSite) {
        if (x - hx < region.minX || x + hx > region.maxX) return invalid;
        if (z - hz < region.minZ || z + hz > region.maxZ) return invalid;
      }
      // nor within the walls of an outlaw band, whoever has claimed the land round them (siteTakes)
      if (st.destination && sitesIn(st, st.destination).some((walls) => siteTakes(walls, x, z, hx, hz))) return invalid;
      // Wave 12 · nothing stands in the player's own water. A plain footprint
      // test rather than a nav-grid question: placement is asked about this one
      // rectangle, live, long before the 1Hz rebuild has seen a fresh cut. Home
      // only, because that is the only place a waterway can be cut at all.
      // (A bridge piece that could legitimately span one is the obvious
      // follow-up; there isn't one yet, which is also why terrainConflict
      // refuses to cut the road.)
      if (!st.destination && waterworksInRect({ minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz }).length > 0) {
        return invalid;
      }
      // (how high one piece may be put on another: a tower that stands on the ground is as tall as it is)
      if (y > baseY && y - baseY + h > MAX_STACK_HEIGHT) return invalid;

      // 3D overlap check against everything
      for (const b of about) {
        if (b.id === ignoreId) continue;
        if (!overlapsXZ(b)) continue;
        const by = b.y ?? 0;
        if (y < topOf(b) - 0.02 && y + h > by + 0.02) return invalid;
      }
      // ground pieces keep clear of resource nodes near the region edge
      if (y < baseY + 0.5) {
        for (const n of st.nodes) {
          if (n.kind === 'fishing' || !inWorld(n, st.destination)) continue;
          if (Math.abs(n.x - x) < hx + 1.2 && Math.abs(n.z - z) < hz + 1.2) return invalid;
        }
      }
      return { y, valid: true };
    },

    placeBuilding: (type, x, z, rot, yaw, scale) => {
      const st = get();
      const b = BUILDABLE_BY_ID[type];
      if (!b) return false;
      if (b.requiresUnlock && !st.unlocks.includes(b.requiresUnlock)) return false;
      if (keepAway(type, st.destination)) {
        st.notify(KEEP_HOME_ONLY);
        audio.play('brick_collide', 0.5);
        return false;
      }
      // G-14b · Richard's gift, on the site his challenge marks for it: nothing to pay, and nothing back
      const cost = placingCost(st, type, x, z);
      const gift = cost !== b.cost;
      if (!st.canAfford(cost)) {
        st.notify(`You need ${missingText(cost, st.inventory)} to build ${/'s /.test(b.name) ? b.name : aName(b.name)}.`);
        audio.play('brick_collide', 0.5);
        return false;
      }
      const { y, valid } = st.evalPlacement(type, x, z, rot);
      if (!valid) {
        tellWhyNot(st, type, x, z, rot);
        audio.play('brick_collide', 0.5);
        return false;
      }
      const inv = { ...st.inventory };
      for (const [id, n] of Object.entries(cost)) {
        inv[id as ItemId] = (inv[id as ItemId] ?? 0) - (n as number);
      }
      // J51 · the Grand Keep is no longer a mesh you drop. Placing it lays
      // the FOUNDATION, and the castle on top of it is composed socket by
      // socket (game/data/keep.ts) — so this one buildable branches out of
      // the ordinary placement path here.
      if (type === 'keep') {
        if (st.keep) {
          st.notify('Your castle has its foundation already.');
          return false;
        }
        set({ inventory: inv });
        // Wave 31 · `y` above is a real evalPlacement-computed elevation —
        // used to be discarded here, leaving the keep permanently at y:0
        // regardless of what evalPlacement actually said.
        get().foundKeep(x, z, y, rot);
        if (!st.destination) builtUnderRaid(); // G-09 · Cedric's taunt, if he leads a raid on
        return true;
      }
      // Phase 19 build-then-construct: placement marks the site (materials
      // delivered, ghost outline shown) — XP/stats/quest credit move to
      // constructBuilding's completion, when the thing actually stands.
      const placed: PlacedBuilding = { id: `b${seq.build++}`, type, x, z, y, rot, built: 0, world: st.destination ?? null };
      // Wave 9 freeform: only carry a `yaw` when it is genuinely off the
      // lattice, so a snapped piece's record is byte-for-byte what it always
      // was and no save grows a field it does not need
      if (yaw !== undefined && Math.abs(yaw - (rot * Math.PI) / 2) > 1e-4) placed.yaw = yaw;
      // Wave 51 (C6) · same convention as `yaw` immediately above — only
      // carry a `scale` when it is genuinely off 1, so a piece placed at the
      // default size (every non-freeform placement, and everything placed
      // before this wave) stores nothing new at all.
      if (scale !== undefined && Math.abs(scale - 1) > 1e-4) placed.scale = scale;
      if (gift) placed.gift = true;
      buildUndo.placeHistory = [...buildUndo.placeHistory.slice(-24), [placed.id]];
      set({ inventory: inv, buildings: [...st.buildings, placed], dirty: true });
      audio.play('brick_link', 0.6);
      if (!st.destination) builtUnderRaid(); // G-09 · Cedric's taunt, if he leads a raid on
      return true;
    },

    standPieces: (world, pieces) => {
      if (pieces.length === 0) return;
      const stood = pieces.map((p): PlacedBuilding => ({ id: `b${seq.build++}`, ...p, built: 1, world }));
      set({ buildings: [...get().buildings, ...stood], dirty: true });
    },

    placeRow: (type, cells, rot) => {
      const st = get();
      const def = BUILDABLE_BY_ID[type];
      if (!def || cells.length === 0) return 0;
      // the Grand Keep branches out of the ordinary placement path entirely
      // (foundKeep lays a foundation, not a mesh) and there is only ever one —
      // a "run" of them is not a thing that can exist
      if (type === 'keep') return 0;
      if (def.requiresUnlock && !st.unlocks.includes(def.requiresUnlock)) return 0;
      const inv = { ...st.inventory };
      const placed: PlacedBuilding[] = [];
      const world = st.destination ?? null;
      const afford = () => Object.entries(def.cost).every(
        ([id, n]) => (inv[id as ItemId] ?? 0) >= (n as number),
      );
      for (const cell of cells) {
        if (!afford()) break;
        // re-offer every step to the wall-connect magnet against the CURRENT
        // run (the pieces this loop already laid included), so filling a gap
        // between two standing walls lands flush on both ends instead of
        // marching off the stepped ideal by whatever the neighbours' widths
        // did not divide into
        const standing = [...st.buildings, ...placed];
        const link = wallSnap(type, rot, cell.x, cell.z, standing, world);
        const x = link ? link.x : cell.x;
        const z = link ? link.z : cell.z;
        // evalPlacement only knows the committed store, so the run's own
        // freshly-laid segments have to be checked here by hand — otherwise
        // every step after the first would happily place on top of the last
        if (placed.some((p) => footprintsMeet(p, sizeFor(p.type, p.rot), { x, z }, sizeFor(type, rot)))) break;
        const ev = st.evalPlacement(type, x, z, rot);
        if (!ev.valid) break;
        for (const [id, n] of Object.entries(def.cost)) {
          inv[id as ItemId] = (inv[id as ItemId] ?? 0) - (n as number);
        }
        placed.push({ id: `b${seq.build++}`, type, x, z, y: ev.y, rot, built: 0, world });
      }
      if (placed.length === 0) {
        audio.play('brick_collide', 0.5);
        // Wave 9 fix (2026-08-10, live verification) · a run that lays
        // NOTHING used to be silent — only the partial/full cases below ever
        // called notify(). The most common real cause (confirmed live) is the
        // first cell overlapping a piece from a run laid moments earlier that
        // hasn't finished construction yet: evalPlacement correctly refuses to
        // stack on an unbuilt piece, but with no words that reads as the tool
        // being broken rather than the rule doing its job.
        st.notify('Nothing can be built there. It is out of reach, something is in the way, or you lack the materials.');
        return 0;
      }
      // ONE undo entry for the whole run — a gesture that laid twelve walls in
      // one drag should come back up the same way (see buildUndo.placeHistory in storeCounters.ts)
      buildUndo.placeHistory = [...buildUndo.placeHistory.slice(-24), placed.map((p) => p.id)];
      set({ inventory: inv, buildings: [...st.buildings, ...placed], dirty: true });
      audio.play('brick_link', 0.7);
      if (!world) builtUnderRaid(); // G-09 · Cedric's taunt, if he leads a raid on
      if (placed.length < cells.length) {
        st.notify(`You placed ${placed.length} of ${cells.length} pieces. The rest did not fit, or you ran out of materials.`);
      } else {
        st.notify(placed.length > 1 ? `You placed ${placed.length} pieces. Now build them!` : `You placed ${theName(def.name)}. Now build it!`);
      }
      return placed.length;
    },

    openBuildingMenu: (id) => set({ menuBuilding: id, panel: 'buildingMenu' }),

    // L72 · a charge mounted ON a wall piece. It is placed as a real building
    // sitting on top of the wall — which means the proximity-armed
    // Emplacements pass already knows what to do with it, and the wall it
    // stands on is what it takes with it when it goes.
    mountCharge: (buildingId, chargeType) => {
      const st = get();
      const wall = st.buildings.find((b) => b.id === buildingId);
      const def = BUILDABLE_BY_ID[chargeType];
      if (!wall || !def) return;
      if (BUILDABLE_BY_ID[wall.type]?.category !== 'walls') {
        st.notify('A charge has to go on a wall.');
        return;
      }
      if (!st.canAfford(def.cost)) {
        st.notify(`You need ${missingText(def.cost, st.inventory)} for ${aName(def.name)}.`);
        audio.play('brick_collide', 0.5);
        return;
      }
      const inv = { ...st.inventory };
      for (const [id, n] of Object.entries(def.cost)) {
        inv[id as ItemId] = (inv[id as ItemId] ?? 0) - (n as number);
      }
      const charge: PlacedBuilding = {
        id: `b${seq.build++}`,
        type: chargeType,
        x: wall.x, z: wall.z,
        y: (wall.y ?? 0) + heightOf(wall.type),
        rot: wall.rot, built: 1,
        world: st.destination ?? null,
      };
      set({ inventory: inv, buildings: [...st.buildings, charge], panel: 'none', menuBuilding: null, dirty: true });
      audio.play('brick_link', 0.8);
      if (!st.destination) builtUnderRaid(); // G-09 · Cedric's taunt, if he leads a raid on
      st.notify(`The ${def.name} is on the wall. ${st.destination ? 'Light it when the raiders are near.' : 'It goes off when a raider comes near, or when you light it.'}`, true, 'flame');
    },

    constructBuilding: (id, amount, crew = false) => {
      const st = get();
      const b = st.buildings.find((x) => x.id === id);
      if (!b || isBuilt(b)) return;
      // Wave 68 · a ruin is rebuilt as the piece it was, not the ruined form it lies in
      const def = BUILDABLE_BY_ID[b.ruin ? buildingBase(b, st.buildingHp[id]) : b.type];
      if (!def) return;
      // G-07 (OD-22) · a ruin is raised again for its whole bill, paid as the work on it starts (shared.ts's
      // payRebuild); with the stores short it waits — and the builders at it with it
      if (b.ruin && !(b.built ?? 0) && !payRebuild(id, def.name, def.cost, crew)) return;
      const before = b.built ?? 0;
      const after = Math.min(1, before + amount * swingTimes(st));
      set({
        buildings: st.buildings.map((x) => (x.id === id ? { ...x, built: after } : x)),
        dirty: true,
      });
      if (after >= 1) {
        if (b.ruin) {
          // Wave 57 (F5): a ruin rebuilt in place — deliberately skips the
          // ENTIRE stats/XP/quest-counter block below (only clearing the
          // flag) rather than running it again. That block is the one place
          // a completion normally "counts": `stats.buildingsPlaced` feeds
          // difficulty.ts's computeThreat() (its own header brags "EVERY
          // INPUT IS MONOTONIC BY CONSTRUCTION" so raiding/razing can't walk
          // the tier back down) and the Architect title (data/challenges.ts,
          // 10/50/200 pieces placed); `bumpQuestCounters('build', ...)`
          // would let a live "build N of X" quest finish by burn-and-rebuild
          // cycling instead of real construction. Reusing `built` for the
          // ruin state (see damageBuilding's own leaveRuin comment) would
          // otherwise let a player farm both for free by having the dragon
          // repeatedly torch and rebuild the same cheap hut.
          //
          // The rebuilt piece is whole ("Rebuild it to restore it"): whatever
          // hit points are on record for the ruin go with the flag. A ruin
          // is made without any (damageBuilding deletes them), but a save
          // from before 2026-10-06 can hold some — a dragon's next breath
          // used to land on the ruin it had just made (ROADMAP.md, "a dragon
          // went on burning a building its first breath had already ruined")
          // — and so can a ruin battered again while it was being rebuilt.
          const hpRest = { ...get().buildingHp };
          delete hpRest[id];
          set({ buildings: get().buildings.map((x) => (x.id === id ? { ...x, type: def.id, ruin: false } : x)), buildingHp: hpRest, dirty: true });
          audio.play('brick_connect', 0.85);
          st.notify(`${capital(nameOf(def.id))} is rebuilt!`, true, 'hammer');
        } else {
          // the real "built" moment — everything placement used to award. G-14b · but for a piece he was given: pulled
          // down, its bricks are there for nothing to raise again, and again
          if (!b.gift) {
            set({
              stats: {
                ...get().stats,
                buildingsPlaced: get().stats.buildingsPlaced + 1,
                buildingsByType: { ...get().stats.buildingsByType, [b.type]: (get().stats.buildingsByType[b.type] ?? 0) + 1 },
              },
            });
            st.addXp('building', def.buildXp);
          }
          audio.play('brick_connect', 0.85);
          if (!b.gift) bumpQuestCounters('build', b.type, 1);
          // (a settlement that is building tells of it when all of it stands: growthSlice.ts)
          if (b.world && get().settlements[b.world]?.growing?.sites?.includes(id)) get().hasItGrown(b.world);
          else st.notify(`${capital(nameOf(def.id))} is finished!`, false, 'hammer');
          // Wave 13 · Timed Build Challenge (see game/buildChallenge.ts) — a
          // finished piece raised at the challenge ground, while a run is
          // live, counts toward it. `b.world` is the tag placeBuilding stamped
          // at placement time (st.destination then), so this can only ever
          // fire for a piece actually standing at BUILD_CHALLENGE_ID — the
          // homestead-villager auto-build pass (tickVillagers', villagerSlice.ts) never
          // touches a building tagged that way, since no villager is ever
          // assigned to a challenge ground.
          if (b.world === BUILD_CHALLENGE_ID && buildChallengeState.active) {
            buildChallengeState.built += 1;
            if (buildChallengeState.built >= BUILD_CHALLENGE_TARGET) {
              buildChallengeState.active = false;
              const bonus = 40;
              st.addItems({ gold: bonus }, 'grant');
              st.addXp('building', 60);
              st.notify(`You did it! You built ${BUILD_CHALLENGE_TARGET} pieces in time. +${bonus} gold.`, true, 'hammer');
              audio.play('treasure', 0.85);
            }
          }
        }
      } else {
        audio.play('thud', 0.6);
      }
    },

    pickupBuilding: (id) => {
      const st = get();
      const b = st.buildings.find((x) => x.id === id);
      // G-13 · nor a challenge's fixture: it can be set down nowhere (evalPlacement), and while it was carried its
      // challenge stood another in its place, so a cancel put back a second (wave 76.3's adversarial check). G-16b · nor
      // a siege's copy, which the siege stood and packs away
      if (!b || st.movingBuilding || BUILDABLE_BY_ID[b.type]?.fixture || b.siegeOf) return;
      // what stood on it alone comes down while it is carried, and is back up there if it is put back
      const buildings = leftStanding(st, new Set([id]));
      buildUndo.cameDown = heightsLost(st.buildings, buildings);
      set({
        buildings,
        movingBuilding: b,
        buildSelection: null,
        dirty: true,
      });
      audio.play('brick_collide', 0.5);
    },

    cancelMove: () => {
      const st = get();
      const mv = st.movingBuilding;
      if (!mv) return;
      const restoredKeep = mv.type === 'keep' && buildUndo.carriedKeepExtra
        ? { x: mv.x, z: mv.z, y: mv.y ?? 0, ...buildUndo.carriedKeepExtra }
        : null;
      const cameDown = buildUndo.cameDown;
      buildUndo.carriedKeepExtra = null;
      buildUndo.cameDown = {};
      set({
        buildings: putBack(st.buildings, mv, cameDown),
        movingBuilding: null,
        ...(restoredKeep ? { keep: restoredKeep } : {}),
      });
    },

    finishMove: (x, z, rot, yaw, scale) => {
      const st = get();
      const mv = st.movingBuilding;
      if (!mv) return false;
      if (keepAway(mv.type, st.destination)) {
        st.notify(KEEP_HOME_ONLY);
        audio.play('brick_collide', 0.5);
        return false;
      }
      const { y, valid } = st.evalPlacement(mv.type, x, z, rot, mv.id);
      if (!valid) {
        tellWhyNot(st, mv.type, x, z, rot);
        audio.play('brick_collide', 0.5);
        return false;
      }
      // the castle is turned with its foundation: its own record says how far, as the foundation's does
      const restoredKeep = mv.type === 'keep' && buildUndo.carriedKeepExtra
        ? { ...buildUndo.carriedKeepExtra, x, z, y, rot: keepTurn(rot) }
        : null;
      buildUndo.carriedKeepExtra = null;
      buildUndo.cameDown = {};
      // Wave 9 · a piece set down in freeform keeps its true facing; set down
      // back on the grid (or as the keep, which is turned by quarters alone) it
      // sheds any it was carrying, so the record stays exactly as clean as it
      // would have been had freeform never been touched
      const freeYaw = mv.type !== 'keep' && yaw !== undefined && Math.abs(yaw - (rot * Math.PI) / 2) > 1e-4
        ? yaw : undefined;
      // Wave 51 (C6) · same rule, same reason, for `scale` — set down with
      // freeform off (or as the keep, which never took a `scale` from
      // BuildController in the first place) squares it back to 1, the same
      // "honest reading of the mode you are holding it in" this file's own
      // freeYaw comment above already states for facing.
      const freeScale = mv.type !== 'keep' && scale !== undefined && Math.abs(scale - 1) > 1e-4
        ? scale : undefined;
      set({
        // world stamped to wherever it's actually being set down — covers the
        // edge case of a pickup→travel→place happening in one build session
        buildings: [...st.buildings, { ...mv, x, z, y, rot, yaw: freeYaw, scale: freeScale, world: st.destination ?? null }],
        movingBuilding: null,
        ...(restoredKeep ? { keep: restoredKeep } : {}),
        dirty: true,
      });
      audio.play('brick_link', 0.7);
      return true;
    },

    undoLast: () => {
      const st = get();
      while (buildUndo.placeHistory.length) {
        const group = buildUndo.placeHistory.pop()!;
        // a group is one gesture; anything in it already torn down by hand is
        // simply skipped, and a group emptied that way is not an undo at all
        const gone = group.filter((id) => st.buildings.some((x) => x.id === id));
        if (gone.length === 0) continue;
        const inv = { ...st.inventory };
        // G-07 · what each piece is worth now (repair.ts's pieceWorth): what was placed, less the repair it wants, and
        // nothing for a ruin not yet paid to raise — it refunded by the damaged form, and by what was placed a battered
        // piece undone and placed anew would have been mended for nothing
        const placed = (id: string) => st.buildings.find((x) => x.id === id)!;
        let back = 0;
        for (const id of gone) {
          for (const [itemId, n] of Object.entries(pieceWorth(placed(id), st.buildingHp[id]))) {
            inv[itemId as ItemId] = (inv[itemId as ItemId] ?? 0) + (n as number);
            back += n as number;
          }
        }
        const kind = buildingBase(placed(gone[0]), st.buildingHp[gone[0]]);
        const many = gone.length > 1, harmed = gone.some((id) => st.buildingHp[id] !== undefined || placed(id).ruin);
        const what = many ? `The last ${gone.length} pieces are` : `${capital(nameOf(kind))} is`;
        const said = back > 0 ? ` You got ${harmed ? 'some of ' : ''}${many ? 'their' : 'its'} materials back.` : gone.some((id) => placed(id).ruin) ? ' A ruin gives nothing back.' : '';
        const rest = withoutBuildings(st, gone);
        set({ ...rest, inventory: inv, dirty: true });
        audio.play('brick_collide', 0.6);
        st.notify(`${what} gone again.${said}${cameDownText(st.buildings, rest.buildings)}`);
        return;
      }
      st.notify('There is nothing to undo.');
    },

    wreckPieces: (ruin, raze) => {
      const st = get();
      const hp = { ...st.buildingHp };
      let buildings = st.buildings;
      const site = siteById(st, KEEP_SITE_ID);
      const keep = site
        ? { parts: { ...site.parts }, built: { ...site.built }, hp: { ...site.hp }, ruined: { ...site.ruined }, gateOpen: { ...site.gateOpen } }
        : null;
      for (const ref of ruin) {
        const socket = ref.startsWith('keep:') ? ref.slice(5) : null;
        if (socket) {
          if (keep?.parts[socket]) { keep.built[socket] = 0; keep.ruined[socket] = true; delete keep.hp[socket]; }
          continue;
        }
        const b = buildings.find((x) => x.id === ref);
        if (!b) continue;
        // the ruin a raid's blow leaves (damageBuilding's leaveRuin): its 0-HP form, its base kept to rebuild
        const base = buildingBase(b, hp[ref]);
        buildings = buildings.map((x) => (x.id === ref ? { ...x, baseType: base, type: formAt(base, 0), built: 0, ruin: true } : x));
        delete hp[ref];
      }
      const razed: string[] = [];
      for (const ref of raze) {
        if (!ref.startsWith('keep:')) razed.push(ref);
        else if (keep) for (const field of [keep.parts, keep.built, keep.hp, keep.ruined, keep.gateOpen]) delete field[ref.slice(5)];
      }
      set({
        ...withoutBuildings({ ...st, buildings, buildingHp: hp }, razed),
        ...(keep ? siteWrite(st, KEEP_SITE_ID, keep) : {}),
        dirty: true,
      });
    },

    removeBuilding: (id, consumed = false, quiet = false) => {
      const st = get();
      const b = st.buildings.find((x) => x.id === id);
      if (!b) return;
      // (what is Richard's is not the player's to take down; his challenge takes it away itself)
      if (!consumed && isRichards(b.type)) return;
      // G-07 · named and refunded by what was placed (repair.ts's buildingBase), as damageBuilding's own delete is —
      // half of what it is worth now (salvageOf: less the repair it wants, nothing from a ruin not yet paid to raise):
      // a breached wall pulled down gave back half the breached mold's cost
      const name = nameOf(buildingBase(b, st.buildingHp[id]));
      const inv = { ...st.inventory };
      // `consumed` = the piece destroyed itself (a detonated charge), so
      // there's nothing left to salvage — only a deliberate teardown refunds
      const salvage = consumed ? {} : salvageOf(b, st.buildingHp[id]);
      for (const [itemId, n] of Object.entries(salvage)) inv[itemId as ItemId] = (inv[itemId as ItemId] ?? 0) + (n as number);
      const rest = withoutBuildings(st, [id]);
      set({ ...rest, inventory: inv, dirty: true });
      if (!quiet) audio.play('brick_collide', 0.6);
      // a consumed piece (a charge that went off) left nothing to salvage —
      // don't claim a refund that didn't happen
      if (!consumed && !quiet) {
        st.notify(`You removed ${name}.${Object.keys(salvage).length ? ` You got ${st.buildingHp[id] === undefined ? 'half' : 'some of'} its materials back.` : b.ruin ? ' A ruin gives nothing back.' : ''}${cameDownText(st.buildings, rest.buildings)}`);
      }
    },
  };
};
