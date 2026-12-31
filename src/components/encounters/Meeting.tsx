'use client';
// What somebody says, on the road or at home, and what one can answer: three things at the most, and leaving. It knows nothing of them:
// who speaks, their words and the answers are all it is given (game/encounters/talk.ts puts them there).
import { useRoad } from '@/game/encounters/folk';
import { capital } from '@/lib/words';
import TalkFrame from '../hud/talk/TalkFrame';

export default function Meeting() {
  const talk = useRoad((s) => s.talk);
  if (!talk) return null;
  const { where, who, words, choices, leave } = talk;
  return (
    <TalkFrame
      where={where} who={who && { name: capital(who.name), what: who.what, look: who.look }} words={words} page={talk} onClose={leave}
      answers={choices.map((one) => ({ words: one.words, mark: one.mark, act: one.act }))}
    />
  );
}
