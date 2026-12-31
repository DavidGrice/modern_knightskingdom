'use client';
// What is in hand in the view from above: what it is, what it takes, how it is put down, and a button for whatever one can do with it.
// Each of them has a key as well, which hangs under it where there is a keyboard.
import type { ReactNode } from 'react';
import { Button, Card, cls, Setting, Slot, Steps, Switch } from '@/components/ui/kit';
import { useControlNames } from '@/components/ui/useControlNames';
import { blueprintById, blueprintCost } from '@/game/blueprints';
import { buildActs } from '@/game/buildActs';
import { campaignGift } from '@/game/campaign';
import { BUILDABLE_BY_ID, costBill } from '@/game/data/buildables';
import { amountOf } from '@/game/data/items';
import { useGameStore } from '@/game/store/gameStore';
import type { ItemId } from '@/game/types';
import { snapsAsWall } from '@/game/walls';
import { pieceLock } from './offers';

type Goods = Partial<Record<ItemId, number>>;

function Needs({ cost }: { cost: Goods }) {
  const stock = useGameStore((s) => s.inventory);
  return <Steps steps={Object.entries(cost).map(([id, need]) => ({ id, words: amountOf(id as ItemId, need!), have: stock[id as ItemId] ?? 0, need: need! }))} />;
}
/** the very bricks it is made of, as the original has them */
function Bricks({ piece }: { piece: string }) {
  const bricks = costBill(BUILDABLE_BY_ID[piece]).filter(({ thumb }) => thumb);
  if (!bricks.length) return null;
  return <ul className="build-bricks" aria-label="Its bricks">{bricks.map(({ key, thumb, label, qty }) => <li key={key} aria-label={`${qty} times ${label}`}><img src={thumb!} alt="" loading="lazy" draggable={false} />{qty}</li>)}</ul>;
}

/** `page`: which page of the list is open; `locked`: a piece one has asked about that cannot be had yet */
export default function InHand({ page, locked, touch, small }: { page: string; locked: string | null; touch: boolean; small: boolean }) {
  const selection = useGameStore((s) => s.buildSelection), stamp = useGameStore((s) => s.blueprintSelection), custom = useGameStore((s) => s.customBlueprints), moving = useGameStore((s) => s.movingBuilding), free = useGameStore((s) => s.freeformBuild);
  const unlocks = useGameStore((s) => s.unlocks), builtSets = useGameStore((s) => s.builtSets), destination = useGameStore((s) => s.destination), campaign = useGameStore((s) => s.campaign), buildings = useGameStore((s) => s.buildings);
  const { setBuildSelection, setBlueprintSelection, cancelMove } = useGameStore.getState(), named = useControlNames();
  const drawn = page === 'down' || page === 'water', blueprint = blueprintById(custom, stamp), lockedPiece = locked ? BUILDABLE_BY_ID[locked] : null;
  const cap = (key: string) => (touch ? undefined : key), hold = touch ? 'Hold your finger' : 'Hold the left mouse button';

  let title = 'Nothing in hand', words: ReactNode = touch ? 'Choose a piece from the list, or tap one that stands here.' : 'Choose a piece from the list. Or click one that stands here to move it, and right-click one to take it down.';
  let more: ReactNode = null, done: ReactNode = null;
  if (moving) {
    title = `You move: ${BUILDABLE_BY_ID[moving.type]?.name ?? 'a piece'}`;
    words = `${touch ? 'Tap' : 'Click'} where it is to stand.`;
    done = <Button mark="back" onClick={cancelMove}>Put it back</Button>;
  } else if (page === 'down') {
    title = 'Take down';
    words = `${touch ? 'Draw your finger' : 'Drag the mouse'} over all that is to go. You are asked before anything comes down.`;
  } else if (page === 'water') {
    title = 'Dig for water';
    words = `${touch ? 'Draw your finger' : 'Drag the mouse'} over the ground. A small patch is a pond, a long one a canal, and four round your wall are a moat. Over water, you fill it in again.`;
  } else if (selection) {
    const piece = BUILDABLE_BY_ID[selection], gift = !!campaignGift(destination, campaign, selection, buildings);
    title = piece.name;
    words = `${hold} where it is to stand.${!touch && !free && snapsAsWall(selection) ? ' Hold Shift and drag to lay a whole row.' : ''}`;
    more = gift ? <p>Where Richard has marked the place, it costs you nothing.</p> : <>{<Needs cost={piece.cost} />}{!small && <Bricks piece={selection} />}</>;
    done = <Button mark="close" onClick={() => setBuildSelection(null)}>Put it away</Button>;
  } else if (blueprint) {
    title = blueprint.name;
    words = `${hold} where its middle is to be.`;
    more = <Needs cost={blueprintCost(blueprint)} />;
    done = <Button mark="close" onClick={() => setBlueprintSelection(null)}>Put it away</Button>;
  } else if (lockedPiece) {
    title = lockedPiece.name;
    words = pieceLock(lockedPiece, unlocks, builtSets, destination);
  }
  const holds = !!(moving || (!drawn && (selection || blueprint)));
  return (
    <div className="build-hand">
      <Card title={title} className={cls('build-held', holds && 'holds')}>
        <p role="status">{words}</p>
        {more && <div className="build-needs">{more}</div>}
        {done && <div className="build-does">{done}</div>}
        {!drawn && !small && !blueprint && (
          <Setting name="Snap to the grid" hint={free ? 'It is off. Things stand where you point, at any angle.' : undefined}><Switch on={!free} onChange={() => buildActs.now?.snap()} /></Setting>
        )}
      </Card>
      <div className="ui-belt build-acts" role="group" aria-label="The piece in hand, and the view">
        {holds && <Slot small mark="turn" name="Turn it" cap={cap('R')} onPress={() => buildActs.now?.turn()} />}
        {holds && free && !blueprint && <Slot small mark="smaller" name="Make it smaller" cap={cap('[')} onPress={() => buildActs.now?.size(-1)} />}
        {holds && free && !blueprint && <Slot small mark="larger" name="Make it larger" cap={cap(']')} onPress={() => buildActs.now?.size(1)} />}
        {small && !drawn && !blueprint && <Slot small mark="pin" name="Snap to the grid" on={!free} onPress={() => buildActs.now?.snap()} />}
        <Slot small mark="back" name="Take back the last piece" cap={cap('U')} onPress={() => buildActs.now?.undo()} />
        <Slot small mark="here" name="Go round the view" cap={cap('E')} onPress={() => buildActs.now?.look(1)} />
        <Slot small mark="plus" name="Nearer" onPress={() => buildActs.now?.near(1)} />
        <Slot small mark="minus" name="Farther away" onPress={() => buildActs.now?.near(-1)} />
      </div>
      {!touch && !small && <p className="ui-chip small build-keys">{named('W, A, S and D move the view, the mouse wheel brings it nearer. {build} leads back.')}</p>}
    </div>
  );
}
