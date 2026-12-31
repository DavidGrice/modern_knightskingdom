import { afterEach, expect, it } from 'vitest';
import { worldEnv } from './env';
import { isDarkOut } from './nightLights';

afterEach(() => { Object.assign(worldEnv, { night: 0, under: 0 }); });

it('torches are lit as it gets dark, and put out once it is a good deal lighter; under the ground at any hour', () => {
  const lit = (night: number, was: boolean) => { worldEnv.night = night; return isDarkOut(was); };
  expect([lit(0.2, false), lit(0.45, false), lit(0.6, false), lit(0.45, true), lit(0.3, true)]).toEqual([false, false, true, true, false]);
  worldEnv.under = 1;
  expect(lit(0, false)).toBe(true);
});
