'use client';
// The errands: whoever has any, place by place, and beside them the one that one looks at.
import { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import Icon from '@/components/ui/icons/Icon';
import { Part, Setting, Steps, Switch, Tile } from '@/components/ui/kit';
import { useControlNames } from '@/components/ui/useControlNames';
import type { SideQuestDef } from '@/game/data/npcs';
import { ITEMS } from '@/game/data/items';
import { useGameStore } from '@/game/store/gameStore';
import type { ItemId } from '@/game/types';
import type { MarkName } from '@/lib/marks';
import Allegiance from '../shared/Allegiance';
import Shown, { Marked } from '../shared/Shown';
import { anErrand } from '../taskWords';
import { BOOK, chaptersFor, errandsOf, giverOf, inShort, wordsOf, type Book, type Errand } from './errandBook';
import Follow from './Follow';

/** what an errand is about, by its kind; one about goods has their mark */
const ABOUT: Readonly<Record<Exclude<SideQuestDef['kind'], 'gather' | 'deliver'>, MarkName>> = {
  craft: 'hammer', build: 'keep', kill: 'swords', defend: 'shield', joust: 'horse', duel: 'sword', caravan: 'cart', find: 'eye', event: 'flame', letter: 'scroll', escort: 'people', hall: 'palette',
};
const markOf = ({ kind, target }: SideQuestDef): MarkName => (kind === 'gather' || kind === 'deliver' ? ITEMS[target as ItemId].mark : ABOUT[kind]);
const SAID: Readonly<Record<Errand['stage'], string>> = { yours: 'In hand', open: 'To be had', locked: 'Not yet', done: 'Done' };

const useBook = () => useGameStore(useShallow((s) => Object.fromEntries(BOOK.map((of) => [of, s[of]])) as unknown as Book));

export default function ErrandsTab() {
  const st = useBook(), [all, setAll] = useState(false);
  const chapters = chaptersFor(st).map((chapter) => ({ ...chapter, givers: chapter.givers.map((id) => ({ id, ...giverOf(id, st), errands: errandsOf(id, st) })) }));
  const every = chapters.flatMap(({ givers }) => givers.flatMap(({ hidden, errands }) => (hidden ? [] : errands)));
  const [looksAt, setLooksAt] = useState(() => (every.find(({ stage }) => stage === 'yours') ?? every.find(({ stage }) => stage === 'open') ?? every[0])?.def.id);
  const one = every.find(({ def }) => def.id === looksAt) ?? every[0];
  return (
    <div className="game-two">
      {one ? <One key={one.def.id} errand={one} /> : <div className="shown"><p>Nobody has an errand for you yet.</p></div>}
      <div className="game-side qu-side">
        <Setting name="Show what is done"><Switch on={all} onChange={setAll} /></Setting>
        {chapters.map(({ id: chapter, name, givers }) => (
          <Part key={chapter} title={name}>
            {givers.map(({ id, name: who, standing, hidden, errands }) => {
              const seen = errands.filter(({ stage }) => all || stage !== 'done');
              return (
                <section key={id} className="qu-giver" aria-label={who}>
                  <h3>{who}{standing && <small>To them you are: {standing}</small>}</h3>
                  {hidden ? <p>{hidden}</p> : !seen.length ? <p>{errands.length ? 'You have done all they asked of you.' : 'They ask nothing of you.'}</p> : (
                    <div className="ui-tiles qu-all">
                      {seen.map(({ def, stage }) => (
                        <Tile key={def.id} on={def.id === one?.def.id} onClick={() => setLooksAt(def.id)}>
                          <Icon name={stage === 'locked' ? 'lock' : stage === 'done' ? 'check' : markOf(def)} size="1.5rem" /><b>{def.label}</b><small>{SAID[stage]}</small>{inShort(def) && <small>{inShort(def)}</small>}
                        </Tile>
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </Part>
        ))}
        <Part title="Between the two houses"><Allegiance /></Part>
      </div>
    </div>
  );
}

function One({ errand }: { errand: Errand }) {
  const st = useBook(), named = useControlNames(), { def, giver, stage } = errand;
  return (
    <Shown picture={<Marked mark={markOf(def)} />} name={def.label} told="What it is about" does={stage === 'yours' && <Follow which="side" />}>
      <p>An errand for {giverOf(giver, st).name}.</p>
      {stage === 'yours' && <Steps steps={anErrand({ errand: def, giver, have: st.sideQuest!.have }).steps} />}
      {wordsOf(errand, st).map((words) => <p key={words}>{named(words)}</p>)}
    </Shown>
  );
}
