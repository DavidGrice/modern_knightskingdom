'use client';
// The collection book: every kind of foe there is, and what the player knows of each. A page is filled by looking at a foe and marking
// it, not by beating it; one that is empty still has its place, so that one sees how much is left. And the captains of the outlaws.
import { useState } from 'react';
import Icon from '@/components/ui/icons/Icon';
import { Part, Tile } from '@/components/ui/kit';
import { useControlNames } from '@/components/ui/useControlNames';
import { captainPages } from '@/game/captainWords';
import { ATTACK_CD, ATTACK_DMG, KIND_LABEL, LOOT_TABLES, maxHpOf, type EnemyKind } from '@/game/combat';
import { BESTIARY_LORE } from '@/game/data/bestiary';
import { goesByName } from '@/game/data/enemies';
import { goodName, ITEMS } from '@/game/data/items';
import { useGameStore } from '@/game/store/gameStore';
import type { ItemId } from '@/game/types';
import type { MarkName } from '@/lib/marks';
import { counted, listed } from '@/lib/words';
import GameWindow from '../GameWindow';
import Shown, { Marked } from '../shared/Shown';

/** each that has a page (Princess Storm is fought in a duel, and has none), with its mark */
const FOES = {
  skeleton: 'skull', bandit: 'axe', royal: 'shield', gilbert: 'eye', captain: 'helm', mountedRaider: 'horse', caster: 'flame', shieldedElite: 'shield', siegeCrew: 'hammer', cedric: 'bull',
} as const satisfies Partial<Record<EnemyKind, MarkName>>;
type Foe = keyof typeof FOES;
const KINDS = Object.keys(FOES) as Foe[];

const carries = (kind: Foe): string => listed([...new Set((LOOT_TABLES[kind] ?? []).map(({ item }) => (item in ITEMS ? goodName(item as ItemId, 2) : item)))]);

export default function BookWindow() {
  const known = useGameStore((s) => s.bestiary), captains = captainPages(useGameStore((s) => s.hideouts)), recorded = KINDS.filter((kind) => known.includes(kind)).length;
  const [looksAt, setLooksAt] = useState<string>(() => KINDS.find((kind) => known.includes(kind)) ?? KINDS[0]), captain = captains.find(({ id }) => id === looksAt), foe = captain ? null : KINDS.find((kind) => kind === looksAt) ?? KINDS[0];
  return (
    <GameWindow title="Collection book" className="game-still">
      <div className="game-two">
        {captain ? (
          <Shown key={captain.id} picture={<Marked mark={captain.fights ? 'helm' : 'lock'} />} name={captain.called} told="What you know of them">
            <p>{captain.leads}</p>{captain.fights && <p>{captain.fights}</p>}<p>{captain.now}</p>
          </Shown>
        ) : <Page key={foe} foe={foe!} known={known.includes(foe!)} />}
        <div className="game-side">
          <Part title={`Foes: you know ${recorded} of ${KINDS.length}`}>
            <div className="ui-tiles lo-all">
              {KINDS.map((kind) => (
                <Tile key={kind} on={!captain && kind === foe} onClick={() => setLooksAt(kind)}><Icon name={known.includes(kind) ? FOES[kind] : 'lock'} size="1.75rem" /><small>{known.includes(kind) ? KIND_LABEL[kind] : 'Not known yet'}</small></Tile>
              ))}
            </div>
          </Part>
          {!!captains.length && (
            <Part title="Captains of the outlaws">
              <div className="ui-tiles lo-all">
                {captains.map(({ id, called, fights }) => <Tile key={id} on={id === captain?.id} onClick={() => setLooksAt(id)}><Icon name={fights ? 'helm' : 'lock'} size="1.75rem" /><small>{called}</small></Tile>)}
              </div>
            </Part>
          )}
        </div>
      </div>
    </GameWindow>
  );
}

function Page({ foe, known }: { foe: Foe; known: boolean }) {
  const felled = useGameStore((s) => s.stats.killsByKind[foe] ?? 0), named = useControlNames(), { about, strength, weakness } = BESTIARY_LORE[foe];
  const beaten = goesByName(foe) ? `You have ${felled ? '' : 'not '}beaten ${KIND_LABEL[foe]}${felled ? ` ${counted(felled, 'time')}` : ' yet'}.` : felled ? `You have beaten ${felled} of them.` : 'You have not beaten one yet.';
  if (!known) return <Shown picture={<Marked mark="lock" />} name="Not known yet" told="How you get to know them"><p>{named('Look at a foe out in the world and press {scan}. Then you know them, and this page is filled. To beat one is not enough.')}</p></Shown>;
  return (
    <Shown picture={<Marked mark={FOES[foe]} />} name={KIND_LABEL[foe]} told="What you know of them">
      <p>{about}</p>
      <p>They have {maxHpOf(foe)} vigour. A blow of theirs does {ATTACK_DMG[foe]} harm, and there is one every {counted(ATTACK_CD[foe], 'second')} at the most.</p>
      {strength && <p><b>Beware:</b> {strength}</p>}
      {weakness && <p><b>What helps:</b> {weakness}</p>}
      {carries(foe) && <p><b>They may carry:</b> {carries(foe)}.</p>}
      <p>{beaten}</p>
    </Shown>
  );
}
