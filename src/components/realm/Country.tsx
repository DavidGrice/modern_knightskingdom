'use client';
// The open country (game/realm/): its ground, the sea and the river, its roads and its woods, drawn wherever the player is in the
// realm. The homestead's level field is part of it; whatever else is there of the homestead is Terrain.tsx's.
//
// None of it is loaded. Its ground is made piece by piece, one or two in each picture, those by the player first: near by in all of
// its squares, and in larger ones where it is far off (LEVELS). Nothing is there twice, and nobody waits for any of it: what
// people stand on is worked out by game/realm/country.ts, whether it is drawn yet or not.
import { Suspense, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useModel } from '@/game/models';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import { countryY, CELL, PIECE, PIECES, REACH, ROAD_HALF } from '@/game/realm/country';
import { ROADS } from '@/game/realm/lines.data';
import { groundOf, roadOf, seaRound, waterOf, type Drawn, type DrawnGround } from '@/game/realm/mesh';
import { treesIn, treesNear, type Grown } from '@/game/realm/woods';
import { playerState } from '@/game/playerState';
import { inRealm } from '@/game/realm/plan';
import { materialsOf, meshesOf } from '@/lib/meshesOf';
import { UNIT } from '@/lib/scale';
import { COUNTRY, digGrass, growGrass, paintGrass } from '../world/grass';
import { InstancedProp } from '../world/InstancedProps';
import { useRippleTexture } from '../world/useRippleTexture';
import { useWorldFrame } from '../world/useWorldFrame';

export function geometryOf({ position, normal, uv, index, ...more }: Drawn & Partial<Pick<DrawnGround, 'soil'>> & { color?: number[] }): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), of = (numbers: number[], size: number) => new THREE.Float32BufferAttribute(numbers, size);
  g.setAttribute('position', of(position, 3));
  g.setAttribute('normal', of(normal, 3));
  g.setAttribute('uv', of(uv, 2));
  if (more.soil) g.setAttribute('soil', of(more.soil, 4));
  if (more.color) g.setAttribute('color', of(more.color, 4));
  g.setIndex(index);
  g.computeBoundingSphere();
  return g;
}

/** a side of a piece (metres) */
const WIDE = PIECE * CELL;
/** how far from a piece, at the most, it is drawn in squares of so many cells (metres) */
const LEVELS = [{ step: 1, to: 150 }, { step: 2, to: 620 }, { step: 4, to: Infinity }] as const;
/** a piece that is drawn as finely as this says stays so until it is so many times farther off: whoever walks to and fro there has
 *  it made once */
const STAYS = 1.25;
/** how long the making of pieces may take in one picture (ms); one is made in any case */
const BUDGET = 4;

/** how far one has to go from where there was nothing left to make for it to be looked up again (metres) */
const LOOKS_AGAIN = 6;

interface Tile { px: number; pz: number; level: number; ground: THREE.Mesh | null; made: boolean }
/** how far (x, z) is from a piece; 0 within it */
const farFromTile = ({ px, pz }: Tile, x: number, z: number): number => {
  const [x0, z0] = [REACH.x0 + px * WIDE, REACH.z0 + pz * WIDE];
  return Math.hypot(Math.max(x0 - x, 0, x - x0 - WIDE), Math.max(z0 - z, 0, z - z0 - WIDE));
};
/** which of LEVELS a piece is to be drawn at, which is at one of them now (-1: not at all yet) */
export function levelFor(far: number, now: number): number {
  const to = LEVELS.findIndex(({ to: most }) => far <= most);
  return now >= 0 && now < to && far <= LEVELS[now].to * STAYS ? now : to;
}

/** Earth, for the roads: laid over whatever ground is as high as it. */
export const EARTH = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
/** What a tree looks like from afar: a dark cone, which close by is hidden in the tree itself. It is as large as that is at the
 *  size of a brick, stands on the ground, and has no floor. */
const LEAF = new THREE.MeshLambertMaterial({ color: '#2c6b2a' });
const coneOf = (wide: number, high: number) => new THREE.ConeGeometry(wide * UNIT * 0.4, high * UNIT * 0.93, 5, 1, true).translate(0, high * UNIT * 0.465, 0);
const TALL = { url: '/assets/props/scenery/l347100.glb', cone: coneOf(33, 60.8) }, LOW = { url: '/assets/props/scenery/l243500.glb', cone: coneOf(23.5, 38.4) };
/** how far one sees them, and how many pieces of the ground to a side have theirs drawn together */
const WOODS_SEEN = 1700, TOGETHER = 2;

