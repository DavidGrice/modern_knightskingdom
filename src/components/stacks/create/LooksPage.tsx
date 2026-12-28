import { crestLocked, crestLockHint } from '@/game/data/crestUnlocks';
import type { CharacterConfig } from '@/game/types';
import Prints from '../../character/looks/Prints';
import { Field, Part, Seg } from '../../ui/kit';
import { asGender, crestsOf, facesOf, genderOf } from './looks';

const GENDERS = [{ id: 'male', name: 'Male' }, { id: 'female', name: 'Female' }] as const;

/** What they are called, their face, and the crest on their chest. */
export default function LooksPage({ knight, nameless, onChange, onDone }: {
  knight: CharacterConfig;
  /** what they are called as long as they have no name */
  nameless: string;
  onChange: (change: Partial<CharacterConfig>) => void;
  /** the name is written */
  onDone: () => void;
}) {
  const gender = genderOf(knight);
  return (
    <>
      <div className="create-who">
        <Field
          label="Name" value={knight.name} placeholder={nameless} maxLength={24} autoComplete="off" spellCheck={false}
          onChange={(e) => onChange({ name: e.target.value })}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) onDone(); }}
        />
        <Seg label="Male or female" options={GENDERS} value={gender} onPick={(to) => onChange(asGender(to))} />
      </div>
      <Part title="Face">
        <Prints on="head" prints={facesOf(gender)} value={knight.headDonor} onPick={(headDonor) => onChange({ headDonor })} />
      </Part>
      <Part title="Crest">
        <Prints
          on="body"
          prints={crestsOf(gender).map((crest) => ({ ...crest, toEarn: crestLocked(crest.id) ? crestLockHint(crest.id) : undefined }))}
          value={knight.bodyDonor}
          onPick={(bodyDonor) => onChange({ bodyDonor })}
        />
      </Part>
      <p className="ui-note create-end">None of this gives anybody rank: that is earned in the realm.</p>
    </>
  );
}
