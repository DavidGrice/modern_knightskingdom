'use client';
// What one chooses for somebody of the roster: their trade, a trait, what they have, and as a defender their order, post, watch and
// horse.
import { useReducer } from 'react';
import { ask, Line, Part, Tile } from '@/components/ui/kit';
import { guardWields, weaponOf, wielded, type Wielded } from '@/game/crafting/allies';
import { suitOf, TAM, type Piece, type Weapon } from '@/game/crafting/pieces';
import { forThem } from '@/game/crafting/words';
import { TIER_BY_PLAN } from '@/game/data/armor';
import { hasTrait, traitsForJob, traitSlots, traitsOwnedInJob } from '@/game/data/companionTraits';
import { DEFENDER_ORDERS, setDefenderOrder } from '@/game/data/defenderOrders';
import { goodName } from '@/game/data/items';
import { KEEP_SOCKETS } from '@/game/data/keep';
import { stationsOn } from '@/game/data/stations';
import { MERCHANT_CAMP_STATION } from '@/game/data/trade';
import { JOB_BY_ID, LOADOUT_KIND, tradesFor } from '@/game/data/villagers';
import { defenderOrders, orderFor } from '@/game/defenders';
import { garrisonMost, garrisonOf, isFree, nameOfPlace } from '@/game/garrisons';
import { horses, mountOf, stabledHorses } from '@/game/riding';
import { KEEP_SITE_ID, siteById, sitePost, siteSocketName } from '@/game/sites/sites';
import { useGameStore } from '@/game/store/gameStore';
import { isBuilt, isHomeBuilding, type DefenderLoadout, type PlacedBuilding, type Villager } from '@/game/types';
import { capital, counted } from '@/lib/words';
import Readable from '../shared/Readable';
import Choices from './Choices';
import { armour, carriers, each, weapons } from './equipment';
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

/** Which sword it is, which shield, or which halberd, once there is more than one to be had. */
function Which({ who, loadout, give, shield }: { who: string; loadout?: DefenderLoadout; give: (piece: Piece) => void; shield: (piece: Piece) => void }) {
  const pieces = useGameStore((s) => s.pieces);
  if (!loadout) return null;
  const all = each(pieces, who, LOADOUT_KIND[loadout], give), shields = loadout === 'sword_shield' ? each(pieces, who, 'shield', shield) : [];
  return <>{all.length > 1 && <Choices title="Which one" all={all} />}{shields.length > 1 && <Choices title="Shield" all={shields} />}</>;
}

/** what the very things that they have do for them, if there is anything to say of it */
function Does({ who, weapon, wields }: { who: string; weapon: Weapon | null; wields: Wielded | null }) {
  const lines = forThem(weapon, wields, Object.values(suitOf(useGameStore((s) => s.pieces), who)));
  return lines.length > 0 && <section className="ro-choose" aria-label="What it does"><h3>What it does</h3>{lines.map((line) => <p key={line}>{line}</p>)}</section>;
}

export function EquipmentPage({ v }: { v: Villager }) {
  const armory = useGameStore((s) => s.armory), pieces = useGameStore((s) => s.pieces), st = useGameStore.getState(), guard = v.job === 'defender';
  const arm = (loadout: DefenderLoadout, piece?: Piece) => st.setDefenderLoadout(v.id, loadout, piece?.plan, piece?.id);
  return (
    <>
      <p className="ro-says">All of this comes out of the Armory, and goes back there when they lay it down.</p>
      {guard && <Choices title="Weapon" all={weapons(v.loadout, pieces, v.id, (loadout, piece) => (loadout ? arm(loadout, piece) : st.unequipDefenderLoadout(v.id)))} />}
      {guard && <Which who={v.id} loadout={v.loadout} give={(piece) => arm(v.loadout!, piece)} shield={({ id }) => st.changeShield(v.id, id)} />}
      <Choices title="Helmet" all={armour('helmet', pieces, v.id, (it) => (it ? st.equipVillagerGear(v.id, 'helmet', it.id) : st.unequipVillagerGear(v.id, 'helmet')))} />
      <Choices title="Chestplate" all={armour('chestplate', pieces, v.id, (it) => (it ? st.equipVillagerChestplate(v.id, TIER_BY_PLAN[it.plan], it.id) : st.unequipVillagerChestplate(v.id)))} />
      <Does who={v.id} weapon={guard ? weaponOf(pieces, v.id, v.loadout) : null} wields={guard ? guardWields(pieces, v) : null} />
      <Choices title="To carry with" all={carriers(v.gear, armory, (tier) => (tier ? st.equipVillagerCarrier(v.id, tier) : st.unequipVillagerCarrier(v.id)))} />
    </>
  );
}

