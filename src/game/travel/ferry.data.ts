// Where the ferry to the Ember Isle lies, and where it puts one down (metres of the map). A leaf.
import { LOTS } from '../realm/plan';

const { x: hx, z: hz } = LOTS['lantern-harbor'], { x: ix, z: iz } = LOTS['ember-isle'];
/** beside the ferry's gangway */
export const ON_THE_PIER = { x: hx + 53.4, z: hz + 11.2 };
/** on land again, at either end, and the way one looks there */
export const PUT_DOWN = { 'lantern-harbor': { x: hx + 28, z: hz + 10, dx: -1, dz: 0 }, 'ember-isle': { x: ix - 54, z: iz + 128, dx: 0.35, dz: -0.94 } } as const;
