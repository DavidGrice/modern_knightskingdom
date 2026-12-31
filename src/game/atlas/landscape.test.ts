// What the land of the original's landscapes is made of, told by the pictures on it.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { kindNumber, LAND_KINDS, type KindGrid } from '@/lib/land';
import { pictureName } from '@/lib/modelPictures';
import { slope } from '@/testing/ground';
import { indexGround } from '../groundIndex';
import { kindsOf, plainOf, reliefOf } from './landscape';

/** a piece of land with this picture of the original's on it, or in this colour */
function land(x0: number, x1: number, y: number, look: number | string): THREE.Mesh {
  const mesh = slope(x0, x1, 0, 20, y);
  mesh.material = typeof look === 'number' ? new THREE.MeshStandardMaterial({ name: pictureName(look), map: new THREE.DataTexture(new Uint8Array(4), 1, 1) }) : new THREE.MeshStandardMaterial({ color: look });
  return mesh;
}
const surveyOf = (...pieces: THREE.Object3D[]) => indexGround(new THREE.Group().add(...pieces)).survey();
const at = ({ x0, z0, cols, kinds }: KindGrid, x: number, z = 10) => LAND_KINDS[kinds[(z - z0) * cols + x - x0]];

describe('the land of a landscape', () => {
  it('is what its picture shows', () => {
    const PICTURES = [[177, 'sand'], [184, 'grass'], [185, 'moss'], [187, 'rock'], [190, 'snow'], [189, 'bank'], [198, 'ochre'], [199, 'water']] as const;
    const kinds = kindsOf(surveyOf(...PICTURES.map(([picture], i) => land(i * 10, i * 10 + 10, 0, picture))), 'grass');
    expect(PICTURES.map((_, i) => at(kinds, i * 10 + 5))).toEqual(PICTURES.map(([, kind]) => kind));
  });

  it('is as the land beside it where a road or a stone lies on it, and what is beyond where it ends', () => {
    const kinds = kindsOf(surveyOf(land(0, 10, 0, 177), land(10, 12, 0.3, 164), land(12, 20, 0, 177)), 'none');
    expect([at(kinds, 5), at(kinds, 11), at(kinds, 15), at(kinds, -1)]).toEqual(['sand', 'sand', 'sand', 'none']);
    expect(at(kindsOf(surveyOf(land(0, 10, 0, 177)), 'grass'), -1)).toBe('grass');
  });

  it('is what each part of it shows where one mesh wears several pictures, as the ground does that closes its gaps', () => {
    const one = land(0, 20, 0, 184), rock = (land(0, 1, 0, 186).material as THREE.Material);
    const corners = [0, 10].flatMap((x) => [[x, 0], [x, 20], [x + 10, 20], [x, 0], [x + 10, 20], [x + 10, 0]].flatMap(([a, b]) => [a, 0, b]));
    one.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
    one.geometry.addGroup(0, 6, 0);
    one.geometry.addGroup(6, 6, 1);
    one.material = [one.material as THREE.Material, rock];
    expect([5, 15].map((x) => at(kindsOf(surveyOf(one), 'grass'), x))).toEqual(['grass', 'rock']);
  });

  it.each([[184, 'grass'], [188, 'snow']] as const)('goes on past its edge as the meadow all round it does: picture %i, %s', (picture, kind) => {
    const meadow = land(-40, 60, -1, picture), bowl = land(0, 20, 0, 186);
    bowl.position.z = 5;
    meadow.scale.z = 2;
    expect(plainOf(surveyOf(bowl, meadow))).toBe(kind);
    expect(plainOf(surveyOf())).toBe('grass'); // (there is none yet)
  });

  it('is a castle at a challenge ground where it is of stone and not of grass: a floor, and higher up a wall', () => {
    const pieces = [land(0, 10, 0, '#3f9a37'), land(10, 20, 18, '#9b9b9b'), land(20, 30, 24, '#9b9b9b'), land(30, 40, 24, 1), land(40, 50, 18, '#2f9b2f')];
    expect([5, 15, 25, 35, 45].map((x) => at(kindsOf(surveyOf(...pieces), 'none'), x))).toEqual(['grass', 'floor', 'wall', 'wall', 'grass']);
    // in an open world nothing is told by its colour: what the original's pictures do not show is no land of its own
    expect([15, 25].map((x) => at(kindsOf(surveyOf(...pieces), 'grass'), x))).toEqual(['grass', 'grass']);
  });

  it('has its heights as they were read', () => {
    const survey = surveyOf(land(0, 10, 7, 184));
    expect(reliefOf(survey)).toEqual({ x0: survey.x0, z0: survey.z0, step: 1, cols: survey.cols, rows: survey.rows, heights: survey.heights });
    expect(kindNumber('none')).toBe(0);
  });
});
