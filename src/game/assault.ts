// G-16a · the attacker's side of a fight: the player takes a place others hold, where waveDefense.ts has him hold one.
// An assault is an origin and a radius at one destination, a list of phases run in order, a win when the last is done
// and a loss when he is gone from the destination (a knock-out carries him home: that too) or further from the origin
// than its radius. What each phase asks, and what a win or a loss does, is its caller's: an outlaw band's camp
// (hideoutAssault.ts) now, a lost settlement's retaking (G-24b) and the Rival Castle's courtyard (G-33a) later.
//
// One at a time, and a major event (majorEvents.ts) while it runs: nothing else starts on top of it, a home raid
// included, and it starts on top of nothing. It is not saved: a load mid-assault finds the place as it was before it.
//
// No store import, as waveDefense.ts has none: the caller hands in where the player is and what each phase reads.
import { registerMajorEvent } from './majorEvents';
import { onSessionReset } from './store/sessionHooks';
import { spawnDue } from './waveDefense';

/** why an assault was given up: the player gone from its destination (a knock-out with it), or `radius` from it */
export type AssaultLoss = 'gone' | 'fled';

export interface AssaultPhase {
  /** its name: what the banner and a probe read */
  id: string;
  /** one tick, `dt` seconds on: true once it is done, and the next phase begins on the following tick */
  tick: (dt: number) => boolean;
}

export interface Assault {
  /** what is assaulted, by its caller's own key (a band's: its destination) */
  id: string;
  /** the destination it is fought at */
  world: string;
  origin: { x: number; z: number };
  /** metres from the origin past which the player has given it up */
  radius: number;
  phases: AssaultPhase[];
  win: () => void;
  lose: (why: AssaultLoss) => void;
}

/** what the HUD says of one while it goes on, or of the siege before it: what to do now, and whose place it is and how it
 *  stands ({controls} in braces: inputMode.ts); `share`, how much of that is done (0 to 1), or how much of a gate still stands */
export interface AssaultWords { title: string; words: string; share?: number }

/** the assault under way, and the phase it is in */
export const assaultState: { on: Assault | null; phase: number } = { on: null, phase: 0 };

registerMajorEvent('assault', () => assaultState.on !== null);
onSessionReset(() => {
  assaultState.on = null;
  assaultState.phase = 0;
});

/** begin `a` at its phase `from` (0: the first), if no other is under way — G-16b's storm begins at the waves */
export function startAssault(a: Assault, from = 0): boolean {
  if (assaultState.on) return false;
  assaultState.on = a;
  assaultState.phase = Math.max(0, Math.min(from, a.phases.length - 1));
  return true;
}

/** the assault under way, if it is `id`'s */
export function assaultOf(id: string): Assault | null {
  return assaultState.on?.id === id ? assaultState.on : null;
}

/** the phase under way: its name, or null with no assault */
export function assaultPhase(): string | null {
  return assaultState.on?.phases[assaultState.phase]?.id ?? null;
}

/** One tick of the assault under way, the player at `where`: its loss (the destination left, the radius passed) tested
 *  first, then its phase; the last phase done is its win. What it came to, or null with none under way. */
export function tickAssault(where: { world: string | null; x: number; z: number }, dt: number): 'won' | 'running' | AssaultLoss | null {
  const a = assaultState.on;
  if (!a) return null;
  const lost: AssaultLoss | null = where.world !== a.world ? 'gone'
    : Math.hypot(where.x - a.origin.x, where.z - a.origin.z) > a.radius ? 'fled' : null;
  if (lost) {
    assaultState.on = null;
    a.lose(lost);
    return lost;
  }
  if (!a.phases[assaultState.phase].tick(dt)) return 'running';
  assaultState.phase += 1;
  if (assaultState.phase < a.phases.length) return 'running';
  assaultState.on = null;
  a.win();
  return 'won';
}

/** a phase done once `standing()` — the men it must cut down — is nought */
export function clearPhase(id: string, standing: () => number): AssaultPhase {
  return { id, tick: () => standing() === 0 };
}

/** where a waves phase stands: the wave it is on (from 0), how many of it have come, their ids, and its spawn timer */
export interface WavesRun { wave: number; out: number; men: number[]; spawnTimer: number }

/** The defenders' counter-attack: waves of `sizes[i]` men, each man walked in by `send` (his id back; null when there
 *  is no ground for him this tick, and he is tried for again at the next) on waveDefense's spawn timer, `intervalS`
 *  apart, the first `intervalS` in; the next wave `gapS` after the last man of one is down (`stands`: not). Done when
 *  the last wave's are all down. Its `run` and its `sizes` are exposed, for the banner and a probe. */
export function wavesPhase(
  id: string, sizes: readonly number[],
  p: { intervalS: number; gapS: number; send: () => number | null; stands: (man: number) => boolean },
): AssaultPhase & { run: WavesRun; sizes: readonly number[] } {
  const run: WavesRun = { wave: 0, out: 0, men: [], spawnTimer: p.intervalS };
  return {
    id,
    run,
    sizes,
    tick: (dt) => {
      const size = sizes[run.wave] ?? 0;
      const standing = run.men.filter(p.stands).length;
      if (run.out < size) {
        if (spawnDue(run, dt, standing, size, p.intervalS)) {
          const man = p.send();
          if (man === null) run.spawnTimer = 0;
          else {
            run.men.push(man);
            run.out += 1;
          }
        }
        return false;
      }
      if (standing > 0) return false;
      if (run.wave + 1 >= sizes.length) return true;
      run.wave += 1;
      run.out = 0;
      run.men = [];
      run.spawnTimer = p.gapS;
      return false;
    },
  };
}
