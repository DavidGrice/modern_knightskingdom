'use client';
// The homestead's field and its water: the brook, and the waterways the player has dug. Terrain.tsx puts them together (and
// draws the natural pond).
import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useModel } from '@/game/models';
import { BROOK } from '@/game/data/world';
import { BANK_Y, PIT_DEPTH, WATER_BANK, WATER_Y } from '@/game/waterworks';
import { useGameStore } from '@/game/store/gameStore';
import { useAppStore } from '@/game/store/appStore';
import { meadowBake } from '@/game/templateBake';
import { materialsOf, meshesOf } from '@/lib/meshesOf';
import { digGrass, GRASS, GRASS_SHADOW, paintGrass } from './grass';
import { useGroundY } from './useGround';
import { useRippleTexture } from './useRippleTexture';

/** The land the homestead stands on is the one empty, level field among the original's landscapes, "The Far Meadow". It lies
 *  with its middle at the origin of the world and its ground at height 0 there (templateBake.ts). */
export function HomeMeadow() {
  const scene = useModel('/assets/worlds/template-09.glb');
  const { gl } = useThree();
  const waterways = useGameStore((s) => s.waterworks);
  useEffect(() => { digGrass(waterways); }, [waterways]);

  const field = useMemo(() => {
    const bake = meadowBake(scene);
    for (const mesh of meshesOf(bake)) {
      const [{ map }] = materialsOf(mesh) as THREE.MeshLambertMaterial[];
      // a ground is always looked along, where a picture without this is a blur. (How much of it the player wants is asked
      // once: it takes hold as the picture is first drawn.)
      if (map) map.anisotropy = Math.min(useAppStore.getState().settings.anisotropy, gl.capabilities.getMaxAnisotropy());
      paintGrass(map);
      mesh.material = GRASS;
      mesh.customDepthMaterial = GRASS_SHADOW;
    }
    return bake;
  }, [scene, gl]);

  return <primitive object={field} />;
}

