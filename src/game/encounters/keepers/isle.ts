// Who is to be found on the Ember Isle: the ferryman, and a smith who has come for the fire and stayed.
import { saying } from '../../data/villageTalk';
import { EAST, SOUTH, WEST } from '../../facing';
import { PLATE, STUD } from '../../wilds/helpers';
import { CAMP, LANDING } from '../../wilds/isle/plan';
import { wildY } from '../../wilds/land';
import { lookOf } from '../people';
import { ferryman } from './ferryman';
import type { Keeper } from './types';

const AT = { x: LANDING.x + 7, z: LANDING.z + 12 };
const ON_STAGE = (LANDING.up + 1) * PLATE - wildY('ember-isle', AT.x * STUD, AT.z * STUD);
export const ON_THE_ISLE: readonly Keeper[] = [
  { name: 'Ferryman Joss', what: 'sails back to the harbor', look: lookOf('Ferryman Joss', 'dark', false), at: [{ ...AT, yaw: WEST, high: ON_STAGE }], pages: () => ferryman('lantern-harbor')() },
  {
    name: 'Brand', what: 'a smith without a village', look: lookOf('Brand', 'pilgrim', false), habit: { clip: 'anim_r_lookup', lasts: 3, rests: [5, 11] },
    at: [{ x: Math.round((CAMP.x - 2.6) / STUD), z: Math.round((CAMP.z + 0.4) / STUD), yaw: EAST, stays: 20 }, { x: Math.round((CAMP.x + 3) / STUD), z: Math.round((CAMP.z - 6) / STUD), yaw: SOUTH, stays: 12 }],
    says: [
      saying('A smith pays half of all he earns for coal. Here the fire is free, and the neighbor keeps thieves away.', 'You mean the dragon?', 'I mean the dragon. I have never had a better one.', 'flame'),
      saying('It hears you run from a long way off. It hears you walk from close by. It has never heard anybody stand still.', 'And if it wakes up?', 'Then it is too late to stand still. Get behind a rock, keep moving, and go far away. It is too lazy to follow.', 'eye'),
      saying('Take nothing from its bed that you cannot carry at a walk. The gold slides when you touch it, and it sleeps with one ear on it.', 'Have you ever tried?', 'Once. This was a beard.', 'gold'),
    ],
  },
];
