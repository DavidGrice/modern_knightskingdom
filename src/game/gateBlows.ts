// Blows that land on something which is no piece of a building: the gate of a castle that belongs to its world. Whoever keeps one asks
// to be told (onGateBlow); siege.ts tells of every shot that bursts, every charge that goes off and every push of a ram, and hears
// whether it was taken. A leaf, so that neither has to know of the other.
type Takes = (world: string | null, x: number, z: number, harm: number) => boolean;
const takers: Takes[] = [];
export const onGateBlow = (takes: Takes): void => { takers.push(takes); };
export const strikeGates = (world: string | null, x: number, z: number, harm: number): boolean => takers.some((takes) => takes(world, x, z, harm));