// A brook running from a rocky spring northeast of the pond down into it.
// The brook surface reuses the pond's spr199 ripple (it reads as flat water);
// spr203 — the cascade strip copied for exactly this in the water-texture
// pass — dresses the spring itself as a small waterfall face pouring out of
// the rocks, which is what that sprite actually depicts. Purely cosmetic:
// shallow enough to splash through, no collision. Routed pond-edge →
// (140, 68), clear of the Keep's footprint, the fishing dock (southwest
// bank) and the build region.
export function Stream() {
  const brookTexture = useRippleTexture();
  const fallTexture = useRippleTexture('/assets/textures/water/spr203_64x128.png');
  // from the pond's northeast edge out to the spring mound (data/world.ts's
  // BROOK — shared with the pail-filling interact since Wave 5)
  const ax = BROOK.startX, az = BROOK.startZ;
  const bx = BROOK.endX, bz = BROOK.endZ;
  const dx = bx - ax, dz = bz - az;
  const len = Math.hypot(dx, dz);
  // plane length runs along local -Z once laid flat; the group yaw that
  // points -Z along (dx,dz) is this codebase's usual atan2(-dx,-dz)
  const yawAngle = Math.atan2(-dx, -dz);
  brookTexture.repeat.set(1, Math.round(len / 4));
  useFrame((_, dt) => {
    // visible pattern motion is OPPOSITE the offset drift: increasing
    // offset.y slides the sampled window up, so the image appears to move
    // down (-V). Brook -V points at the pond; the cascade face's +V is up.
    brookTexture.offset.y += dt * 0.12; // pattern drifts toward the pond
    fallTexture.offset.y += dt * 0.55;  // pattern pours DOWN the face
  });
  return (
    <group>
      <group position={[(ax + bx) / 2, 0.045, (az + bz) / 2]} rotation-y={yawAngle}>
        <mesh rotation-x={-Math.PI / 2}>
          <planeGeometry args={[2.4, len]} />
          <meshStandardMaterial
            map={brookTexture} color="#7fd0dd" roughness={0.35} metalness={0.1} transparent opacity={0.85}
          />
        </mesh>
      </group>
      {/* the spring: a rock cluster with a small spr203 cascade face */}
      <group position={[bx, 0, bz]} rotation-y={yawAngle}>
        {[[0, 0.45, -0.6], [0.9, 0.3, 0.1], [-0.85, 0.32, 0], [0.15, 0.28, 0.7]].map(([px, s, pz], i) => (
          <mesh key={i} position={[px as number, (s as number) * 0.7, pz as number]} castShadow>
            <dodecahedronGeometry args={[(s as number) * 2, 0]} />
            <meshStandardMaterial color="#8b8b90" roughness={1} flatShading />
          </mesh>
        ))}
        <mesh position={[0, 0.42, 0.55]} rotation-x={-0.35}>
          <planeGeometry args={[1.3, 0.9]} />
          <meshStandardMaterial
            map={fallTexture} color="#9fdce8" roughness={0.3} transparent opacity={0.9} side={THREE.DoubleSide}
          />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Wave 12 · the waterways the player has cut (game/waterworks.ts).
 *
 * Drawn exactly the way the natural POND (Terrain.tsx) is drawn — a sandy bank plate
 * with a rippling water plate a few centimetres above it, both lying ON the
 * meadow — because the home ground is one GLB bake and nothing in this
 * project performs runtime geometry surgery on it. What is genuinely real
 * about a dug waterway is everything except the hole: it blocks pathing, it
 * stops the player and the raiders, it refuses buildings, it costs gold and it
 * saves. Wave 31 · the group itself sits on the ground at its middle
 * rather than always at y=0, so a cut anywhere near a terrain region's rim reads
 * as lying ON that slope instead of floating at the meadow's own height — an
 * elevation-FOLLOWING overlay, still not a true excavated hole in the mesh
 * (see terrainRegions.ts's own header for why that stays out of scope).
 *
 * The ripple is loaded ONCE and cloned per cut, rather than shared outright:
 * `repeat` lives on the texture, so one shared instance would stretch a single
 * 256px tile the length of a 60m canal — a painted stripe, not water. A clone
 * carries its own repeat/offset over the same decoded image, and all of them
 * are drifted from the one `useFrame` here, at the pond's own rate, so a
 * four-sided moat reads as one body of water rather than four independently
 * flowing ones.
 */
const WATER_TILE = 4; // metres of surface per ripple tile — matches the brook's

export function DugWater() {
  const waterworks = useGameStore((s) => s.waterworks);
  const groundY = useGroundY();
  const base = useRippleTexture();
  // rebuilt only when the LIST changes (a cut, a fill, a load), which is also
  // where the previous clones are released — a moat dug and filled twenty times
  // over a long session would otherwise leave every one of its textures on the
  // GPU
  const patches = useMemo(() => {
    const made = waterworks.map((w) => {
      const t = base.clone();
      t.needsUpdate = true;
      t.repeat.set(Math.max(1, Math.round(w.halfX * 2 / WATER_TILE)), Math.max(1, Math.round(w.halfZ * 2 / WATER_TILE)));
      return { w, tex: t };
    });
    return made;
  }, [waterworks, base]);
  useEffect(() => () => { for (const p of patches) p.tex.dispose(); }, [patches]);
  useFrame((_, dt) => {
    for (const p of patches) {
      p.tex.offset.x += dt * 0.012;
      p.tex.offset.y += dt * 0.005;
    }
  });
  if (patches.length === 0) return null;
  return (
    <group>
      {patches.map(({ w, tex }) => {
        const { halfX: hx, halfZ: hz } = w; // as large as the hole in the grass (grass.ts)
        const outerX = w.halfX + WATER_BANK;
        const outerZ = w.halfZ + WATER_BANK;
        return (
          // Wave 31 · sampled once per cut rather than assumed flat — a
          // single point per rectangle, the same accepted simplification a
          // claimed destination plot's own ground level already uses.
          // BANK_Y/WATER_Y stay relative offsets laid on top of this,
          // unchanged.
          <group key={w.id} position={[w.x, groundY(null, w.x, w.z), w.z]}>
            {/* the dug earth thrown up round the cut, exactly the pond's own
                sand ring generalised from a circle to a rectangle. Wave 59
                (H3) · a real RING now (4 strips, picture-frame tiled with no
                gap/overlap) rather than one solid plate — a solid plate here
                would sit right above the new hole below and hide it all over
                again, the exact same occlusion failure one layer up. */}
            {[
              // north/south: full outer width, from the hole's own edge out
              // to the bank's outer edge (covers the corners)
              { pos: [0, BANK_Y, -(outerZ + hz) / 2] as const, w: outerX * 2, d: outerZ - hz },
              { pos: [0, BANK_Y, (outerZ + hz) / 2] as const, w: outerX * 2, d: outerZ - hz },
              // east/west: just the middle band between north/south (no
              // corner overlap)
              { pos: [(outerX + hx) / 2, BANK_Y, 0] as const, w: outerX - hx, d: hz * 2 },
              { pos: [-(outerX + hx) / 2, BANK_Y, 0] as const, w: outerX - hx, d: hz * 2 },
            ].map((strip, i) => (
              <mesh key={i} rotation-x={-Math.PI / 2} position={strip.pos} receiveShadow>
                <planeGeometry args={[strip.w, strip.d]} />
                <meshStandardMaterial color="#c9b878" roughness={1} />
              </mesh>
            ))}
            {/* the pit itself: four vertical walls from grade down to
                PIT_DEPTH at the hole's own edge, doubleSided since both the
                inward (seen from above/across) and — at a real dig's own
                shallow rim angles — occasionally outward face can be in
                view */}
            {[
              { pos: [0, -PIT_DEPTH / 2, -hz] as const, width: hx * 2, rotY: 0 },
              { pos: [0, -PIT_DEPTH / 2, hz] as const, width: hx * 2, rotY: 0 },
              { pos: [hx, -PIT_DEPTH / 2, 0] as const, width: hz * 2, rotY: Math.PI / 2 },
              { pos: [-hx, -PIT_DEPTH / 2, 0] as const, width: hz * 2, rotY: Math.PI / 2 },
            ].map((wall, i) => (
              <mesh key={i} position={wall.pos} rotation-y={wall.rotY} receiveShadow>
                <planeGeometry args={[wall.width, PIT_DEPTH]} />
                <meshStandardMaterial color="#7a6142" roughness={1} side={THREE.DoubleSide} />
              </mesh>
            ))}
            {/* Wave 59 (H3) addendum · water sits near the pit's own RIM
                (grade, y=0), not near its floor — WATER_Y is still "how far
                the water sits from the true ground plane" (y=0), the same
                small offset it always was above flat grade; only the visible
                walls/floor moved to PIT_DEPTH below, not the water's own
                natural resting level relative to grade. This reads as
                brim-full, per this const's own doc comment in waterworks.ts,
                rather than a dry pit with water pooled at the bottom. */}
            <mesh rotation-x={-Math.PI / 2} position-y={-WATER_Y}>
              <planeGeometry args={[hx * 2, hz * 2]} />
              <meshStandardMaterial
                map={tex} color="#7fd0dd" roughness={0.3} metalness={0.1} transparent opacity={0.92}
              />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}
