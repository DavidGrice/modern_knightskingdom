'use client';
// What a raid came to that the player fell out of, knocked out in the middle of it or far from home (game/directors/raidSettle.ts). It
// is read on waking at dawn, or on coming home; there is only one, the last. That there was a raid at all stands in the Chronicle.
import { Button, Line } from '@/components/ui/kit';
import { goodsNamed, haulOf } from '@/game/plunder';
import type { RaidReport } from '@/game/raidResolver';
import { useGameStore } from '@/game/store/gameStore';
import { capital, listed } from '@/lib/words';
import GameWindow from '../GameWindow';
import PanelGone from '../PanelGone';
import Readable from '../shared/Readable';

const HEADLINE = {
  held: 'The garrison held',
  pressed: 'The garrison held, at a cost',
  lost: 'The raiders had the field',
} as const;

const SAYING = {
  held: 'your defenders fought on without you and beat the raiders off.',
  pressed: 'your defenders beat the raiders off, but it cost them dear.',
} as const;

/** What it came to. If it was lost with no defender in the fight to lose it, that is said (those whom the raiders knocked down before it was
 *  settled are named: directors/state.ts's raidDowned); and that the raiders tore something down only if they did. */
export function reportSaying(r: RaidReport): string {
  if (r.outcome !== 'lost') return SAYING[r.outcome];
  const who = r.downed.length ? 'every defender went down, and the raiders' : 'no defender stood against the raiders, and they';
  return `${who} took${r.ruined.length + r.razed.length ? ' and tore down' : ''} what they could before they went.`;
}

export default function RaidWindow() {
  const report = useGameStore((s) => s.raidReport), setPanel = useGameStore((s) => s.setPanel);
  if (!report) return <PanelGone />;
  const { from, captain, lost, recovered, ruined, razed, downed } = report, all = (names: readonly string[]) => (names.length ? `${capital(listed([...names]))}.` : 'None.');
  return (
    <GameWindow title={HEADLINE[report.outcome]}>
      <div className="lo-raid">
        <p>{report.away ? 'Word from home, while you were away: ' : 'While you lay senseless: '}{reportSaying(report)}</p>
        <Readable name="What it came to">
          <ul className="ui-list">
            {from && <Line mark="swords" name="The raiders" words={`${capital(from)}.`} />}
            {captain && <Line mark="helm" name="Their captain" words={`${captain}.`} />}
            <Line mark="sack" name="What they took" words={haulOf(lost) ? `${capital(goodsNamed(lost))}.` : 'Nothing.'} />
            <Line mark="hand" name="What you got back" words={haulOf(recovered) ? `${capital(goodsNamed(recovered))}.` : 'Nothing.'} />
            <Line mark="hammer" name="In ruins, to be built up again" words={all(ruined)} />
            <Line mark="flame" name="Gone for good" words={all(razed)} />
            <Line mark="people" name="Defenders who went down" words={all(downed)} />
          </ul>
        </Readable>
        <Button kind="main" mark="check" onClick={() => setPanel('none')}>I have read it</Button>
      </div>
    </GameWindow>
  );
}
