'use client';
// The quests of the story, one after the other: the one that is next with all that is to be done for it, those that come after
// it by their names, and those that are done.
import { useState } from 'react';
import Icon from '@/components/ui/icons/Icon';
import { Part, Setting, Steps, Switch, Tile } from '@/components/ui/kit';
import { useControlNames } from '@/components/ui/useControlNames';
import { QUESTS } from '@/game/data/quests';
import { WORLD_DESTINATION_BY_ID } from '@/game/data/worlds';
import { useGameStore } from '@/game/store/gameStore';
import type { Quest } from '@/game/types';
import type { MarkName } from '@/lib/marks';
import { inSentence } from '@/lib/words';
import Shown, { Marked } from '../shared/Shown';
import { aQuest } from '../taskWords';
import Follow from './Follow';

const MARKS_OF: Readonly<Record<'now' | 'later' | 'done', MarkName>> = { now: 'star', later: 'lock', done: 'check' };

export default function StoryTab() {
  const completed = useGameStore((s) => s.completedQuests), next = QUESTS.find(({ id }) => !completed.includes(id));
  const [looksAt, setLooksAt] = useState((next ?? QUESTS[QUESTS.length - 1]).id), [all, setAll] = useState(!next);
  const stage = ({ id }: Quest) => (completed.includes(id) ? 'done' : id === next?.id ? 'now' : 'later');
  const tiles = (which: Quest[]) => (
    <div className="ui-tiles qu-all">
      {which.map((quest) => (
        <Tile key={quest.id} on={quest.id === looksAt} onClick={() => setLooksAt(quest.id)}>
          <Icon name={MARKS_OF[stage(quest)]} size="1.5rem" /><b>{quest.name}</b><span className="ui-unseen">{stage(quest) === 'done' ? ', done' : stage(quest) === 'later' ? ', later' : ''}</span>
        </Tile>
      ))}
    </div>
  );
  const later = QUESTS.filter((quest) => stage(quest) === 'later'), done = QUESTS.filter((quest) => stage(quest) === 'done');
  const one = QUESTS.find(({ id }) => id === looksAt)!;
  return (
    <div className="game-two">
      <One key={one.id} quest={one} stage={stage(one)} before={QUESTS[QUESTS.indexOf(one) - 1]} />
      <div className="game-side qu-side">
        {next ? <Part title="Now">{tiles([next])}</Part> : <p>You have done all there is to do in this story. The realm goes on, and so do its errands.</p>}
        {later.length > 0 && <Part title="Still to come">{tiles(later)}</Part>}
        {done.length > 0 && <Setting name={`Show what is done (${done.length})`}><Switch on={all} onChange={setAll} /></Setting>}
        {all && done.length > 0 && <Part title="Done">{tiles(done)}</Part>}
      </div>
    </div>
  );
}

function One({ quest, stage, before }: { quest: Quest; stage: 'now' | 'later' | 'done'; before?: Quest }) {
  const done = useGameStore((s) => s.questProgress[quest.id]), named = useControlNames();
  const to = WORLD_DESTINATION_BY_ID[quest.objectives.find(({ kind }) => kind === 'visit')?.target ?? '']?.name, leads = to && inSentence(to);
  return (
    <Shown picture={<Marked mark={stage === 'now' ? 'scroll' : MARKS_OF[stage]} />} name={quest.name} told="What it is about" does={stage === 'now' && <Follow which="main" />}>
      {stage === 'later' ? <><p>It begins once you have finished &quot;{before?.name}&quot;.</p>{leads && <p>It takes you to {leads}.</p>}</> : (
        <>
          <p>{named(quest.description)}</p>
          {stage === 'now' && <Steps steps={aQuest({ quest, done: done ?? {} }).steps.map((step) => ({ ...step, words: named(step.words) }))} />}
          {stage === 'done' && <p>You have done it.</p>}
          <p>Reward: {quest.rewardText}.</p>
        </>
      )}
    </Shown>
  );
}
