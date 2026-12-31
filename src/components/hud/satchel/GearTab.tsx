'use client';
// What the player has in hand and wears: they themselves, to be turned round, and beside them their weapons, of which a press
// takes one in hand, what keeps blows off them, and where they stand between the two houses.
import { useReducer, useRef } from 'react';
import { PRESS, useTurning } from '@/components/character/useTurning';
import Icon from '@/components/ui/icons/Icon';
import { Button, Line, Part, Tile } from '@/components/ui/kit';
import { useControlNames } from '@/components/ui/useControlNames';
import { armorReduction, MOST_REDUCTION, ownsMeleeSlot, ownsWeapon, readyWeapon, weaponInHand } from '@/game/combat';
import { inHand } from '@/game/crafting/pieces';
import { describe, edgeOf, nameOf } from '@/game/crafting/words';
import { bestChestplateOwned, CHESTPLATES, HELMET_REDUCTION } from '@/game/data/armor';
import { ITEMS } from '@/game/data/items';
import { RUNES } from '@/game/data/melee';
import { PERKS } from '@/game/data/perks';
import { RECIPES } from '@/game/data/recipes';
import { WEAPON_SLOTS, WEAPON_WAYS, type WeaponSlot } from '@/game/data/weapons';
import { useGameStore } from '@/game/store/gameStore';
import type { ItemId } from '@/game/types';
import { percent } from '@/lib/math';
import { aName, capital } from '@/lib/words';
import Allegiance from '../shared/Allegiance';
import { useReading } from '../useReading';
import Figure, { type Stand } from './Figure';

/** where one of them is made: "Make one at a forge." */
const madeAt = (item: ItemId) => `Make one at ${aName(RECIPES.find(({ output }) => output === item)!.station)}.`;

export default function GearTab() {
  const look = useGameStore((s) => s.character), stock = useGameStore((s) => s.inventory), pieces = useGameStore((s) => s.pieces), perks = useGameStore((s) => s.perks);
  const setPanel = useGameStore((s) => s.setPanel), named = useControlNames();
  const active = useReading(weaponInHand), [, lookAgain] = useReducer((n: number) => n + 1, 0);
  const stand = useRef<Stand>({ turn: 0 }), { slider, turnBy } = useTurning(stand.current, 'Turn yourself round');
  if (!look) return null;
  const has = (item: ItemId) => (stock[item] ?? 0) > 0;
  const own = inHand(pieces, active), fists = active === 'sword' && !ownsMeleeSlot('sword', stock), plate = bestChestplateOwned(stock), rune = RUNES[active];
  const worn = armorReduction(stock), all = armorReduction(stock, perks);
  const take = (slot: WeaponSlot) => { readyWeapon(slot); lookAgain(); };
  return (
    <div className="game-two">
      <div className="sa-knight">
        <div className="sa-turn" {...slider}>
          <Figure stand={stand} knight={{ look, weapon: fists ? 'fists' : active, design: own, shield: has('shield') && active !== 'longbow', helmet: has('helmet'), plate: plate?.id ?? null }} />
        </div>
        <div className="sa-holds">
          <Button mark="turn" className="left" aria-label="Turn to the left" onClick={() => turnBy(-PRESS)} />
          <p role="status"><b>{fists ? 'Bare fists' : own ? nameOf(own) : ITEMS[active].name}</b><small>{fists ? madeAt('sword').replace('one', 'a sword') : `${named(WEAPON_WAYS[active])}.`}</small></p>
          <Button mark="turn" aria-label="Turn to the right" onClick={() => turnBy(PRESS)} />
        </div>
      </div>
      <div className="game-side">
        <Part title="Weapons">
          <div className="ui-tiles sa-weapons">
            {WEAPON_SLOTS.map((slot) => {
              const mine = inHand(pieces, slot), none = slot === 'sword' && !ownsMeleeSlot('sword', stock), there = ownsWeapon(slot, stock);
              return (
                <Tile key={slot} on={slot === active} disabled={!there} onClick={() => take(slot)}>
                  <Icon name={none ? 'hand' : there ? ITEMS[slot].mark : 'lock'} size="1.75rem" />
                  <b>{none ? 'Bare fists' : mine ? nameOf(mine) : ITEMS[slot].name}</b>
                  <small>{!there ? madeAt(slot) : slot === active ? 'In hand' : (mine && capital(edgeOf(mine) ?? '')) || 'Take it in hand'}</small>
                </Tile>
              );
            })}
          </div>
          {own && <ul className="sa-does">{describe(own, { condition: own.condition, rune: !!rune && has(rune) }).does.map((words) => <li key={words}>{words}</li>)}</ul>}
        </Part>
        <Part title="Armor">
          <p>
            {worn > 0 ? `What you wear takes ${percent(worn)} off every blow.` : 'You wear nothing yet that would soften a blow.'}
            {all > worn && ` Your perk ${PERKS.find(({ id }) => id === 'ironclad')!.name} takes ${percent(all - worn)} more.`}
            {all >= MOST_REDUCTION && ` More than ${percent(MOST_REDUCTION)} in all it can never be.`}
          </p>
          <ul className="ui-list">
            <Line mark={has('shield') ? 'shield' : 'lock'} name="Shield" words={has('shield') ? named('Hold {block}, and it takes most of a blow.') : madeAt('shield')} much={has('shield') && 'Carried'} />
            <Line mark={has('helmet') ? 'helm' : 'lock'} name="Helm" words={has('helmet') ? `${percent(HELMET_REDUCTION)} less harm from every blow.` : madeAt('helmet')} much={has('helmet') && 'Worn'} />
            {CHESTPLATES.map(({ id, item, label, reduction }) => (
              <Line
                key={id} mark={has(item) ? 'plate' : 'lock'} name={label} much={has(item) && (id === plate?.id ? 'Worn' : 'Put by')}
                words={!has(item) ? madeAt(item) : id === plate?.id ? `${percent(reduction)} less harm from every blow.` : 'You wear the better one.'}
              />
            ))}
          </ul>
        </Part>
        <Part title="Between the two houses"><Allegiance /></Part>
        <div className="sa-others">
          <Button mark="palette" onClick={() => setPanel('appearance')}>Change how you look</Button>
          <Button mark="book" onClick={() => setPanel('bestiary')}>Collection book</Button>
        </div>
      </div>
    </div>
  );
}
