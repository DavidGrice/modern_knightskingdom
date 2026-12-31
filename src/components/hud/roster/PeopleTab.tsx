'use client';
// Everybody by their faces; the one that one has chosen, with what there is to know of them; and page by page what they are to
// do, what they are to learn, what they are to have and where they are to stand.
import { useState } from 'react';
import { usePortrait } from '@/components/character/VillagerPortrait';
import Icon from '@/components/ui/icons/Icon';
import { Bar, Button, Seg, Tile } from '@/components/ui/kit';
import { TAM_CONFIG, TAM_TITLE } from '@/game/data/companion';
import { villagerConfig } from '@/game/data/villagerLooks';
import { FIRST_FOLK, GOOD_LIFE, nextComer } from '@/game/newcomers';
import { useGameStore } from '@/game/store/gameStore';
import { supperWords } from '@/game/supper';
import { isBuilt, isHomeBuilding, type FigureLook, type Villager } from '@/game/types';
import type { MarkName } from '@/lib/marks';
import { percent } from '@/lib/math';
import { counted } from '@/lib/words';
import Readable from '../shared/Readable';
import Shown, { Marked } from '../shared/Shown';
import { useReading } from '../useReading';
import { contentWords, lifeWords, risesBy, TRADE_MARKS, tradeName, workOf } from './peopleWords';
import { EquipmentPage, TamsEquipment, TraitsPage, WatchPage, WorkPage } from './pages';

const TAM = 'tam';
const PAGES = { people: 'Everybody', work: 'Work', traits: 'Traits', equipment: 'Equipment', watch: 'Watch' } as const;
type PageId = keyof typeof PAGES;
const pagesOf = (one: Villager | null): PageId[] => (
  !one ? ['people', 'equipment'] : ['people', 'work', ...(one.job === 'idle' ? [] : ['traits' as const]), 'equipment', ...(one.job === 'defender' ? ['watch' as const] : [])]
);

/** somebody's face, or what they do for as long as it is not there */
function Face({ look, mark, size }: { look: FigureLook; mark: MarkName; size: string }) {
  const url = usePortrait(look);
  return url ? <img className="ro-face" src={url} alt="" draggable={false} style={{ width: size, height: size }} /> : <Icon name={mark} size={size} />;
}

export default function PeopleTab() {
  const villagers = useGameStore((s) => s.villagers), withTam = useGameStore((s) => s.companionRecruited);
  const [chosen, choose] = useState(() => villagers[0]?.id ?? TAM), [wants, setPage] = useState<PageId>('people');
  const one = villagers.find(({ id }) => id === chosen) ?? (withTam ? null : villagers[0] ?? null), pages = pagesOf(one), page = pages.includes(wants) ? wants : 'people';
  if (!villagers.length && !withTam) return <div><p>Nobody lives with you yet. Build beds or huts and make your home larger: people hear of it and come to stay.</p><Arrivals /></div>;
  return (
    <div className="game-two">
      {one ? <Person key={one.id} v={one} /> : <Tam />}
      <div className="game-side">
        <div className="ro-pages"><Seg label="What about them" options={pages.map((id) => ({ id, name: PAGES[id] }))} value={page} onPick={setPage} /></div>
        {page === 'people' ? (
          <>
            <div className="ui-tiles ro-people">
              {villagers.map((v) => (
                <Tile key={v.id} on={v.id === one?.id} onClick={() => choose(v.id)}>
                  <Face look={villagerConfig(v)} mark={TRADE_MARKS[v.job]} size="2.75rem" /><b>{v.name}</b><small>{tradeName(v.job)}</small>
                </Tile>
              ))}
              {withTam && <Tile on={!one} onClick={() => choose(TAM)}><Face look={TAM_CONFIG} mark="shield" size="2.75rem" /><b>Tam</b><small>{TAM_TITLE}</small></Tile>}
            </div>
            <Arrivals />
          </>
        ) : !one ? <TamsEquipment />
          : page === 'work' ? <WorkPage v={one} /> : page === 'traits' ? <TraitsPage v={one} /> : page === 'watch' ? <WatchPage v={one} /> : <EquipmentPage v={one} />}
      </div>
    </div>
  );
}

