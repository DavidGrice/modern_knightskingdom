// CLN-21 · moved verbatim out of data/npcs.ts.
import { NORTH } from '../../facing';
import type { NpcDef } from './types';

// Wave 45 (B3): resident quest-givers for the 4 zero-occupant generalized
// interiors (data/interiors.ts — Storehouse, Jail Cell, Watch Tower, Jewel
// Tower). These are player-BUILT buildable types, not fixed destinations —
// materially different from every NpcDef in NPCS (./roster), so they get their own small
// table instead of NPCS entries:
//
// - Type-scoped, not instance-scoped: one Corwin no matter how many
//   Storehouses exist, keyed here off `PlacedBuilding.type` the same way
//   `INTERIORS` itself already is. Traced `removeBuilding()` (gameStore.ts)
//   end to end: it only ever touches `st.buildings`/`st.inventory`, never
//   `completedSideQuests`/`sideQuest`/`reputation` — all of which are keyed
//   on a fixed npc id already, with zero dependency on any buildingId. So
//   demolishing every instance of a type just makes that resident
//   temporarily unreachable (no room to enter), exactly like any other
//   quest-giver the player hasn't gone to visit — never an orphaned errand,
//   and zero new demolish-time bookkeeping needed. None of these 4 buildable
//   types has a `unique` field, so a player really can have several at once
//   (or none) — an instance-keyed resident would have had to pick one, or
//   invent a reassignment mechanism, for no real benefit.
//
// - NOT added to NPCS itself: `Npc.tsx`'s render filter, presence.ts's `castIn`,
//   `poisForDestination`, and findTarget's own home-only NPC interact
//   loop all iterate NPCS unconditionally. A resident's only meaningful
//   position is `pocketFor(type, buildingId)` — coordinates in the same
//   shared "empty corner of the map" space interiors.ts's own pocketFor
//   comment describes — so an NPCS entry there would let a player who wanders
//   out to that empty field see a floating "Talk to X" prompt with no NPC
//   actually rendered (Npc.tsx would still correctly refuse to render them
//   without a `world` match). Merged into NPC_BY_ID only (./roster), so
//   CourtTalk/sideQuestsOf/sideQuestGiverName/QuestsWindow can still
//   resolve them by id exactly like every other quest-giver.
//
// - x/z/yaw on each npc below are unused sentinels (0) — see `localX`/
//   `localZ`/`yaw` instead, resolved against whichever building instance's
//   own pocket is currently entered (game/interaction/findTarget.ts's `findTarget`,
//   BuildingInteriorRoom.tsx's render).
export interface InteriorResident {
  npc: NpcDef;
  /** local offset from the room's own pocket center (data/interiors.ts's
   *  pocketFor) — the SAME point drives both the rendered figure's stand
   *  spot (BuildingInteriorRoom.tsx) and the interact-distance check
   *  (game/interaction/findTarget.ts), so they can never drift apart. */
  localX: number;
  localZ: number;
  /** the way he looks (game/facing.ts): to the door, which every room has on its north side. He stands at the back of
   *  his room, out of talking distance (RESIDENT_TALK_RANGE) of whoever has just come in (interiors.ts's enterSpawnFor):
   *  the first thing on offer there is the way out again */
  yaw: number;
  /** from how far off he is offered to talk (metres), if there is something between him and whoever wants to: RESIDENT_TALK_RANGE */
  reach?: number;
}

