// CLN-21 · who is revealed / in session / a waypoint right now, moved verbatim out of data/npcs.ts.
import { NORTH } from '../../facing';
import { activeWindow } from '../schedule';
import { WORK_START, WORK_END } from '../villagers';
import { NPCS } from './roster';
import type { NpcDef } from './types';
import { CAMPAIGN, campaignRunning, type CampaignStand } from '../campaign';
import { ARENA_ORIGIN, WORLD_DESTINATION_BY_ID } from '../worlds';
import { CEDRIC_CAMP, CEDRIC_REVEAL_QUEST, CEDRIC_WORLD } from '../world';
import { HIDEOUT_AT, hideoutSpot } from '../hideouts';
import { DUNGEON_ORIGIN, DUNGEON_UNLOCK_QUEST } from '../../dungeon';
import { hideoutOf, quietFor, strengthWords } from '../../hideouts';
import type { Hideout } from '../../types';

/** whether an NPC has appeared yet — see NpcDef.revealAfterQuest (./types). */
export function isNpcRevealed(npc: NpcDef, completedQuests: string[]): boolean {
  return !npc.revealAfterQuest || completedQuests.includes(npc.revealAfterQuest);
}

/** Wave 53 (E5) · the court's own hours — named independently of
 *  isWorkingHours (data/villagers.ts) rather than a re-export, even though
 *  it shares that function's exact WORK_START/WORK_END bounds today: a
 *  villager's working day and the crown's own court hours are two different
 *  concepts that just happen to agree right now, and coupling them by
 *  sharing one function would make a future change to either silently drag
 *  the other along with it. */
export const COURT_START = WORK_START;
export const COURT_END = WORK_END;
export function isCourtHours(time: number): boolean {
  return activeWindow(time, COURT_START, COURT_END);
}

/** whether an NPC is both revealed AND, for one with its own `courtHours`
 *  gate, actually in session right now. Used wherever a check needs to know
 *  if this NPC is really there to talk to this instant, not just whether
 *  they've ever appeared — findTarget's destination interact loop (game/interaction/) and
 *  Minimap's own NPC-dot loop (both already run every frame off a live
 *  `worldEnv.time` read, so the gate is genuinely reactive there — see each
 *  file's own call site). */
export function isNpcPresent(npc: NpcDef, completedQuests: string[], time: number): boolean {
  return isNpcRevealed(npc, completedQuests) && (!npc.courtHours || isCourtHours(time));
}

/** G-12a · the cast a destination holds now: every NPC revealed there, or — while a challenge of Richard's runs at
 *  its ground (data/campaign.ts's campaignRunning: the player is there and it is not done) — the members of the court
 *  its script stands there too, moved from their own places. Each stays ONE instance (the same id; a copy of its def
 *  with the ground for its world and its stand for its place), so everything kept by id — dialogue, reputation,
 *  lore seen, its npcMobs record and Agent — stays valid. A moved member is there whatever his reveal and whatever the
 *  hour (the challenge is played by night too), and is not at home meanwhile. Being derived, the override ends the
 *  moment the challenge is done or the player leaves, and a load (which always lands at home) starts with the court in
 *  its own places. What Npc.tsx draws, courtSync.ts gives an Agent, findTarget offers to talk to, the minimap dots and
 *  courtBarks lets speak.
 *
 *  G-14b · `audience`: a ceremony is under way before the King (progressionSlice's holdCeremony), so he is at his castle
 *  for it whatever his reveal and the hour — what Npc.tsx asks, to draw him: Richard's challenges are open to a player
 *  the King has not received yet, and a knighting by night was before an empty post. */
export function castIn(
  destination: string | null, completedQuests: string[], campaign: Readonly<Record<string, number>>, audience = false,
): NpcDef[] {
  const stands = campaignRunning(destination, campaign) ? CAMPAIGN[destination!].cast : null;
  return NPCS.flatMap((n) => {
    if (stands?.[n.id]) return [standAt(n, destination!, stands[n.id])];
    if (audience && n.id === 'king' && n.world === destination) return [RECEIVING];
    return isNpcRevealed(n, completedQuests) && (n.world ?? null) === (destination ?? null) ? [n] : [];
  });
}

/** the King as he receives a player for a ceremony: at his own place, and there */
const RECEIVING: NpcDef = { ...NPCS.find((n) => n.id === 'king')!, revealAfterQuest: undefined, courtHours: undefined, receiving: true };

/** the moved copies, one per member and ground, made once: the same object every call, so a render or a sync that
 *  compares defs sees no change while the challenge runs */
const moved = new Map<string, NpcDef>();

function standAt(n: NpcDef, ground: string, s: CampaignStand): NpcDef {
  const key = `${n.id}@${ground}`;
  let def = moved.get(key);
  if (!def) {
    const { origin } = WORLD_DESTINATION_BY_ID[ground];
    def = { ...n, world: ground, x: origin.x + s.x, z: origin.z + s.z, yaw: s.yaw, revealAfterQuest: undefined, courtHours: undefined };
    moved.set(key, def);
  }
  return def;
}