/** All of the country that is made here, in one group: the pieces of its ground, each of them another one as the player comes near
 *  it, the water on them, the roads, and the woods as they are seen from afar. */
export class Made {
  readonly group = new THREE.Group();
  private readonly tiles: Tile[] = Array.from({ length: PIECES.x * PIECES.z }, (_, i) => ({ px: i % PIECES.x, pz: Math.floor(i / PIECES.x), level: -1, ground: null, made: false }));
  private readonly roads = ROADS.map((line) => ({ line, made: false }));
  private readonly woods = this.tiles.filter(({ px, pz }) => px % TOGETHER === 0 && pz % TOGETHER === 0)
    .map(({ px, pz }) => ({ px, pz, x: REACH.x0 + (px + TOGETHER / 2) * WIDE, z: REACH.z0 + (pz + TOGETHER / 2) * WIDE, meshes: null as THREE.InstancedMesh[] | null }));

  /** where the player was when there was nothing left to make */
  private done: { x: number; z: number } | null = null;

  constructor(private readonly water: THREE.Material) {
    this.group.matrixAutoUpdate = false;
  }

  /** The player is at (x, z): makes what is most missing, for `ms` at the most. Whether there is anything left to make. */
  follow(x: number, z: number, ms = BUDGET): boolean {
    if (this.done && Math.hypot(x - this.done.x, z - this.done.z) < LOOKS_AGAIN) return false;
    this.done = null;
    for (const wood of this.woods) for (const mesh of wood.meshes ?? []) mesh.visible = Math.hypot(wood.x - x, wood.z - z) < WOODS_SEEN;
    const till = performance.now() + ms;
    for (let first = true; first || performance.now() < till; first = false) {
      const next = this.next(x, z);
      if (!next) { this.done = { x, z }; return false; }
      next();
    }
    return true;
  }

  /** what is to be made next: ground where there is none, the nearest first; then roads, and woods; and then what ought to be finer,
   *  or need not be so fine any more */
  private next(x: number, z: number): (() => void) | null {
    const due = this.tiles.map((tile) => ({ tile, far: farFromTile(tile, x, z) })).filter(({ tile, far }) => levelFor(far, tile.level) !== tile.level);
    const nearest = (those: typeof due) => those.reduce<(typeof due)[number] | null>((best, it) => (!best || it.far < best.far ? it : best), null);
    const make = (it: (typeof due)[number] | null) => it && (() => this.makeTile(it.tile, levelFor(it.far, it.tile.level)));
    const none = make(nearest(due.filter(({ tile }) => tile.level < 0)));
    if (none) return none;
    const road = this.roads.find(({ made }) => !made);
    if (road) return () => { road.made = true; this.add(new THREE.Mesh(geometryOf(roadOf(road.line, ROAD_HALF, countryY)), EARTH)); };
    const wood = this.woods.filter(({ meshes }) => !meshes).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
    if (wood) return () => { wood.meshes = this.plant(wood.px, wood.pz); };
    return make(nearest(due));
  }

  private makeTile(tile: Tile, level: number): void {
    const { px, pz } = tile;
    if (!tile.made) {
      const water = waterOf(px, pz);
      if (water) this.add(new THREE.Mesh(geometryOf(water), this.water));
      tile.made = true;
    }
    tile.level = level;
    const ground = groundOf(px, pz, LEVELS[level].step);
    if (tile.ground && ground) {
      tile.ground.geometry.dispose();
      tile.ground.geometry = geometryOf(ground);
    } else if (ground) {
      tile.ground = new THREE.Mesh(geometryOf(ground), COUNTRY);
      this.add(tile.ground);
    }
  }

  private plant(px: number, pz: number): THREE.InstancedMesh[] {
    const trees = Array.from({ length: TOGETHER * TOGETHER }, (_, i) => treesIn(px + (i % TOGETHER), pz + Math.floor(i / TOGETHER))).flat();
    const at = new THREE.Matrix4(), spot = new THREE.Vector3(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), size = new THREE.Vector3();
    return [TALL, LOW].flatMap(({ cone }, kind) => {
      const those = trees.filter(({ tall }) => tall === !kind);
      if (!those.length) return [];
      const mesh = new THREE.InstancedMesh(cone, LEAF, those.length);
      those.forEach(({ x, y, z, yaw, scale }, i) => mesh.setMatrixAt(i, at.compose(spot.set(x, y, z), turn.setFromAxisAngle(up, yaw), size.setScalar(scale))));
      mesh.computeBoundingSphere();
      mesh.name = 'woods from afar';
      this.add(mesh);
      return [mesh];
    });
  }

