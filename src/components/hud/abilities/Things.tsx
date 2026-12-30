'use client';
// The shields one can wear, the floors one can lay, or the pictures one can fill: those that one has, those whose plan is still to come, and those that
// can be made, with what they cost.
import { useMemo, type ReactNode } from 'react';
import Icon from '@/components/ui/icons/Icon';
import { ask, cls, Part, Tile } from '@/components/ui/kit';
import { goodsWords } from '@/game/data/items';
import { sideQuestGiverName } from '@/game/data/npcs';
import { giverOfHall } from '@/game/data/quests/hall';
import { standingOf, theThing, type Thing } from '@/game/mosaic/makings';
import { levelsOf, lyingOn, type Laid } from '@/game/mosaic/mosaic';
import { SHIELD_IDS, type ShieldId } from '@/game/mosaic/shields';
import { useGameStore } from '@/game/store/gameStore';

const giverOfPlan = (errand: string): string => sideQuestGiverName(giverOfHall(errand));

export default function Things<T extends Thing>({ title, ids, inUse, name, gives, stands, picture, use, make, say }: {
  title: string;
  ids: readonly T[];
  inUse: T;
  name: (id: T) => string;
  gives: (id: T) => string;
  /** how far one has come with one that one has */
  stands?: (id: T) => string;
  /** `laid`: what lies on a shield that one has */
  picture: (id: T, laid: Laid | null) => ReactNode;
  use: (id: T) => void;
  make: (id: T) => void;
  say: (words: string) => void;
}) {
  const mosaic = useGameStore((s) => s.mosaic), xp = useGameStore((s) => s.xp), inventory = useGameStore((s) => s.inventory);
  const done = useGameStore((s) => s.completedSideQuests);
  const levels = useMemo(() => levelsOf(xp), [xp]);
  // (the pictures are painted anew only as something on them changes)
  const laid = useMemo(() => Object.fromEntries(SHIELD_IDS.map((id) => [id, lyingOn(mosaic, levels, id)])) as Record<ShieldId, Laid>, [mosaic, levels]);
  const standingNow = (id: T) => {
    const it = useGameStore.getState();
    return standingOf(it.mosaic, levelsOf(it.xp), it.inventory, it.completedSideQuests, id);
  };
  const pick = async (id: T) => {
    let standing = standingNow(id);
    if (standing.is === 'ready') {
      const words = `To make ${theThing(id)} takes ${goodsWords(standing.cost)}, and you have that. ${gives(id)}`;
      if (!await ask({ title: name(id), words, yes: 'Make it', no: 'Not now' })) return;
      standing = standingNow(id); // (the world goes on while one thinks, and a thief may have been at the stores)
    }
    switch (standing.is) {
      case 'has': if (id !== inUse) use(id); return;
      case 'ready': make(id); return;
      case 'later': say(`The plan of ${theThing(id)} comes to a knight of ${standing.levels} levels in all.${standing.errand ? ` ${giverOfPlan(standing.errand)} gives it sooner, for an errand.` : ''}`); return;
      case 'short': say(`To make ${theThing(id)} takes ${goodsWords(standing.cost)}. You still need ${goodsWords(standing.lacks)}.`);
    }
  };
  return (
    <Part title={title}>
      <div className="ui-tiles ab-things">
        {ids.map((id) => {
          const standing = standingOf(mosaic, levels, inventory, done, id), has = standing.is === 'has';
          return (
            <Tile key={id} on={id === inUse} onClick={() => pick(id)}>
              <span className={cls('ab-small', !has && 'later')}>{picture(id, has ? laid[id as ShieldId] ?? null : null)}</span>
              <b>{name(id)}</b>
              <small>{gives(id)}</small>
              {has && stands && <small className="ab-stands">{stands(id)}</small>}
              {!has && (
                <small className="ab-cost">
                  <Icon name={standing.is === 'later' ? 'lock' : standing.is === 'ready' ? 'hammer' : 'sack'} />
                  {standing.is === 'later' ? `At ${standing.levels} levels in all${standing.errand ? `, or from ${giverOfPlan(standing.errand)}` : ''}` : goodsWords(standing.cost)}
                </small>
              )}
            </Tile>
          );
        })}
      </div>
    </Part>
  );
}