export const INTERIOR_RESIDENTS: Record<string, InteriorResident> = {
  // (she stands behind her bar, and one talks to her over it)
  tavern: {
    npc: {
      id: 'bess', name: 'Bess', title: 'Keeper of the Tavern',
      config: {
        name: 'Bess', headDonor: 'minifigqueenleonora00', bodyDonor: 'minifigqueenleonora01', headgearColor: 150,
        shirtColor: 73, armColor: 230, handColor: 18, legColor: 73, hipColor: 73,
      },
      x: 0, z: 0, yaw: 0,
      greetSound: 'villager', portrait: '/assets/minifigs/minifigqueenleonora00.png',
      lines: [
        'Sit wherever there is a seat. The bread is from your own stores, and the good company comes by itself.',
        'I have two rules here. Nobody goes home hungry, and nobody sings before the second cup.',
      ],
      sideQuests: [
        {
          id: 'bs_bread', kind: 'craft', target: 'bread', need: 4,
          label: 'Bake 4 loaves of bread for the tavern',
          xpSkill: 'farming', xp: 40, rewardItems: { gold: 16 },
        },
        {
          id: 'bs_firewood', kind: 'gather', target: 'wood', need: 10,
          label: 'Chop 10 logs for the fire in the tavern',
          xpSkill: 'woodcutting', xp: 35, rewardItems: { gold: 14 },
        },
      ],
    },
    localX: 0.9, localZ: 3.3, yaw: NORTH, reach: 2.2,
  },
  infirmary: {
    npc: {
      id: 'ottilie', name: 'Ottilie', title: 'Healer of the Infirmary',
      config: {
        name: 'Ottilie', headDonor: 'minifigqueenleonora00', bodyDonor: 'minifigqueenleonora01', headgearColor: 32,
        shirtColor: 32, armColor: 150, handColor: 18, legColor: 29, hipColor: 29,
      },
      x: 0, z: 0, yaw: 0,
      greetSound: 'villager', portrait: '/assets/minifigs/minifigqueenleonora00.png',
      lines: [
        'Whoever is carried in here walks out again on their own feet, and sooner than they think.',
        'Clean water, clean linen, and nobody talks about swords. Those are my rules, and they work.',
      ],
      sideQuests: [
        {
          id: 'ot_herbs', kind: 'gather', target: 'herb', need: 6,
          label: 'Pick 6 herbs for the infirmary',
          xpSkill: 'farming', xp: 40, rewardItems: { gold: 16 },
        },
        {
          id: 'ot_broth', kind: 'craft', target: 'fish_stew', need: 2,
          label: "Cook 2 pots of Fisherman's Stew for the wounded",
          xpSkill: 'fishing', xp: 45, rewardItems: { gold: 20, potion_heal: 1 },
        },
      ],
    },
    localX: 0.3, localZ: 1.5, yaw: NORTH,
  },
  storehouse: {
    npc: {
      id: 'corwin', name: 'Corwin', title: 'Storehouse Quartermaster',
      config: {
        name: 'Corwin', headDonor: 'minifiggenericgood00', bodyDonor: 'minifiggenericgood00',
        armColor: 25, handColor: 18, legColor: 25, hipColor: 26,
      },
      x: 0, z: 0, yaw: 0,
      greetSound: 'villager', portrait: '/assets/minifigs/minifiggenericgood00.png',
      lines: [
        'Every crate in here belongs to somebody. Please count what you take.',
        'A storehouse this big needs good shelves, not only a pile of barrels.',
      ],
      sideQuests: [
        {
          id: 'cw_shelves', kind: 'gather', target: 'stone', need: 6,
          label: 'Mine 6 stone to steady the shelves',
          xpSkill: 'mining', xp: 30, rewardItems: { gold: 12 },
        },
        {
          id: 'cw_crates', kind: 'craft', target: 'plank', need: 5,
          label: 'Make 5 planks for new crates',
          xpSkill: 'woodcutting', xp: 35, rewardItems: { gold: 14 },
        },
      ],
    },
    localX: 0, localZ: 1.5, yaw: NORTH,
  },
  'oc6094-2': {
    npc: {
      id: 'cutter', name: 'Cutter', title: 'Reformed Prisoner',
      config: {
        name: 'Cutter', headDonor: 'minifiggenericgood00', bodyDonor: 'minifiggenericgood00',
        armColor: 34, handColor: 18, legColor: 34, hipColor: 34,
      },
      x: 0, z: 0, yaw: 0,
      greetSound: 'villager', portrait: '/assets/minifigs/minifiggenericgood00.png',
      lines: [
        'They say I hunted in the wrong woods. I say I was hungry. Now I sit here.',
        'You look kinder than the one who locked this door. I like that.',
      ],
      sideQuests: [
        {
          id: 'ct_bread', kind: 'craft', target: 'bread', need: 2,
          label: 'Bake 2 loaves of bread for the prisoner',
          xpSkill: 'farming', xp: 25, rewardItems: { gold: 10 },
        },
        {
          id: 'ct_flowers', kind: 'gather', target: 'flowers', need: 3,
          label: 'Chop trees to find 3 bundles of wildflowers for the cell',
          xpSkill: 'woodcutting', xp: 20, rewardItems: { gold: 12 },
        },
      ],
    },
    localX: -0.6, localZ: 0.9, yaw: NORTH,
  },
  tower: {
    npc: {
      id: 'perrin', name: 'Perrin', title: 'Watch Tower Lookout',
      config: {
        name: 'Perrin', headDonor: 'minifiggenericgood00', bodyDonor: 'minifiggenericgood00',
        armColor: 70, handColor: 18, legColor: 46, hipColor: 47,
      },
      x: 0, z: 0, yaw: 0,
      greetSound: 'villager', portrait: '/assets/minifigs/minifiggenericgood00.png',
      lines: [
        'You can see the whole edge of the woods from up here. I do not like everything I see.',
        'There is room for a real weapon on the rack, if you ever find a good one.',
      ],
      sideQuests: [
        {
          id: 'pr_watch', kind: 'kill', target: 'any', need: 3,
          label: 'Defeat 3 foes to keep the tower safe',
          xpSkill: 'combat', xp: 50, rewardItems: { gold: 18 },
        },
        {
          id: 'pr_repair', kind: 'gather', target: 'iron_ore', need: 5,
          label: 'Mine 5 iron ore to repair the tower',
          xpSkill: 'mining', xp: 35, rewardItems: { gold: 14 },
        },
      ],
    },
    localX: 0.5, localZ: 0.8, yaw: NORTH,
  },
  oc6098b3: {
    npc: {
      id: 'aldous', name: 'Aldous', title: 'Jewel Tower Appraiser',
      config: {
        name: 'Aldous', headDonor: 'minifiggenericgood00', bodyDonor: 'minifiggenericgood00',
        armColor: 150, handColor: 18, legColor: 150, hipColor: 22,
      },
      x: 0, z: 0, yaw: 0,
      greetSound: 'villager', portrait: '/assets/minifigs/minifiggenericgood00.png',
      lines: [
        'Every piece in this vault has a story. Most of the stories are not true, but the gold is real.',
        'Bring me good iron, and I will give every jewel its own proper place.',
      ],
      sideQuests: [
        {
          id: 'al_settings', kind: 'craft', target: 'iron_bar', need: 3,
          label: 'Smelt 3 iron bars to hold the jewels',
          xpSkill: 'smithing', xp: 40, rewardItems: { gold: 20 },
        },
        {
          id: 'al_guard', kind: 'kill', target: 'any', need: 4,
          label: 'Defeat 4 foes before they rob the vault',
          xpSkill: 'combat', xp: 70, rewardItems: { gold: 30 },
        },
      ],
    },
    localX: -0.7, localZ: 0.8, yaw: NORTH,
  },
};
