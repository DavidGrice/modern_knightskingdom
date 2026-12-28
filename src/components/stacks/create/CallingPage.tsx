import { CLASSES, CLASS_BY_ID } from '@/game/data/classes';
import { SKILLS } from '@/game/data/ranks';
import type { SkillId } from '@/game/types';
import Icon from '../../ui/icons/Icon';
import { Card, Tile } from '../../ui/kit';
import { CALLING_SHOWN } from './callings';

const skill = (id: SkillId) => SKILLS.find((one) => one.id === id)!.name;

/** What they grew up with: all the callings at once, and what the chosen one has given them. */
export default function CallingPage({ calling, onPick }: { calling: string; onPick: (id: string) => void }) {
  const { name, desc, signature, passiveLabel, passiveDesc } = CLASS_BY_ID[calling];
  return (
    <>
      <p className="ui-note">A trade is for life. Its tools are not: everybody sets out with empty hands.</p>
      <div className="ui-tiles create-callings">
        {CLASSES.map((one) => (
          <Tile key={one.id} on={one.id === calling} onClick={() => onPick(one.id)}>
            <Icon name={CALLING_SHOWN[one.id].mark} size="2rem" />
            <b>{one.name}</b>
            <small>{one.signature ? `${skill(one.signature)} +10%` : 'No trade, no ties'}</small>
          </Tile>
        ))}
      </div>
      <Card title={name} className="create-end">
        <p>{desc}</p>
        <p><b>{passiveLabel}.</b> {passiveDesc}{signature && ` And they learn ${skill(signature).toLowerCase()} a tenth faster than anybody else.`}</p>
      </Card>
    </>
  );
}
