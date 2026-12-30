import { describe, expect, it } from 'vitest';
import type { Hit } from '../tilt/rules';
import { GILBERT, OPPONENTS, outcomeWords, passWords, prizeFor, RICHARD, WEEZIL } from './tilt';

const HITS: Hit[] = ['miss', 'shield', 'chest', 'square'];

describe('what the player reads of a joust', () => {
  it('is a whole sentence for every way two lances can land, and says whose lance is meant', () => {
    const met = HITS.map((mine) => HITS.map((his) => passWords({ mine, his }, { mine: 2, his: 1 }, RICHARD)));
    const points = 'You have 2 points, and Richard has 1.', fall = 'Whoever falls has lost.';
    expect(met).toEqual([[
      `Both lances miss. ${points}`,
      `Your lance misses, but his breaks on your shield. ${points}`,
      `Your lance misses, but he hits you on the chest. ${points}`,
      `Your lance misses, but he hits you squarely, and you fall from your horse. ${fall}`,
    ], [
      `Your lance breaks on his shield, but his misses you. ${points}`,
      `Your lance breaks on his shield, and his breaks on your shield. ${points}`,
      `Your lance breaks on his shield, and he hits you on the chest. ${points}`,
      `Your lance breaks on his shield, and he hits you squarely, and you fall from your horse. ${fall}`,
    ], [
      `You hit him on the chest, but his lance misses you. ${points}`,
      `You hit him on the chest, and his lance breaks on your shield. ${points}`,
      `You hit him on the chest, and he hits you on the chest. ${points}`,
      `You hit him on the chest, and he hits you squarely, and you fall from your horse. ${fall}`,
    ], [
      `You hit him squarely, and he falls from his horse. His lance misses you. ${fall}`,
      `You hit him squarely, and he falls from his horse. His lance breaks on your shield. ${fall}`,
      `You hit him squarely, and he falls from his horse. He hits you on the chest. ${fall}`,
      `You hit him squarely, and he falls from his horse. He hits you squarely, and you fall from your horse. ${points}`,
    ]]);
    expect(passWords({ mine: 'shield', his: 'miss' }, { mine: 1, his: 0 }, RICHARD)).toMatch(/You have 1 point, and Richard has 0\.$/);
  });

  it('ends with who has won, and with what they earn, if they earn anything', () => {
    expect([outcomeWords('won', RICHARD, 40), outcomeWords('even', RICHARD, 20), outcomeWords('lost', RICHARD, 0)])
      .toEqual(['You win the joust against Richard! You earn 40 gold.', 'Your joust against Richard ends even. You earn 20 gold.', 'Richard wins the joust.']);
  });

  it('is worth less against whoever is easily beaten, and more against whoever is not', () => {
    const gold = OPPONENTS.map((foe) => [foe, ...(['won', 'even', 'lost'] as const).map((how) => prizeFor(how, foe).gold)]);
    expect(gold).toEqual([[RICHARD, 40, 20, 0], [WEEZIL, 20, 10, 0], [GILBERT, 60, 30, 0]]);
    expect(OPPONENTS.map((foe) => prizeFor('won', foe).xp)).toEqual([90, 45, 135]);
  });

  it('whoever rides speaks of sand afterwards only where somebody has been in it', () => {
    for (const { says } of OPPONENTS) for (const { up } of Object.values(says.after)) expect(up.filter((text) => /\bsand\b/.test(text))).toEqual([]);
  });
});
