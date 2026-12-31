'use client';
// The great hall of the keep, but for its walls (BuildingInteriorRoom.tsx) and what stands in it: the floor that the player's
// skills have laid, stone by stone, with its gems and clasps; the window of every skill; and on the walls the shield that one wears
// and the pictures that one has. All of them are in the abilities window too, where they are laid, poured and chosen.
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import * as THREE from 'three';
import { PLATE, STUD } from '@/game/brickwork/floors';
import { claspsOf, CLEAR, DYES, FLOOR_AT, gemsOf, glassOf, HALF, lightsOf, PANE, stonesOf, TILE, WINDOWS } from '@/game/brickwork/hall';
import { BANNERS, bannerStones, coloursOn, HUNG, pictureFrame, pictureStones, shieldFrame, shieldStones, type Hung } from '@/game/brickwork/hallWalls';
import { BRICK } from '@/game/brickwork/lay';
import type { Brick } from '@/game/data/builds';
import { INTERIORS } from '@/game/data/interiors';
import { GEM_LIGHTS, LIGHTS, PANE_LIGHTS, SKILL_GLOWS } from '@/game/data/lights';
import { urlOf } from '@/game/data/modelSizes';
import { useModel } from '@/game/models';
import type { FloorId } from '@/game/mosaic/floors';
import { has, levelsOf, lyingOn, type Levels } from '@/game/mosaic/mosaic';
import { PICTURE_IDS, PICTURE_STONES, type PictureId } from '@/game/mosaic/pictures';
import { SKILL_IDS } from '@/game/mosaic/plates';
import { readShield } from '@/game/mosaic/read';
import { useGameStore } from '@/game/store/gameStore';
import { onSessionReset } from '@/game/store/sessionHooks';
import { audio } from '@/lib/audio';
import { calm } from '@/lib/calm';
import { CrystalMaterial } from '@/lib/crystal';
import { HallStone, landing, type About } from '@/lib/hallStone';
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
/** what the stones are of that lie there, those that come down just now, and those still to come */
interface Looks { lying: ReturnType<typeof ofStone>; coming: ReturnType<typeof ofStone>; bare: ReturnType<typeof ofStone> }
const ofStone = (about: About | null, middle: readonly [x: number, z: number], bare = false) => madeOf(new HallStone(about, middle, bare));
const IN_THE_FLOOR = [FLOOR_AT.x * STUD, FLOOR_AT.z * STUD] as const;
const FLOOR: Looks = { lying: ofStone(ABOUT, IN_THE_FLOOR), coming: ofStone(ABOUT, IN_THE_FLOOR), bare: ofStone(ABOUT, IN_THE_FLOOR, true) };
/** ...and those on a wall. Each thing that hangs there has a clock of its own */
const LYING = ofStone(null, [0, 0]), BARE = ofStone(null, [0, 0], true);
const onAWall = (): Looks => ({ lying: LYING, coming: ofStone(null, [0, 0]), bare: BARE });
const SHIELD = onAWall(), PICTURES = Object.fromEntries(PICTURE_IDS.map((id) => [id, onAWall()])) as Record<PictureId, Looks>;
const PANES = madeOf(new CrystalMaterial({ emissiveIntensity: 0.85, roughness: 0.7 })), GEMS = madeOf(new CrystalMaterial({ emissiveIntensity: 0.6 }));
/** a jewel on a shield whose talent sleeps */
const DULL = madeOf(new CrystalMaterial({ emissiveIntensity: 0.06, roughness: 0.35 }));

interface Floor { id: FloorId; levels: Levels }
/** the stones of one mosaic, as they are now. Those of another `id` have nothing to do with them. (Keep its identity while nothing
 *  in it changes.) */
