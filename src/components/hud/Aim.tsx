'use client';
// Where the player looks, and whom they have before them: the mark in the middle of the view, and over the head of whoever it is
// on what they are called and how they are. All of it reads the one answer of game/targeting.ts, so that none of it can
// say anything else than the rest, nor than the scan.
import { useRef } from 'react';
import { Bar, Reticle } from '@/components/ui/kit';
import Icon from '@/components/ui/icons/Icon';
import { useControlNames } from '@/components/ui/useControlNames';
import { bowDrawn } from '@/game/combat';
import { useGameStore } from '@/game/store/gameStore';
import { aimState } from '@/game/targeting';
import { clamp01 } from '@/lib/math';
import { useRafPoll } from './useRafPoll';
import { useReading } from './useReading';

const look = () => ({ foe: aimState.target?.standing === 'hostile', drawn: Math.round(bowDrawn() * 50) / 50 });

/** whom they look at, in whole metres: what is drawn changes no oftener than one can read it */
const whom = () => {
  const { target } = aimState;
  return target && { kind: target.kind, name: target.name, foe: target.standing === 'hostile', far: Math.round(target.distance), hp: target.hp ?? 0, most: target.maxHp ?? 0 };
};

function Tag({ touch }: { touch: boolean }) {
  const them = useReading(whom), book = useGameStore((s) => s.bestiary), named = useControlNames();
  const tag = useRef<HTMLDivElement>(null);
  // it goes with their head from frame to frame, past React: this is moved, not drawn anew
  useRafPoll(0, () => {
    if (!tag.current) return;
    const { x, y, vis } = aimState.screen;
    tag.current.style.opacity = vis ? '1' : '0';
    tag.current.style.transform = `translate(-50%, -100%) translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  });
  if (!them) return null;
  const { kind, name, foe, far, hp, most } = them;
  return (
    <div ref={tag} className="hud-tag" style={{ opacity: 0 }}>
      <div className="ui-tag">
        <span className="who"><Icon name={foe ? 'skull' : 'shield'} /><b>{name}</b><small>{far} m</small></span>
        {most > 0 && <Bar of="vigour" value={clamp01(hp / most)} thin label="Vigour" />}
        {foe && <small>{book.includes(kind) ? 'Recorded' : touch ? 'Not recorded yet' : named('{scan} to record')}</small>}
      </div>
    </div>
  );
}

export default function Aim({ touch = false }: { touch?: boolean }) {
  const { foe, drawn } = useReading(look, 30);
  return (
    <>
      <div className="hud-aim"><Reticle foe={foe} drawn={drawn || undefined} /></div>
      <Tag touch={touch} />
    </>
  );
}
