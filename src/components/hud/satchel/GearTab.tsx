'use client';
// What the player has in hand and wears: they themselves, to be turned round, and beside them their weapons, of which a press
// takes one in hand, what keeps blows off them, and where they stand between the two houses.
import { useReducer } from 'react';
import Icon from '@/components/ui/icons/Icon';
import { Button, Line, Part, Tile } from '@/components/ui/kit';
import { useControlNames, useDevice } from '@/components/ui/useControlNames';
import { armorReduction, MOST_REDUCTION, ownsMeleeSlot, ownsWeapon, readyWeapon, weaponInHand } from '@/game/combat';
import { ARMOUR, type ArmourKind } from '@/game/crafting/designs';
import { inHand, SATCHEL } from '@/game/crafting/pieces';
import { describe, edgeOf, nameOf } from '@/game/crafting/words';
import { ITEMS } from '@/game/data/items';
import { RUNES } from '@/game/data/melee';
import { PERKS } from '@/game/data/perks';
import { RECIPES } from '@/game/data/recipes';
import { WEAPON_SLOTS, WEAPON_WAYS, type WeaponSlot } from '@/game/data/weapons';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import type { ItemId } from '@/game/types';
import { percent } from '@/lib/math';
import { aName, capital } from '@/lib/words';
import Allegiance from '../shared/Allegiance';
import Turnable from '../shared/Turnable';
import { useReading } from '../useReading';

const NAMES: Readonly<Record<ArmourKind, string>> = { shield: 'Shield', helmet: 'Helm', chestplate: 'Chestplate' };

/** where one of them is made: "Make one at a forge." */
const madeAt = (item: ItemId) => `Make one at ${aName(RECIPES.find(({ output }) => output === item)!.station)}.`;

export default function GearTab() {
  const look = useGameStore((s) => s.character), stock = useGameStore((s) => s.inventory), pieces = useGameStore((s) => s.pieces), perks = useGameStore((s) => s.perks);
  const setPanel = useGameStore((s) => s.setPanel), named = useControlNames(), device = useDevice(), byTaps = useAppStore((s) => s.settings.touchLayout === 'tap') && device === 'touch';
  const active = useReading(weaponInHand), [, lookAgain] = useReducer((n: number) => n + 1, 0);
  if (!look) return null;
  const has = (item: ItemId) => (stock[item] ?? 0) > 0;
  const own = inHand(pieces, active), fists = active === 'sword' && !ownsMeleeSlot('sword', stock), rune = RUNES[active];
  const shield = active === 'longbow' ? null : inHand(pieces, 'shield'), worn = armorReduction(pieces), all = armorReduction(pieces, perks);
  const take = (slot: WeaponSlot) => { readyWeapon(slot); lookAgain(); };
  return (
    <div className="game-two">
      <Turnable label="Turn yourself round" knight={{ look, weapon: fists ? 'fists' : active, design: own, shield: !!shield, shieldMetal: shield?.metal, helmet: inHand(pieces, 'helmet'), plate: inHand(pieces, 'chestplate') }}>
        <p role="status"><b>{fists ? 'Bare fists' : own ? nameOf(own) : ITEMS[active].name}</b><small>{fists ? madeAt('sword').replace('one', 'a sword') : `${byTaps && active === 'longbow' ? 'Tap a foe to shoot at him' : named(WEAPON_WAYS[active])}.`}</small></p>
      </Turnable>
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
            {ARMOUR.flatMap((kind) => {
              const on = inHand(pieces, kind);
              if (!on) return <Line key={kind} mark="lock" name={NAMES[kind]} words={madeAt(kind)} much={false} />;
              // (of those that are made alike only one is named)
              const others = new Set(pieces.filter((piece) => piece.kind === kind && piece.at === SATCHEL).map(nameOf));
              others.delete(nameOf(on));
              return [
                <Line
                  key={kind} mark={ITEMS[kind].mark} name={nameOf(on)} much={kind === 'shield' ? 'Carried' : 'Worn'}
                  words={[kind === 'shield' && named('Hold {block} to hold it up.'), ...describe(on).does].filter(Boolean).join(' ')}
                />,
                ...[...others].map((name) => <Line key={name} mark={ITEMS[kind].mark} name={name} much="Put by" words={`You ${kind === 'shield' ? 'carry' : 'wear'} another one. Among your goods you can change them.`} />),
              ];
            })}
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
