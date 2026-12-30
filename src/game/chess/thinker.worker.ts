// The worker in which thinker.ts has its questions thought about.
import { answerTo } from './opponent';
import type { Answer, Question } from './thinker';

addEventListener('message', ({ data: { id, moves, strength } }: MessageEvent<Question>) => {
  postMessage({ id, move: answerTo(moves, strength) } satisfies Answer);
});
