'use client';
import { Suspense, useMemo } from 'react';
import { useGameStore } from '@/game/store/gameStore';
import type { Build } from '@/game/data/builds';
import { allRocks, rockAt, STUMP } from '@/game/data/landBuilds';
import { groupBy } from '@/lib/groupBy';
import { UNIT, WORLD_SCALE } from '@/lib/scale';
import { InstancedLaid, InstancedProp, type InstancedNode } from './InstancedProps';
import { useGroundY } from './useGround';
import type { ResourceNodeState } from '@/game/types';

// Spring/Summer/Autumn/Winter tree tints, multiplied against the model's own
// baked foliage color. A multiply can only darken/shift hue, never brighten
// past the original — so "snow dusted" winter trees aren't achievable this
// way, but a clearly colder, darker slate tone reads as wintry well enough
// without needing new geometry for actual snow caps. Spring/summer stay at
// (or very near) neutral white, i.e. the model's own real baked color.
const SEASON_TREE_TINT = ['#ffffff', '#f2f5df', '#dc9a4d', '#93a8c0'];

/** A tree is no larger here than those that grow in the other worlds, and they are as large as their landscapes: beside a
 *  minifigure even the great pine is hardly more than a bush (lib/scale.ts). */
const GROWN = WORLD_SCALE / UNIT;

// Every living tree sharing one model url renders as instances of that one
// normalized GLB (see InstancedProps.tsx) instead of its own PropModel — same
// look, a fraction of the draw calls once the forest count grows.
function TreeGroup({ url, nodes }: { url: string; nodes: ResourceNodeState[] }) {
  const season = useGameStore((s) => s.season);
  const tint = SEASON_TREE_TINT[season];
  const groundY = useGroundY();
  const instances: InstancedNode[] = useMemo(
    () => nodes.map((n) => ({
      // shrink slightly as it takes damage
      x: n.x, z: n.z, y: groundY(n.world, n.x, n.z), yaw: n.yaw, scale: GROWN * n.scale * (0.7 + 0.3 * (n.hitsLeft / 3)), color: tint,
    })),
    [nodes, tint, groundY],
  );
  // frustumCulled=false: one ground's living trees are a small, compact
  // cluster (see InstancedProp's own doc) — the historical case this
  // opt-out was validated for.
  return <InstancedProp url={url} nodes={instances} frustumCulled={false} />;
}

/** What there is of one build among the nodes, all drawn at once: rocks of one size that were struck as often, or the stumps of
 *  the trees that were felled. (Culled, unlike the trees and the herbs: the player is very often nowhere near a quarry.) */
function LaidGroup({ build, nodes }: { build: Build; nodes: readonly ResourceNodeState[] }) {
  const groundY = useGroundY();
  const instances: InstancedNode[] = useMemo(
    () => nodes.map((n) => ({ x: n.x, z: n.z, y: groundY(n.world, n.x, n.z), yaw: n.yaw, scale: 1 })),
    [nodes, groundY],
  );
  return <InstancedLaid build={build} nodes={instances} frustumCulled />;
}

const HERB_URL = '/assets/props/scenery/l374100.glb';

// O6 · they did not stop existing at night — they stopped being visible.
// respawnAt/hitsLeft (the actual persistence state) have no time-of-day
// component anywhere in the store; a flower in the grass is just genuinely
// hard to see by night. `selfLit` keeps it findable without changing what
// "persist" actually meant here — the data was always there.
function HerbGroup({ nodes }: { nodes: ResourceNodeState[] }) {
  const groundY = useGroundY();
  const instances: InstancedNode[] = useMemo(
    () => nodes.map((n) => ({ x: n.x, z: n.z, y: groundY(n.world, n.x, n.z), yaw: n.yaw, scale: n.scale })),
    [nodes, groundY],
  );
  // frustumCulled=false: one meadow's herbs are a small, compact cluster —
  // see TreeGroup's identical note above.
  return <InstancedProp url={HERB_URL} nodes={instances} selfLit frustumCulled={false} />;
}

/** the bricks that a node is laid of as it is now: a rock, or a tree that was felled */
const laidAs = (n: ResourceNodeState): Build | undefined => (
  n.kind === 'rock' && n.respawnAt === null ? rockAt(n) : n.kind === 'tree' && n.respawnAt !== null ? STUMP : undefined
);

const ALL_LAID = [STUMP, ...allRocks()];

export default function ResourceNodes() {
  const allNodes = useGameStore((s) => s.nodes);
  const destination = useGameStore((s) => s.destination);
  // Wave 5 · instance-separation doctrine, the same filter Buildings.tsx
  // already applies: a node belongs to wherever it seeded
  // (ResourceNodeState.world, absent/null = home). Every node was being drawn
  // and instanced no matter which world the player stood in — and away from
  // home they were never even interactable (findTarget's destination branch
  // returns before the node loop), so it was pure cost. Home is unchanged:
  // nothing at the homestead sets `world`, so this stays true for all of it.
  const nodes = useMemo(
    () => allNodes.filter((n) => (n.world ?? null) === (destination ?? null)),
    [allNodes, destination],
  );
  const { treesByUrl, laid, herbs } = useMemo(() => ({
    treesByUrl: [...groupBy(nodes.filter((n) => n.kind === 'tree' && n.respawnAt === null), (n) => n.model!)],
    laid: groupBy(nodes, laidAs),
    herbs: nodes.filter((n) => n.kind === 'herb' && n.respawnAt === null),
  }), [nodes]);
  return (
    <group>
      <Suspense fallback={null}>
        {treesByUrl.map(([url, list]) => <TreeGroup key={url} url={url} nodes={list} />)}
        <HerbGroup nodes={herbs} />
        {ALL_LAID.map((build, i) => laid.has(build) && <LaidGroup key={i} build={build} nodes={laid.get(build)!} />)}
      </Suspense>
    </group>
  );
}