function Person({ v }: { v: Villager }) {
  const perks = useGameStore((s) => s.perks), gifts = useGameStore((s) => s.gifts), villagers = useGameStore((s) => s.villagers), chronicle = useGameStore((s) => s.chronicle);
  const buildings = useGameStore((s) => s.buildings), openVillagerEquip = useGameStore((s) => s.openVillagerEquip);
  const lord = { perks, gifts, villagers, chronicle, buildings };
  // (what they are about while they work is kept outside of the store)
  const about = useReading(() => workOf(v, lord, useGameStore.getState().villagerProgress[v.id]), 500);
  return (
    <Shown
      picture={<Portrait look={villagerConfig(v)} mark={TRADE_MARKS[v.job]} />} name={v.name} told={`About ${v.name}`}
      does={<Button mark="palette" onClick={() => openVillagerEquip(v.id)}>Change how they look</Button>}
    >
      {v.job === 'defender' ? <Rises xp={v.xp} what={tradeName(v.job)} /> : <p><b>{tradeName(v.job)}</b></p>}
      {[about, ...lifeWords(v, buildings), ...contentWords(v, lord)].map((words) => <p key={words}>{words}</p>)}
    </Shown>
  );
}

function Tam() {
  const xp = useGameStore((s) => s.companion.xp);
  return (
    <Shown picture={<Portrait look={TAM_CONFIG} mark="shield" />} name="Tam" told="About Tam">
      <Rises xp={xp} what={TAM_TITLE} />
      <p>He goes with you wherever you go, and fights beside you with whatever you give him to strike with.</p>
    </Shown>
  );
}

function Portrait({ look, mark }: { look: FigureLook; mark: MarkName }) {
  const url = usePortrait(look);
  return url ? <div className="shown-picture"><img className="ro-face" src={url} alt="" draggable={false} /></div> : <Marked mark={mark} />;
}

function Rises({ xp, what }: { xp?: number; what: string }) {
  const { level, have, need } = risesBy(xp);
  return (
    <div>
      <b>{what}, level {level}</b>
      <Bar of="renown" value={have / need} thin label="On the way to the next level" />
      <small>{have} of {need} on the way to level {level + 1}</small>
    </div>
  );
}

/** what has to be there for the next one to come, and what everybody's day is like */
function Arrivals() {
  const villagers = useGameStore((s) => s.villagers), all = useGameStore((s) => s.buildings), inventory = useGameStore((s) => s.inventory);
  const chronicle = useGameStore((s) => s.chronicle), buildings = all.filter((b) => isHomeBuilding(b) && isBuilt(b)), next = nextComer({ villagers, buildings: all, chronicle });
  const supper = supperWords({ villagers, buildings, inventory });
  return (
    <Readable name="Who comes next, and how everybody lives" className="ro-notes">
      <p>{next ? `The next one comes when you have ${counted(next.beds, 'bed or hut', 'beds or huts')} (you have ${next.has.beds}) and ${counted(next.buildings, 'finished building')} in all (you have ${next.has.buildings}).` : 'Your home is full: nobody else can come to live there.'}</p>
      {next && next.life !== null && <p>{`More than ${FIRST_FOLK} people live where life is good, and one more comes each day at the most. ${percent(next.life)} of what your people would like is there now, and it takes ${percent(GOOD_LIFE)}. Choose somebody to see what they would like.`}</p>}
      {villagers.length > 0 && <p>Your people work by day and sleep from 8 in the evening until 5 in the morning. The defenders keep watch as you tell them to.</p>}
      {supper && <p>{supper}</p>}
    </Readable>
  );
}
