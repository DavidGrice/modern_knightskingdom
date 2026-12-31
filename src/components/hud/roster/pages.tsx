'use client';
// What one chooses for somebody of the roster: their trade, a trait, what they have, and as a defender their order, post, watch and
// horse.
import { useReducer } from 'react';
import { ask, Line, Part, Tile } from '@/components/ui/kit';
import { chestplateTierOf } from '@/game/data/armor';
import { hasTrait, traitsForJob, traitSlots, traitsOwnedInJob } from '@/game/data/companionTraits';
import { DEFENDER_ORDERS, setDefenderOrder } from '@/game/data/defenderOrders';
import { goodName } from '@/game/data/items';
import { KEEP_SOCKETS } from '@/game/data/keep';
import { MERCHANT_CAMP_STATION } from '@/game/data/trade';
import { JOB_BY_ID, tradesFor } from '@/game/data/villagers';
import { defenderOrders, orderFor } from '@/game/defenders';
import { horses, mountOf, stabledHorses } from '@/game/riding';
import { KEEP_SITE_ID, siteById, sitePost } from '@/game/sites/sites';
import { useGameStore } from '@/game/store/gameStore';
import { isBuilt, isHomeBuilding, type DefenderLoadout, type Villager } from '@/game/types';
import { capital, counted } from '@/lib/words';
import Readable from '../shared/Readable';
import Choices from './Choices';
import { carriers, helmets, makes, plates, weapons } from './equipment';
import { natureOf, TRADE_MARKS, tradeName } from './peopleWords';

export function WorkPage({ v }: { v: Villager }) {
  const assignJob = useGameStore((s) => s.assignJob);
  const does = (job: Villager['job']) => (job === 'idle' ? 'Does as they like' : job === 'defender' ? 'Fights whoever comes' : job === 'builder' ? 'Raises your buildings' : `Brings home ${goodName(JOB_BY_ID[job].produces, 2)}`);
  return (
    <>
      <Choices title="Trade" all={tradesFor(v).map((job) => ({ id: job, name: tradeName(job), mark: TRADE_MARKS[job], words: does(job), on: v.job === job, pick: () => assignJob(v.id, job) }))} />
      <Part title="What they were born with">
        <Readable name="What they were born with"><ul className="ui-list">{natureOf(v).map(({ id, name, words, much }) => <Line key={id} name={name} words={`Much of it: ${words}.`} much={`${much} of 10`} share={much / 10} />)}</ul></Readable>
      </Part>
    </>
  );
}

export function TraitsPage({ v }: { v: Villager }) {
  const chooseTrait = useGameStore((s) => s.chooseTrait), pool = traitsForJob(v.job), slots = Math.min(traitSlots(v), pool.length), owned = traitsOwnedInJob(v);
  const learn = async (id: string, name: string, words: string) => {
    if (await ask({ title: name, words: `${v.name} learns it for good: ${words}. It cannot be taken back.`, yes: 'Teach it', no: 'Not this one' })) chooseTrait(v.id, id);
  };
  return (
    <section className="ro-choose" aria-label="Traits">
      <h3>Traits</h3>
      <p>
        {owned < slots ? `${v.name} can learn ${counted(slots - owned, 'more trait')} now.` : `${v.name} has learned ${owned} of ${pool.length}.`}
        {slots < pool.length && ` There is one more to choose at level ${(slots + 1) * 2} as a ${tradeName(v.job).toLowerCase()}.`}
      </p>
      <div className="ui-tiles">
        {pool.map(({ id, name, desc }) => {
          const has = hasTrait(v, id);
          return <Tile key={id} on={has} disabled={!has && owned >= slots} onClick={() => { if (!has) void learn(id, name, desc); }}><b>{name}</b><small>{capital(desc)}</small>{has && <small>Learned</small>}</Tile>;
        })}
      </div>
    </section>
  );
}

export function EquipmentPage({ v }: { v: Villager }) {
  const armory = useGameStore((s) => s.armory), st = useGameStore.getState(), guard = v.job === 'defender', made = guard ? makes(v.loadout, v.loadoutTier, armory, (tier) => st.setDefenderLoadout(v.id, v.loadout!, tier)) : [];
  return (
    <>
      <p className="ro-says">All of this comes out of the Armory, and goes back there when they lay it down.</p>
      {guard && <Choices title="Weapon" all={weapons(v.loadout, armory, (loadout) => (loadout ? st.setDefenderLoadout(v.id, loadout) : st.unequipDefenderLoadout(v.id)))} />}
      {made.length > 0 && <Choices title="How it is made" all={made} />}
      <Choices title="To carry with" all={carriers(v.gear, armory, (tier) => (tier ? st.equipVillagerCarrier(v.id, tier) : st.unequipVillagerCarrier(v.id)))} />
      <Choices title="Helmet" all={helmets(v.gear, armory, (on) => (on ? st.equipVillagerGear(v.id, 'helmet') : st.unequipVillagerGear(v.id, 'helmet')))} />
      <Choices title="Chestplate" all={plates(v.gear, armory, (tier) => (tier ? st.equipVillagerChestplate(v.id, tier) : chestplateTierOf(v.gear) && st.unequipVillagerChestplate(v.id)))} />
    </>
  );
}

