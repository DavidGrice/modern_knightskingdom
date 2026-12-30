// The names on the page over the large map. A list of them is there already (LargeMap.tsx); here each is set where it belongs, and
// those there is no room for are out of sight.
import type { MapName } from '@/lib/mapMarks';
import type { Look, Table } from './look';
import { ABOVE, roomOf, stand, type Tag } from './tags';

/** a house has its name from so near on (pixels to a metre) */
const HOUSES = 4.5;

interface Spot { readonly x: number; readonly z: number }

/** `box`: what they stand in, one child for each. It is moved as a whole while one only moves over the map. */
export function labels(box: HTMLElement) {
  /** how large each is on the page (pixels), by its words and its hand */
  const sizes = new Map<string, readonly [wide: number, high: number]>(), all = box.children as HTMLCollectionOf<HTMLElement>;
  const sizeOf = ({ of, name }: MapName) => sizes.get(`${of} ${name}`)!;
  let set: { names: readonly MapName[]; pins: readonly Spot[]; rests: number; table: Table; ways: ReadonlyMap<string, number>; near: number } | null = null;

  return {
    /** the letters are others now, and so is how much room they take */
    measureAnew(): void { sizes.clear(); set = null; },

    /** Sets them for this look. `names` are those in the box, in their order, what matters most first; `rests`: at so many dots to a
     *  metre it comes to rest, and by that they are placed; `pins`: what no name is to lie on, each of which reaches `pin` far (pixels). */
    place(names: readonly MapName[], pins: readonly Spot[], pin: number, look: Look, rests: number, table: Table): void {
      const { wide, high, pixel, land } = table, middle = { x: (land.minX + land.maxX) / 2, z: (land.minZ + land.maxZ) / 2 }, near = look.dots / pixel;
      /** (from one whole dot of the screen to the next, or its letters would be smeared) */
      const whole = (pixels: number): string => `${Math.round(pixels * pixel) / pixel}px`;
      const spotOf = ({ x, z }: Spot, by: number) => ({ left: (x - middle.x) * by, top: (z - middle.z) * by });
      const tagOf = (one: MapName, by: number): Tag => {
        const [across, down] = sizeOf(one), { id, half } = one;
        // (a castle's stands over it: before its gate are its road, its guards, and mostly whoever looks at the map)
        return { id, ...spotOf(one, by), wide: across, high: down, reach: half && [Math.max(half[0] * by, pin), Math.max(half[1] * by, pin)], ...(one.of === 'castle' && half && { first: ABOVE }) };
      };
      let { ways } = set ?? {}, isSet = set?.near === near;
      if (!ways || set!.names !== names || set!.pins !== pins || set!.rests !== rests || set!.table !== table) {
        names.forEach((one, i) => { if (!sizeOf(one)) sizes.set(`${one.of} ${one.name}`, [all[i].offsetWidth, all[i].offsetHeight]); });
        const by = rests / pixel, told = names.filter(({ of }) => of !== 'house' || by >= HOUSES);
        const now = stand(told.map((one) => tagOf(one, by)), pins.map((one) => spotOf(one, by)), pin, ways);
        names.forEach(({ id }, i) => all[i].classList.toggle('gone', !now.has(id)));
        [ways, isSet] = [now, false];
      }
      if (!isSet) {
        names.forEach((one, i) => {
          const way = ways.get(one.id), [across, down] = sizeOf(one);
          if (way === undefined) return;
          const { left, top } = roomOf(tagOf(one, near), way);
          all[i].style.translate = `${whole(left - across / 2)} ${whole(top - down / 2)}`;
        });
      }
      box.style.translate = `${whole(wide / pixel / 2 + (middle.x - look.x) * near)} ${whole(high / pixel / 2 + (middle.z - look.z) * near)}`;
      set = { names, pins, rests, table, ways, near };
    },
  };
}
