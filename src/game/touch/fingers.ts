// Which finger does what. Each is given its part as it comes down, and keeps it until it is lifted: it holds a button, it has
// the stick, or it looks round; and one that is lifted again at once, where it came down, has tapped something. So a thumb that
// slides off a button lets go of nothing, and three fingers do three things.
//
// It knows nothing of the page: TouchControls.tsx tells it of the fingers, and draws the stick where it says.
import { hold, letGo, touchState, type Held } from '../touchInput';

/** so far a finger may stray, and so long it may stay, and it has tapped (pixels, milliseconds) */
const STRAYS = 11, STAYS = 350;
/** within this of its middle the stick is at rest: a thumb never lies quite still (of its reach) */
const AT_REST = 0.14;
/** pushed so far past its reach, they run; and so far, and it comes along with the thumb */
const RUNS = 1.2, COMES = 1.4;

interface Finger {
  part: 'stick' | 'look' | 'button';
  holds?: Held;
  /** where it came down, and when; where it was last; and whether it has strayed */
  x0: number; y0: number; at: number;
  x: number; y: number;
  strayed: boolean;
}

/** the stick as it is to be drawn: its middle, and how far the thumb has it from there (pixels) */
export interface Stick { x: number; y: number; dx: number; dy: number; runs: boolean }

export interface Down {
  /** the button it came down on */
  button?: Held | 'roll';
  /** how far the stick reaches, where this is a place for the thumb that walks */
  reach?: number;
}

export class Fingers {
  private readonly all = new Map<number, Finger>();
  private middle = { x: 0, y: 0, reach: 1 };
  /** while a thumb has it */
  stick: Stick | null = null;

  down(id: number, x: number, y: number, at: number, { button, reach }: Down): void {
    const finger: Finger = { part: 'look', x0: x, y0: y, x, y, at, strayed: false };
    if (button) {
      finger.part = 'button';
      if (button === 'roll') touchState.roll = true;
      else hold(finger.holds = button);
    } else if (reach && !this.stick) {
      finger.part = 'stick';
      this.middle = { x, y, reach };
      this.steer(x, y);
    }
    this.all.set(id, finger);
  }

  move(id: number, x: number, y: number): void {
    const finger = this.all.get(id);
    if (!finger) return;
    if (Math.hypot(x - finger.x0, y - finger.y0) > STRAYS) finger.strayed = true;
    if (finger.part === 'stick') this.steer(x, y);
    // (whoever draws a bow looks round with the very finger that draws it. And a tap turns nothing)
    else if (finger.strayed) {
      touchState.lookDX += x - finger.x;
      touchState.lookDY += y - finger.y;
    } else return;
    finger.x = x;
    finger.y = y;
  }

  /** `taken`: it was not lifted, but the browser has taken it for something of its own */
  up(id: number, at: number, taken = false): void {
    const finger = this.all.get(id);
    if (!finger) return;
    this.all.delete(id);
    if (finger.holds && ![...this.all.values()].some(({ holds }) => holds === finger.holds)) letGo(finger.holds);
    if (finger.part === 'stick') {
      Object.assign(touchState, { moveX: 0, moveY: 0, sprint: false });
      this.stick = null;
    }
    if (!taken && finger.part !== 'button' && !finger.strayed && at - finger.at < STAYS) touchState.tap = { x: finger.x0, y: finger.y0 };
  }

  /** the controls are gone from under them */
  forget(): void {
    this.all.clear();
    this.stick = null;
  }

  private steer(x: number, y: number): void {
    const { middle } = this, { reach } = middle;
    let dx = x - middle.x, dy = y - middle.y, far = Math.hypot(dx, dy);
    if (far > reach * COMES) {
      const over = 1 - (reach * COMES) / far;
      middle.x += dx * over;
      middle.y += dy * over;
      dx = x - middle.x;
      dy = y - middle.y;
      far = reach * COMES;
    }
    const share = Math.min(1, far / reach), goes = share < AT_REST ? 0 : (share - AT_REST) / (1 - AT_REST), way = far || 1, shown = Math.min(far, reach);
    touchState.moveX = (dx / way) * goes;
    touchState.moveY = (dy / way) * goes;
    touchState.sprint = far >= reach * RUNS;
    this.stick = { x: middle.x, y: middle.y, dx: (dx / way) * shown, dy: (dy / way) * shown, runs: touchState.sprint };
  }
}
