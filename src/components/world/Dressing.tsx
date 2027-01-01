'use client';
// What stands about in a room or a place, drawn from its list (game/data/dressing.ts).
import { Suspense, useMemo, type ReactNode } from 'react';
import type { Build } from '@/game/data/builds';
import { LAID, MODELS, isLaid, isMade, type LaidName, type MadeName, type SetDown } from '@/game/data/dressing';
import { groupBy } from '@/lib/groupBy';
import Campfire from './Campfire';
import Fireplace from './Fireplace';
import { InstancedLaid, type InstancedNode } from './InstancedProps';
import { OpeningProp } from './MovingPieces';
import Piece, { Laid } from './Piece';
import PropModel from './PropModel';
import { ToolRail, WeaponRail } from './Rail';
import ShotPile from './ShotPile';
import Torch from './Torch';

/** what is more than models and bricks */
const MAKERS: Record<Exclude<MadeName, LaidName>, () => ReactNode> = {
  crest: () => <Piece type="banner" />,
  torch: () => <Torch />,
  campfire: () => <Campfire />,
  fireplace: () => <Fireplace />,
  weaponRail: () => <WeaponRail />,
  toolRail: () => <ToolRail />,
  shot: () => <ShotPile />,
};

/** From how many on those of one kind in a list are drawn all at once: the wall round a ring is twenty panels, and each of them
 *  would be a few draws. */
const MANY = 5;
/** what of a list is drawn a kind at a time, and what by itself */
export function kindsOf(of: readonly SetDown[]): { many: [Build, InstancedNode[]][]; alone: readonly SetDown[] } {
  const buildOf = ({ what, colour, mirrored }: SetDown) => (isLaid(what) && !mirrored ? LAID[what](colour) : undefined);
  const kinds = groupBy(of, buildOf), isMany = (build: Build | undefined): build is Build => !!build && kinds.get(build)!.length >= MANY;
  return {
    many: [...kinds].flatMap(([build, those]) => (isMany(build) ? [[build, those.map(({ x, y, z, yaw = 0 }) => ({ x, y, z, yaw, scale: 1 }))]] : [])),
    alone: of.filter((thing) => !isMany(buildOf(thing))),
  };
}

/** all of a list, each where it was set down */
export default function Dressing({ of }: { of: readonly SetDown[] }) {
  const { many, alone } = useMemo(() => kindsOf(of), [of]);
  return (
    <>
      {/* (each goes by what it is and where: what is left of a list as something of it is taken away stays the same) */}
      {alone.map(({ what, x, y = 0, z, yaw = 0, mirrored, colour, open, livery }) => (
        <group key={`${what} ${x} ${y} ${z}`} position={[x, y, z]} rotation-y={yaw} scale-x={mirrored ? -1 : 1}>
          <Suspense fallback={null}>
            {isLaid(what) ? <Laid build={LAID[what](colour)} />
              : isMade(what) ? MAKERS[what]()
              : open === undefined ? <PropModel url={MODELS[what].model} livery={livery} /> : <OpeningProp url={MODELS[what].model} open={open} livery={livery} />}
          </Suspense>
        </group>
      ))}
      {many.map(([build, nodes], i) => <Suspense key={i} fallback={null}><InstancedLaid build={build} nodes={nodes} frustumCulled /></Suspense>)}
    </>
  );
}