/** Wave 14 · a Point of Interest a traveler can waypoint straight to inside
 *  a destination, instead of only ever landing at that destination's generic
 *  `origin` (see gameStore's `travelTo`). v1 POI data is deliberately NOT a
 *  new hand-authored table — it's derived live from the resident court NPCs
 *  already defined in the roster (./roster), each of which already has a real name/title/
 *  portrait and a world-absolute x/z/yaw, so a POI and its resident can
 *  never drift out of sync with each other. `mapPopulation.generated.json`
 *  (the Grok lab's set-dressing prop placement) was considered and rejected
 *  as a POI source for this wave: it's sparse (rows for only 7 of 9
 *  templates), and the `set`-kind rows that make up most of it carry only an
 *  opaque catalogue `assetRef` (e.g. "oc6095b3") with no human-readable name
 *  anywhere in the data — turning that into POIs would mean hand-authoring
 *  landmark labels destination by destination, well past this wave's
 *  "waypoint to something real" scope.
 *
 *  G-15a (OPEN-087) · widened past the residents: a PLACE (PLACES, below) is
 *  one of the few landmarks that do have a name — Cedric's camp, the Sealed
 *  Crypt, the Endless Arena, Richard's spot at each challenge ground — and a
 *  HIDEOUT an outlaw band's, once found. A place is named on the map from the
 *  first (its pin already is); only a resident is "???" until he is met. */
export interface Poi {
  kind: 'resident' | 'place' | 'hideout';
  /** the resident NPC's own id, the place's or the band's — also the `discoveredPois` save key */
  id: string;
  name: string;
  title: string;
  /** what its dot shows: a resident's portrait, or an icon */
  portrait?: string;
  icon?: string;
  world: string;
  x: number;
  z: number;
  /** the way whoever is there looks (game/facing.ts): a traveller who goes straight there lands before him */
  yaw: number;
}

/** the landmarks a traveller can go straight to, each behind the quest that opens it. The crypt and the arena are
 *  entered, not travelled to: the store's travelTo hands them to their own doors (enterDungeon, enterArena). */
const PLACES: (Omit<Poi, 'kind'> & { needsQuest?: string })[] = [
  { id: 'cedric_camp', name: "Cedric's Camp", title: 'where the Bull lies up', icon: '⛺', world: CEDRIC_WORLD, ...CEDRIC_CAMP, yaw: NORTH, needsQuest: CEDRIC_REVEAL_QUEST },
  { id: 'sealed_crypt', name: 'The Sealed Crypt', title: 'a fresh layout every descent', icon: '🗝️', world: 'dungeon', ...DUNGEON_ORIGIN, yaw: NORTH, needsQuest: DUNGEON_UNLOCK_QUEST },
  { id: 'endless_arena', name: 'The Endless Arena', title: 'the first of its rings', icon: '⚔️', world: 'arena', ...ARENA_ORIGIN, yaw: NORTH, needsQuest: DUNGEON_UNLOCK_QUEST },
  // each challenge ground's is where Richard stands while its challenge runs, its dot his face as a resident's is (a
  // flag drawn in the dot's 22 px read as a red triangle, a "play" button)
  ...Object.entries(CAMPAIGN).map(([world, script]) => {
    const { origin } = WORLD_DESTINATION_BY_ID[world];
    const { x, z, yaw } = script.cast.richard;
    const { portrait } = NPCS.find((n) => n.id === 'richard')!;
    return { id: `${world}_richard`, name: "Richard's post", title: `where his ${script.name} is played`, portrait, world, x: origin.x + x, z: origin.z + z, yaw };
  }),
];

/** Every POI inside one destination: its residents in roster order, its place if it has one, and — G-15a — the outlaws'
 *  hideout there, once found. Residents are gated by the SAME
 *  `isNpcRevealed` quest gate the resident already uses everywhere else (the
 *  Travel Map must not spoil a character before their reveal quest) — a
 *  stricter gate than a save's `discoveredPois`, which only tracks whether an
 *  already-revealed POI has actually been waypointed to yet. A hideout is not somewhere to be waypointed to — it is
 *  walked to from the arrival, not landed in among its sentries (TravelPanel.tsx) — so it is told on the map, and
 *  travelTo does not know it. */
export function poisForDestination(destId: string, completedQuests: string[], hideouts: readonly Hideout[] = [], today = 0): Poi[] {
  const residents = NPCS
    .filter((n) => n.world === destId && isNpcRevealed(n, completedQuests))
    .map((n): Poi => ({ kind: 'resident', id: n.id, name: n.name, title: n.title, portrait: n.portrait, world: n.world!, x: n.x, z: n.z, yaw: n.yaw }));
  const places = PLACES
    .filter((p) => p.world === destId && (!p.needsQuest || completedQuests.includes(p.needsQuest)))
    .map(({ needsQuest: _, ...p }): Poi => ({ kind: 'place', ...p }));
  const site = HIDEOUT_AT[destId];
  const found = site && hideoutOf(hideouts, destId);
  if (!found?.scouted) return [...residents, ...places];
  return [...residents, ...places, {
    kind: 'hideout', id: site.id, name: site.band, title: strengthWords(found.strength, quietFor(found, today)).strength, icon: '🗡️', world: destId, ...hideoutSpot(site), yaw: NORTH,
  }];
}
