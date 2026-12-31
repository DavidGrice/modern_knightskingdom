// What a shot of the player's can hit that is nobody: the marks of an archers' contest. Whoever sets one up puts it here, and takes it
// away again.
export interface Mark { world: string | null; x: number; y: number; z: number; r: number; hit: () => void }
export const marks = new Set<Mark>();
