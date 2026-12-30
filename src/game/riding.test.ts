import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SADDLE_Y } from '@/lib/horses';
import { UNIT } from '@/lib/scale';
import { EYE_HEIGHT } from './data/world';
import { EAST, NORTH, SOUTH, WEST } from './facing';
import {
  canStable, dismountHorse, eyeHeight, horseIsHere, horseOnOffer, horses, mountHorse, registerHorse, resetRiding, ridingState, seesFromWithin,
  stableHorse, stabledHorses,
} from './riding';

afterEach(() => {
  resetRiding();
  for (const id of Object.keys(horses)) delete horses[id];
  stabledHorses.ids = [];
  stabledHorses.assigned = {};
});

describe('a horse and the scene it lives in', () => {
  it('is recorded when the horse is first registered: a destination, or the homestead when none is named', () => {
    expect(registerHorse('herd', 'a.glb', -50, 8).world).toBeNull();
    expect(registerHorse('steed', 'b.glb', 1322.5, 994.25, 'template-02').world).toBe('template-02');
  });

  it('is kept: registering the horse again neither moves it nor rehouses it', () => {
    const first = registerHorse('steed', 'b.glb', 1, 2, 'template-02');
    const again = registerHorse('steed', 'b.glb', 30, 40);
    expect(again).toBe(first);
    expect([again.x, again.z, again.homeX, again.homeZ, again.world]).toEqual([1, 2, 1, 2, 'template-02']);
  });

  it('decides where the horse is: there, and in no other scene', () => {
    const herd = registerHorse('herd', 'a.glb', -50, 8);
    const steed = registerHorse('steed', 'b.glb', 1322.5, 994.25, 'template-02');
    // the store's `destination` is null at home; a caller with none to hand passes undefined
    for (const home of [null, undefined]) {
      expect(horseIsHere(herd, home)).toBe(true);
      expect(horseIsHere(steed, home)).toBe(false);
    }
    expect(horseIsHere(steed, 'template-02')).toBe(true);
    expect(horseIsHere(herd, 'template-02')).toBe(false);
    // a scene whose ground lies over the steed's field, in the same coordinates, is still another scene
    for (const elsewhere of ['template-01', 'template-03', 'dungeon', 'arena']) {
      expect(horseIsHere(steed, elsewhere)).toBe(false);
      expect(horseIsHere(herd, elsewhere)).toBe(false);
    }
  });

  it('is not changed by a ride: getting off moves the horse and its home, not its scene', () => {
    const steed = registerHorse('steed', 'b.glb', 1322.5, 994.25, 'template-02');
    mountHorse('steed');
    expect(steed.mounted).toBe(true);
    dismountHorse(1310, 980, 0);
    expect([steed.x, steed.z, steed.homeX, steed.homeZ, steed.mounted]).toEqual([1311.2, 980, 1311.2, 980, false]);
    expect(steed.world).toBe('template-02');
  });

  it("is where its rider gets off: at their right hand, clear of them, and looking where they look", () => {
    for (const yaw of [NORTH, WEST, SOUTH, EAST, 0.7]) {
      const horse = registerHorse('herd', 'a.glb', -50, 8);
      mountHorse('herd');
      dismountHorse(4, 6, yaw);
      // (their right is a quarter turn to the right of the way they look, and what a model's turn of 0 looks along is +z)
      expect([horse.x - 4, horse.z - 6], `${yaw}`).toEqual([expect.closeTo(-1.2 * Math.sin(yaw - Math.PI / 2), 9), expect.closeTo(-1.2 * Math.cos(yaw - Math.PI / 2), 9)]);
      expect([Math.sin(horse.yaw), Math.cos(horse.yaw)]).toEqual([expect.closeTo(-Math.sin(yaw), 9), expect.closeTo(-Math.cos(yaw), 9)]);
    }
  });
});

describe("a rider's eyes", () => {
  it('are over the ground by the height of the saddle more than those of somebody on foot, and over the ears of the horse', () => {
    registerHorse('herd', 'a.glb', -50, 8);
    expect(eyeHeight()).toBe(EYE_HEIGHT);
    mountHorse('herd');
    expect(eyeHeight() - EYE_HEIGHT).toBeCloseTo(SADDLE_Y, 9);
    const ears = { up: 59.2 * UNIT, ahead: 1.1 }; // (metres: the tips of them, before the rider)
    expect(THREE.MathUtils.radToDeg(Math.atan2(ears.up - eyeHeight(), ears.ahead)), 'so far below what they look at').toBeLessThan(-5);
    dismountHorse(0, 0, 0);
    expect(eyeHeight()).toBe(EYE_HEIGHT);
  });

  it('are as low as they lie who have been thrown off, and they see with them there, whichever view they have chosen', () => {
    registerHorse('herd', 'a.glb', -50, 8);
    expect(seesFromWithin()).toBe(false);
    mountHorse('herd');
    expect(seesFromWithin()).toBe(true);
    dismountHorse(0, 0, 0);
    ridingState.thrown = 0.45;
    expect([eyeHeight(), seesFromWithin()]).toEqual([0.45, true]);
    resetRiding();
    expect([eyeHeight(), seesFromWithin()]).toEqual([EYE_HEIGHT, false]);
  });
});

describe('the horse E offers', () => {
  it('is one that lives in the scene the player is in', () => {
    const herd = registerHorse('herd', 'a.glb', -50, 8);
    const steed = registerHorse('steed', 'b.glb', 1322.5, 994.25, 'template-02');
    expect(horseOnOffer(herd, null)).toBe(true);
    expect(horseOnOffer(steed, 'template-02')).toBe(true);
    // Richard's steed is not on offer next door, though its place is ground a player can walk on there...
    expect(horseOnOffer(steed, 'template-01')).toBe(false);
    expect(horseOnOffer(steed, null)).toBe(false);
    // ...and neither is a horse of the herd whose record has been left at a destination
    herd.x = 1000;
    herd.z = 977.4;
    expect(horseOnOffer(herd, 'template-01')).toBe(false);
    expect(horseOnOffer(herd, 'template-02')).toBe(false);
  });

  it('is never the one being ridden', () => {
    const herd = registerHorse('herd', 'a.glb', -50, 8);
    mountHorse('herd');
    expect(horseOnOffer(herd, null)).toBe(false);
    dismountHorse(-40, 10, 0);
    expect(horseOnOffer(herd, null)).toBe(true);
  });
});

describe("the homestead's stable", () => {
  it('takes a horse of its own herd, once', () => {
    registerHorse('herd', 'a.glb', -50, 8);
    expect(canStable('herd')).toBe(true);
    stableHorse('herd');
    expect(stabledHorses.ids).toEqual(['herd']);
    expect(canStable('herd')).toBe(false);
  });

  it("does not take a horse that lives at a destination: Richard's steed stays his", () => {
    registerHorse('steed', 'b.glb', 1322.5, 994.25, 'template-02');
    expect(canStable('steed')).toBe(false);
  });

  it('does not take a horse there is no record of', () => {
    expect(canStable('nobody')).toBe(false);
  });
});