export function TamsEquipment() {
  const armory = useGameStore((s) => s.armory), { gear, loadout } = useGameStore((s) => s.companion), st = useGameStore.getState();
  return (
    <>
      <p className="ro-says">All of this comes out of the Armory, and goes back there when he lays it down. He does not shoot.</p>
      <Choices title="Weapon" all={weapons(loadout, armory, (it) => (it ? st.setCompanionLoadout(it as Exclude<DefenderLoadout, 'bow'>) : st.unequipCompanionLoadout()), true)} />
      <Choices title="Helmet" all={helmets(gear, armory, (on) => (on ? st.equipCompanionHelmet() : st.unequipCompanionHelmet()))} />
      <Choices title="Chestplate" all={plates(gear, armory, (tier) => (tier ? st.equipCompanionChestplate(tier) : st.unequipCompanionChestplate()))} />
    </>
  );
}

export function WatchPage({ v }: { v: Villager }) {
  // (whom each order is for, and who rides what, are kept outside of the store)
  const [, again] = useReducer((n: number) => n + 1, 0);
  const { stationDefender, setDefenderShift, setDefenderMount } = useGameStore.getState();
  const towers = useGameStore((s) => s.buildings).filter((b) => b.type === 'tower' && isBuilt(b) && isHomeBuilding(b)), keep = useGameStore((s) => s.keep);
  const castle = siteById({ keep, sites: [] }, KEEP_SITE_ID), walls = castle ? KEEP_SOCKETS.filter(({ id }) => sitePost(castle, id)) : [];
  const post = (id: string | null, name: string, mark: 'keep' | 'coin' | 'eye' | 'gate') => ({ id: id ?? 'home', name, mark, on: (v.stationId ?? null) === id, pick: () => stationDefender(v.id, id) });
  const own = defenderOrders.overrides[v.id], usual = DEFENDER_ORDERS.find(({ id }) => id === defenderOrders.order)!, shift = v.shift ?? 'night';
  const ride = (horse: string | null) => { setDefenderMount(v.id, horse); again(); };
  return (
    <>
      <Choices title="Order" all={DEFENDER_ORDERS.filter(({ id }) => id !== 'rally' || defenderOrders.rally).map(({ id, label, mark, desc }) => ({ id, name: label, mark, words: desc, on: orderFor(v.id) === id, pick: () => { setDefenderOrder(v.id, id); again(); } }))}>
        <p>{own ? 'They have an order of their own, whatever you tell the others.' : `They do as all the defenders are told: ${usual.label}.`}</p>
      </Choices>
      <Choices
        title="Post" all={[post(null, 'Round the homestead', 'keep'), post(MERCHANT_CAMP_STATION, "The merchant's camp", 'coin'), ...towers.map(({ id }, i) => post(id, `Watch tower ${i + 1}`, 'eye')), ...walls.map(({ id, name }) => post(`keep:${id}`, name, 'gate'))]}
      >
        {!towers.length && !walls.length ? <p>Build a Watch Tower, or raise a piece of your castle&apos;s walls, and a defender can stand on it.</p> : v.loadout === 'bow' && <p>On a tower whoever shoots is well covered.</p>}
      </Choices>
      <Choices
        title="Watch" all={[
          { id: 'night', name: 'By night', mark: 'moon', words: 'Rests by day', on: shift === 'night', pick: () => setDefenderShift(v.id, 'night') },
          { id: 'day', name: 'By day', mark: 'sun', words: 'Rests after dark', on: shift === 'day', pick: () => setDefenderShift(v.id, 'day') },
        ]}
      />
      <Choices
        title="Horse" all={[
          { id: 'none', name: 'On foot', mark: 'boot', on: !mountOf(v.id), pick: () => ride(null) },
          ...stabledHorses.ids.map((id, i) => {
            const taken = Object.entries(stabledHorses.assigned).some(([who, horse]) => horse === id && who !== v.id), yours = !!horses[id]?.mounted, on = mountOf(v.id) === id;
            return { id, name: `Horse ${i + 1}`, mark: 'horse' as const, on, not: taken || yours, words: on ? 'Theirs' : taken ? 'Another defender rides it' : yours ? 'You are riding it' : 'In the stable', pick: () => ride(id) };
          }),
        ]}
      >
        {!stabledHorses.ids.length && <p>Catch a horse and lead it into a Stable, and a defender can ride it: so they get round much more of your land.</p>}
      </Choices>
    </>
  );
}
