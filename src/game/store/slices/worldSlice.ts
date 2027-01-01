// CLN-07 · the store's world slice: the land deed, travel between the homestead, the destinations, the crypt and
// the arena, interiors and their chest, and the clock and the seasons.
import { LAND_TIERS, MAX_LAND_TIER } from '../../data/landTiers';
import { poisForDestination } from '../../data/npcs';
import { audio } from '@/lib/audio';
import { percent } from '@/lib/math';
import { aName, inSentence } from '@/lib/words';
import { VIGIL } from '../../chapel';
import { worldEnv } from '../../env';
import { DAWN, wakeAtDawn } from '../../dayRollover';
import { playerState } from '../../playerState';
import { EAST, inFrontOf, NORTH, SOUTH } from '../../facing';
import { cartState } from '../../carts';
import { standIn } from '../../ground';
import { beforeGate, cameByIt, comeBy, wayBack } from '@/game/realm/challengeGates';
import { crossed } from '../../realm/crossing';
import { LOTS } from '../../realm/plan';
import { BEFORE_THE_DOOR } from '../../wilds/moor/plan';
import { solidsIn } from '../../solids';
import { wayOut } from '../../wayOut';
import { SIGNPOST } from '../../data/world';
import { WORLD_DESTINATION_BY_ID, ARENA_ORIGIN, TEMPLATE_ARRIVAL_SPAWN } from '../../data/worlds';
import { CRYPT_QUEST } from '../../data/crypt';
import { destinationOpen, lockReason } from '../../data/campaign';
import { isJail } from '../../data/buildables';
import { INTERIORS, enterSpawnFor, pocketFor } from '../../data/interiors';
import { dungeonState, generateDungeonLayout, resetDungeon, DUNGEON_UNLOCK_QUEST } from '../../dungeon';
import { ARENA_ENVS, resetArenaRun, endArenaRun, type ArenaEnvId } from '../../arena';
import { sharedActions } from './shared';
import type { SliceCreator } from './types';

export interface WorldSlice {
  buyLand: () => void;

  /** the id of the PlacedBuilding whose interior the player is currently
   *  inside, null while outdoors — generalised 2026-07-30 from a plain
   *  boolean that only ever meant "in the Grand Keep" (see data/interiors.ts) */
  interior: string | null;
  enteredInteriorPos: [number, number] | null; // where that building stands: one comes out by it (wayOut.ts)
  season: number;                 // low-frequency mirror of seasonOf(dayCount) (HUD/saves)

  /** Wave 14 · `poiId` optionally waypoints straight to a resident or a place,
   *  in front of him (data/npcs.ts's poisForDestination), instead of the
   *  destination's generic arrival. Absent = unchanged pre-Wave-14
   *  behavior. An unrecognized/unrevealed poiId is silently ignored and
   *  falls back to a plain destination-level travel. */
  travelTo: (id: string, poiId?: string) => void;
  /** The player has walked or ridden into another place of the realm, or out of one into the open country (null): what a journey
   *  there does (travelTo), but that they are where they are (realm/walk.ts). */
  comeTo: (place: string | null) => void;
  returnHome: () => void;
  /** `byTheDoor`: by its own, on the Barrow Moor, and out again there */
  enterDungeon: (byTheDoor?: boolean) => void;
  enterArena: (envId: ArenaEnvId) => void;
  leaveArena: () => void;

  enterInterior: (buildingId: string) => void;
  exitInterior: () => void;
  openTreasureChest: () => void;
  setTimeOfDay: (t: number) => void;
  setDayCount: (n: number) => void;
  setSeason: (n: number) => void;
  sleep: () => void;
  /** a night on one's knees in a chapel (game/chapel.ts) */
  keepVigil: () => void;
}

