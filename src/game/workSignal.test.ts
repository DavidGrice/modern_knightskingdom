import { afterEach, expect, it } from 'vitest';
import { aboutNow, clearAllWorkSignals, setWorkSignal, SHELTER } from './workSignal';

afterEach(clearAllWorkSignals);

it('the Roster says what somebody is about in words, and nothing of whoever the AI has nothing for', () => {
  const said = (kind: string | null, active = true) => { setWorkSignal('v1', { active, targetId: null, kind }); return aboutNow('v1'); };
  expect(aboutNow('v1')).toBeNull();
  expect(['tree', null, 'sleep', SHELTER].map((kind) => said(kind))).toEqual(['at work', 'at work', 'resting', 'out of the rain']);
  expect(said('tree', false)).toBeNull();
});
