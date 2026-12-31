'use client';
// The lands of the realm's places (game/realm/plan.ts), all of them there at once, whether the player is in one, sees it from afar or
// is behind the realm's mountains: the original's eight worlds, each a bake (game/templateBake.ts), and the places the game has laid
// itself (components/places/). So one walks from one into the next. (What stands about in them is Scenery.tsx's.)
//
// They come one after the other once the game has begun, the one the player is in before all others and then the nearest, for each
// is a moment's work. Until it is there its square is a level field, and nobody gets into it.
import { Component, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentType, type ReactNode, type Ref } from 'react';
import * as THREE from 'three';
import { layWoods } from '@/game/atlas/atlas';
import { TEMPLATE_ARRIVAL_SPAWN, WORLD_DESTINATION_BY_ID } from '@/game/data/worlds';
import { homeGroundY, isLaid } from '@/game/ground';
import { forgetModel, useModel } from '@/game/models';
import { playerState } from '@/game/playerState';
import { ROAD_HALF } from '@/game/realm/country';
import { GATES } from '@/game/realm/lines.data';
import { roadOf } from '@/game/realm/mesh';
import { boxOf, depthIn, farFrom, inRealm, LOTS, lotOf, type RealmPlace } from '@/game/realm/plan';
import { easiest, layTrail } from '@/game/realm/trails';
import { wildPlace } from '@/game/wilds';
import { useGameStore } from '@/game/store/gameStore';
import { visitedBake } from '@/game/templateBake';
import { disposeObject3D } from '@/lib/disposeObject3D';
import { logError } from '@/lib/errorLog';
import JewelDeeps, { DayOnTheLake, DeepsFromAfar } from '../places/JewelDeeps';
import QueensGardens, { GardensFromAfar } from '../places/QueensGardens';
import WildPlace from '../places/WildPlace';
import { COUNTRY } from '../world/grass';
import { EARTH, geometryOf } from './Country';
import { useGroundVersion, useLand } from '../world/useGround';
import { useWorldFrame } from '../world/useWorldFrame';
import CedricsStorm from './CedricsStorm';
import IsleAfar from './IsleAfar';

function World({ place }: { place: RealmPlace }) {
  const dest = WORLD_DESTINATION_BY_ID[place], scene = useModel(dest.model);
  const { land, rest, trees } = useMemo(() => visitedBake(scene, dest), [scene, dest]);
  const ground = useRef<THREE.Group>(null);
  useLand(place, ground);
  useLayoutEffect(() => { layWoods(place, trees); }, [place, trees]);
  // (whoever leaves the game lets go of all it had on the graphics card, and of its file: lib/disposeObject3D.ts)
  useEffect(() => () => {
    disposeObject3D(land);
    disposeObject3D(rest);
    forgetModel(dest.model);
  }, [land, rest, dest.model]);
  return (
    <>
      {/* the ground there, and nothing else: whoever walks into anything in here stands on top of it */}
      <group ref={ground}><primitive object={land} /></group>
      <primitive object={rest} />
    </>
  );
}

/** The trail that goes from the road of the open country over the pass and down into the valley, or as the plan of a wild place has it. (The land is told from the middle of the
 *  map, as the trail is, and this is drawn within the square.) */
function Trail({ place }: { place: RealmPlace }) {
  const { x, z } = LOTS[place];
  const road = useMemo(() => {
    const line = wildPlace(place)?.wayIn.map(([ox, oz]) => [LOTS[place].x + ox, LOTS[place].z + oz] as const) ?? easiest(place, GATES[place], [TEMPLATE_ARRIVAL_SPAWN[place].x, TEMPLATE_ARRIVAL_SPAWN[place].z], homeGroundY);
    return line && { line, drawn: geometryOf(roadOf(line, ROAD_HALF, homeGroundY, !wildPlace(place))) };
  }, [place]);
  useEffect(() => {
    layTrail(place, road?.line ?? null);
    return () => { layTrail(place, null); road?.drawn.dispose(); };
  }, [place, road]);
  return road && <mesh name="a trail" geometry={road.drawn} material={EARTH} position={[-x, 0, -z]} receiveShadow />;
}

