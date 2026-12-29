// The meetings there are. A new one is a `Meeting` in one of these files, and a row here.
import type { Meeting } from '../types';
import { carter, peddler, strongbox } from './goods';
import { magpieFirst, magpieHeld, magpieLast } from './magpie';
import { cutpurse, deserter, escort, falseCarter, highwayman, victim } from './robbers';
import { campfire, grateful, hungry, minstrel, patrol, pilgrim, settler } from './travelers';

export const DECK: readonly Meeting[] = [
  pilgrim, hungry, grateful, minstrel, settler, campfire, patrol,
  peddler, carter, strongbox,
  highwayman, cutpurse, victim, falseCarter, deserter, escort,
  magpieFirst, magpieHeld, magpieLast,
];
