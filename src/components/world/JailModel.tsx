'use client';
// G-14a · Richard's jail (data/jailSet.ts) where it stands: the walls he has up, the pieces the player has laid, the
// next one flashing red (the original's "help brick"), and his battlements going up one after another once the roof is
// on. At Challenge Ground V it is as far on as Richard's Challenge V is (game/campaign.ts's campaignJail), shown whole
// for a moment as he shows what it will look like; anywhere else it is finished. Drawn by Buildings.tsx for its
// `c5_jail`, so it is lit as any piece is. G-14b · and for the player's own `c6_jail`, whose door swings on its hinge as
// Cedric is marched into it (campaignMarch.ts); each in the colours the player painted Richard's Jail in (the store's
// jailPaint), the original's where he has painted nothing.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Color, Group } from 'three';
import { useGameStore } from '@/game/store/gameStore';
import { campaignJail } from '@/game/campaign';
import { doorOf } from '@/game/prisoners/inmates';
import { JAIL_PAINTED, JAIL_PARTS, JAIL_PLAN } from '@/game/data/jailSet';
import type { PlacedBuilding } from '@/game/types';
import type { ModulePlan } from '@/lib/setBuild';
import { loadPalette, paletteColor, type Colours } from '@/lib/minifig';
import { useGoes } from './MovingPieces';
import { ModuleView } from './WorkshopBench';

/** Richard's battlements: the first as he says he will add a few (c5s06t1a, 5.3 s), the rest in turn */
const CROWN_DELAY = 1.7;
const CROWN_EACH = 0.6;

const at = (m: ModulePlan): [number, number, number] => [m.at![0] * m.stud!, m.at![1] * m.stud!, m.at![2] * m.stud!];

/** the colour each painted part of the jail is in, by the part's name (none while it has the original's) */
function useJailPaint(): Readonly<Record<string, Color>> {
  const jailPaint = useGameStore((s) => s.jailPaint);
  const [colors, setColors] = useState<Colours | null>(null);
  useEffect(() => { loadPalette().then(setColors); }, []);
  return useMemo(() => Object.fromEntries(JAIL_PARTS.flatMap((part) => {
    const swatch = jailPaint[part];
    return swatch === null || !colors ? [] : JAIL_PAINTED[part].map((name) => [name, paletteColor(colors, swatch)]);
  })), [jailPaint, colors]);
}

/** `piece`: the jail the player raised, whose door opens */
export default function JailModel({ world, piece }: { world: string | null; piece?: PlacedBuilding }) {
  const paint = useJailPaint();
  const door = useRef<Group>(null);
  const campaign = useGameStore((s) => s.campaign);
  const jail = campaignJail(piece ? null : world, campaign); // (his own is finished, wherever he has raised it: Ground V too)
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
  useGoes(() => (piece ? doorOf(piece) : 0), (open) => { if (door.current) door.current.rotation.y = -open * DOOR_SWING; }, DOOR_SPEED);
  let first = 0; // the set's step each module begins at
  return (
    <group>
      <group position={at(JAIL_PLAN.before!)}>
        <ModuleView module={JAIL_PLAN.before!} upto={Infinity} ghost={false} />
      </group>
      {JAIL_PLAN.modules.map((m, i) => {
        const done = jail.set - first;
        first += m.steps.length;
        if (piece && m === DOOR) {
          return (
            <group key={i}>
              <group position={at(m)}><ModuleView module={FRAME} upto={Infinity} ghost={false} /></group>
              <group position={HINGE} ref={door}>
                <group position={[at(m)[0] - HINGE[0], at(m)[1], at(m)[2] - HINGE[2]]}>
                  <ModuleView module={LEAF} upto={Infinity} ghost={false} paint={paint} />
                </group>
              </group>
            </group>
          );
        }
        return (
          <group key={i} position={at(m)}>
            <ModuleView module={m} upto={Math.max(0, done)} ghost={jail.help && done >= 0 && done < m.steps.length} help paint={paint} />
          </group>
        );
      })}
      {after.steps.map((s, i) => (
        <group key={s.name} position={at(after)} ref={(el) => { crown.current[i] = el; }} visible={false}>
          <ModuleView module={CROWN[i]} upto={Infinity} ghost={false} paint={paint} />
        </group>
      ))}
    </group>
  );
}

/** the door as two modules, its frame and its leaf, and the line the leaf hangs from: its near edge, at the front */
const DOOR = JAIL_PLAN.modules.find((m) => m.asset === 'c5_door')!;
const FRAME: ModulePlan = { ...DOOR, steps: [DOOR.steps[0]] };
const LEAF: ModulePlan = { ...DOOR, steps: [DOOR.steps[1]] };
const HINGE: [number, number, number] = [at(DOOR)[0] + 0.4 * DOOR.stud!, 0, at(DOOR)[2] - 0.4 * DOOR.stud!];
/** how far it swings open, outward: a little past square */
const DOOR_SWING = 1.75;
/** ...and how much of that in a second (Cedric's march has a time of its own for it, which is longer: game/campaignMarch.ts) */
const DOOR_SPEED = 1.2;

/** his battlements as modules of one part each, to go up one at a time */
const CROWN: ModulePlan[] = JAIL_PLAN.after!.steps.map((s) => ({ ...JAIL_PLAN.after!, steps: [s] }));
