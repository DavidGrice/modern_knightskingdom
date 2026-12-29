'use client';
// What a New Game+ takes along, on its way from the main menu to where a knight is made. The menu lays it down as one says yes
// to a New Game+, and `CreateStack` takes it up, once, as it opens: so nobody who comes there by another way has it too. It is
// never saved.
import type { Mosaic } from './mosaic/mosaic';
import type { SkillId } from './types';

export interface NgPlusCarry {
  xp: Record<SkillId, number>;
  mosaic: Mosaic;
}

let pending: NgPlusCarry | null = null;

export function stageNewGamePlus(carry: NgPlusCarry) {
  pending = carry;
}

export function consumeNewGamePlus(): NgPlusCarry | null {
  const p = pending;
  pending = null;
  return p;
}
