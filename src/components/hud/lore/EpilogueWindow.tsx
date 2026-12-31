'use client';
// How the war between King Leo and Cedric has ended (game/data/endings.ts), and what has become of the realm by the player's doing. It
// opens by itself when the last battle is won, and can be read again from the lore.
import { useEffect } from 'react';
import { Button, Line, Part } from '@/components/ui/kit';
import { ENDINGS } from '@/game/data/endings';
import { nameOfPlace } from '@/game/garrisons';
import { useGameStore, type GameState } from '@/game/store/gameStore';
import type { MarkName } from '@/lib/marks';
import { capital, counted, listed } from '@/lib/words';
import GameWindow from '../GameWindow';
import PanelGone from '../PanelGone';
import Readable from '../shared/Readable';

/** what there is to show for it all */
export function becameOf({ settlements, villagers, stats, dungeonsCleared, war }: Pick<GameState, 'settlements' | 'villagers' | 'stats' | 'war'> & { dungeonsCleared?: number }): { mark: MarkName; name: string; words: string }[] {
  const places = Object.keys(settlements).map(nameOfPlace), guards = villagers.filter(({ job }) => job === 'defender').length;
  return [
    { mark: 'sun', name: 'The war', words: `It ended on day ${(war.ending?.day ?? 0) + 1}.` },
    { mark: 'flag', name: 'Your settlements', words: places.length ? `${capital(listed(places))}.` : 'None, and nobody holds it against you.' },
    { mark: 'people', name: 'Your people', words: villagers.length ? `${counted(villagers.length, 'person', 'people')} live with you${guards ? `, and ${counted(guards, 'of them keeps', 'of them keep')} watch` : ''}.` : 'You did it all alone.' },
    { mark: 'swords', name: 'Your foes', words: `You have beaten ${counted(stats.kills, 'of them', 'of them')}.` },
    ...(dungeonsCleared ? [{ mark: 'key' as const, name: 'The Sealed Crypt', words: `You have cleared it ${counted(dungeonsCleared, 'time')}.` }] : []),
  ];
}

export default function EpilogueWindow() {
  const st = useGameStore(), { war: { ending }, readEpilogue, setPanel } = st;
  useEffect(() => { readEpilogue(); }, [readEpilogue]);
  if (!ending) return <PanelGone />;
  const { head, tale, title } = ENDINGS[ending.as];
  return (
    <GameWindow title={head}>
      <div className="lo-raid">
        <Readable name="How it ended">
          {tale.map((words) => <p key={words}>{words}</p>)}
          <p>You are now the {title}.</p>
          <Part title="What has become of the realm">
            <ul className="ui-list">{becameOf(st).map((it) => <Line key={it.name} {...it} />)}</ul>
          </Part>
          <p>The realm goes on, and so can you: with your settlements, your errands, and the outlaws, who have not heard that it is over. In time of peace your people and your settlements pay you a quarter more. From the main menu you can also begin New Game+.</p>
        </Readable>
        <Button kind="main" mark="check" onClick={() => setPanel('none')}>Play on</Button>
      </div>
    </GameWindow>
  );
}
