// What there is to do in a fight that the player is in and that is won by beating so many: how it is told on the card of what there
// is to do (goal.ts). Whoever runs the fight keeps it here for as long as it lasts, and takes it away again.
export interface BattleGoal { title: string; words: string; have: number; need: number }
export const battle: { now: BattleGoal | null } = { now: null };