export function TamsEquipment() {
  const pieces = useGameStore((s) => s.pieces), { loadout } = useGameStore((s) => s.companion), st = useGameStore.getState(), weapon = weaponOf(pieces, TAM, loadout);
  const arm = (it: DefenderLoadout, piece?: Piece) => { if (it !== 'bow') st.setCompanionLoadout(it, piece?.plan, piece?.id); };
  return (
    <>
      <p className="ro-says">All of this comes out of the Armory, and goes back there when he lays it down. He does not shoot.</p>
      <Choices title="Weapon" all={weapons(loadout, pieces, TAM, (it, piece) => (it ? arm(it, piece) : st.unequipCompanionLoadout()), true)} />
      <Which who={TAM} loadout={loadout} give={(piece) => arm(loadout!, piece)} shield={({ id }) => st.changeShield(TAM, id)} />
      <Choices title="Helmet" all={armour('helmet', pieces, TAM, (it) => (it ? st.equipCompanionHelmet(it.id) : st.unequipCompanionHelmet()))} />
      <Choices title="Chestplate" all={armour('chestplate', pieces, TAM, (it) => (it ? st.equipCompanionChestplate(TIER_BY_PLAN[it.plan], it.id) : st.unequipCompanionChestplate()))} />
      <Does who={TAM} weapon={weapon} wields={weapon && wielded(weapon)} />
    </>
  );
}

/** the posts up on what the player has built, by the names they are chosen by */
function postsUp(manned: readonly PlacedBuilding[]): { id: string; name: string }[] {
  const towers = manned.filter(({ type }) => type === 'tower'), gates = manned.filter(({ type }) => type === 'lion_gate');
  return [
    ...towers.map(({ id }, i) => ({ id, name: `Watch tower ${i + 1}` })),
    ...gates.flatMap((gate, i) => stationsOn(gate).map(({ id, side }) => ({ id, name: `Lion gate${gates.length > 1 ? ` ${i + 1}` : ''}, ${side < 0 ? 'left' : 'right'} tower` }))),
  ];
}

export function WatchPage({ v }: { v: Villager }) {
  // (whom each order is for, and who rides what, are kept outside of the store)
  const [, again] = useReducer((n: number) => n + 1, 0);
  const { stationDefender, setDefenderShift, setDefenderMount, postGuard } = useGameStore.getState();
  const settlements = useGameStore((s) => s.settlements), villagers = useGameStore((s) => s.villagers);
  const manned = useGameStore((s) => s.buildings).filter((b) => stationsOn(b).length && isBuilt(b) && isHomeBuilding(b)), keep = useGameStore((s) => s.keep);
  const castle = siteById({ keep, sites: [] }, KEEP_SITE_ID), walls = castle ? KEEP_SOCKETS.filter(({ id }) => sitePost(castle, id)) : [];
  const post = (id: string | null, name: string, mark: 'keep' | 'coin' | 'eye' | 'gate') => ({ id: id ?? 'home', name, mark, on: !v.garrison && (v.stationId ?? null) === id, pick: () => { if (v.garrison) postGuard(v.id, null); if (id || !v.garrison) stationDefender(v.id, id); } });
  const settlement = (world: string) => {
    const many = garrisonOf(villagers, world).length, most = garrisonMost(world, settlements[world]), isSafe = isFree(settlements[world]), on = v.garrison === world;
    return { id: world, name: capital(nameOfPlace(world)), mark: 'flag' as const, on, not: !isSafe || many >= most, words: !isSafe ? 'Raiders are there' : `${many} of ${most} guards`, pick: () => postGuard(v.id, world) };
  };
  const own = defenderOrders.overrides[v.id], usual = DEFENDER_ORDERS.find(({ id }) => id === defenderOrders.order)!, shift = v.shift ?? 'night';
  const ride = (horse: string | null) => { setDefenderMount(v.id, horse); again(); };
  return (
    <>
      <Choices title="Order" all={DEFENDER_ORDERS.filter(({ id }) => id !== 'rally' || defenderOrders.rally).map(({ id, label, mark, desc }) => ({ id, name: label, mark, words: desc, on: orderFor(v.id) === id, pick: () => { setDefenderOrder(v.id, id); again(); } }))}>
        <p>{own ? 'They have an order of their own, whatever you tell the others.' : `They do as all the defenders are told: ${usual.label}.`}</p>
      </Choices>
      <Choices
        title="Post" all={[post(null, 'Round the homestead', 'keep'), post(MERCHANT_CAMP_STATION, "The merchant's camp", 'coin'), ...postsUp(manned).map(({ id, name }) => post(id, name, 'eye')), ...walls.map(({ id }) => post(`keep:${id}`, siteSocketName(castle!, id)!, 'gate')), ...Object.keys(settlements).map(settlement)]}
      >
        {v.garrison ? <p>They keep watch at {nameOfPlace(v.garrison)}. Their order, their hours and their horse wait for them at home.</p> : !manned.length && !walls.length ? <p>Build a Watch Tower, or raise a piece of your castle&apos;s walls, and a defender can stand on it.</p> : v.loadout === 'bow' && <p>On a tower whoever shoots is well covered.</p>}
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
