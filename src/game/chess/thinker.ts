// Whoever thinks for a side of the living chessboard thinks beside the game, in a worker, or the picture would stand still for
// as long as that takes. Where there are no workers, or none will start, it is thought about on the spot.
import { answerTo, type Strength } from './opponent';

export interface Question { id: number; moves: string; strength: Strength }
export interface Answer { id: number; move: string | null }

export interface Thinker {
  /** what somebody so strong plays after these moves (match.ts's `kept`); null if the match is over */
  ask(moves: string, strength: Strength): Promise<string | null>;
  close(): void;
}

export function newThinker(): Thinker {
  const open = new Map<number, { question: Question; answer: (move: string | null) => void }>();
  let last = 0, worker: Worker | null = null;
  const onTheSpot = ({ id, moves, strength }: Question) => { open.get(id)?.answer(answerTo(moves, strength)); open.delete(id); };
  const givesUp = () => {
    worker?.terminate();
    worker = null;
    for (const { question } of [...open.values()]) onTheSpot(question);
  };
  if (typeof Worker !== 'undefined') {
    try {
      worker = new Worker(new URL('./thinker.worker.ts', import.meta.url));
      worker.onmessage = ({ data: { id, move } }: MessageEvent<Answer>) => { open.get(id)?.answer(move); open.delete(id); };
      worker.onerror = givesUp;
    } catch { worker = null; }
  }
  return {
    ask: (moves, strength) => new Promise((answer) => {
      const question = { id: ++last, moves, strength };
      open.set(question.id, { question, answer });
      if (worker) worker.postMessage(question);
      else onTheSpot(question);
    }),
    close: () => { worker?.terminate(); worker = null; open.clear(); },
  };
}
