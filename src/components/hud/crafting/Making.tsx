'use client';
// What can be made at one station, or with bare hands: the one that one looks at, with what it takes and the button to make it,
// and beside it all there is, to be searched. At a workbench also what has become blunt or worn, to be mended there.
import { useState, type ReactNode } from 'react';
import Icon from '@/components/ui/icons/Icon';
import { Button, Field, Part, Setting, Steps, Switch, Tile } from '@/components/ui/kit';
import { standard } from '@/game/crafting/designs';
import { describe } from '@/game/crafting/words';
import { DYE_ROWS } from '@/game/data/dyes';
import { shelfOf, usesOf } from '@/game/data/goodsUses';
import { amountOf, goodName, goodsWords, ITEMS } from '@/game/data/items';
import { RUNES } from '@/game/data/melee';
import { RECIPES, repairCostFor, STATION_LABELS, UNLOCK_HINTS } from '@/game/data/recipes';
import { wornItems } from '@/game/data/wear';
import { isWeapon } from '@/game/data/weapons';
import { hasMill, yieldOf } from '@/game/mill';
import { missingText, timesOver } from '@/game/repair';
import { useGameStore } from '@/game/store/gameStore';
import type { ItemId, Recipe } from '@/game/types';
import { aName } from '@/lib/words';
import Shown, { GoodPicture } from '../shared/Shown';

type Station = Recipe['station'];
const isHere = (station: Station, near: readonly string[]) => station === 'hand' || near.includes(station);
const at = (station: Station) => aName(STATION_LABELS[station].toLowerCase());

/** what one makes once, for good; and what is used up, so that one may well want many of it at a time */
const isOnce = (item: ItemId) => Object.values(RUNES).includes(item) || DYE_ROWS.some((row) => row.item === item);
const isUsedUp = (item: ItemId) => ['food', 'stuff'].includes(shelfOf(item)) || item === 'bolt' || item === 'arrow';

/** What stands in the way of making it: that it has not been learned, that one has it for good, or how often there is enough for
 *  it. */
function useMakes() {
  const stock = useGameStore((s) => s.inventory), unlocks = useGameStore((s) => s.unlocks), dyes = useGameStore((s) => s.dyes);
  return ({ output, cost, requiresUnlock }: Recipe) => ({
    locked: !!requiresUnlock && !unlocks.includes(requiresUnlock),
    // (a second enchantment would do nothing, nor a dye whose colors are open already)
    done: isOnce(output) && ((stock[output] ?? 0) > 0 || DYE_ROWS.some(({ id, item }) => item === output && dyes.includes(id))),
    times: timesOver(cost, stock),
  });
}

/** `first` and `more`: what else there is to do from here, above and below all of it */
export default function Making({ station, first, more }: { station: Station; first?: ReactNode; more?: ReactNode }) {
  const near = useGameStore((s) => s.nearStations), here = isHere(station, near), makes = useMakes();
  const buildings = useGameStore((s) => s.buildings), all = RECIPES.filter((recipe) => recipe.station === station).map((recipe) => ({ ...recipe, outputCount: yieldOf(recipe, buildings) }));
  const canNow = (recipe: Recipe) => { const { locked, done, times } = makes(recipe); return !locked && !done && times > 0; };
  const [looksAt, setLooksAt] = useState(() => (all.find(canNow) ?? all[0]).id), [asked, setAsked] = useState(''), [only, setOnly] = useState(false);
  const word = asked.trim().toLowerCase();
  const seen = all.filter((recipe) => `${ITEMS[recipe.output].name} ${recipe.name}`.toLowerCase().includes(word) && (!only || canNow(recipe)));
  const one = all.find(({ id }) => id === looksAt)!;
  return (
    <div className="game-two">
      <Recipes key={one.id} recipe={one} here={here} {...makes(one)} />
      <div className="game-side cr-side">
        {!here && <p>You are not at {at(station)}. Look round as much as you like: things are made there.</p>}
        {station === 'forge' && <p>Finer weapons, of other metals and with jewels in them, are made when you use the forge itself.</p>}
        {first}
        {station === 'workbench' && <Mending here={here} />}
        {all.length > 1 && (
          <div className="cr-find">
            <Field label="Search" type="search" value={asked} onChange={(e) => setAsked(e.target.value)} />
            <Setting name="Only what I have enough for"><Switch on={only} onChange={setOnly} /></Setting>
          </div>
        )}
        {seen.length ? (
          <div className="ui-tiles cr-all">
            {seen.map((recipe) => {
              const { locked, done, times } = makes(recipe);
              return (
                <Tile key={recipe.id} on={recipe.id === one.id} onClick={() => setLooksAt(recipe.id)}>
                  <Icon name={locked ? 'lock' : ITEMS[recipe.output].mark} size="1.75rem" />
                  <b>{recipe.outputCount > 1 ? amountOf(recipe.output, recipe.outputCount) : ITEMS[recipe.output].name}</b>
                  <small>{locked ? 'Not learned yet' : done ? 'You have it' : times > 0 ? 'Enough for it' : 'Something is missing'}</small>
                </Tile>
              );
            })}
          </div>
        ) : <p>{word ? 'Nothing by that name is made here.' : 'You have not enough for any of it.'}</p>}
        {more}
      </div>
    </div>
  );
}