  private add(mesh: THREE.Mesh): void {
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    this.group.add(mesh);
  }

  dispose(): void {
    for (const mesh of this.group.children as THREE.Mesh[]) {
      if (mesh instanceof THREE.InstancedMesh) mesh.dispose(); // (its cone is everybody's)
      else mesh.geometry.dispose();
    }
    this.group.clear();
  }
}

/** how far out the sea goes on past the last piece: farther than anybody sees */
const SEA = 6000;

function GroundAndWater() {
  const ripple = useRippleTexture();
  // (as the pond's at home, but one sees less far down)
  const material = useMemo(() => new THREE.MeshStandardMaterial({ map: ripple, color: '#5fb3c8', roughness: 0.35, metalness: 0.1, transparent: true, opacity: 0.86 }), [ripple]);
  const made = useMemo(() => new Made(material), [material]), sea = useMemo(() => geometryOf(seaRound(SEA)), []);
  useEffect(() => () => { made.dispose(); material.dispose(); }, [made, material]);
  useEffect(() => () => sea.dispose(), [sea]);
  useWorldFrame((_, dt) => {
    if (inRealm(useGameStore.getState().destination)) made.follow(playerState.x, playerState.z);
    ripple.offset.x += dt * 0.012;
    ripple.offset.y += dt * 0.005;
  });
  return (
    <>
      <primitive object={made.group} />
      <mesh name="the sea" geometry={sea} material={material} />
    </>
  );
}

/** Within so far of the player there are the trees themselves; after so many metres they are gathered anew. */
const NEAR = 170, MOVED = 24;

function Trees() {
  const [near, setNear] = useState<{ x: number; z: number; tall: Grown[]; low: Grown[] }>({ x: Infinity, z: Infinity, tall: [], low: [] });
  useWorldFrame(() => {
    const { x, z } = playerState;
    if (!inRealm(useGameStore.getState().destination) || Math.hypot(x - near.x, z - near.z) < MOVED) return;
    const trees = treesNear(x, z, NEAR);
    setNear({ x, z, tall: trees.filter(({ tall }) => tall), low: trees.filter(({ tall }) => !tall) });
  });
  return (
    <group name="the woods">
      <Suspense fallback={null}>
        <InstancedProp url={TALL.url} nodes={near.tall} />
        <InstancedProp url={LOW.url} nodes={near.low} />
      </Suspense>
    </group>
  );
}

/** The picture that the grass wears: the original's own, off the one empty, level field among its landscapes, "The Far Meadow". */
function Picture() {
  const scene = useModel(FAR_MEADOW), { gl } = useThree();
  useEffect(() => {
    const map = meshesOf(scene).flatMap(materialsOf).map((material) => (material as THREE.MeshLambertMaterial).map).find(Boolean);
    // a ground is always looked along, where a picture without this is a blur. (How much of it the player wants is asked once: it
    // takes hold as the picture is first drawn.)
    if (map) map.anisotropy = Math.min(useAppStore.getState().settings.anisotropy, gl.capabilities.getMaxAnisotropy());
    paintGrass(map ?? null);
  }, [scene, gl]);
  return null;
}
const FAR_MEADOW = '/assets/worlds/template-09.glb';

export default function Country() {
  // from inside a room nobody sees it, and the floor of the great hall has a bed that lies lower than the field; nor does anybody
  // from behind a door that leads out of the realm
  const isSeen = useGameStore((s) => !s.interior && inRealm(s.destination)), waterways = useGameStore((s) => s.waterworks);
  // (they are dug through it at home)
  useEffect(() => { digGrass(waterways); }, [waterways]);
  // whoever comes back finds the grass as it has become meanwhile, and sees a season come that comes while they are there
  useLayoutEffect(() => { growGrass(Infinity); }, []);
  useWorldFrame((_, dt) => { growGrass(dt); });
  return (
    <group name="the open country" visible={isSeen}>
      <Suspense fallback={null}><Picture /></Suspense>
      <GroundAndWater />
      <Trees />
    </group>
  );
}
