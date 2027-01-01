// G-09 · the court's barks, from the player's frame (PlayerController.tsx): a court member the player walks into
// protests (collisionSound), and one he stands idle beside mutters a line of their own now and then (randomSound) —
// each through barks.ts's gate, so each line keeps its cooldown and each speaker his gap. collide.ts has no actor
// collision (the player walks through a figure), so a walk into one is the player, moving, coming within BUMP of where
// the figure stands now (npcMobs), counted once until he steps away again. None of them says a word while a fight is
// on in their world: Storm's duel is fought on the spot where her figure stands. G-15b · a fight near the player — an
// enemy there within FIGHT_NEAR of him, or one chasing or attacking: an outlaw band's sentry 90 m off at The Sister
// Keep, about his own business, kept Storm silent at her dome for as long as he stood.
import { castIn, isNpcPresent } from '@/game/data/npcs';
import { npcMobs } from '@/game/npcMobs';
import { foesIn } from '@/game/combat/enemyStore';
import { worldEnv } from '@/game/env';
import { audio } from '@/lib/audio';
import { bark } from './barks';
import { onSessionReset } from './store/sessionHooks';

/** metres between the player and a figure that are a walk into them (the player's body and theirs) */
export const BUMP = 1.1;
/** metres from a figure that are near enough to be muttered at */
export const NEAR = 6;
/** seconds the player stands still before the court mutters */
export const IDLE_FOR = 5;
/** G-15b · metres from the player within which an enemy in his world is a fight on, whatever it is doing */
export const FIGHT_NEAR = 40;

/** the figures the player is touching now (a walk into one counts once, until he is clear of them) */
const touching = new Set<string>();
const still = { t: 0, x: NaN, z: NaN };

/** One frame of the player at (x, z), `dt` seconds after the last: the court present in his world, and what each of
 *  them says. `now` (seconds) is for the tests. */
export function courtBarks(
  st: { destination: string | null; completedQuests: string[]; campaign?: Readonly<Record<string, number>> }, x: number, z: number, dt: number, now?: number,
): void {
  const moving = Math.hypot(x - still.x, z - still.z) > 0.002;
  const fight = foesIn(st.destination).some((e) => e.mob.state !== 'dying'
    && (e.mob.state === 'chase' || e.mob.state === 'attack' || Math.hypot(e.mob.x - x, e.mob.z - z) < FIGHT_NEAR));
  // a player standing his ground in a fight is not standing idle: the clock starts again once it is over (else the
  // line Storm says as her duel ends was muttered again the moment it finished)
  still.t = moving || fight ? 0 : still.t + dt;
  still.x = x;
  still.z = z;
  // G-12a · castIn: whoever stands here now (the court moved to a challenge ground included); anyone not here is
  // touching no one
  const here = castIn(st.destination, st.completedQuests, st.campaign ?? {});
  for (const id of touching) if (!here.some((n) => n.id === id)) touching.delete(id);
  for (const npc of here) {
    if (!npc.randomSound && !npc.collisionSound) continue;
    if (!isNpcPresent(npc, st.completedQuests, worldEnv.time)) {
      touching.delete(npc.id);
      continue;
    }
    const at = npcMobs[npc.id] ?? npc;
    const d = Math.hypot(at.x - x, at.z - z);
    if (d < BUMP) {
      if (moving && !fight && !touching.has(npc.id) && npc.collisionSound) bark('courtBump', { line: npc.collisionSound, speaker: npc.name, now });
      touching.add(npc.id);
    } else {
      touching.delete(npc.id);
    }
    // a mutter never talks over a line being spoken or loaded to be spoken (a greeting, a taunt, another of the court)
    if (!fight && still.t >= IDLE_FOR && d < NEAR && npc.randomSound && !audio.speaking) {
      bark('courtIdle', { line: npc.randomSound, speaker: npc.name, now });
    }
  }
}

/** test hook: no one touched, the player not yet seen */
export function resetCourtBarks(): void {
  touching.clear();
  Object.assign(still, { t: 0, x: NaN, z: NaN });
}
onSessionReset(resetCourtBarks);
