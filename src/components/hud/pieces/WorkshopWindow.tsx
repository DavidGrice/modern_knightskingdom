'use client';
// The workshop: which of the sets one builds, piece by piece, and how far one has got with it.
import type { ReactNode } from 'react';
import { ask, Bar, Button, Card, Part } from '@/components/ui/kit';
import { useControlNames } from '@/components/ui/useControlNames';
import { BUILDABLE_BY_ID } from '@/game/data/buildables';
import { WORLD_DESTINATION_BY_ID } from '@/game/data/worlds';
import { useGameStore } from '@/game/store/gameStore';
import { SET_PLANS, setStepCount } from '@/lib/setBuild';
import { counted, inSentence } from '@/lib/words';
import GameWindow from '../GameWindow';
import Readable from '../shared/Readable';

const OF: Readonly<Record<string, string>> = { lion: 'one of King Leo\'s', bull: "one of Cedric's", mixed: 'of both houses' };
/** (the one that Richard builds with the player comes first) */
const SETS = Object.entries(SET_PLANS).sort(([, a], [, b]) => Number(!!b.ground) - Number(!!a.ground));

/** (words that have a button below them are come to by that) */
const Told = ({ name, children }: { name: string | null; children: ReactNode }) => (name ? <Readable name={name}>{children}</Readable> : <div>{children}</div>);

export default function WorkshopWindow() {
  const bench = useGameStore((s) => s.workshop), built = useGameStore((s) => s.builtSets), { startSet, clearBench } = useGameStore.getState(), named = useControlNames();
  const name = bench && SET_PLANS[bench.setNum]?.name, sure = (yes: string) => ask({ title: `Put ${name} away?`, words: 'You begin it anew the next time, and the bricks you have used for it are gone.', yes, no: 'Keep it', danger: true });
  const clear = async () => { if (!bench!.step || await sure('Clear the bench')) clearBench(); };
  const start = async (set: string) => { if (!bench?.step || await sure('Lay out the other one')) startSet(set); };
  return (
    <GameWindow title="The workshop">
      <div className="pc-page">
        <p>Choose a set and build it on the bench, piece by piece. Each piece takes some of your bricks. When a set is finished, its parts are there for you to build with.</p>
        {bench && (
          <Part title="On the bench">
            <Card title={name}>
              <Bar of="renown" value={bench.step / Math.max(1, setStepCount(bench.setNum))} label={`How far ${name} is built`}>{bench.step} of {setStepCount(bench.setNum)} pieces</Bar>
              <p>{named('Go to the workbench and hold {interact} to put the next piece in place.')}</p>
              <Button mark="close" onClick={clear}>Clear the bench</Button>
            </Card>
          </Part>
        )}
        <Part title="The sets">
          <div className="pc-all">
            {SETS.map(([set, { name: called, modules, faction, ground }]) => {
              const done = built.includes(set), state = done ? 'You have built it.' : bench?.setNum === set ? 'It lies on the bench.' : ground ? `Richard builds it with you, at ${inSentence(WORLD_DESTINATION_BY_ID[ground].name)}.` : null, parts = modules.filter(({ asset }) => BUILDABLE_BY_ID[asset]).length;
              return (
                <Card key={set} title={called} className="pc-set">
                  <Told name={state ? called : null}>
                    <p>
                    {ground ? 'The first one, for beginners' : `Set ${set}`}, {OF[faction] ?? faction}. {counted(setStepCount(set), 'piece')} in {counted(modules.length, 'part')}.
                    {parts > 0 && ` It gives you ${counted(parts, 'new piece')} to build with.`}
                    </p>
                    {state && <p>{state}</p>}
                  </Told>
                  {!state && <Button mark="bench" aria-label={`Build ${called}`} onClick={() => start(set)}>Build this one</Button>}
                </Card>
              );
            })}
          </div>
        </Part>
      </div>
    </GameWindow>
  );
}
