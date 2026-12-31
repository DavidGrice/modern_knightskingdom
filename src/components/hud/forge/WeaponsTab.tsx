'use client';
// A weapon or a piece of armor as one wants it: it lies there to be looked at, with what it takes and what would be different about it, and beside it
// is all there is to choose from. One may look at anything, whether one has what it takes or not.
import type { CSSProperties } from 'react';
import Icon from '@/components/ui/icons/Icon';
import { ask, Button, Part, Seg, Steps, Tile } from '@/components/ui/kit';
import { ARMOUR, isArms, sameMake, standard } from '@/game/crafting/designs';
import { elementIn, OF_ELEMENT } from '@/game/crafting/elements';
import { sharpAfter, workOn } from '@/game/crafting/forge';
import { CUTS, OF_CUT, OF_STONE, STONES, jewelName } from '@/game/crafting/jewels';
import { OF_GRIP } from '@/game/crafting/materials';
import { changes, describe, edgeOf, gripOf, metalWords, nameOf, quenchedIn, STONE_WORDS } from '@/game/crafting/words';
import { amountOf, goodsWords, ITEMS } from '@/game/data/items';
import { isMeleeSlot, WEAPON_SLOTS } from '@/game/data/weapons';
import { useGameStore } from '@/game/store/gameStore';
import type { ItemId } from '@/game/types';
import { GRIP_COLOURS, METAL_COLOURS } from '@/lib/rig/finishes';
import { ELEMENT_COLOURS } from '@/lib/rig/tempers';
import { aName, capital } from '@/lib/words';
import { useSmall } from '../GameWindow';
import Naming from '../shared/Naming';
import OnShow from './OnShow';
import type { Choice, Forging } from './useForging';

const CHOICES = { weapon: Weapons, drawing: Drawings, metal: Metals, grip: Grips, jewels: Jewels, element: Elements } satisfies Record<Choice, unknown>;

/** whether there is anything to choose of it: armor has no grip, no jewels and no element, and a helmet only one drawing */
const isOpen = (id: Choice, { offer: { plans, grips, elements }, to }: Forging): boolean => (
  id === 'drawing' ? plans.length > 1 : id === 'grip' ? grips.length > 0 : id === 'element' ? elements.length > 0 : id !== 'jewels' || isArms(to)
);

export default function WeaponsTab(it: Forging) {
  const small = useSmall(), Chosen = CHOICES[it.choosing];
  // (in a small window there is no room for these beside the weapon: they come after what there is to choose)
  const sums = <><Differs {...it} /><Bill {...it} /></>;
  return (
    <div className="game-two">
      <section className="fo-made" aria-label="What you are making">
        <OnShow design={it.to} close={it.choosing === 'jewels' && it.offer.seats > 0} />
        <h2 className="fo-name">{it.from?.name ?? nameOf(it.to)}</h2>
        {it.from?.name && <p className="fo-is">{capital(aName(nameOf(it.to)))}</p>}
        {!small && !sameMake(it.from, it.to) && <div className="fo-sums fo-told" role="group" aria-label="What is different, and what it takes" tabIndex={0}>{sums}</div>}
        <Making {...it} />
      </section>
      <div className="game-side fo-side">
        <div className="fo-choices">
          <Seg
            label="What to choose"
            options={(Object.keys(CHOICES) as Choice[]).filter((id) => isOpen(id, it)).map((id) => ({ id, name: id === 'weapon' ? 'Kind' : capital(id === 'grip' && isArms(it.to) ? gripOf(it.to.kind) : id) }))}
            value={it.choosing} onPick={it.choose}
          />
        </div>
        <Chosen {...it} />
        {small && <div className="ui-part fo-sums">{sums}</div>}
        <Part title="What it does">{describe(it.to, { condition: sharpAfter(it.from, it.to), rune: it.rune }).does.map((line) => <p key={line}>{line}</p>)}</Part>
      </div>
    </div>
  );
}

const Colour = ({ of }: { of: string }) => <i className="ui-swatch" style={{ '--c': of } as CSSProperties} />;