interface Mosaic { id: string; laid: readonly Brick[]; bare: readonly Brick[] }
/** each as it lay when it was last looked at, by its place in the hall, for as long as the game runs */
const seen = new Map<string, Mosaic>();
onSessionReset(() => seen.clear());
/** whoever comes in has a moment to look up before the first stone falls (seconds) */
const A_MOMENT = 0.5;
/** one hears a stone fall no more often than this, however many there are and wherever they do (milliseconds); and when one did last */
const APART = 130;
let heard = 0;
/** whether one did just now */
function hear(): boolean {
  const now = performance.now();
  if (now - heard < APART) return false;
  heard = now;
  audio.play('brick_link', 0.2);
  return true;
}
/** a stone by where it lies and by its colour: another plate on the same spot is another stone */
const nameOf = ({ at, colour }: Brick) => `${at.join()} ${colour}`;

/** The stones of a mosaic. Those that nobody has seen lie there yet come down in front of them: all of them on the first visit, or
 *  of another floor or shield, and later on those of a new level, or those that were poured since. */
function Stones({ place, of, looks: { lying: LIES, coming: COMES, bare: BED } }: { place: string; of: Mosaic; looks: Looks }) {
  useModel(urlOf(TILE)); // (none falls before there is anything to see of it)
  const { since } = COMES.material, turn = useRef<{ of: Mosaic; was: Mosaic | undefined }>({ of, was: seen.get(place) });
  // (what changed before any of it fell, one step after the other behind an open window, falls all together)
  if (turn.current.of !== of) turn.current = { of, was: since.value < 0 ? turn.current.was : turn.current.of };
  const { was } = turn.current;
  useEffect(() => { seen.set(place, of); }, [place, of]);
  const { lying, coming, lands } = useMemo(() => {
    const old = new Set(was?.id === of.id ? was.laid.map(nameOf) : []), isNew = (it: Brick) => !calm() && !old.has(nameOf(it));
    const news = of.laid.filter(isNew), { middle } = COMES.material, far = news.map(({ at: [x, , z] }) => Math.hypot(x * STUD - middle[0], z * STUD - middle[1])).sort((a, b) => a - b);
    return { lying: of.laid.filter((it) => !isNew(it)), coming: news, lands: news.length ? landing(far[0], far[far.length - 1]) : null };
  }, [of, was, COMES]);
  /** how many of them one can still hear: a few stones make no more noise than so many */
  const still = useRef(0);
  useLayoutEffect(() => { since.value = -A_MOMENT; still.current = coming.length; }, [since, coming]);
  // (none begins to fall behind an open window, such as the one in which another floor is chosen)
  useWorldFrame((_, dt) => {
    if (since.value < 0 && useGameStore.getState().panel !== 'none') return;
    since.value += dt;
    if (lands && still.current && since.value > lands[0] && since.value < lands[1] && hear()) still.current--;
  });
  return (
    <>
      <Brickwork of={of.bare} look={BED} casts={false} />
      <Brickwork of={lying} look={LIES} casts={false} />
      <Brickwork of={coming} look={COMES} casts={false} />
    </>
  );
}

function Ground({ id, levels }: Floor) {
  const of = useMemo((): Mosaic => ({ id, ...stonesOf(id, levels) }), [id, levels]);
  return <Stones place="floor" of={of} looks={FLOOR} />;
}

const ROUND = 'cylindrical/04_l614100', DARK = '#25282d', GILT = '#e3a81c';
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
  const clasps = useMemo(() => claspsOf(id, levels).flatMap(({ pair, at: [x, z], shut, hands }): Brick[] => [
    { what: 'cylindrical/08_l474000', at: [x, -0.5, z], colour: shut ? GILT : DARK },
    ...hands.map(([hx, hz], i): Brick => ({ what: ROUND, at: [hx, -0.7, hz], colour: shut ? DYES[pair[i]] : tint(DYES[pair[i]], -0.6) })),
  ]), [id, levels]);
  return <Brickwork of={clasps} casts={false} />;
}

