// Which finger does what: each keeps the part it has come down with; several do several things at once; one that is lifted where it
// came down has tapped; and none is missed for being quick.
import { beforeEach, describe, expect, it } from 'vitest';
import { hold, letGoOf, resetTouchState, touchState, touchStride } from '../touchInput';
import { Fingers } from './fingers';

let fingers: Fingers;
const REACH = 50, held = () => (['main', 'guard', 'attack', 'interact', 'block', 'jump'] as const).filter((what) => touchState[what]);
beforeEach(() => {
  resetTouchState();
  touchState.active = true;
  fingers = new Fingers();
});

describe('the stick', () => {
  const push = (dx: number, dy: number) => { fingers.up(1, 1e4); fingers.down(1, 100, 500, 0, { reach: REACH }); fingers.move(1, 100 + dx, 500 + dy); return [touchState.moveX, touchState.moveY].map((n) => Number(n.toFixed(2))); };

  it('has its middle where the thumb comes down, and goes every way, the faster the farther', () => {
    expect(push(0, 0)).toEqual([0, 0]);
    expect(push(0, -REACH)).toEqual([0, -1]);
    const [x, y] = push(REACH * 0.3, -REACH * 0.4);
    expect([x > 0.2 && x < 0.3, y < -0.3 && y > -0.4, Number((x / -y).toFixed(1))]).toEqual([true, true, 0.8]);
    expect(push(3, 3)).toEqual([0, 0]); // (a thumb never lies quite still)
  });

  it('makes them run past its edge, and comes along with a thumb that goes farther', () => {
    push(0, -REACH);
    expect(touchState.sprint).toBe(false);
    fingers.move(1, 100, 500 - REACH * 1.3);
    expect([touchState.sprint, touchState.moveY]).toEqual([true, -1]);
    fingers.move(1, 100, 300);
    expect(fingers.stick!.y).toBeCloseTo(300 + REACH * 1.4);
    fingers.move(1, 100, 300 + REACH * 1.4); // (so the way back is short)
    expect([touchState.sprint, touchStride()]).toEqual([false, null]);
  });

  it('stands still as it is lifted', () => {
    push(30, 30);
    fingers.up(1, 900);
    expect([touchStride(), fingers.stick, touchState.tap]).toEqual([null, null, null]);
  });

  it('is for one thumb: another in its place looks round', () => {
    push(0, -REACH);
    fingers.down(2, 120, 400, 0, { reach: REACH });
    fingers.move(2, 160, 400);
    expect([touchState.moveY, touchState.lookDX]).toEqual([-1, 40]);
  });
});

describe('several at once', () => {
  it('walk, look round and hold a button, and each is let go of by itself', () => {
    fingers.down(1, 100, 500, 0, { reach: REACH });
    fingers.move(1, 100, 450);
    fingers.down(2, 600, 200, 0, {});
    fingers.move(2, 640, 180);
    fingers.down(3, 700, 500, 0, { button: 'attack' });
    letGoOf();
    expect([touchState.moveY, touchState.lookDX, touchState.lookDY, held()]).toEqual([-1, 40, -20, ['attack']]);
    fingers.up(1, 900);
    letGoOf();
    expect([touchStride(), held()]).toEqual([null, ['attack']]);
    fingers.up(3, 1000);
    letGoOf();
    letGoOf();
    fingers.move(2, 650, 180);
    expect([held(), touchState.lookDX]).toEqual([[], 50]);
  });

  it('look round by the one that holds a button too, which holds it wherever it goes', () => {
    fingers.down(1, 700, 500, 0, { button: 'attack' });
    fingers.move(1, 705, 500); // (a thumb that only settles turns nothing)
    expect(touchState.lookDX).toBe(0);
    fingers.move(1, 500, 300);
    letGoOf();
    expect([touchState.lookDX, held()]).toEqual([-200, ['attack']]);
  });
});

describe('a button', () => {
  it('is seen held by one frame at least, however quick the finger was', () => {
    fingers.down(1, 700, 500, 0, { button: 'main' });
    fingers.up(1, 5);
    letGoOf();
    expect(held()).toEqual(['main']);
    letGoOf();
    expect(held()).toEqual([]);
  });

  it('pressed again before that is held on', () => {
    hold('main');
    fingers.down(1, 700, 500, 0, { button: 'main' });
    fingers.up(1, 5);
    fingers.down(1, 700, 500, 10, { button: 'main' });
    for (let i = 0; i < 4; i++) letGoOf();
    expect(held()).toEqual(['main']);
  });

  it('under two fingers is let go of by the last of them', () => {
    for (const id of [1, 2]) fingers.down(id, 700, 500, 0, { button: 'guard' });
    fingers.up(1, 900);
    for (let i = 0; i < 3; i++) letGoOf();
    expect(held()).toEqual(['guard']);
    fingers.up(2, 900);
    for (let i = 0; i < 3; i++) letGoOf();
    expect(held()).toEqual([]);
  });

  it('that asks for a roll asks once', () => {
    fingers.down(1, 700, 500, 0, { button: 'roll' });
    expect([touchState.roll, held()]).toEqual([true, []]);
  });
});

describe('a tap', () => {
  const tap = (part: Parameters<Fingers['down']>[4], { strays = 0, stays = 100, taken = false } = {}) => {
    touchState.tap = null;
    fingers.down(1, 200, 300, 1000, part);
    fingers.move(1, 200 + strays, 300);
    fingers.up(1, 1000 + stays, taken);
    return touchState.tap;
  };
  it('is a finger lifted soon, where it came down: also where the stick is, but not on a button', () => {
    expect(tap({})).toEqual({ x: 200, y: 300 });
    expect(tap({ reach: REACH })).toEqual({ x: 200, y: 300 });
    expect([tap({ button: 'main' }), tap({}, { strays: 20 }), tap({}, { stays: 500 }), tap({}, { taken: true })]).toEqual([null, null, null, null]);
  });
});