export const createWorldSlice: SliceCreator<WorldSlice> = (set, get) => {
  const { bumpQuestCounters } = sharedActions(set, get);

  return {
    interior: null,
    enteredInteriorPos: null,
    season: 0,

    buyLand: () => {
      const st = get();
      if (st.landTier >= MAX_LAND_TIER) {
        st.notify('You already own all the land there is.');
        return;
      }
      const next = LAND_TIERS[st.landTier + 1];
      if ((st.inventory.gold ?? 0) < next.cost) {
        st.notify(`You need ${next.cost} gold to buy more land.`);
        return;
      }
      st.addItems({ gold: -next.cost });
      set({ landTier: st.landTier + 1, dirty: true });
      audio.play('treasure', 0.8);
      st.notify(`You bought more land! Your homestead is ${aName(next.name)} now. Its north side has room for ${next.walls} castle walls.`, true, 'flag');
      // whatever was standing on the new ground is now yours to work
      st.seedNodes();
    },

    travelTo: (id, poiId) => {
      const st = get();
      const dest = WORLD_DESTINATION_BY_ID[id];
      if (!dest) return;
      // Wave 14 · an unrecognized/unrevealed poiId (stale save, a POI hidden
      // behind a reveal quest not yet done) just falls back to a plain
      // destination-level travel rather than silently no-op'ing the whole
      // call — see poisForDestination's own isNpcRevealed gate.
      const poi = poiId ? poisForDestination(id, st.completedQuests).find((p) => p.id === poiId) : undefined;
      // G-15a · the crypt and the arena are entered by their own doors, which make the crypt's layout and the arena's
      // run, and keep them sealed until a Knight's Arms are won: from the map's waypoint to one, or anything else
      if (id === 'dungeon') { st.enterDungeon(); return; }
      if (id === 'arena') { st.enterArena(ARENA_ENVS[0].id); return; }
      // Re-clicking the same destination with no waypoint target stays a
      // no-op, unchanged from before poiId existed. A waypoint always
      // re-teleports even to a destination you're already standing in —
      // "jump straight to this resident" is the whole point of a waypoint.
      if (st.destination === id && !poi) return;
      // G-12a · a later challenge ground needs the one before it passed (worlds.ts's `requires`, with the grandfather
      // rule: data/campaign.ts's destinationOpen) — refused here, not only shown locked on the map
      if (!destinationOpen(id, st.visitedWorlds, st.campaign)) {
        st.notify(`${dest.name} is not open to you yet. ${lockReason(id)}`);
        return;
      }
      comeBy(null);
      const firstVisit = !st.visitedWorlds.includes(id);
      const firstPoiVisit = !!poi && !st.discoveredPois.includes(poi.id);
      set({
        destination: id,
        visitedWorlds: firstVisit ? [...st.visitedWorlds, id] : st.visitedWorlds,
        discoveredPois: firstPoiVisit ? [...st.discoveredPois, poi!.id] : st.discoveredPois,
        panel: 'none',
        dirty: true,
      });
      // right in front of whoever he goes to, or where one arrives there, or (a challenge ground) halfway in from the north
      playerState.pendingTeleport = poi
        ? inFrontOf(poi)
        : TEMPLATE_ARRIVAL_SPAWN[id] ?? { x: dest.origin.x, z: dest.origin.z - dest.radius * 0.5, yaw: SOUTH };
      audio.play('canter', 0.8);
      if (firstVisit && dest.loot) {
        st.addItems(dest.loot, 'grant');
        st.notify(dest.lootText ?? 'You find something of value.', true);
      }
      st.notify(poi ? `You travel to ${inSentence(poi.name)} at ${inSentence(dest.name)}.` : `You travel to ${inSentence(dest.name)}.`);
      // main-quest travel beats credit the journey itself
      bumpQuestCounters('visit', id, 1);
    },

    comeTo: (place) => {
      const st = get(), dest = place ? WORLD_DESTINATION_BY_ID[place] : null;
      if (place === st.destination || (place && !dest)) return;
      const firstVisit = !!place && !st.visitedWorlds.includes(place), theirs = [cartState.pushingId, cartState.hitchedId];
      set({
        destination: place, dirty: true, ...(firstVisit && { visitedWorlds: [...st.visitedWorlds, place] }),
        // (the cart they have along is there with them)
        ...(theirs.some(Boolean) && { buildings: st.buildings.map((b) => (theirs.includes(b.id) ? { ...b, world: place } : b)) }),
      });
      standIn(place);
      crossed(place);
      if (!dest) return;
      if (firstVisit && dest.loot) {
        st.addItems(dest.loot, 'grant');
        st.notify(dest.lootText ?? 'You find something of value.', true);
      }
      st.notify(`You come to ${inSentence(dest.name)}.`);
      bumpQuestCounters('visit', dest.id, 1);
    },

    returnHome: () => {
      const st = get();
      if (!st.destination) return;
      set({ destination: null, dirty: true });
      resetDungeon();
      // Stage 3 (Wave 18 #5): this is the generic exit offered at every
      // destination including the arena (leaveArena() below is the OTHER,
      // dedicated way out, reached only from combat.ts's on-death branch —
      // there's no "Leave Arena" button). Without this the HUD (which goes by
      // arenaState.active/env alone: components/hud/taskWords.ts) would go on
      // telling of the arena after an ordinary walk-out. Harmless to call unconditionally, same
      // as resetDungeon() just above.
      endArenaRun();
      const gate = wayBack(st.destination), isAtTheDoor = st.destination === 'dungeon' && cameByIt('dungeon');
      comeBy(null);
      if (isAtTheDoor) {
        set({ destination: 'barrow-moor' });
        playerState.pendingTeleport = { x: LOTS['barrow-moor'].x + BEFORE_THE_DOOR.x, z: LOTS['barrow-moor'].z + BEFORE_THE_DOOR.z, yaw: EAST };
        audio.play('horn', 0.7);
        st.notify('You come up again on the Barrow Moor.');
        return;
      }
      playerState.pendingTeleport = gate ? beforeGate(gate) : { x: SIGNPOST.x, z: SIGNPOST.z + 3, yaw: 0 };
      audio.play('horn', 0.7);
      st.notify(gate ? 'You come back out to the road.' : 'You return home.');
    },

    enterDungeon: (byTheDoor = false) => {
      const st = get();
      if (byTheDoor ? st.destination !== 'barrow-moor' : st.destination) return;
      if (!st.completedQuests.includes(DUNGEON_UNLOCK_QUEST)) {
        st.notify(`The Sealed Crypt is closed to you. Finish the quest "${CRYPT_QUEST}" first.`);
        return;
      }
      const layout = generateDungeonLayout();
      dungeonState.layout = layout;
      comeBy(byTheDoor ? 'dungeon' : null);
      set({ destination: 'dungeon', panel: 'none', dirty: true });
      playerState.pendingTeleport = { x: layout.entryPos.x, z: layout.entryPos.z, yaw: 0 };
      audio.play('canter', 0.8);
      st.notify('You go down into the Sealed Crypt.', true, 'key');
    },

    // requested 2026-08-03: the endless mob arena, entered from the Travel
    // Map exactly like the Sealed Crypt above — same unlock gate for a
    // first cut (no new quest content needed), same pendingTeleport
    // mechanism. See game/arena.ts for the run-local kill counter/scaling
    // this resets.
    enterArena: (envId) => {
      const st = get();
      if (st.destination) return;
      if (!st.completedQuests.includes(DUNGEON_UNLOCK_QUEST)) {
        st.notify(`The arena is closed to you. Finish the quest "${CRYPT_QUEST}" first.`);
        return;
      }
      resetArenaRun(envId);
      set({ destination: 'arena', panel: 'none', dirty: true });
      playerState.pendingTeleport = { x: ARENA_ORIGIN.x, z: ARENA_ORIGIN.z, yaw: 0 };
      audio.play('canter', 0.8);
      st.notify('You enter the arena.', true, 'swords');
    },

    // the voluntary-exit path — banks whatever milestone rewards were
    // already granted mid-run (those were handed out the moment each
    // threshold was crossed, not held back for a "complete" state that
    // this open-ended mode never reaches). damagePlayer()'s own arena
    // branch (combat.ts) is the other, involuntary way out.
    leaveArena: () => {
      const st = get();
      if (st.destination !== 'arena') return;
      endArenaRun();
      set({ destination: null, dirty: true });
      playerState.pendingTeleport = { x: SIGNPOST.x, z: SIGNPOST.z + 3, yaw: 0 };
      audio.play('horn', 0.7);
      st.notify('You leave the arena.');
    },

    enterInterior: (buildingId) => {
      const st = get();
      if (st.interior) return;
      const b = st.buildings.find((bb) => bb.id === buildingId);
      const def = b ? INTERIORS[b.type] : null;
      if (!b || !def) return;
      set({ interior: buildingId, enteredInteriorPos: [b.x, b.z], panel: 'none' });
      playerState.pendingTeleport = enterSpawnFor(def, pocketFor(b.type, b.id));
      if (isJail(b.type)) audio.playOnDemand('prison_door', 0.7);
      else audio.play('door_open', 0.7);
      st.notify(`You step into ${def.name}.`, true, 'gate');
    },

    exitInterior: () => {
      const st = get();
      if (!st.interior) return;
      const from = st.buildings.find((b) => b.id === st.interior), [x, z] = st.enteredInteriorPos ?? [0, 20];
      set({ interior: null, enteredInteriorPos: null });
      // (it may have been torn down with them in it)
      playerState.pendingTeleport = from ? wayOut(from, solidsIn(st.destination)) : { x, z: z + 6, yaw: NORTH };
      audio.play('door_open', 0.7);
    },

    openTreasureChest: () => {
      const st = get();
      if (st.treasureOpened) {
        audio.play('treasure', 0.6);
        st.notify('The chest is empty. You have taken its gold already.');
        return;
      }
      set({ treasureOpened: true, dirty: true });
      st.addItems({ gold: 30 }, 'grant');
      audio.play('treasure', 0.9);
      st.notify('You found 30 gold in the royal treasure chest!', true, 'coin');
    },

    // OD-12 · the clock's mirror (DayNight.tsx, every 2 s) does not mark the save dirty: that wrote the whole save to
    // the server every 20 s for the clock alone. The time goes with any save made for another change, and Save & Quit
    // and the tab-close flush (lib/save.ts's flushSave) write it whatever has changed
    setTimeOfDay: (timeOfDay) => set({ timeOfDay }),
    setDayCount: (dayCount) => set({ dayCount, dirty: true }),
    setSeason: (season) => set({ season }),
    sleep: () => {
      // G-04 · on to the next dawn: a sleep begun before midnight wakes on the next day (it woke on the same one)
      wakeAtDawn();
      set({ timeOfDay: DAWN, dayCount: worldEnv.dayCount, dirty: true });
      audio.play('bird1', 0.5);
      get().notify('You sleep soundly and wake at dawn.', true, 'sun');
    },

    keepVigil: () => {
      wakeAtDawn();
      const day = worldEnv.dayCount;
      set({ timeOfDay: DAWN, dayCount: day, landmarks: { ...get().landmarks, vigil: day }, dirty: true });
      audio.play('bird1', 0.5);
      get().notify(`You keep watch until the sun comes up. Until midnight whatever strikes you does ${percent(1 - VIGIL)} less harm.`, true, 'star');
    },
  };
};