const _clear = new THREE.Color(CLEAR);
/** the windows, and the light that falls through them, on the floor and in what that mirrors */
function Windows({ id, levels }: Floor) {
  const glass = useMemo(() => glassOf(id, levels), [id, levels]), lights = useMemo(() => lightsOf(id, levels), [id, levels]);
  useLayoutEffect(() => {
    for (const { material } of [FLOOR.lying, FLOOR.coming]) lights.forEach(({ skill, lit }, i) => { material.panes.value[i].set(SKILL_GLOWS[skill]).lerp(_clear, 1 - lit).multiplyScalar(3); });
  }, [lights]);
  return (
    <>
      <Brickwork of={glass} look={PANES} casts={false} />
      {lights.map(({ skill, lit, at: [x, up, z] }) => <Shine key={skill} light={PANE_LIGHTS[skill]} position={[x * STUD, up * PLATE, z * STUD]} share={() => 0.15 + 0.85 * lit} />)}
    </>
  );
}

/** what hangs on a wall: laid as if on a table, and then put up (game/brickwork/hallWalls.ts) */
const Put = ({ up: { at, yaw, tip }, children }: { up: Hung; children: ReactNode }) => (
  <group position={at as [number, number, number]} rotation={[tip, yaw, 0, 'YXZ']}><Suspense fallback={null}>{children}</Suspense></group>
);
/** from how far before it something on a wall is lit (metres) */
const BEFORE = 3.2;

function Picture({ id }: { id: PictureId }) {
  const poured = useGameStore((s) => s.mosaic.poured[id]), of = useMemo((): Mosaic => ({ id, ...pictureStones(id, poured) }), [id, poured]);
  return (
    <Put up={HUNG[id]}>
      <Brickwork of={pictureFrame(id)} casts={false} />
      <Stones place={id} of={of} looks={PICTURES[id]} />
      {/* (the more of it lies, the brighter it is) */}
      <Shine light={LIGHTS.picture} position={[0, BEFORE, 0]} share={() => 0.45 + 0.55 * of.laid.length / PICTURE_STONES} />
    </Put>
  );
}

/** the shield that one wears, over the throne, and banners in its colours down the hall */
function Shield({ levels }: { levels: Levels }) {
  const mosaic = useGameStore((s) => s.mosaic), { shield } = mosaic, now = useMemo(() => lyingOn(mosaic, levels), [mosaic, levels]), kept = useRef(now);
  // (what is poured into a picture changes nothing here)
  if (!same(kept.current, now)) kept.current = now;
  const laid = kept.current;
  const { of, jewels, awake } = useMemo(() => {
    const { jewels: dull, awake: bright, ...stones } = shieldStones(shield, laid, readShield(shield, laid, levels));
    return { of: { id: shield, ...stones } as Mosaic, jewels: dull, awake: bright };
  }, [shield, laid, levels]);
  const colours = coloursOn(laid).join(), banners = useMemo(() => bannerStones(colours.split(',') as ReturnType<typeof coloursOn>), [colours]);
  return (
    <>
      <Put up={HUNG.shield}>
        <Brickwork of={shieldFrame(shield)} casts={false} />
        <Stones place="shield" of={of} looks={SHIELD} />
        <Brickwork of={jewels} look={DULL} casts={false} />
        <Brickwork of={awake} look={GEMS} casts={false} />
        <Shine light={LIGHTS.picture} position={[0, BEFORE, 0]} share={() => 0.8} />
      </Put>
      {Object.entries(BANNERS).map(([side, up]) => (
        <Put key={side} up={up}><Brickwork of={banners.under} casts={false} /><Brickwork of={banners.laid} look={LYING} casts={false} /></Put>
      ))}
    </>
  );
}

export default function GreatHall() {
  const id = useGameStore((s) => s.mosaic.floor), now = levelsOf(useGameStore((s) => s.xp)), kept = useRef(now);
  // (what one learns between two levels changes nothing here)
  if (!same(kept.current, now)) kept.current = now;
  const its: Floor = { id, levels: kept.current }, mosaic = useGameStore((s) => s.mosaic);
  return (
    <>
      <Suspense fallback={null}><Ground {...its} /></Suspense><Gems {...its} /><Clasps {...its} /><Windows {...its} />
      <Shield levels={kept.current} />
      {PICTURE_IDS.filter((picture) => has(mosaic, picture)).map((picture) => <Picture key={picture} id={picture} />)}
    </>
  );
}
