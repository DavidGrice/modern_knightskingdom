'use client';
// Something for the player to do with their hands and their face.
import Icon from '@/components/ui/icons/Icon';
import { Tile } from '@/components/ui/kit';
import { useControlNames } from '@/components/ui/useControlNames';
import { EMOTES } from '@/game/data/emotes';
import { useGameStore } from '@/game/store/gameStore';
import GameWindow from './GameWindow';

export default function EmoteWindow() {
  const playEmote = useGameStore((s) => s.playEmote), named = useControlNames();
  return (
    <GameWindow title="Emotes">
      <div className="ui-tiles">{EMOTES.map(({ id, label, mark, clip }) => <Tile key={id} on={false} aria-pressed={undefined} onClick={() => playEmote(clip)}><Icon name={mark} size="2rem" /><b>{label}</b></Tile>)}</div>
      <p className="lo-hint">{named('You see yourself from behind while you do it. With {camera} you look through your own eyes again.')}</p>
    </GameWindow>
  );
}
