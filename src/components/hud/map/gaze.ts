// Where one looks on the large map from one picture to the next. Whoever has hold of it moves it along; a step nearer or farther takes
// a moment, and always ends at one of the steps, for at those its land is painted just as it is seen (look.ts has the rules of that).
import { clamp, clamp01 } from '@/lib/math';
import { between, firstOf, nearer, stepBy, stepsOn, within, type Look, type Spot, type Table } from './look';

/** so long it takes from one step to another (milliseconds) */
const GLIDE = 180;

/** `near`: how many pixels of the page are a metre, as it was looked at the last time, if it was; `glides`: whether one sees it come
 *  nearer. All that is done to it is done at a time of its own, `now` (milliseconds); a `spot` is a place on the sheet, which keeps
 *  under it whatever of the land is there. */
export function gaze(near: number | null, glides = true) {
  let table: Table | null = null, steps: readonly number[] = [];
  let from: Look = { x: 0, z: 0, dots: 1 }, to = from, since = 0;
  /** whoever looks at the map stands in its middle until somebody has moved it; and where on the sheet two fingers were last */
  let you = { x: 0, z: 0 }, isMoved = false, pinched: Spot | undefined;

  const look = (now: number): Look => between(from, to, glides ? 1 - (1 - clamp01((now - since) / GLIDE)) ** 3 : 1);
  const goTo = (next: Look, now: number): void => { [from, to, since] = [look(now), within(next, table!), now]; };
  /** the step it comes to rest at, or so many from that */
  const step = (by = 0): number | undefined => steps[stepBy(steps, to.dots) + by];

  return {
    look,
    /** in this scale its land is painted (dots to a metre): the step it comes to rest at */
    rests: (): number => step()!,
    /** ...and how many pixels of the page a metre is there, if it is known by now */
    near: (): number | null => (table ? step()! / table.pixel : near),
    canStep: (by: 1 | -1): boolean => !table || step(by) !== undefined,

    /** What it is looked at on, and where whoever looks is: to be told whenever one of the two is another. `whole`: look.ts, `stepsOn`. */
    lay(now: Table, whole: (dots: number) => number, at: { x: number; z: number }): void {
      const was = table;
      you = at;
      if (now !== was) {
        [table, steps] = [now, stepsOn(now, whole)];
        const dots = was ? (to.dots / was.pixel) * now.pixel : near && near * now.pixel;
        to = { ...to, dots: steps[dots ? stepBy(steps, dots) : firstOf(steps, now)] };
        from = to = within(isMoved ? to : { ...to, ...you }, now);
      } else if (!isMoved && (to.x !== you.x || to.z !== you.z)) {
        const by = within({ ...to, ...you }, now);
        [from, to] = [{ ...from, x: from.x + by.x - to.x, z: from.z + by.z - to.z }, by];
      }
    },
    /** one step nearer (1) or farther (-1): about this spot, or about the middle */
    step(by: 1 | -1, now: number, spot?: Spot): void {
      const dots = step(by);
      if (!dots) return;
      isMoved ||= !!spot;
      goTo(spot ? nearer(look(now), dots, spot) : { ...(isMoved ? to : you), dots }, now);
    },
    /** moved along with whoever has hold of it, by so many dots */
    drag({ left, top }: Spot, now: number): void {
      if (!table) return; // (a stick is held already as it is opened)
      const { dots } = look(now), along = (one: Look): Look => within({ ...one, x: one.x - left / dots, z: one.z - top / dots }, table!);
      [from, to, isMoved] = [along(from), along(to), true];
    },
    /** drawn out by two fingers to so many times its size, about what is between them */
    spread(times: number, spot: Spot, now: number): void {
      if (!table) return;
      const at = look(now);
      from = to = within(nearer(at, clamp(at.dots * times, steps[0], steps[steps.length - 1]), spot), table!);
      [isMoved, pinched] = [true, spot];
    },
    /** they have let go of it: to the step it is nearest to */
    rest(now: number): void {
      if (pinched) goTo(nearer(look(now), step()!, pinched), now);
      pinched = undefined;
    },
    /** back to whoever looks at it, and no farther off than it is opened the first time */
    back(now: number): void {
      isMoved = false;
      if (!table) return;
      goTo({ ...you, dots: Math.max(step()!, steps[firstOf(steps, table)]) }, now);
    },
  };
}
export type Gaze = ReturnType<typeof gaze>;
