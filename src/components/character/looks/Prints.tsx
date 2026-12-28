import Icon from '../../ui/icons/Icon';
import { cls, Tile } from '../../ui/kit';

interface Print {
  id: string;
  label: string;
  thumb: string;
  /** how it is earned, for one that is not theirs yet */
  toEarn?: string;
}

/** Prints to pick from, each on what it is printed on: a face on a head, a crest on a body. What has yet to be earned is there
 *  to be seen, and how. */
export default function Prints({ on, prints, value, onPick }: {
  on: 'head' | 'body';
  prints: readonly Print[];
  value: string;
  onPick: (id: string) => void;
}) {
  return (
    <div className="ui-tiles prints">
      {prints.map(({ id, label, thumb, toEarn }) => (
        <Tile key={id} on={id === value} disabled={!!toEarn} onClick={() => onPick(id)}>
          <span className={cls('print', on)}><img src={thumb} alt="" draggable={false} /></span>
          <b>{toEarn && <Icon name="lock" />} {label}</b>
          {toEarn && <small>{toEarn}</small>}
        </Tile>
      ))}
    </div>
  );
}
