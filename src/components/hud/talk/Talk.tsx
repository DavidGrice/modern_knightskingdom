'use client';
// A talk with somebody: what they say first, all there is to talk about, and the page of whatever one has asked for, from which one
// goes back to that. What there is to talk about is topics.ts's to say.
import { useState } from 'react';
import { useControlNames } from '@/components/ui/useControlNames';
import { useGameStore } from '@/game/store/gameStore';
import type { FigureLook } from '@/game/types';
import { Steps } from '../../ui/kit';
import { useLetGo } from '../GameWindow';
import CaravanDesk from './CaravanDesk';
import TalkFrame from './TalkFrame';
import type { Topic } from './topics';

export default function Talk({ where, who, words, news, topics, bye }: {
  where: string;
  who: { name: string; look: FigureLook; what?: string };
  words: string;
  /** what is to be known before one asks anything */
  news: string[];
  topics: Topic[];
  /** how one takes one's leave */
  bye: string;
}) {
  const named = useControlNames(), [asked, setAsked] = useState<string | null>(null), leave = () => useGameStore.getState().setPanel('none');
  // (once it is done it is no longer there, and one is back where one was)
  const topic = topics.find(({ id }) => id === asked), back = () => setAsked(null);
  useLetGo(topic ? back : null);
  const frame = { where, who, onClose: leave };
  if (topic?.caravan) return <CaravanDesk key={topic.id} {...frame} {...topic.caravan} back={back} />;
  if (topic?.said) {
    const { words: says, more, steps, replies } = topic.said;
    return (
      <TalkFrame
        {...frame} page={topic.id} words={named(says)}
        more={(steps || more) && <>{steps && <Steps steps={steps.map((step) => ({ ...step, words: named(step.words) }))} />}{more?.map((line) => <p key={line}>{named(line)}</p>)}</>}
        answers={[...replies, { words: 'Let us talk about something else.', mark: 'back', act: back }]}
      />
    );
  }
  return (
    <TalkFrame
      {...frame} page={null} words={named(words)} more={news.length ? news.map((line) => <p key={line}>{named(line)}</p>) : null}
      answers={[...topics.map(({ id, words: say, mark, act }) => ({ id, words: named(say), mark, act: act ?? (() => setAsked(id)) })), { words: bye, mark: 'close', act: leave }]}
    />
  );
}
