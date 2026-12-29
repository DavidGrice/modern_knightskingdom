// The homestead's defences that work by themselves. Each siege engine that stands there takes on the nearest raider in its
// range, before him one whom the player has marked: it comes round to him and looses at him, again and again, for as long as
// there is stone. A charge lies in wait, and goes off under the first who comes near.
//
// What the player builds would be furniture otherwise, unless they stood at it all the time. They go on while the player
// is away, too. One that the player crews is the player's: it does nothing by itself.
import { buildingsIn } from './byWorld';
import { foesIn, type EnemyData } from './combat';
import { stillStands } from './combat/knockdown';
import { gameClock } from './clock';
import { crewState } from './crew';
import { labAssetId } from './data/buildables';
import { engineOf } from './data/engines';
import { labIsExplosive } from './data/labCapabilities';
import { bring, engineAt, restEngines, spotAhead } from './engines';
import { yawTo } from './facing';
import { markedFoe } from './markedFoes';
import { detonate, fireEngine } from './siege';
import { useGameStore } from './store/gameStore';
import { onSessionReset } from './store/sessionHooks';
import { isBuilt, type PlacedBuilding } from './types';

/** how far off an engine takes a raider on (metres), how fast it comes round to him (radians a second), and how long it is
 *  before it looses again (seconds) */
const RANGE = 26, TURNS = 1.6, LOOSES_EVERY = 4.2;
/** a charge goes off when a raider is this near (metres) */
const TRIPPED_WITHIN = 3.2;
/** how often they look round for raiders (seconds) */
const LOOKS_EVERY = 0.2;

/** whom each engine that has anybody in its range is turned on, as of the last look round */
let taken: { readonly b: PlacedBuilding; readonly foe: EnemyData }[] = [];
let looksIn = 0;
/** what stood and who was about at that look: it is another now, if anything has come or gone */
let seen: { pieces?: unknown; foes?: unknown } = {};
/** when each engine may loose again (ms of play), by its piece's id */
const readyAt = new Map<string, number>();
onSessionReset(() => {
  taken = [];
  looksIn = 0;
  seen = {};
  readyAt.clear();
});

const far = (b: PlacedBuilding, { mob }: EnemyData): number => Math.hypot(mob.x - b.x, mob.z - b.z);

/** Every charge that a raider has come near to goes off, and every engine takes a raider whom the player has marked, or else
 *  the one nearest to it. (A duel with Storm is settled sword to sword: nothing here is turned on her.) */
function lookRound(pieces: readonly PlacedBuilding[], foes: readonly EnemyData[]): void {
  taken = [];
  const up = foes.filter((e) => stillStands(e) && e.kind !== 'storm');
  if (!up.length) return;
  const stand = pieces.filter(isBuilt);
  const tripped = stand.filter((b) => labIsExplosive(labAssetId(b.type)) && up.some((foe) => far(b, foe) < TRIPPED_WITHIN));
  tripped.forEach(detonate);
  if (tripped.length) return; // (who knows what they took with them: the engines look round on the next frame)
  for (const b of stand) {
    if (!engineOf(b.type)) continue;
    const foe = markedFoe(up, (e) => far(b, e), RANGE) ?? up.reduce((near, other) => (far(b, other) < far(b, near) ? other : near));
    if (far(b, foe) < RANGE) taken.push({ b, foe });
  }
}

/** One frame of all of them (components/world/Emplacements.tsx), and of the engines that somebody has left */
export function tickEmplacements(dt: number): void {
  const pieces = buildingsIn(useGameStore.getState().buildings, null), foes = foesIn(null);
  looksIn -= dt;
  if (looksIn <= 0 || pieces !== seen.pieces || foes !== seen.foes) {
    looksIn = LOOKS_EVERY;
    seen = { pieces, foes };
    lookRound(pieces, foes);
  }
  for (const { b, foe } of taken) {
    if (b.id === crewState.engineId || !stillStands(foe)) continue;
    const engine = engineAt(b), aim = spotAhead(engine, yawTo(engine, foe.mob));
    if (!bring(engine, aim, TURNS, dt) || gameClock.now() < (readyAt.get(b.id) ?? 0)) continue;
    // (a kill of theirs pays less than the player's own: combat/kill.ts)
    if (fireEngine(b, false, aim)) readyAt.set(b.id, gameClock.now() + LOOSES_EVERY * 1000);
  }
  restEngines(dt);
}
