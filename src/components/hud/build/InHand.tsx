'use client';
// What is in hand in the view from above: what it is, what it takes, how it is put down, and a button for whatever one can do with it.
// Each of them has a key as well, which hangs under it where there is a keyboard. A finger lays a piece on the ground, and a button here
// puts it down.
import type { ReactNode } from 'react';
import { Button, Card, Setting, Slot, Steps, Switch } from '@/components/ui/kit';
import { blueprintById, blueprintCost } from '@/game/blueprints';
import { buildActs } from '@/game/buildActs';
import { campaignGift } from '@/game/campaign';
import { BUILDABLE_BY_ID, costBill } from '@/game/data/buildables';
import { amountOf } from '@/game/data/items';
import { useGameStore } from '@/game/store/gameStore';
import type { ItemId } from '@/game/types';
import { snapsAsWall } from '@/game/walls';
import { useReading } from '../useReading';

function Needs({ cost }: { cost: Partial<Record<ItemId, number>> }) {
  const stock = useGameStore((s) => s.inventory);
  return <Steps steps={Object.entries(cost).map(([id, need]) => ({ id, words: amountOf(id as ItemId, need!), have: stock[id as ItemId] ?? 0, need: need! }))} />;
}
/** the very bricks it is made of, as the original has them */
function Bricks({ piece }: { piece: string }) {
  const bricks = costBill(BUILDABLE_BY_ID[piece]).filter(({ thumb }) => thumb);
  if (!bricks.length) return null;
  return <ul className="build-bricks" aria-label="Its bricks">{bricks.map(({ key, thumb, label, qty }) => <li key={key} aria-label={`${qty} times ${label}`}><img src={thumb!} alt="" loading="lazy" draggable={false} />{qty}</li>)}</ul>;
}

/** puts down what a finger has laid on the ground */
function Place({ moves }: { moves: boolean }) {
  const { many, can } = useReading(() => buildActs.ready);
  return <Button kind="main" mark="check" disabled={!can} onClick={() => buildActs.now?.place()}>{moves ? 'Put it here' : many > 1 ? `Build ${many}` : 'Build it'}</Button>;
}

/** `page`: which page of the list is open */
export default function InHand({ page, touch, small }: { page: string; touch: boolean; small: boolean }) {
  const selection = useGameStore((s) => s.buildSelection), stamp = useGameStore((s) => s.blueprintSelection), custom = useGameStore((s) => s.customBlueprints), moving = useGameStore((s) => s.movingBuilding), free = useGameStore((s) => s.freeformBuild);
  const gift = useGameStore((s) => !!s.buildSelection && !!campaignGift(s.destination, s.campaign, s.buildSelection, s.buildings));
  const { setBuildSelection, setBlueprintSelection, setBuildTool, cancelMove } = useGameStore.getState();
  const drawn = page === 'down' || page === 'water', blueprint = blueprintById(custom, stamp), cap = (key: string) => (touch ? undefined : key), acts = () => buildActs.now;

  let title = 'Nothing in hand', words = 'Choose a piece from the list. Or click one that stands here to choose what is to be done with it. A right-click takes it down at once.';
  let more: ReactNode = null, away: (() => void) | null = null;
  const lay = (row: boolean) => (touch ? `Tap where it is to stand${row ? ', or draw your finger along for a whole row' : ''}.` : `Hold the left mouse button where it is to stand.${row ? ' Hold Shift and drag to lay a whole row.' : ''}`);
  if (moving) {
    title = `You move: ${BUILDABLE_BY_ID[moving.type]?.name ?? 'a piece'}`;
    words = `${touch ? 'Tap' : 'Click'} where it is to stand.`;
    away = cancelMove;
  } else if (drawn) {
    const draw = touch ? 'Draw your finger' : 'Drag the mouse';
    title = page === 'down' ? 'Take down' : 'Dig for water';
    words = page === 'down' ? `${draw} over all that is to go. You are asked before anything comes down.`
      : `${draw} over the ground. A small patch is a pond, a long one a canal, and four round your wall are a moat. Over water, you fill it in again.`;
    if (small) away = () => setBuildTool('build');
  } else if (selection) {
    title = BUILDABLE_BY_ID[selection].name;
    words = lay(!free && snapsAsWall(selection));
    more = gift ? <p>Where Richard has marked the place, it costs you nothing.</p> : <><Needs cost={BUILDABLE_BY_ID[selection].cost} />{!small && <Bricks piece={selection} />}</>;
    away = () => setBuildSelection(null);
  } else if (blueprint) {
    title = blueprint.name;
    words = lay(false);
    more = <Needs cost={blueprintCost(blueprint)} />;
    away = () => setBlueprintSelection(null);
  }
  const holds = !!(moving || (!drawn && (selection || blueprint)));
  return (
    <div className="build-hand">
      <Card title={title} className="build-held">
        <p role="status">{words}</p>
        {more && <div className="build-needs">{more}</div>}
        {away && (
          <div className="build-does">
            {touch && holds && <Place moves={!!moving} />}
            <Button mark={moving ? 'back' : 'close'} onClick={away}>{moving ? 'Put it back' : drawn ? 'Back to the list' : 'Put it away'}</Button>
          </div>
        )}
        {!drawn && !small && !blueprint && (
          <Setting name="Snap to the grid" hint={free ? 'It is off. Things stand where you point, at any angle and larger or smaller. That changes neither what they cost nor how much room they take.' : undefined}><Switch on={!free} onChange={() => acts()?.snap()} /></Setting>
        )}
      </Card>
      <div className="ui-belt build-acts" role="group" aria-label="The piece in hand, and the view">
        {holds && <Slot small mark="turn" name="Turn it" cap={cap('R')} onPress={() => acts()?.turn()} />}
        {holds && free && !blueprint && <Slot small mark="smaller" name="Make it smaller" cap={cap('[')} onPress={() => acts()?.size(-1)} />}
        {holds && free && !blueprint && <Slot small mark="larger" name="Make it larger" cap={cap(']')} onPress={() => acts()?.size(1)} />}
        {small && holds && !blueprint && <Slot small mark="pin" name="Snap to the grid" on={!free} onPress={() => acts()?.snap()} />}
        {!drawn && <Slot small mark="back" name="Take back the last piece" cap={cap('U')} onPress={() => acts()?.undo()} />}
        <Slot small mark="here" name="Go round the view" cap={cap('E')} onPress={() => acts()?.look(1)} />
        <Slot small mark="plus" name="Nearer" onPress={() => acts()?.near(1)} />
        <Slot small mark="minus" name="Farther away" onPress={() => acts()?.near(-1)} />
      </div>
    </div>
  );
}
