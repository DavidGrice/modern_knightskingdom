// What there is to how somebody fights, beyond walking up and striking. It is asked of the man and not of his kind: a
// shieldbearer has it of his kind, a captain of the outlaws has a way of their own (data/captains.ts).
import type { EnemyKind } from '../data/enemies';

/** Behind a shield that a blow or a shot from the front hardly gets past; with spells, from afar; or only until it hurts,
 *  and then away as fast as they can. */
export type Way = 'shield' | 'spell' | 'coward';

const OF_KIND: Readonly<Partial<Record<EnemyKind, Way>>> = { shieldedElite: 'shield', caster: 'spell' };

export const wayOf = ({ kind, way = OF_KIND[kind] }: { kind: EnemyKind; way?: Way }): Way | undefined => way;