function Recipes({ recipe: { id, output, outputCount, cost, station, requiresUnlock }, here, locked, done, times }: { recipe: Recipe; here: boolean; locked: boolean; done: boolean; times: number }) {
  const stock = useGameStore((s) => s.inventory), craft = useGameStore((s) => s.craft), own = stock[output] ?? 0;
  const ground = useGameStore((s) => output === 'bread' && hasMill(s.buildings));
  const not = locked ? `To learn it, ${UNLOCK_HINTS[requiresUnlock!] ?? 'go on with your quests'}.`
    : done ? 'You have it already, and it is yours for good.'
      : times < 1 ? `You need ${missingText(cost, stock)}.`
        : !here ? `Stand at ${at(station)} to make it.` : null;
  return (
    <Shown
      picture={<GoodPicture id={output} />} name={ITEMS[output].name} told="What it is for, and what it takes"
      does={(
        <div className="shown-does">
          <p role="status">{not ?? `You have ${own ? amountOf(output, own) : 'none yet'}.`}</p>
          <Button kind="main" mark="hammer" disabled={!!not} aria-label={`Make ${outputCount > 1 ? outputCount : 'one'} ${goodName(output, outputCount)}`} onClick={() => craft(id)}>Make {outputCount > 1 ? outputCount : 'one'}</Button>
          {isUsedUp(output) && <Button disabled={!!not || times < 2} onClick={() => craft(id, times)}>{not || times < 2 ? 'Make more' : `Make ${times * outputCount}`}</Button>}
        </div>
      )}
    >
      <Steps steps={Object.entries(cost).map(([item, need]) => ({ id: item, words: amountOf(item as ItemId, need!), have: stock[item as ItemId] ?? 0, need: need! }))} />
      {(isWeapon(output) ? describe(standard(output, 'base')).does : usesOf(output)).map((words) => <p key={words}>{words}</p>)}
      {ground && <p>Your windmill grinds the wheat for it, so one more loaf comes out of every baking.</p>}
    </Shown>
  );
}

/** What is in use and no longer as good as new. Nothing when all of it is. */
function Mending({ here }: { here: boolean }) {
  const inventory = useGameStore((s) => s.inventory), pieces = useGameStore((s) => s.pieces), durability = useGameStore((s) => s.durability);
  const talents = useGameStore((s) => s.skillTree), repairTool = useGameStore((s) => s.repairTool);
  const worn = wornItems({ inventory, pieces }, durability);
  if (!worn.length) return null;
  return (
    <Part title="To be mended">
      {worn.map(({ key, item, name, condition }) => {
        const cost = repairCostFor(key, talents), missing = missingText(cost, inventory);
        return (
          <Setting
            key={key} name={<span className="cr-named"><Icon name={ITEMS[item].mark} />{name}</span>}
            hint={`${condition <= 0 ? 'It is worn out.' : `It is at ${Math.round(condition)}%.`} It takes ${goodsWords(cost)}.${missing && ` You need ${missing}.`}`}
          >
            <Button disabled={!here || !!missing} aria-label={`Mend the ${name}`} onClick={() => repairTool(key)}>Mend it</Button>
          </Setting>
        );
      })}
    </Part>
  );
}
