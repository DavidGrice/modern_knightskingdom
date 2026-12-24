import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { layHomeGround, mountGround, unmountGround } from '@/game/ground';
import { useGameStore } from '@/game/store/gameStore';
import { plate } from '@/testing/ground';
import { placeCamera } from './cameraRig';

/** where the chase camera is, for a player who stands at the foot of a slope of 30 degrees that rises to the east behind
 *  him, and looks west and `down` (radians) */
function behind(x: number, y: number, z: number, down: number): THREE.Vector3 {
  const camera = new THREE.PerspectiveCamera();
  placeCamera(useGameStore.getState(), camera, { current: new THREE.Vector3(x, y + 1.7, z) }, { current: Math.PI / 2 }, { current: down });
  return camera.position;
}
const RISE = Math.tan(Math.PI / 6);

describe('the chase camera', () => {
  afterEach(() => { layHomeGround(null); unmountGround(); });

  it.each([['at home', null, 0, 0, 0], ['in another world', 'template-08', 3100, 12, 1000]] as const)('stays above the hillside behind the player: %s', (_, destination, x, y, z) => {
    useGameStore.setState({ cameraMode: 'third', destination });
    const slope = plate(x, y, z, 40, RISE);
    if (destination) mountGround(destination, slope); else layHomeGround(slope);
    for (const pitch of [0.4, 0, -0.4]) { // looking up at the sky, ahead, and down
      const at = behind(x, y, z, pitch), ground = y + (at.x - x) * RISE;
      expect(at.x - x).toBeGreaterThan(3);
      expect(at.y - ground).toBeGreaterThan(0.349);
    }
    expect(behind(x, y, z, 0.4).y - y).toBeCloseTo((behind(x, y, z, 0.4).x - x) * RISE + 0.35, 3); // (it would be under it)
  });

  it('is nowhere near the clouds while the ground of the world he goes to is not there yet', () => {
    useGameStore.setState({ cameraMode: 'third', destination: 'template-08' });
    mountGround('template-04', plate(3100, 60, 1000, 40)); // the ground of the one he left, as if it reached to there
    expect(behind(3100, 0, 1000, 0).y).toBeLessThan(4);
  });
});
