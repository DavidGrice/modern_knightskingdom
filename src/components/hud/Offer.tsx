'use client';
// What the place offers the player (game/offers.ts): its ground to claim, its trial. The key is held, and the ring round it
// closes; a finger just presses the words.
import { Button, Hold } from '@/components/ui/kit';
import Icon from '@/components/ui/icons/Icon';
import { controlLabel, resolveInputDevice } from '@/game/inputMode';
import { offerHeld, offerOf } from '@/game/offers';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import { useReading } from './useReading';

/** what it says, without what it does: that is made anew each time one asks */
function offered() {
  const offer = offerOf(useGameStore.getState());
  return offer && { mark: offer.mark, words: offer.words, more: offer.more };
}

export default function Offer({ touch }: { touch: boolean }) {
  const offer = useReading(offered, 250), held = useReading(offerHeld, 30);
  const settings = useAppStore((s) => s.settings), active = useGameStore((s) => s.activeInputDevice);
  if (!offer) return null;
  const { mark, words, more } = offer, said = <span>{words} <small className="under">{more}</small></span>;
  if (touch) return <Button mark={mark} onClick={() => offerOf(useGameStore.getState())?.accept()}>{said}</Button>;
  return (
    <p className="ui-chip small">
      <small>Hold</small><Hold share={held}>{controlLabel('accept', resolveInputDevice(settings.inputMode, active), settings)}</Hold>
      <Icon name={mark} />{said}
    </p>
  );
}
