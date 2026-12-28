'use client';
// The card that says what there is to do now (taskWords.ts).
import { useState } from 'react';
import { Card, Steps, cls } from '@/components/ui/kit';
import { useControlNames } from '@/components/ui/useControlNames';
import { useGameStore } from '@/game/store/gameStore';
import { shortOf, taskOf } from './taskWords';
import { useReading } from './useReading';

/** `short`: only the next thing of it, without its title (which a screen reader is told). `folds`: and of that no more than the
 *  first lines, until a finger opens it; something new to do is folded again. */
export default function Task({ short, folds }: { short: boolean; folds: boolean }) {
  const task = useReading(() => taskOf(useGameStore.getState()), 250), named = useControlNames();
  const [opened, setOpened] = useState<string>();
  if (!task) return null;
  const { title, words, steps } = short ? shortOf(task) : task, told = words ?? steps[0]?.words, whole = opened === told;
  return (
    <Card title={!short && title} className={cls('hud-task', folds && !whole && 'folded')}
      {...(folds && { role: 'button', 'aria-expanded': whole, onClick: () => setOpened(whole ? undefined : told) })}>
      {short && <span className="ui-unseen">{title}: </span>}
      {words && <p>{named(words)}</p>}
      {steps.length > 0 && <Steps steps={steps.map((step) => ({ ...step, words: named(step.words) }))} />}
    </Card>
  );
}