/** What would be different about it: beside the one it is made of; else beside the one they use, or a plain one. */
function Differs({ to, from, own, rune }: Forging) {
  const mine = from ?? own[0], beside = mine ?? standard(to.kind, 'base');
  const all = changes(beside, to, { condition: mine?.condition, rune }, { condition: sharpAfter(from, to), rune });
  if (!all.length) return null;
  return (
    <section className="fo-differs">
      <h3>Beside {mine ? `your ${nameOf(mine)}` : `a plain ${nameOf(beside)}`}</h3>
      <ul>
        {all.map(({ name, from: was, to: is, better }) => (
          <li key={name}><Icon name={better ? 'check' : 'warn'} /><span>{name} {was} to <b>{is}</b><span className="ui-unseen">, {better ? 'better' : 'worse'}</span></span></li>
        ))}
      </ul>
    </section>
  );
}

function Bill({ offer: { work }, has }: Forging) {
  const takes = Object.entries(work.takes) as [ItemId, number][];
  if (!takes.length) return null;
  return (
    <section className="fo-bill">
      <h3>It takes</h3>
      <Steps steps={takes.map(([item, need]) => ({ id: item, words: amountOf(item, need), have: has[item] ?? 0, need }))} />
    </section>
  );
}

/** What there is to say of it as it is now, and the one thing to do with it. */
function Making({ to, from, own, offer: { not, work: { takes, leaves } }, here, make, use }: Forging) {
  const same = sameMake(from, to), other = from && own[0] !== from && same ? from : null, small = useSmall(), arms = isArms(to);
  const many = Object.keys(takes).length, lost = from && from.grip !== 'plain' && from.grip !== to.grip;
  const sums = [
    !many ? 'It costs you nothing.' : small && (many > 3 ? 'You have all that it takes.' : `It takes ${goodsWords(takes)}.`), // (in a small window the list of it is far below)
    Object.keys(leaves).length > 0 && `You get ${goodsWords(leaves)} back.`,
    lost && isArms(from) && `Its ${OF_GRIP[from.grip].name.toLowerCase()} ${gripOf(from.kind)} is lost.`,
    from?.element && isArms(from) && from.element !== to.element && `The ${OF_ELEMENT[from.element].name.toLowerCase()} in ${quenchedIn(from.kind)} is lost.`,
  ].filter(Boolean).join(' ');
  const said = other ? 'You have another of its kind in use.'
    : same ? 'Choose what should be different about it.'
      : !here ? 'You are not at a forge.' : not ?? sums;
  return (
    <div className="fo-making">
      <p role="status">{said}</p>
      {/* (the second click of two on "Make it" lands here, and is not meant) */}
      {other ? <Button kind="main" mark={ITEMS[to.kind].mark} onClick={(e) => { if (e.detail < 2) use(other); }}>{arms || to.kind === 'shield' ? 'Use this one' : 'Wear this one'}</Button>
        : <Button kind="main" mark="hammer" disabled={!here || !!not} onClick={make}>{from ? 'Make it over' : 'Make it'}</Button>}
    </div>
  );
}

/** Which kind of weapon or armor, and what to begin with: one they have, or nothing. */
function Weapons({ to, from, own, here, pick, begin }: Forging) {
  const meltDown = useGameStore((s) => s.meltDown);
  const melt = async (one: NonNullable<Forging['from']>) => {
    const back = goodsWords(workOn(one, null).leaves), name = nameOf(one);
    const sure = await ask({
      title: 'Melt it down?', words: `Your ${name} is gone for good then. ${back ? `You get ${back} back.` : 'Nothing of it is left.'}`, yes: 'Melt it down', danger: true,
    });
    if (sure && useGameStore.getState().nearStations.includes('forge')) meltDown(one.id); // (it may have been knocked down since)
  };
  return (
    <div className="ui-part">
      <div className="ui-tiles fo-kinds">
        {[...WEAPON_SLOTS, ...ARMOUR].map((kind) => <Tile key={kind} on={kind === to.kind} onClick={() => pick(kind)}><Icon name={ITEMS[kind].mark} size="1.75rem" /><span>{capital(kind)}</span></Tile>)}
      </div>
      <h3>Begin with</h3>
      <div className="ui-tiles fo-own">
        <Tile on={!from} onClick={() => begin(null)}><b>A new one</b><small>Nothing of yours goes into the fire</small></Tile>
        {own.map((one, i) => <Tile key={one.id} on={one === from} onClick={() => begin(one)}><b>{nameOf(one)}</b><small>{capital([!i && (isArms(one) || one.kind === 'shield' ? 'in use' : 'worn'), edgeOf(one)].filter(Boolean).join(', ') || 'in your satchel')}</small></Tile>)}
      </div>
      {from && <Naming key={from.id} piece={from} />}
      {from && <Button kind="danger" mark="flame" className="fo-melt" disabled={!here} onClick={() => melt(from)}>Melt it down</Button>}
    </div>
  );
}

