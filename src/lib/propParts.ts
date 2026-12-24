'use client';
// Extracts a single named sub-object out of a composite OBJ+MTL model (the
// extraction sometimes bundles unrelated pieces into one LCA/OBJ — e.g. the
// treasure chest inside the oc6095b3 jousting-set model, alongside a lance
// rack and horse gear that aren't wanted). Normalized the same way as
// PropModel's GLB props: stood upright, scaled to a target height, grounded.
import * as THREE from 'three';
import { meshesOf } from './meshesOf';
import { loadObjMtl, propFinish } from './obj/load';
import { normalizeUpright } from './obj/normalize';
import { castAndCatchShadows } from './shadows';

export type PropPartId = 'chest';

interface PropPartDef {
  base: string;   // folder containing the .obj/.mtl (and its textures/ subfolder)
  file: string;    // OBJ/MTL basename, no extension
  object: string;  // OBJ object name to keep
}

const PARTS: Record<PropPartId, PropPartDef> = {
  chest: { base: '/assets/props/parts/', file: 'oc6095b3', object: '004_OC_6095B3_Chest' },
};

const donorCache = new Map<string, Promise<THREE.Group>>();

function loadObjDonor(base: string, file: string): Promise<THREE.Group> {
  const key = base + file;
  let p = donorCache.get(key);
  if (!p) {
    p = loadObjMtl(base, file, propFinish);
    donorCache.set(key, p);
  }
  return p;
}

const partCache = new Map<PropPartId, Promise<THREE.Group | null>>();

/** Load one named part, normalized upright with feet/base at y=0, centered on x/z. */
export function loadPropPart(id: PropPartId, targetHeight: number): Promise<THREE.Group | null> {
  let p = partCache.get(id);
  if (!p) {
    const def = PARTS[id];
    p = loadObjDonor(def.base, def.file).then((donor) => {
      const inner = meshesOf(donor).find((mesh) => mesh.name === def.object)?.clone();
      if (!inner) return null;
      castAndCatchShadows(inner);
      return new THREE.Group().add(normalizeUpright(inner, targetHeight)); // stand upright (extraction convention), scaled, grounded
    });
    partCache.set(id, p);
  }
  return p;
}
