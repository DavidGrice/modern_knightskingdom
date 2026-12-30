'use client';
// The great hall of the keep, but for its walls (BuildingInteriorRoom.tsx) and what stands in it: the floor that the player's
// skills have laid, stone by stone, with its gems and clasps, and the window of every skill. The same floor is in the abilities
// window, where another is chosen; here one walks on it.
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { PLATE, STUD } from '@/game/brickwork/floors';
import { claspsOf, CLEAR, DYES, FLOOR_AT, gemsOf, glassOf, HALF, lightsOf, PANE, stonesOf, TILE, WINDOWS } from '@/game/brickwork/hall';
import { BRICK } from '@/game/brickwork/lay';
import type { Brick } from '@/game/data/builds';
import { INTERIORS } from '@/game/data/interiors';
import { GEM_LIGHTS, PANE_LIGHTS, SKILL_GLOWS } from '@/game/data/lights';
import { urlOf } from '@/game/data/modelSizes';
import { useModel } from '@/game/models';
import type { FloorId } from '@/game/mosaic/floors';
import { levelsOf, type Levels } from '@/game/mosaic/mosaic';
import { SKILL_IDS } from '@/game/mosaic/plates';
import { useGameStore } from '@/game/store/gameStore';
import { calm } from '@/lib/calm';
import { CrystalMaterial } from '@/lib/crystal';
import { HallStone, type About } from '@/lib/hallStone';
import { GOLD, PolishedMaterial } from '@/lib/polish';
import { same } from '@/lib/same';
import { tint } from '@/skins/paint';
import Brickwork from './Brickwork';
import type { Look } from './InstancedProps';
import Shine from './Shine';
import { useWorldFrame } from './useWorldFrame';

/** the hall as its floor mirrors it */
const ABOUT: About = {
  x: HALF.x * STUD, z: HALF.z * STUD, high: INTERIORS.keep.height,
  windows: WINDOWS.map(({ side, at, low }) => ({
    wall: ({ west: 0, east: 1, north: 2 } as const)[side], at: at * STUD, foot: low * BRICK * PLATE, head: (low + PANE.high + 1) * BRICK * PLATE, half: PANE.half * STUD,
  })),
};
const madeOf = <M extends THREE.Material>(material: M) => ({ material, renderOrder: 0 }) satisfies Look;
const stone = (bare = false) => madeOf(new HallStone(ABOUT, [FLOOR_AT.x * STUD, FLOOR_AT.z * STUD], bare));
/** the stones that lie there, those that come down just now, and those still to come */
const LYING = stone(), COMING = stone(), BARE = stone(true);
const PANES = madeOf(new CrystalMaterial({ emissiveIntensity: 0.85, roughness: 0.7 })), GEMS = madeOf(new CrystalMaterial({ emissiveIntensity: 0.6 })), GILT = madeOf(new PolishedMaterial(GOLD));

interface Floor { id: FloorId; levels: Levels }
/** the floor as it lay when it was last looked at, for as long as the game runs */
let seen: Floor | null = null;
/** whoever comes in has a moment to look up before the first stone falls (seconds) */
const A_MOMENT = 0.5;

/** The stones of the floor. Those that nobody has seen lie there yet come down in front of them: all of them on the first visit, or
 *  on another floor, and later on those of a new level. */
function Stones({ id, levels }: Floor) {
  useModel(urlOf(TILE)); // (none falls before there is anything to see of it)
  const turn = useRef({ id, levels, was: seen });
  if (turn.current.id !== id || turn.current.levels !== levels) turn.current = { id, levels, was: { id: turn.current.id, levels: turn.current.levels } };
  const { was } = turn.current;
  useEffect(() => { seen = { id, levels }; }, [id, levels]);
  const { bare, lying, coming } = useMemo(() => {
    const now = stonesOf(id, levels), old = new Set(was?.id === id ? stonesOf(id, was.levels).laid.map(({ at }) => at.join()) : []);
    const isNew = ({ at }: Brick) => !calm() && !old.has(at.join());
    return { bare: now.bare, lying: now.laid.filter((it) => !isNew(it)), coming: now.laid.filter(isNew) };
  }, [id, levels, was]);
  useLayoutEffect(() => { COMING.material.since.value = -A_MOMENT; }, [coming]);
  useWorldFrame((_, dt) => { COMING.material.since.value += dt; });
  return (
    <>
      <Brickwork of={bare} look={BARE} casts={false} />
      <Brickwork of={lying} look={LYING} casts={false} />
      <Brickwork of={coming} look={COMING} casts={false} />
    </>
  );
}