function Drawings({ to, offer: { plans }, change }: Forging) {
  return (
    <div className="ui-part">
      <p>{isArms(to) ? 'A finer drawing makes it do more harm, and may have room for more jewels.' : 'A finer drawing takes more off every blow.'}</p>
      <div className="ui-tiles fo-plans">
        {plans.map(({ it, name, says, not, less }) => (
          <Tile key={it} on={it === to.plan} disabled={less} onClick={() => change({ plan: it })}><b>{not && !less && <Icon name="lock" />}{name}</b><small>{not ?? says}</small></Tile>
        ))}
      </div>
    </div>
  );
}

function Metals({ to, offer: { metals }, change }: Forging) {
  return (
    <div className="ui-part">
      <div className="ui-tiles fo-stuffs">
        {metals.map(({ it, name, has }) => <Tile key={it} on={it === to.metal} onClick={() => change({ metal: it })}><Colour of={METAL_COLOURS[it]} /><b>{name}</b><small>{goodsWords(has)}</small></Tile>)}
      </div>
      <p>{metalWords(to.metal, to.kind)}</p>
    </div>
  );
}

function Grips({ to, offer: { grips }, change }: Forging) {
  return (
    <div className="ui-part">
      <div className="ui-tiles fo-stuffs">
        {grips.map(({ it, name, has }) => (
          <Tile key={it} on={it === to.grip} onClick={() => change({ grip: it })}>{it !== 'plain' && <Colour of={GRIP_COLOURS[it]} />}<b>{name}</b>{it !== 'plain' && <small>{goodsWords(has)}</small>}</Tile>
        ))}
      </div>
      <p>{OF_GRIP[to.grip].says}</p>
    </div>
  );
}

/** What is set into it, and what could be. */
function Jewels({ to, offer: { plans, seats, jewels }, set, takeOut }: Forging) {
  if (!seats) return <div className="ui-part"><p>There is no room in it for a jewel. By {aName(plans.find((plan) => plan.seats)!.name.toLowerCase())} there would be.</p></div>;
  const does = STONES.filter((stone) => to.jewels.some((jewel) => jewel.stone === stone));
  return (
    <div className="ui-part">
      <div className="ui-tiles fo-seats">
        {Array.from({ length: seats }, (_, i) => {
          const jewel = to.jewels[i];
          return jewel ? <Tile key={i} on onClick={() => takeOut(i)}><Colour of={OF_STONE[jewel.stone].colour} /><b>{jewelName(jewel)}</b><small>Take it out</small></Tile>
            : <p key={i} className="fo-free">Room for a jewel</p>;
        })}
      </div>
      {does.map((stone) => <p key={stone}>{OF_STONE[stone].name}: {STONE_WORDS[stone]}</p>)}
      <h3>Set one into it</h3>
      <div className="ui-tiles fo-jewels">
        {CUTS.map((cut) => jewels.filter(({ it }) => it.cut === cut).map(({ it, have }) => (
          <Tile key={it.stone + cut} on={false} onClick={() => set(it)}><Colour of={OF_STONE[it.stone].colour} /><b>{OF_STONE[it.stone].name}</b><small>{OF_CUT[cut]}, {have ? `${have} loose` : 'none'}</small></Tile>
        )))}
      </div>
    </div>
  );
}

/** What it is quenched in. (All that is ground up for that is gone for good.) */
function Elements({ to, from, offer: { elements }, change }: Forging) {
  return isArms(to) && (
    <div className="ui-part">
      <p>{to.element ? elementIn(to.element, to.kind).says : isMeleeSlot(to.kind) ? 'A blade that is quenched in ground jewels takes on their nature, and it shows. The jewels are used up.'
        : `Quenched in ground jewels, ${quenchedIn(to.kind)} take on their nature, and it shows as they fly. The jewels are used up.`}</p>
      <div className="ui-tiles fo-plans">
        <Tile on={!to.element} onClick={() => change({ element: undefined })}><b>None</b><small>Quenched in water</small></Tile>
        {elements.map(({ it, name, not }) => (
          <Tile key={it} on={it === to.element} onClick={() => change({ element: it })}>
            <Colour of={ELEMENT_COLOURS[it]} /><b>{name}</b><small>{it === from?.element ? 'It has that already' : not ?? capital(goodsWords(OF_ELEMENT[it].takes))}</small>
          </Tile>
        ))}
      </div>
    </div>
  );
}
