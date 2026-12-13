import { describe, expect, it } from 'vitest';
import { Rng, hashStr, mix } from '../src/core/rng';

describe('rng', () => {
  it('gives the same sequence for the same seed', () => {
    const a = new Rng(12345);
    const b = new Rng(12345);
    for (let i = 0; i < 100; i++) expect(a.next()).toBe(b.next());
  });

  it('matches known values, so levels stay the same across releases', () => {
    // If this fails, every existing world seed now produces different levels.
    expect(hashStr('ALFA-1234')).toBe(3646185206);
    expect(mix(1, 2)).toBe(232174035);
    const r = new Rng(42);
    expect([r.next(), r.next(), r.next()].map((v) => Math.floor(v * 1e9))).toEqual([601103751, 448290558, 852465793]);
  });

  it('stays inside its ranges', () => {
    const r = new Rng(7);
    for (let i = 0; i < 2000; i++) {
      const v = r.int(3, 6);
      expect(v).toBeGreaterThanOrEqual(3);
      expect(v).toBeLessThanOrEqual(6);
      const f = r.range(-1, 1);
      expect(f).toBeGreaterThanOrEqual(-1);
      expect(f).toBeLessThan(1);
    }
  });
});
