import { CLASS_BY_ID } from '@/game/data/classes';
import { DIFFICULTIES } from '@/game/difficulty';
import type { DifficultyId } from '@/game/types';
import Icon from '../../ui/icons/Icon';
import type { MarkName } from '../../ui/icons/marks';
import { Card, Tile } from '../../ui/kit';

const MARKS: Record<DifficultyId, MarkName> = { normal: 'shield', hard: 'swords', grueling: 'skull' };

/** How hard a journey it will be, and who sets out on it with what. */
export default function JourneyPage({ name, calling, again, difficulty, onPick }: {
  name: string;
  calling: string;
  /** a new game that begins with what one has learned in the last one */
  again: boolean;
  difficulty: DifficultyId;
  onPick: (id: DifficultyId) => void;
}) {
  return (
    <>
      <p className="ui-note">How hard the realm fights back. It is chosen once, for the whole of this journey.</p>
      <div className="ui-tiles create-journeys">
        {DIFFICULTIES.map(({ id, label, blurb }) => (
          <Tile key={id} on={id === difficulty} onClick={() => onPick(id)}>
            <Icon name={MARKS[id]} size="2.5rem" />
            <b>{label}</b>
            <small>{blurb}</small>
          </Tile>
        ))}
      </div>
      <Card title={name} className="create-end">
        <p>
          {CLASS_BY_ID[calling].name} by calling, with empty hands and a meadow to build on.
          {again && ' All they have learned comes with them, their skills and their talents. The realm itself begins anew.'}
        </p>
      </Card>
    </>
  );
}
