'use client';
// What else comes out of the forge's fire: bars, what one wears against a blow, and enchantments.
import Icon from '@/components/ui/icons/Icon';
import { Button, Part, Setting } from '@/components/ui/kit';
import { RUNE_WORDS } from '@/game/crafting/words';
import { amountOf, goodName, goodsWords, ITEMS } from '@/game/data/items';
import { RUNES } from '@/game/data/melee';
import { RECIPES, UNLOCK_HINTS } from '@/game/data/recipes';
import { isWeapon } from '@/game/data/weapons';
import { missingText, timesOver } from '@/game/repair';
import { useGameStore } from '@/game/store/gameStore';
import type { Recipe } from '@/game/types';

const HOT = RECIPES.filter(({ station, output }) => station === 'forge' && !isWeapon(output));
const BARS = HOT.filter(({ output }) => output.endsWith('_bar')), SPELLS = HOT.filter(({ output }) => Object.values(RUNES).includes(output));
const WORN = HOT.filter((recipe) => !BARS.includes(recipe) && !SPELLS.includes(recipe));

export default function GoodsTab() {
  const here = useGameStore((s) => s.nearStations.includes('forge'));
  return (
    <>
      {!here && <p className="fo-says">You are not at a forge.</p>}
      <Part title="Bars">{BARS.map((recipe) => <Making key={recipe.id} {...{ recipe, here }} many />)}</Part>
      <Part title="Armor">{WORN.map((recipe) => <Making key={recipe.id} {...{ recipe, here }} />)}</Part>
      <Part title="Enchantments">
        <p className="fo-says">{RUNE_WORDS}</p>
        {SPELLS.map((recipe) => <Making key={recipe.id} {...{ recipe, here }} once />)}
      </Part>
    </>
  );
}

/** `many`: as many of it at once as there is enough for; `once`: a second one would be of no use */
function Making({ recipe: { id, output, cost, requiresUnlock }, here, many, once }: { recipe: Recipe; here: boolean; many?: boolean; once?: boolean }) {
  const has = useGameStore((s) => s.inventory), locked = useGameStore((s) => !!requiresUnlock && !s.unlocks.includes(requiresUnlock)), { craft } = useGameStore.getState();
  const { name, mark = 'iron' } = ITEMS[output], own = has[output] ?? 0, done = !!once && own > 0;
  const times = done || locked || !here ? 0 : timesOver(cost, has), missing = missingText(cost, has);
  const hint = done ? 'You have it already.' : [
    `You have ${own || 'none'}. It takes ${goodsWords(cost)}.`,
    locked ? `To learn it, ${UNLOCK_HINTS[requiresUnlock!] ?? 'go on with your quests'}.` : missing && `You need ${missing}.`,
  ].filter(Boolean).join(' ');
  return (
    <Setting name={<span className="fo-named"><Icon name={mark} />{name}</span>} hint={hint}>
      <span className="fo-makes">
        <Button aria-label={`Make one ${name}`} disabled={times < 1} onClick={() => craft(id)}>Make one</Button>
        {many && <Button kind="quiet" aria-label={times > 1 ? `Make ${amountOf(output, times)}` : `Make more ${goodName(output, 2)}`} disabled={times < 2} onClick={() => craft(id, times)}>{times > 1 ? `Make ${times}` : 'Make more'}</Button>}
      </span>
    </Setting>
  );
}
