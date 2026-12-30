import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { PlayerHolds } from '@/game/inHand';
import { bareRig } from '@/testing/figure';
import { ARROW_OVER, nockAt } from '../character/gear/bowString';
import { HandsInView, reachOfStroke, type Doing } from './handsInView';

type Holds = Pick<PlayerHolds, 'has' | 'shield'>;
const STANDS: Doing = { speed: 0, struck: Infinity, works: false, blocks: false, aims: false, rides: false, drawn: 0 };
const THINGS: PlayerHolds['has'][] = ['fists', 'sword', 'axe', 'pickaxe', 'hammer', 'rod', 'halberd', 'spear', 'crossbow', 'longbow', 'lance'];
const FRAME = 1 / 60;

/** The player's two arms, as their eyes see them: x to the left, y up, z ahead. */
class Seen {
  private readonly rig = bareRig();
  private readonly hands = new HandsInView(this.rig);
  private readonly eyes = new THREE.Group().add(this.rig.joints.rightarm, this.rig.joints.leftarm);
  constructor(public holds: Holds, public doing: Partial<Doing> = {}) { this.run(2); }

  /** goes on for so long; `each` sees every frame */
  run(seconds: number, each?: (t: number) => void) {
    for (let i = 1; i <= Math.round(seconds / FRAME); i++) {
      this.hands.update(FRAME, this.holds, { ...STANDS, ...this.doing });
      each?.(i * FRAME);
    }
  }
  /** where the ring of a hand's fingers is */
  ring(hand: 'left' | 'right') { return this.at(this.rig.grips[hand]); }
  /** a spot in the frame of what a hand holds */
  held(hand: 'left' | 'right', spot: THREE.Vector3) { this.eyes.updateMatrixWorld(true); return this.rig.grips[hand].localToWorld(spot.clone()); }
  /** the shoulder's end of a sleeve: the corners of it */
  shoulder(arm: 'leftarm' | 'rightarm') {
    this.eyes.updateMatrixWorld(true);
    const out = arm === 'leftarm' ? 0.171 : -0.171;
    return [[0, -0.248], [out, -0.248], [0, 0.088], [out, 0.088]].map(([x, y]) => this.rig.joints[arm].localToWorld(new THREE.Vector3(x, y, -0.094)));
  }
  private at(o: THREE.Object3D) { this.eyes.updateMatrixWorld(true); return o.getWorldPosition(new THREE.Vector3()); }
}

/** the view they are laid out for: 55 degrees high, and 1.6 times as wide */
const HIGH = Math.tan(THREE.MathUtils.degToRad(27.5));
const inView = ({ x, y, z }: THREE.Vector3) => z > 0.1 && Math.abs(y / z) < HIGH && Math.abs(x / z) < HIGH * 1.6;

