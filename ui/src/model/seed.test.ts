import { describe, expect, it } from 'vitest';
import { MAX_SEED, seedAfter } from './seed';

describe('the seed of a film', () => {
  it('counts on for a picture that is made again, until the dice is on', () => {
    expect([seedAfter({ seed: 7 }), seedAfter({ seed: 7 }, 8), seedAfter({ seed: 7 }, MAX_SEED)]).toEqual([8, 9, 0]);
    const drawn = Array.from({ length: 5 }, () => seedAfter({ seed: 7, random: true }));
    expect(new Set(drawn).size).toBeGreaterThan(1);
  });
});