const ROUND = 'cylindrical/04_l614100', DARK = '#25282d';
/** how deep a jewel is set (plates): it is let in as far as to its widest, and one walks over it */
const SET = -2.1;
/** the gems, each in the floor round the home of its skill: a dark knob until its talent is open */
function Gems({ id, levels }: Floor) {
  const { knobs, gems, lights } = useMemo(() => {
    const all = gemsOf(id, levels), open = all.filter((gem) => gem.open);
    return {
      knobs: all.filter((gem) => !gem.open).map(({ at: [x, z] }): Brick => ({ what: ROUND, at: [x, -0.8, z], colour: DARK })),
      gems: open.map(({ skill, at: [x, z] }): Brick => ({ what: 'castle_accessories/00_l3015300', at: [x, SET, z], colour: SKILL_GLOWS[skill] })),
      lights: SKILL_IDS.flatMap((skill) => {
        const its = open.filter((gem) => gem.skill === skill), mean = (i: 0 | 1) => its.reduce((sum, { at }) => sum + at[i], 0) / its.length * STUD;
        return its.length ? [{ skill, share: its.length / 4, at: [mean(0), 0.5, mean(1)] as const }] : [];
      }),
    };
  }, [id, levels]);
  return (
    <>
      <Brickwork of={knobs} casts={false} />
      <Brickwork of={gems} look={GEMS} casts={false} />
      {lights.map(({ skill, share, at }) => <Shine key={skill} light={GEM_LIGHTS[skill]} position={at} share={() => share} />)}
    </>
  );
}

/** The clasps: a bowl between two homes with a hand to either side. Once it is shut the bowl is gold, and its hands have the colours
 *  of the two. */
function Clasps({ id, levels }: Floor) {
  const { open, shut } = useMemo(() => {
    const all = claspsOf(id, levels), bowl = ({ at: [x, z] }: (typeof all)[number], colour?: string): Brick => ({ what: 'cylindrical/08_l474000', at: [x, -0.5, z], colour });
    return {
      shut: all.filter((it) => it.shut).map((it) => bowl(it)),
      open: all.flatMap((it) => [
        ...(it.shut ? [] : [bowl(it, DARK)]),
        ...it.hands.map(([x, z], i): Brick => ({ what: ROUND, at: [x, -0.7, z], colour: it.shut ? DYES[it.pair[i]] : tint(DYES[it.pair[i]], -0.6) })),
      ]),
    };
  }, [id, levels]);
  return (
    <>
      <Brickwork of={open} casts={false} />
      <Brickwork of={shut} look={GILT} casts={false} />
    </>
  );
}

const _clear = new THREE.Color(CLEAR);
/** the windows, and the light that falls through them, on the floor and in what that mirrors */
function Windows({ id, levels }: Floor) {
  const glass = useMemo(() => glassOf(id, levels), [id, levels]), lights = useMemo(() => lightsOf(id, levels), [id, levels]);
  useLayoutEffect(() => {
    for (const { material } of [LYING, COMING]) lights.forEach(({ skill, lit }, i) => { material.panes.value[i].set(SKILL_GLOWS[skill]).lerp(_clear, 1 - lit).multiplyScalar(3); });
  }, [lights]);
  return (
    <>
      <Brickwork of={glass} look={PANES} casts={false} />
      {lights.map(({ skill, lit, at: [x, up, z] }) => <Shine key={skill} light={PANE_LIGHTS[skill]} position={[x * STUD, up * PLATE, z * STUD]} share={() => 0.15 + 0.85 * lit} />)}
    </>
  );
}

export default function GreatHall() {
  const id = useGameStore((s) => s.mosaic.floor), now = levelsOf(useGameStore((s) => s.xp)), kept = useRef(now);
  // (what one learns between two levels changes nothing here)
  if (!same(kept.current, now)) kept.current = now;
  const its: Floor = { id, levels: kept.current };
  return <><Suspense fallback={null}><Stones {...its} /></Suspense><Gems {...its} /><Clasps {...its} /><Windows {...its} /></>;
}
