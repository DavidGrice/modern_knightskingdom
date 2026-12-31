// Whoever thinks for the living chessboard: in a worker where there is one, and on the spot where there is none.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { matchFrom, play } from './match';
import { newThinker, type Answer, type Question } from './thinker';

const opened: FakeWorker[] = [];
class FakeWorker {
  onmessage: ((event: { data: Answer }) => void) | null = null;
  onerror: (() => void) | null = null;
  asked: Question[] = [];
  isClosed = false;
  constructor(readonly from: URL) { opened.push(this); }
  postMessage(question: Question): void { this.asked.push(question); }
  terminate(): void { this.isClosed = true; }
}
afterEach(() => { vi.unstubAllGlobals(); opened.length = 0; });
/** a move that can be played after those */
const isPlayable = (moves: string, move: string | null) => !!move && !!play(matchFrom(moves), move);

describe('a thinker', () => {
  it('has it thought about in a worker, and gives each answer to whoever asked for it', async () => {
    vi.stubGlobal('Worker', FakeWorker);
    const thinker = newThinker(), first = thinker.ask('', 'page'), second = thinker.ask('e2e4', 'squire'), [worker] = opened;
    expect(String(worker.from)).toMatch(/thinker\.worker\.ts$/);
    expect(worker.asked).toMatchObject([{ moves: '', strength: 'page' }, { moves: 'e2e4', strength: 'squire' }]);
    worker.onmessage!({ data: { id: worker.asked[1].id, move: 'e7e5' } });
    worker.onmessage!({ data: { id: worker.asked[0].id, move: 'd2d4' } });
    expect(await Promise.all([first, second])).toEqual(['d2d4', 'e7e5']);
    thinker.close();
    expect(worker.isClosed).toBe(true);
  });

  it('thinks for itself if the worker fails it, also about what it has been asked already', async () => {
    vi.stubGlobal('Worker', FakeWorker);
    const thinker = newThinker(), asked = thinker.ask('e2e4', 'page');
    opened[0].onerror!();
    expect(opened[0].isClosed).toBe(true);
    expect(isPlayable('e2e4', await asked)).toBe(true);
    expect(isPlayable('d2d4', await thinker.ask('d2d4', 'page'))).toBe(true);
    expect(opened).toHaveLength(1);
  });

  it('...or never answers, once it is told to make haste', async () => {
    vi.stubGlobal('Worker', FakeWorker);
    const thinker = newThinker(), asked = thinker.ask('e2e4', 'page');
    thinker.hurry();
    expect(isPlayable('e2e4', await asked)).toBe(true);
  });

  it('...and where there are no workers, or none is let in; and has nothing to say when a match is over', async () => {
    vi.stubGlobal('Worker', undefined);
    expect(isPlayable('', await newThinker().ask('', 'page'))).toBe(true);
    vi.stubGlobal('Worker', class { constructor() { throw new Error('not here'); } });
    expect(isPlayable('', await newThinker().ask('', 'page'))).toBe(true);
    expect(await newThinker().ask('f2f3 e7e5 g2g4 d8h4', 'squire')).toBeNull();
  });
});
