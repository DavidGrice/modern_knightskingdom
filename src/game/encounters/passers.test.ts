// The ordinary travelers: how many are about, how they go again, and that they say good day.
import { beforeEach, describe, expect, it } from 'vitest';
import { mulberry32 } from '@/lib/rng';
import { goTo, onTheWay } from '@/testing/road';
import { worldEnv } from '../env';
import { useSubtitle } from '../subtitles';
import { stepFolk, useRoad } from './folk';
import { forgetPassers, stepPassers } from './passers';
import { away, unseen } from './spots';
import type { Folk } from './types';

const folk = () => useRoad.getState().folk;
let rnd: () => number;
beforeEach(() => {
  onTheWay({}, {}, 0);
  forgetPassers();
  rnd = mulberry32(7);
});

/** so many seconds of the road, with a look at who is there four times a second */
function pass(seconds: number, each: () => void = () => {}): void {
  for (let t = 0; t < seconds; t += 0.25) {
    for (let i = 0; i < 5; i++) for (const f of folk()) stepFolk(f, 0.05);
    stepPassers(null, 0.25, rnd);
    each();
  }
}

describe('those who pass by', () => {
  it('are some by day and one in the dark, and nobody comes or goes before the player\'s eyes', () => {
    let known: readonly Folk[] = [], most = 0;
    const look = () => {
      const now = folk(), [came, went] = [[now, known], [known, now]].map(([some, others]) => some.filter((f) => !others.includes(f)));
      for (const f of [...came, ...went]) expect(unseen(null, f), `${f.name} at ${away(f).toFixed()} m`).toBe(true);
      known = now;
      most = Math.max(most, now.length);
    };
    pass(300, look);
    expect(most).toBe(3);
    worldEnv.night = 1;
    pass(300, look);
    expect(folk().length).toBeLessThanOrEqual(1);
  });

  it('are gone once they are where they were going, though the player stays where they are', () => {
    const seen = new Set<string>();
    pass(900, () => { for (const f of folk()) seen.add(f.id); });
    expect(seen.size).toBeGreaterThan(6);
  });

  it('say good day to whoever comes near, once', () => {
    pass(60);
    const [who] = folk();
    let greeted = 0, last: unknown = null;
    pass(10, () => {
      goTo({ x: who.x + 3, z: who.z }, who);
      const { line } = useSubtitle.getState();
      if (line && line !== last && line.speaker === who.name) greeted++;
      last = line;
    });
    expect(greeted).toBe(1);
  });
});
