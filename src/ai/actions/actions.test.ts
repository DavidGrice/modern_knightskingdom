import { expect, it } from 'vitest';
import archetypes from '../config/archetypes.json';
import { ACTIONS } from './index';

it('every action stands in some list of what an archetype can do: without that it never runs, and nothing says so', () => {
  const offered = new Set(Object.values(archetypes).flatMap((a) => ('intrinsic' in a ? a.intrinsic : [])));
  expect(ACTIONS.map((a) => a.id).filter((id) => !offered.has(id))).toEqual([]);
});
