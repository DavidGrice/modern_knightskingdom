// CLN-21 · the starter village folk, moved verbatim out of data/npcs.ts's NPCS array.
import { DELIVERY_QUESTS } from '../deliveryQuests';
import { faceThumbFor } from '../minifigs';
import { villagerConfig } from '../villagerLooks';
import type { NpcDef } from './types';

/** they look the same before and after they join the homestead */
const ALRIC = villagerConfig({ id: 'farmer_alric', name: 'Alric', job: 'idle' });
const BEDA = villagerConfig({ id: 'miller_beda', name: 'Beda', job: 'idle' });

export const VILLAGE_NPCS: NpcDef[] = [
  // Always-present village folk: the game opens as a small farm/village, not
  // a royal court — these two are just flavor (a greeting, no errands), so
  // the world doesn't feel empty before any quest has revealed the nobles.
  {
    id: 'farmer_alric',
    name: 'Alric',
    title: 'Village Farmer',
    config: ALRIC,
    // Tucked in a quiet corner well outside the homestead build area (see
    // StarterVillage.tsx for the two hut props marking their homes) — the
    // build grid needs to stay clear of standing NPCs.
    x: -40, z: 38, yaw: -Math.PI * 0.65, // over to the miller's
    greetSound: 'villager',
    portrait: faceThumbFor(ALRIC.headDonor),
    lines: [
      'Good morning! It is only a small farm, but it is honest work.',
      'The King and his court stay in their castle, mostly. People like us look after the land.',
      'Chop, gather and build! A homestead grows one day at a time.',
    ],
    // Wave 13: his one delivery errand, out to Fenwick's new settlement —
    // see deliveryQuests.ts's own header for why it lives in its own file.
    sideQuests: DELIVERY_QUESTS.farmer_alric,
  },
  {
    id: 'miller_beda',
    name: 'Beda',
    title: 'Village Miller',
    config: BEDA,
    // Half a metre further from her hut on each axis than (-35, 42), where she stood until it became solid: the grid
    // blocks every cell that comes within a walker's 0.55 m of it, which took the cell she stood in (and 7 of the 8
    // round it), and an Agent on a blocked cell is put on the nearest open one (ai/core/Locomotion.ts's onTierChange)
    // — a jump (ROADMAP.md, "Bugfix: the village's huts and the signpost stopped nobody"). Her cell now is open.
    x: -35.5, z: 41.5, yaw: Math.PI * 0.1,
    greetSound: 'villager',
    portrait: faceThumbFor(BEDA.headDonor),
    lines: [
      'If you have wood and stone for us, we are always glad of it.',
      'Do good work and people will talk about you, even at the castle.',
    ],
    // Wave 13: her one delivery errand, out to Fenwick's new settlement.
    sideQuests: DELIVERY_QUESTS.miller_beda,
  },
];
