// The lights of the Barrow Moor. By night each hovers where it begins, and goes on ahead of whoever comes near it, never so far that they
// lose it. Some of them lead to a grave with something in it, and some out over a pool, where they go out. Nobody can tell which is which,
// but whoever has followed one once knows.
//
// Stepped by what draws them (components/places/MoorLights.tsx); what they lead to is in deeds.ts.
import { alongLine, longOf, type Line } from '../../realm/lines';
import { onSessionReset } from '../../store/sessionHooks';
import type { PlacesMemory } from '../../types';
import { isThere } from '../finds';

export interface Lead { id: string; way: Line; /** it knows a grave, at the end of its way */ isTrue: boolean }
export const LEADS: readonly Lead[] = [
  { id: 'ring', isTrue: true, way: [[-95, -20], [-120, -30], [-142, -60], [-148, -86], [-148, -102]] },
  { id: 'south', isTrue: true, way: [[10, 18], [0, 38], [-14, 50], [-24, 52]] },
  { id: 'north', isTrue: true, way: [[-36, -34], [-32, -62], [-24, -80], [-20, -86]] },
  { id: 'east', isTrue: true, way: [[84, 4], [96, 16], [104, 24]] },
  { id: 'mere', isTrue: false, way: [[-44, 4], [-50, 18], [-56, 34]] },
  { id: 'deep', isTrue: false, way: [[-88, -34], [-98, -46], [-106, -56]] },
];
/** a grave has something in it again after so many days, and until then no light goes there */
export const AGAIN = 5;
/** the key of what lies at the end of one */
export const keyOf = (id: string): string => `moor ${id}`;

/** it is dark enough for them */
export const DARK = 0.55;
/** how near one has to come for it to go on, how far ahead it goes before it waits, how fast it is, and how near it has to be to its end
 *  to have come there (metres, metres a second) */
const NEAR = 11, AHEAD = 15, PACE = 4.2, THERE = 0.5;
/** whoever is farther off than this has lost it, and it goes back to where it was (metres) */
const LOST = 60;

export interface Light { lead: Lead; /** how far it has come (metres) */ far: number; x: number; z: number; /** how much of it there is, 0 to 1 */ glow: number; isThere: boolean; hasGoneOut: boolean }
const begin = (lead: Lead): Light => ({ lead, far: 0, x: lead.way[0][0], z: lead.way[0][1], glow: 0, isThere: false, hasGoneOut: false });
export const lights: Light[] = LEADS.map(begin);
export function forgetLights(): void { LEADS.forEach((lead, i) => Object.assign(lights[i], begin(lead))); }
onSessionReset(forgetLights);

/** One frame of them, with the player at (x, z), from the middle of the moor. `told` is called for one that goes out over the water before
 *  their eyes. */
export function stepLights(dt: number, at: { x: number; z: number }, night: number, places: Pick<PlacesMemory, 'taken'>, today: number, told: (light: Light) => void): void {
  for (const light of lights) {
    const { lead } = light, isOut = night < DARK || light.hasGoneOut || (lead.isTrue && !isThere(keyOf(lead.id), AGAIN, places, today));
    light.glow = Math.max(0, Math.min(1, light.glow + (isOut ? -dt : dt * 0.5)));
    if (night < DARK) { // (another night, another chance)
      if (light.glow === 0) Object.assign(light, begin(lead));
      continue;
    }
    if (isOut) continue;
    const off = Math.hypot(light.x - at.x, light.z - at.z), long = longOf(lead.way);
    if (off > LOST && light.far > 0) { Object.assign(light, begin(lead)); continue; }
    if (light.isThere || off > (light.far > 0 ? AHEAD : NEAR)) continue;
    light.far = Math.min(long, light.far + PACE * dt);
    Object.assign(light, (({ x, z }) => ({ x, z }))(alongLine(lead.way, light.far)));
    if (long - light.far > THERE) continue;
    light.isThere = true;
    if (!lead.isTrue) { light.hasGoneOut = true; told(light); }
  }
}