describe('the two hands in view', () => {
  it.each(THINGS.flatMap((has) => (has === 'longbow' ? [false] : [false, true]).map((shield) => [has, shield] as const)))(
    '%s, a shield: %s: each hand is on its own side, under the middle, and its arm comes in from beyond the edge',
    (has, shield) => {
      const seen = new Seen({ has, shield });
      const [left, right] = [seen.ring('left'), seen.ring('right')];
      // (one's own right hand is at -x; a bowman's is at the string, behind the other)
      expect([left.x > 0.15, has === 'longbow' ? right.z < left.z - 0.2 : right.x < -0.3]).toEqual([true, true]);
      // (a shield beside a lance is held low and far out, out of the way of whoever comes along the rail: only its top is seen)
      const leftIs = has === 'lance' && shield ? seen.held('left', new THREE.Vector3(0.3, 0.3, 0.4)) : left;
      expect([left.y < -0.2, right.y < -0.2, inView(leftIs)]).toEqual([true, true, true]);
      // (a crossbow and a lance are held from under them, with the hand at the edge of the view: they are in it. So is a
      // bow, whose string is nearer to the eye than its edge)
      if (has === 'crossbow' || has === 'lance') expect(inView(seen.held('right', new THREE.Vector3(0, 0.25, 0.5)))).toBe(true);
      else if (has !== 'longbow') expect(inView(right)).toBe(true);
      for (const arm of ['leftarm', 'rightarm'] as const) expect(seen.shoulder(arm).filter(inView), arm).toEqual([]);
    },
  );

  it.each(THINGS)('%s: walking, running, striking, neither sleeve ends in the view', (has) => {
    for (const shield of [false, true]) {
      const seen = new Seen({ has, shield });
      const ends = (when: string) => {
        for (const arm of ['leftarm', 'rightarm'] as const) expect(seen.shoulder(arm).filter(inView), `${when}, ${arm}`).toEqual([]);
      };
      for (const speed of [4, 7]) {
        seen.doing = { speed };
        seen.run(1.5, () => ends(`at ${speed} m/s`));
      }
      seen.doing = {};
      seen.run(1);
      seen.run(1, (t) => { seen.doing = { struck: t }; ends(`${t.toFixed(2)} s into a blow`); });
    }
  });

  it('a blow goes out, quickly, and comes back to where it began; another begins as the last did', () => {
    const seen = new Seen({ has: 'sword', shield: true });
    const rest = seen.ring('right'), left = seen.ring('left'), away: number[] = [];
    const strike = () => seen.run(0.45, (t) => { seen.doing = { struck: t }; away.push(seen.ring('right').distanceTo(rest)); });
    strike();
    const far = Math.max(...away), out = away.indexOf(far) * FRAME;
    expect(far).toBeGreaterThan(0.3);
    expect(out).toBeLessThan(0.45 / 2);
    expect(away.at(-1)).toBeLessThan(0.02);
    const first = [...away];
    away.length = 0;
    strike();
    away.forEach((d, i) => expect(d, `frame ${i}`).toBeCloseTo(first[i], 6));
    // and the shield stays where it is meanwhile
    expect(seen.ring('left').distanceTo(left)).toBeLessThan(1e-6);
  });

  it('at work one stroke follows another, and the one begun as they leave off is finished', () => {
    const seen = new Seen({ has: 'pickaxe', shield: false });
    const rest = seen.ring('right'), out: number[] = [];
    seen.doing = { works: true };
    seen.run(3, () => out.push(seen.ring('right').distanceTo(rest)));
    const strokes = out.filter((d, i) => i > 0 && d > 0.05 && out[i - 1] <= 0.05).length;
    expect(strokes).toBe(5); // one every 0.675 s
    seen.doing = {};
    const jumps: number[] = [];
    let last = seen.ring('right');
    seen.run(1, () => { const now = seen.ring('right'); jumps.push(now.distanceTo(last)); last = now; });
    expect(Math.max(...jumps)).toBeLessThan(0.06);
    expect(last.distanceTo(rest)).toBeLessThan(1e-3);
  });

  it('the hands swing as the player walks, more at a run, less with something in them; they stand still when the player does', () => {
    const travel = (holds: Holds, speed: number) => {
      const seen = new Seen(holds, { speed });
      const at: number[] = [];
      seen.run(2, () => at.push(seen.ring('right').y));
      return Math.max(...at) - Math.min(...at);
    };
    const empty: Holds = { has: 'fists', shield: false };
    const [stands, walks, runs, laden] = [travel(empty, 0), travel(empty, 4), travel(empty, 7), travel({ has: 'sword', shield: false }, 7)];
    expect(stands).toBeLessThan(1e-6);
    expect(walks).toBeGreaterThan(0.02);
    expect(runs).toBeGreaterThan(walks * 1.3);
    expect(laden).toBeLessThan(runs / 2);
  });

  it('and one goes ahead as the other goes back', () => {
    const seen = new Seen({ has: 'fists', shield: false }), rest = [seen.ring('right').z, seen.ring('left').z];
    seen.doing = { speed: 5 };
    const ahead: number[][] = [];
    seen.run(3, () => ahead.push([seen.ring('right').z - rest[0], seen.ring('left').z - rest[1]]));
    const sum = (of: (step: number[]) => number) => ahead.reduce((all, step) => all + of(step), 0);
    // (how far the two go together: 1 when they swing as one, -1 when always against each other)
    expect(sum(([r, l]) => r * l) / Math.sqrt(sum(([r]) => r * r) * sum(([, l]) => l * l))).toBeLessThan(-0.7);
  });

  it('something newly taken in hand comes up from below, and the other hand has no part in it', () => {
    const seen = new Seen({ has: 'sword', shield: true });
    const [right, left] = [seen.ring('right'), seen.ring('left')];
    seen.holds = { has: 'crossbow', shield: true };
    seen.run(FRAME);
    expect(seen.ring('right').y).toBeLessThan(right.y - 0.5);
    seen.run(1, () => expect(seen.ring('left').distanceTo(left)).toBeLessThan(1e-6));
    expect(seen.ring('right').distanceTo(new Seen({ has: 'crossbow', shield: true }).ring('right'))).toBeLessThan(1e-3);
    // and the shield by itself
    const crossbow = seen.ring('right');
    seen.holds = { has: 'crossbow', shield: false };
    seen.run(FRAME);
    expect(seen.ring('left').y).toBeLessThan(left.y - 0.3);
    seen.run(1, () => expect(seen.ring('right').distanceTo(crossbow)).toBeLessThan(1e-3));
  });

  it('a shield that is up beside a lance leaves the view free of whoever is to be hit with it, and stands higher than one that is not', () => {
    // (the upper corners of the King's shield, and how wide it is under them: measured from the ring it is held by)
    const EDGES = [[-0.35, 0.455, 0.14], [0.35, 0.455, 0.175], [-0.35, 0.342, 0.175], [-0.344, 0.239, 0.175]].map((edge) => new THREE.Vector3(...edge));
    const [up, down, before] = [new Seen({ has: 'lance', shield: true }, { blocks: true }), new Seen({ has: 'lance', shield: true }), new Seen({ has: 'sword', shield: true }, { blocks: true })];
    // (degrees from the middle: up, and to the left)
    const reaches = (seen: Seen) => {
      const at = EDGES.map((edge) => seen.held('left', edge));
      return { up: Math.max(...at.map(({ y, z }) => THREE.MathUtils.radToDeg(Math.atan2(y, z)))), left: Math.min(...at.map(({ x, z }) => THREE.MathUtils.radToDeg(Math.atan2(x, z)))) };
    };
    expect([reaches(up).up < -3, reaches(up).left > 7, reaches(up).up > reaches(down).up + 4]).toEqual([true, true, true]);
    // (against a blow of any other kind it is held right before one)
    expect(reaches(before).up).toBeGreaterThan(10);
  });

  it('takes aim, blocks and lowers the lance without a jump', () => {
    const steps: [string, Holds, Partial<Doing>][] = [
      ['aims', { has: 'crossbow', shield: false }, { aims: true }], ['blocks', { has: 'sword', shield: true }, { blocks: true }],
      ['couches', { has: 'spear', shield: true }, { rides: true }], ['draws', { has: 'longbow', shield: false }, { aims: true }],
    ];
    for (const [what, holds, doing] of steps) {
      const seen = new Seen(holds), rest = [seen.ring('right'), seen.ring('left')];
      let last = rest, jump = 0;
      const watch = () => {
        const now = [seen.ring('right'), seen.ring('left')];
        jump = Math.max(jump, ...now.map((ring, i) => ring.distanceTo(last[i])));
        last = now;
      };
      seen.doing = doing;
      seen.run(1, watch);
      expect(Math.max(...last.map((ring, i) => ring.distanceTo(rest[i]))), what).toBeGreaterThan(0.03);
      seen.doing = {};
      seen.run(1, watch);
      expect(Math.max(...last.map((ring, i) => ring.distanceTo(rest[i]))), what).toBeLessThan(1e-3);
      expect(jump, what).toBeLessThan(0.12);
    }
  });

  it('a crossbow at the eye lies along the look, and its bolt flies where the player looks', () => {
    const seen = new Seen({ has: 'crossbow', shield: false }, { aims: true });
    const [stock, bow] = [new THREE.Vector3(0, 0.4, -0.2), new THREE.Vector3(0, 0.4, 0.8)].map((spot) => seen.held('right', spot));
    expect(bow.sub(stock).normalize().angleTo(new THREE.Vector3(0, 0, 1))).toBeLessThan(0.01);
    expect(Math.abs(stock.x)).toBeLessThan(0.01);
  });

  it("the right hand is at the string's nock however far the bow is drawn, walking and shooting too", () => {
    const seen = new Seen({ has: 'longbow', shield: false });
    const nock = (drawn: number) => seen.held('left', new THREE.Vector3(nockAt(drawn), ARROW_OVER, 0));
    const drawn = [0, 0.3, 1];
    for (const pull of drawn) {
      for (const doing of [{}, { speed: 6 }, { aims: true }, { struck: 0.1 }]) {
        seen.doing = { ...doing, drawn: pull };
        seen.run(0.7, () => expect(seen.ring('right').distanceTo(nock(pull))).toBeLessThan(1e-6));
      }
    }
    // the string comes back towards the eye as it is drawn
    seen.doing = { drawn: 0 };
    seen.run(1);
    const near = seen.ring('right').length();
    seen.doing = { drawn: 1 };
    seen.run(1);
    expect(seen.ring('right').length()).toBeLessThan(near - 0.25);
  });

  it('nothing moves while the game is paused, in the middle of a run or a blow', () => {
    const seen = new Seen({ has: 'halberd', shield: false }, { speed: 7, struck: 0.2 });
    const was = [seen.ring('right'), seen.ring('left')];
    seen['hands'].update(0, seen.holds, { ...STANDS, ...seen.doing });
    expect([seen.ring('right').distanceTo(was[0]), seen.ring('left').distanceTo(was[1])]).toEqual([0, 0]);
  });
});

describe('a stroke', () => {
  it('begins and ends at nothing, is all the way out once, and goes out faster than it comes back', () => {
    expect([-1, 0, 1, 2, Infinity, NaN].map(reachOfStroke)).toEqual([0, 0, 0, 0, 0, 0]);
    const times = Array.from({ length: 101 }, (_, i) => i / 100), out = times.map(reachOfStroke);
    const top = out.indexOf(Math.max(...out));
    expect([Math.max(...out) > 0.999, times[top]]).toEqual([true, 0.28]);
    for (let i = 1; i <= 100; i++) expect(i <= top ? out[i] >= out[i - 1] : out[i] <= out[i - 1], `${i}`).toBe(true);
  });
});
