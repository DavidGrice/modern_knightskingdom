'use client';
// Emote picker: plays an original minifig animation on your avatar.
import { useGameStore } from '@/game/store/gameStore';
import { EMOTES } from '@/game/data/emotes';
import Ico from '../ui/Ico';
import { useControlNames } from '../ui/useControlNames';
import { onKeyActivate } from '../ui/a11yClick';
import PopupFrame from './PopupFrame';

export default function EmoteWheel() {
  const playEmote = useGameStore((s) => s.playEmote);
  const named = useControlNames();
  return (
    <PopupFrame minWidth="min(380px, 94vw)">
      <h2>Emotes</h2>
      <div className="inv-grid emote-grid">
        {EMOTES.map((e) => (
          <div
            key={e.id}
            className="inv-slot"
            style={{ cursor: 'pointer' }}
            onClick={() => playEmote(e.clip)}
            role="button"
            tabIndex={0}
            onKeyDown={onKeyActivate(() => playEmote(e.clip))}
            title={e.label}
          >
            <div className="icon" style={{ fontSize: 30 }}><Ico e={e.icon} /></div>
            <div className="iname" style={{ fontSize: 12 }}>{e.label}</div>
          </div>
        ))}
      </div>
      <div style={{ fontSize: 12.5, color: '#a89468', marginTop: 10 }}>
        Emotes play in third-person view ({named('{camera}')} toggles it any time).
      </div>
    </PopupFrame>
  );
}
