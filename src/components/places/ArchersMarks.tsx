'use client';
// The marks of the archers' contest in the Hollow Wood (game/wilds/wood/contest.ts), turned to whoever stands on the round floor there.
import { PLATE, STUD } from '@/game/wilds/helpers';
import { HOLLOW, STAND } from '@/game/wilds/wood/plan';
import ContestMarks from './ContestMarks';

const FROM = { x: STAND.x * STUD, y: HOLLOW.up * PLATE + 1.6, z: STAND.z * STUD };
export default function ArchersMarks() { return <ContestMarks place="hollow-wood" how="shoot" from={FROM} />; }
