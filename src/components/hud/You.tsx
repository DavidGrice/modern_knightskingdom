'use client';
// The player themselves: who they are and what they have become, and how they are just now.
import type { CSSProperties } from 'react';
import { Bar, Person } from '@/components/ui/kit';
import { combatState } from '@/game/combat';
import { nextLevelUp, rankFromTotalLevel, totalSkillLevel } from '@/game/data/ranks';
import { useGameStore } from '@/game/store/gameStore';
import { clamp01 } from '@/lib/math';
import Portrait from './Portrait';
import { useReading } from './useReading';

/** in whole numbers, and vigour rounded up: nobody who still stands is at nothing */
const howTheyAre = () => {
  const { hp, maxHp, stamina, maxStamina } = combatState;
  return { hp: Math.max(0, Math.ceil(hp)), most: Math.round(maxHp), breath: Math.round(clamp01(stamina / maxStamina) * 100) };
};

/** `rests`: nobody sees them. `short`: what they have become stays out, and how far the next level is. */
export default function You({ rests, short }: { rests: boolean; short: boolean }) {
  const name = useGameStore((s) => s.character?.name ?? ''), xp = useGameStore((s) => s.xp);
  const quests = useGameStore((s) => s.completedQuests), captures = useGameStore((s) => s.cedricCaptures);
  const { hp, most, breath } = useReading(howTheyAre, 80);
  const total = totalSkillLevel(xp);
  const what = `${rankFromTotalLevel(total, quests, captures).name}, level\u00a0${total}`;
  return (
    <Person picture={<Portrait rests={rests} />} name={name} what={short ? undefined : what}>
      <Bar of="vigour" value={hp / most} label="Vigour">{hp}/{most}</Bar>
      <Bar of="stamina" value={breath / 100} thin label="Stamina" />
      {!short && <Bar of="renown" value={nextLevelUp(xp).along} thin label="Renown" />}
    </Person>
  );
}

/** a blow is seen all round the edges of the window, whatever else is before the player */
const hurt = () => Math.round(Math.min(1, combatState.flash * 1.7) * 25) / 25;

export function Hurt() {
  const now = useReading(hurt, 30);
  return now > 0 ? <div className="ui-hurt" style={{ '--hurt': now } as CSSProperties} /> : null;
}