type Own = ComponentType<{ ground: Ref<THREE.Group>; over: Ref<THREE.Group> }>;
/** the places the game has laid itself: all of each, and what one sees of it from afar */
const OWN: Partial<Record<RealmPlace, { all: Own; afar: Own }>> = {
  'queens-gardens': { all: QueensGardens, afar: GardensFromAfar }, 'jewel-deeps': { all: JewelDeeps, afar: DeepsFromAfar },
};
function Laid({ place, of: Of }: { place: RealmPlace; of: Own }) {
  const ground = useRef<THREE.Group>(null), over = useRef<THREE.Group>(null);
  useLand(place, ground, over);
  return <Of ground={ground} over={over} />;
}
function Wild({ place, isWhole }: { place: RealmPlace; isWhole: boolean }) {
  const ground = useRef<THREE.Group>(null);
  useLand(place, ground);
  return <WildPlace place={place} ground={ground} isWhole={isWhole} />;
}
/** how near one has to come to such a place for all of it to be there, and how much farther off one is again before it goes (metres) */
const COMING = 260, GOING = 380;
function OwnPlace({ place }: { place: RealmPlace }) {
  const isIn = useGameStore((s) => s.destination === place), [isNear, setNear] = useState(false);
  useWorldFrame(() => {
    const { x, z } = playerState, isNow = inRealm(useGameStore.getState().destination) && farFrom(place, x, z) < (isNear ? GOING : COMING);
    if (isNow !== isNear) setNear(isNow);
  });
  const isWhole = isIn || isNear, own = OWN[place];
  if (!own) return <Wild place={place} isWhole={isWhole} />;
  const { all, afar } = own;
  return <Laid key={String(isWhole)} place={place} of={isWhole ? all : afar} />;
}

/** A place whose file is missing is no reason for all others to be: there is a field in its place, and nobody gets in. */
class OnItsOwn extends Component<{ place: string; onFail: () => void; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } { return { failed: true }; }
  override componentDidCatch(error: unknown): void {
    logError(error, `the land of ${this.props.place}`);
    this.props.onFail();
  }
  override render(): ReactNode { return this.state.failed ? null : this.props.children; }
}

/** the field in the square of a place whose land is not there yet */
function Field({ place }: { place: RealmPlace }) {
  const { halfX, halfZ } = LOTS[place];
  const field = useMemo(() => {
    const g = new THREE.PlaneGeometry(2 * halfX, 2 * halfZ).rotateX(-Math.PI / 2), uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * halfX / 35, uv.getY(i) * halfZ / 35);
    return g.setAttribute('soil', new THREE.BufferAttribute(new Float32Array(4 * uv.count), 4));
  }, [halfX, halfZ]);
  useEffect(() => () => field.dispose(), [field]);
  return <mesh name="a field" geometry={field} material={COUNTRY} />;
}

/** how long after one land is there the next is begun, and how long after the game has (ms): so that a picture or two are drawn
 *  in between */
const BETWEEN = 350, BEGIN = 1200;
const ALL = Object.keys(LOTS) as RealmPlace[];
/** which of them comes next, for a player at (x, z) of the realm, with some there or on their way */
export const nextLand = (there: readonly string[], x: number, z: number): RealmPlace | undefined => (
  ALL.filter((place) => !there.includes(place)).sort((a, b) => depthIn(boxOf(LOTS[b]), x, z) - depthIn(boxOf(LOTS[a]), x, z))[0]
);

export default function Lands() {
  const destination = useGameStore((s) => s.destination), isIndoors = useGameStore((s) => !!s.interior), laid = useGroundVersion();
  const [there, setThere] = useState<readonly RealmPlace[]>([]), [failed, setFailed] = useState<readonly string[]>([]);
  // where one is comes before all else
  const here = lotOf(destination) ? destination as RealmPlace : null;
  useLayoutEffect(() => { if (here) setThere((was) => (was.includes(here) ? was : [...was, here])); }, [here]);
  const isOneComing = there.some((place) => !isLaid(place) && !failed.includes(place));
  useEffect(() => {
    if (isOneComing || there.length === ALL.length) return;
    const wait = setTimeout(() => {
      const { x, z } = inRealm(useGameStore.getState().destination) ? playerState : { x: 0, z: 0 }, next = nextLand(there, x, z);
      if (next) setThere([...there, next]);
    }, there.length ? BETWEEN : BEGIN);
    return () => clearTimeout(wait);
  }, [there, isOneComing, laid]);
  return (
    <group name="the lands" visible={inRealm(destination) && !(isIndoors && !destination)}>
      {ALL.map((place) => {
        const { x, z } = LOTS[place], isThere = there.includes(place);
        return (
          <group key={place} name={place} position={[x, 0, z]}>
            {!isLaid(place) && <Field place={place} />}
            {isThere && (
              <OnItsOwn place={place} onFail={() => setFailed((was) => [...was, place])}>
                {!OWN[place] && isLaid(place) && <Trail place={place} />}
                <Suspense fallback={null}>{OWN[place] || wildPlace(place) ? <OwnPlace place={place} /> : <World place={place} />}</Suspense>
              </OnItsOwn>
            )}
          </group>
        );
      })}
      <group position={[LOTS['jewel-deeps'].x, 0, LOTS['jewel-deeps'].z]}><DayOnTheLake /></group>
      <IsleAfar />
      <CedricsStorm />
    </group>
  );
}
