'use client';
// G-14a · Richard's jail (data/jailSet.ts) where it stands: the walls he has up, the pieces the player has laid, the
// next one flashing red (the original's "help brick"), and his battlements going up one after another once the roof is
// on. At Challenge Ground V it is as far on as Richard's Challenge V is (game/campaign.ts's campaignJail), shown whole
// for a moment as he shows what it will look like; anywhere else it is finished. Drawn by Buildings.tsx for its
// `c5_jail`, so it is lit as any piece is.
import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import { useGameStore } from '@/game/store/gameStore';
import { campaignJail } from '@/game/campaign';
import { JAIL_PLAN } from '@/game/data/jailSet';
import type { ModulePlan } from '@/lib/setBuild';
import { ModuleView } from './WorkshopBench';

/** Richard's battlements: the first as he says he will add a few (c5s06t1a, 5.3 s), the rest in turn */
const CROWN_DELAY = 1.7;
const CROWN_EACH = 0.6;

const at = (m: ModulePlan): [number, number, number] => [m.at![0] * m.stud!, m.at![1] * m.stud!, m.at![2] * m.stud!];

export default function JailModel({ world }: { world: string | null }) {
  const campaign = useGameStore((s) => s.campaign);
  const jail = campaignJail(world, campaign);
  const after = JAIL_PLAN.after!;
  const crown = useRef<(Group | null)[]>([]);
  const risen = useRef(0);
  useFrame((_, dt) => {
    if (jail.crown !== 'rising') risen.current = 0;
    else if (!useGameStore.getState().paused) risen.current += dt;
    crown.current.forEach((g, i) => {
      if (g) g.visible = jail.crown === 'up' || (jail.crown === 'rising' && risen.current > CROWN_DELAY + i * CROWN_EACH);
    });
  });
  let first = 0; // the set's step each module begins at
  return (
    <group>
      <group position={at(JAIL_PLAN.before!)}>
        <ModuleView module={JAIL_PLAN.before!} upto={Infinity} ghost={false} />
      </group>
      {JAIL_PLAN.modules.map((m, i) => {
        const done = jail.set - first;
        first += m.steps.length;
        return (
          <group key={i} position={at(m)}>
            <ModuleView module={m} upto={Math.max(0, done)} ghost={jail.help && done >= 0 && done < m.steps.length} help />
          </group>
        );
      })}
      {after.steps.map((s, i) => (
        <group key={s.name} position={at(after)} ref={(el) => { crown.current[i] = el; }} visible={false}>
          <ModuleView module={CROWN[i]} upto={Infinity} ghost={false} />
        </group>
      ))}
    </group>
  );
}

/** his battlements as modules of one part each, to go up one at a time */
const CROWN: ModulePlan[] = JAIL_PLAN.after!.steps.map((s) => ({ ...JAIL_PLAN.after!, steps: [s] }));
