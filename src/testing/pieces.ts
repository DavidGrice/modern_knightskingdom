// For tests of what draws a model: how tall a piece of the catalogue is said to be, where there is no catalogue.
import type { PieceHeight } from '@/lib/scale';

export const tall = (metres: number) => metres as PieceHeight;
