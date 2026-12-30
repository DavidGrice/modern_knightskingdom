// The homestead as a map has it.
import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { boxOfPoints, pieceOf, type Box, type Land } from '@/lib/land';
import { plate } from '@/testing/ground';
import { CULTIVATED_PLOTS } from '../data/cultivatedPlots';
import { GROUNDS } from '../data/grounds';
import { troddenR } from '../data/landTiers';
import { BROOK, FISHING_DOCK, POND } from '../data/world';
import { groundVersion, layHomeGround } from '../ground';
import { homeLand } from './home';

afterEach(() => { layHomeGround(null); });
const HERE: Box = { minX: -200, maxX: 200, minZ: -200, maxZ: 200 };
const kindAt = (land: Land, x: number, z: number) => pieceOf(land, HERE).kindAt(x, z);

describe('the homestead on a map', () => {
  it('is a meadow with trodden earth in the middle, the larger the more land they have, the pond and the brook', () => {
    const land = homeLand(groundVersion(), 0, []);
    expect([kindAt(land, 0, 0), kindAt(land, POND.x, POND.z), kindAt(land, 150, -150)]).toEqual(['earth', 'water', 'grass']);
    expect(kindAt(land, POND.x + POND.radius + 0.8, POND.z)).toBe('sand');
    expect(kindAt(land, (BROOK.startX + BROOK.endX) / 2, (BROOK.startZ + BROOK.endZ) / 2)).toBe('water');
    const earth = ({ patches }: Land) => { const { minX, maxX } = boxOfPoints(patches.find(({ kind }) => kind === 'earth')!.corners); return (maxX - minX) / 2; };
    expect([0, 3].map((tier) => earth(homeLand(groundVersion(), tier, [])))).toEqual([0, 3].map((tier) => expect.closeTo(troddenR(tier), 6)));
    expect(troddenR(3)).toBeGreaterThan(troddenR(0));
  });

  it('has the plots of land that something grows on, the dock, the huts of the village, and its road', () => {
    const { built, ways } = homeLand(groundVersion(), 0, []), pens = built.filter(({ kind }) => kind === 'pen');
    expect(pens.map(({ x, z }) => [x, z])).toEqual([...GROUNDS, ...CULTIVATED_PLOTS].map(({ x, z }) => [x, z]));
    const [dock] = built.filter(({ kind }) => kind === 'dock');
    expect(dock.halfZ * 2).toBeCloseTo(Math.hypot(FISHING_DOCK.endX - FISHING_DOCK.startX, FISHING_DOCK.endZ - FISHING_DOCK.startZ), 6);
    expect(built.some(({ kind }) => kind === 'house')).toBe(true);
    expect(ways.length).toBeGreaterThan(5);
  });

  it('has the water that the player has dug, with a bank round it', () => {
    const land = homeLand(groundVersion(), 0, [{ id: 'moat', x: -60, z: -20, halfX: 6, halfZ: 2 }] as never);
    expect([kindAt(land, -60, -20), kindAt(land, -60, -17.2), kindAt(land, -60, -14)]).toEqual(['water', 'sand', 'grass']);
  });

  it('knows its hills once they are laid, and no hollow under the meadow, for that is where their feet are sunk', () => {
    expect(homeLand(groundVersion(), 0, []).relief).toBeUndefined();
    layHomeGround(new THREE.Group().add(plate(-100, 12, -94, 30), plate(0, -3, -94, 30)));
    const piece = pieceOf(homeLand(groundVersion(), 0, []), HERE);
    expect([piece.heightAt(-100, -94), piece.heightAt(0, -94), piece.heightAt(100, 100)]).toEqual([12, 0, 0]);
  });
});
