import { describe, expect, it } from 'vitest';
import { THREAT_MAX, THREAT_MIN, isClean, levelScore, nextThreat, threatMul, threatReward, upgradeMul } from '../src/core/threat';

describe('threat level', () => {
  it('rises with clean wins, holds on costly ones, and drops on defeat', () => {
    expect(nextThreat(3, { won: true, lost: 0, peak: 100 })).toBe(5);
    expect(nextThreat(3, { won: true, lost: 8, peak: 100 })).toBe(4);
    expect(nextThreat(3, { won: true, lost: 9, peak: 100 })).toBe(3);
    expect(nextThreat(3, { won: false, lost: 100, peak: 100 })).toBe(2);
    expect(isClean({ won: false, lost: 0, peak: 10 })).toBe(false);
  });

  it('stays inside its range', () => {
    expect(nextThreat(THREAT_MAX, { won: true, lost: 0, peak: 50 })).toBe(THREAT_MAX);
    expect(nextThreat(THREAT_MIN, { won: false, lost: 50, peak: 50 })).toBe(THREAT_MIN);
  });

  it('never pays to play badly: lower threat means less coin and less score', () => {
    for (let t = THREAT_MIN; t < THREAT_MAX; t++) {
      expect(threatMul(t + 1)).toBeGreaterThan(threatMul(t));
      expect(threatReward(t + 1)).toBeGreaterThanOrEqual(threatReward(t));
      expect(levelScore(12, 200, 180, true, t + 1)).toBeGreaterThanOrEqual(levelScore(12, 200, 180, true, t));
    }
    expect(threatMul(THREAT_MIN)).toBeGreaterThan(0.5);
    // The same run is worth more clean than costly, and more with more survivors.
    expect(levelScore(12, 200, 180, true, 4)).toBeGreaterThan(levelScore(12, 200, 180, false, 4));
    expect(levelScore(12, 200, 180, false, 4)).toBeGreaterThan(levelScore(12, 200, 90, false, 4));
  });

  it('has enemies answer half of the damage and fire-rate upgrades', () => {
    expect(upgradeMul(1, 1)).toBe(1);
    expect(upgradeMul(1.4, 1.3)).toBeCloseTo(1.41, 9);
  });
});
